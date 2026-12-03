// KAN-195 en dev: checkout público con verificación de correo, recuperación,
// prioridad del flag público y token vencido. También comprueba que sin el
// flag la simulación local y la demo de staging siguen igual.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { preview } from "vite";
import { fillMockCard } from "./mock-card.mjs";

const root = path.resolve(import.meta.dirname, "..");
const app = process.env.COP_PLAYWRIGHT_APP_DIR ??
  ["../../paid-welcome-app", "../../mobile", "../../antares-paciente"]
    .map(dir => path.resolve(import.meta.dirname, dir))
    .find(dir => existsSync(path.join(dir, "node_modules/playwright")));
assert.ok(app, "Indica el directorio de la app con Playwright en COP_PLAYWRIGHT_APP_DIR.");
const { chromium, devices, expect: browserExpect } = createRequire(path.join(app, "package.json"))("playwright/test");
const expect = browserExpect.configure({ timeout: 4000 });

const scratch = mkdtempSync(path.join(tmpdir(), "agentic-public-checkout-"));
const servers = [];
const gateway = "https://paid-gateway.example.invalid";
const checkoutPath = "/membresia";
const demoPath = "/api/auth/paid-activation/demo";
const confirmPath = demoPath + "/confirm";
const publicConfirmPath = demoPath + "/confirm-public";
const startPath = demoPath + "/checkout/start";
const statusPath = demoPath + "/checkout/status";
const recoverPath = demoPath + "/checkout/recover";
const verificationToken = "vt_" + Buffer.alloc(30, 7).toString("base64url");
const fixtureProof = Buffer.alloc(32, 91).toString("base64url");
const email = "qa@example.invalid";
let failures = 0;
let cases = 0;

async function site(mode, env = {}) {
  const outDir = path.join(scratch, String(servers.length));
  execFileSync(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "build",
    "--mode", mode, "--outDir", outDir, "--logLevel", "error"], {
    cwd: root,
    env: {
      ...process.env,
      VITE_PUBLIC_DEMO_WELCOME: "",
      VITE_PAID_ACTIVATION_DEMO: "",
      VITE_PAID_WELCOME_NATIVE: "",
      VITE_GATEWAY_BASE_URL: "",
      VITE_IOS_APP_STORE_URL: "",
      VITE_ANDROID_PLAY_STORE_URL: "",
      PAID_WELCOME_ANDROID_SHA256: "",
      ...env,
    },
    stdio: "inherit",
  });
  const server = await preview({
    root, mode, logLevel: "error",
    build: { outDir },
    preview: { host: "127.0.0.1", port: 0, strictPort: true },
  });
  servers.push(server);
  return "http://127.0.0.1:" + server.httpServer.address().port;
}

async function verify(name, run) {
  cases++;
  try {
    await run();
    console.log("PASS " + name);
  } catch (error) {
    failures++;
    console.error("FAIL " + name + "\n" + error.stack);
  }
}

async function testPage(browser, base, device, run) {
  const context = await browser.newContext({ locale: "es-CO", reducedMotion: "reduce", ...device });
  const mutations = [];
  const external = [];
  try {
    // Ninguna llamada sale del origen de la web (mismo origen o nada).
    await context.route(url => url.origin !== base, async route => {
      external.push(route.request().url());
      await route.abort("blockedbyclient");
    });
    // Cualquier /api no simulado por la prueba responde 500 sin backend real.
    await context.route(url => url.origin === base && url.pathname.startsWith("/api/"),
      route => route.fulfill({ status: 500, json: {} }));
    const page = await context.newPage();
    page.on("request", request => {
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) mutations.push(request.url());
    });
    await run(page, mutations, external);
    assert.deepEqual(external, [], "Ninguna solicitud debe salir del origen de la web.");
  } finally {
    await context.close();
  }
}

const confirmButton = page => page.getByRole("button", { name: "Confirmar pago simulado" });
const continueDemo = page => page.locator(".m-summary").getByRole("button", { name: "Continuar a la demostración" });

function accepted(body) {
  return {
    paymentId: body.paymentId,
    supportReference: "AW-100245",
    plan: body.plan,
    amountCents: 11976,
    currency: "USD",
    membershipStatus: "active",
    expiresAt: "2036-12-01T01:00:00Z",
    membershipRevision: 0,
    membershipPaid: true,
  };
}

const statusRoute = (page, base, ...responses) => {
  const bodies = [];
  return page.route(base + statusPath, route => {
    bodies.push(route.request().postDataJSON());
    const [status, json] = responses[Math.min(bodies.length, responses.length) - 1];
    return status === 0 ? route.abort("connectionreset") : route.fulfill({ status, json });
  }).then(() => bodies);
};

const assertNoSecrets = async page => {
  const stored = await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage, history.state]));
  assert.ok(!stored.includes(verificationToken));
  assert.ok(!stored.includes(fixtureProof));
  assert.ok(!stored.includes("4242"));
};

const browser = await chromium.launch();
try {
  const publicBase = await site("production", { VITE_PUBLIC_DEMO_WELCOME: "true" });
  // Staging con la demo conectada Y el flag público: manda la verificación.
  const stagingPublic = await site("staging", {
    VITE_PUBLIC_DEMO_WELCOME: "true",
    VITE_PAID_ACTIVATION_DEMO: "true",
    VITE_GATEWAY_BASE_URL: gateway,
  });
  const privateBase = await site("production");
  const stagingPrivate = await site("staging", {
    VITE_PAID_ACTIVATION_DEMO: "true",
    VITE_GATEWAY_BASE_URL: gateway,
  });

  await verify("checkout público pide verificar el correo antes de mostrar el pago simulado", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const starts = [];
      await page.route(publicBase + startPath, route => {
        starts.push({ body: route.request().postDataJSON(), headers: route.request().headers() });
        return starts.length === 1
          ? route.fulfill({ status: 429, json: { code: "checkout_email_rate_limited" } })
          : route.fulfill({ status: 202, json: {} });
      });
      await page.goto(publicBase + checkoutPath);
      await continueDemo(page).click();
      await expect(page.getByRole("heading", { name: "Verifica tu correo" })).toBeFocused();
      await expect(page.locator("#m-card")).toHaveCount(0);
      await expect(confirmButton(page)).toHaveCount(0);
      const send = page.getByRole("button", { name: "Enviar enlace de verificación" });
      await page.locator("#m-verify-email").fill("no-es-correo");
      await send.click();
      await expect(page.locator("#m-verify-email-error")).toContainText("Escribe un correo válido.");
      assert.deepEqual(mutations, []);
      await page.locator("#m-verify-email").fill(email);
      await send.click();
      await expect(page.getByRole("alert").filter({ hasText: "Espera un momento e intenta de nuevo." })).toBeVisible();
      await send.click();
      await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
      assert.equal(starts.length, 2);
      for (const { body, headers } of starts) {
        assert.deepEqual(body, { email, language: "es" });
        assert.equal(headers.cookie, undefined);
        assert.equal(headers.referer, undefined);
      }
      assert.deepEqual(mutations, [publicBase + startPath, publicBase + startPath]);
    }));

  await verify("enlace verificado elige plan, exige Luhn y confirma solo en confirm-public sin datos de tarjeta", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const statuses = await statusRoute(page, publicBase, [200, { status: "eligible", email }]);
      const confirmations = [];
      await page.route(publicBase + publicConfirmPath, route => {
        confirmations.push(route.request());
        return route.fulfill({ status: 202, json: accepted(route.request().postDataJSON()) });
      });
      await page.goto(publicBase + checkoutPath + "#checkoutToken=" + verificationToken);
      await expect(page).toHaveURL(publicBase + checkoutPath);
      await expect(page.getByRole("status").filter({ hasText: "Correo verificado. Elige tu plan" })).toContainText(email);
      await page.locator('label.m-plan:has(input[value="monthly"])').click();
      await continueDemo(page).click();
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await expect(page.locator("#m-email")).toHaveValue(email);
      await expect(page.locator("#m-email")).toHaveAttribute("readonly", "");
      await fillMockCard(page, "4242 4242 4242 4241");
      await confirmButton(page).click();
      await expect(page.locator("#m-card-error")).toContainText("no es válido");
      assert.equal(confirmations.length, 0);
      await fillMockCard(page);
      await confirmButton(page).click();
      await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.deepEqual(statuses, [{ verificationToken }]);
      assert.equal(confirmations.length, 1);
      const body = confirmations[0].postDataJSON();
      assert.deepEqual(Object.keys(body).sort(),
        ["checkoutKey", "email", "language", "paymentId", "plan", "trial", "verificationToken"]);
      assert.equal(body.verificationToken, verificationToken);
      assert.equal(body.email, email);
      assert.equal(body.plan, "monthly");
      assert.equal(body.trial, false);
      assert.equal(confirmations[0].headers()["x-wellness-checkout-test"], undefined);
      assert.equal(confirmations[0].headers().cookie, undefined);
      assert.deepEqual(mutations, [publicBase + statusPath, publicBase + publicConfirmPath]);
      await assertNoSecrets(page);
    }));

  await verify("enlace en inglés en una pestaña abierta conserva el plan elegido y reintenta el estado", () =>
    testPage(browser, publicBase, devices["Pixel 7"], async (page, mutations) => {
      const statuses = await statusRoute(page, publicBase, [0], [200, { status: "eligible", email }]);
      await page.goto(publicBase + "/membership");
      await page.locator('label.m-plan:has(input[value="monthly"])').click();
      await continueDemo(page).click();
      await expect(page.getByRole("heading", { name: "Verifica tu correo" })).toBeVisible();
      await page.evaluate(token => { location.hash = "checkoutToken=" + token; }, verificationToken);
      await expect(page).toHaveURL(publicBase + "/membership");
      await expect(page.getByRole("alert").filter({ hasText: "No pudimos verificar tu enlace" })).toBeVisible();
      await page.getByRole("button", { name: "Reintentar" }).click();
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await expect(page.locator("#m-email")).toHaveValue(email);
      await expect(page.locator(".m-summary")).toContainText("Plan mensual");
      assert.equal(statuses.length, 2);
      assert.ok(!mutations.includes(publicBase + publicConfirmPath));
      await assertNoSecrets(page);
    }));

  await verify("membresía activa no puede pagar y ofrece instrucciones de acceso", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      await statusRoute(page, publicBase, [200, { status: "active_membership", email }]);
      const recoveries = [];
      await page.route(publicBase + recoverPath, route => {
        recoveries.push(route.request().postDataJSON());
        return recoveries.length === 1
          ? route.fulfill({ status: 429, json: {} })
          : route.fulfill({ status: 202, json: {} });
      });
      await page.goto(publicBase + checkoutPath + "#checkoutToken=" + verificationToken);
      await expect(page.getByRole("heading", { name: "Ya tienes una membresía activa" })).toBeFocused();
      await expect(page.getByText(email, { exact: true })).toBeVisible();
      await expect(page.locator("#m-card")).toHaveCount(0);
      await expect(confirmButton(page)).toHaveCount(0);
      const action = page.getByRole("button", { name: "Enviarme instrucciones de acceso" });
      await action.click();
      await expect(page.getByRole("alert").filter({ hasText: "Espera un momento e intenta de nuevo." })).toBeVisible();
      await action.click();
      await expect(page.getByRole("status").filter({ hasText: "te enviamos un correo con los siguientes pasos" })).toBeVisible();
      await page.getByRole("button", { name: "Volver a mi plan" }).click();
      await continueDemo(page).click();
      await expect(page.getByRole("heading", { name: "Ya tienes una membresía activa" })).toBeVisible();
      await expect(confirmButton(page)).toHaveCount(0);
      assert.deepEqual(recoveries, [{ verificationToken }, { verificationToken }]);
      assert.ok(!mutations.includes(publicBase + publicConfirmPath));
    }));

  await verify("activación pendiente no permite segundo pago y reenvía; un 409 vuelve a consultar el estado", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const statuses = await statusRoute(page, publicBase,
        [200, { status: "activation_pending", email }],
        [200, { status: "active_membership", email }]);
      await page.route(publicBase + recoverPath, route => route.fulfill({ status: 409, json: { code: "checkout_state_changed" } }));
      await page.goto(publicBase + checkoutPath + "#checkoutToken=" + verificationToken);
      await expect(page.getByRole("heading", { name: "Tu activación está pendiente" })).toBeVisible();
      await expect(confirmButton(page)).toHaveCount(0);
      await page.getByRole("button", { name: "Reenviar correo de activación" }).click();
      await expect(page.getByRole("heading", { name: "Ya tienes una membresía activa" })).toBeVisible();
      await expect(page.getByRole("alert").filter({ hasText: "El estado de tu membresía cambió" })).toBeVisible();
      assert.equal(statuses.length, 2);
      assert.ok(!mutations.includes(publicBase + publicConfirmPath));
    }));

  await verify("si la membresía cambia al confirmar no hay recibo y se revisa el estado", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const statuses = await statusRoute(page, publicBase,
        [200, { status: "eligible", email }],
        [200, { status: "activation_pending", email }]);
      await page.route(publicBase + publicConfirmPath, route => route.fulfill({ status: 409, json: { code: "checkout_payment_conflict" } }));
      await page.goto(publicBase + checkoutPath + "#checkoutToken=" + verificationToken);
      await continueDemo(page).click();
      await fillMockCard(page);
      await confirmButton(page).click();
      await expect(page.getByRole("heading", { name: "Tu activación está pendiente" })).toBeVisible();
      await expect(page.getByRole("alert").filter({ hasText: "No se generó un recibo" })).toBeVisible();
      await expect(page.getByText("AW-100245", { exact: true })).toHaveCount(0);
      assert.deepEqual(statuses, [{ verificationToken }, { verificationToken }]);
      assert.equal(mutations.filter(url => url === publicBase + publicConfirmPath).length, 1);
    }));

  await verify("enlace inválido o vencido vuelve a pedir el correo sin pago", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      await statusRoute(page, publicBase, [400, { code: "invalid_checkout_verification" }]);
      await page.goto(publicBase + checkoutPath + "#checkoutToken=" + verificationToken);
      await expect(page.getByRole("alert").filter({ hasText: "El enlace no es válido o ya venció" })).toBeVisible();
      await expect(page.locator("#m-verify-email")).toBeVisible();
      await expect(confirmButton(page)).toHaveCount(0);
      assert.deepEqual(mutations, [publicBase + statusPath]);
      await page.goto(publicBase + checkoutPath + "#checkoutToken=corto");
      await expect(page).toHaveURL(publicBase + checkoutPath);
      await expect(page.getByRole("alert").filter({ hasText: "El enlace no es válido o ya venció" })).toBeVisible();
      assert.deepEqual(mutations, [publicBase + statusPath]);
    }));

  await verify("confirmación con verificación vencida pide un enlace nuevo sin error genérico de pago", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const statuses = await statusRoute(page, publicBase, [200, { status: "eligible", email }]);
      await page.route(publicBase + publicConfirmPath, route =>
        route.fulfill({ status: 400, json: { code: "invalid_checkout_verification" } }));
      const starts = [];
      await page.route(publicBase + startPath, route => {
        starts.push(route.request().postDataJSON());
        return route.fulfill({ status: 202, json: {} });
      });
      await page.goto(publicBase + checkoutPath + "#checkoutToken=" + verificationToken);
      await continueDemo(page).click();
      await fillMockCard(page);
      await confirmButton(page).click();
      await expect(page.getByRole("alert").filter({ hasText: "El enlace no es válido o ya venció" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Verifica tu correo" })).toBeFocused();
      await expect(page.locator("#m-card")).toHaveCount(0);
      await expect(confirmButton(page)).toHaveCount(0);
      await expect(page.getByText("No pudimos confirmar el pago simulado")).toHaveCount(0);
      await expect(page.getByText("AW-100245", { exact: true })).toHaveCount(0);
      // Volver al plan y continuar no reabre el pago con el enlace descartado.
      await page.getByRole("button", { name: "Volver a mi plan" }).click();
      await continueDemo(page).click();
      await expect(page.locator("#m-verify-email")).toBeVisible();
      await expect(confirmButton(page)).toHaveCount(0);
      await page.locator("#m-verify-email").fill(email);
      await page.getByRole("button", { name: "Enviar enlace de verificación" }).click();
      await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
      assert.deepEqual(statuses, [{ verificationToken }]);
      assert.deepEqual(starts, [{ email, language: "es" }]);
      assert.deepEqual(mutations, [publicBase + statusPath, publicBase + publicConfirmPath, publicBase + startPath]);
      await assertNoSecrets(page);
    }));

  await verify("build público descarta la clave privada (fragmento frío y hash en la misma pestaña)", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const statuses = await statusRoute(page, publicBase, [200, { status: "eligible", email }]);
      const confirmations = [];
      await page.route(publicBase + publicConfirmPath, route => {
        confirmations.push(route.request());
        return route.fulfill({ status: 202, json: accepted(route.request().postDataJSON()) });
      });
      await page.goto(publicBase + checkoutPath + "#checkout-test=" + fixtureProof);
      await expect(page).toHaveURL(publicBase + checkoutPath);
      await continueDemo(page).click();
      await expect(page.getByRole("heading", { name: "Verifica tu correo" })).toBeVisible();
      await expect(page.locator("#m-card")).toHaveCount(0);
      await expect(page.locator("#m-email")).toHaveCount(0);
      await page.evaluate(proof => { location.hash = "checkout-test=" + proof; }, fixtureProof);
      await expect(page).toHaveURL(publicBase + checkoutPath);
      await expect(page.getByRole("heading", { name: "Verifica tu correo" })).toBeVisible();
      await page.evaluate(token => { location.hash = "checkoutToken=" + token; }, verificationToken);
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await page.evaluate(proof => { location.hash = "checkout-test=" + proof; }, fixtureProof);
      await expect(page).toHaveURL(publicBase + checkoutPath);
      await expect(page.locator("#m-email")).toHaveValue(email);
      await fillMockCard(page);
      await confirmButton(page).click();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.deepEqual(statuses, [{ verificationToken }]);
      assert.equal(confirmations.length, 1);
      assert.equal(confirmations[0].headers()["x-wellness-checkout-test"], undefined);
      assert.ok(!JSON.stringify(confirmations[0].postDataJSON()).includes(fixtureProof));
      assert.deepEqual(mutations, [publicBase + statusPath, publicBase + publicConfirmPath]);
      await assertNoSecrets(page);
    }));

  await verify("en inglés la verificación usa el idioma de la interfaz", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      const starts = [];
      await page.route(publicBase + startPath, route => {
        starts.push(route.request().postDataJSON());
        return route.fulfill({ status: 202, json: {} });
      });
      await page.goto(publicBase + "/membership");
      await page.getByRole("button", { name: "Cambiar a inglés" }).click();
      await page.locator(".m-summary").getByRole("button", { name: "Continue to the demo" }).click();
      await expect(page.getByRole("heading", { name: "Verify your email" })).toBeVisible();
      await page.locator("#m-verify-email").fill(email);
      await page.getByRole("button", { name: "Send verification link" }).click();
      await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
      assert.deepEqual(starts, [{ email, language: "en" }]);
    }));

  await verify("staging con flag público: manda la verificación, sin correo editable ni prueba, y llama al mismo origen", () =>
    testPage(browser, stagingPublic, devices["Desktop Chrome"], async (page, mutations) => {
      await statusRoute(page, stagingPublic, [200, { status: "eligible", email }]);
      const confirmations = [];
      await page.route(stagingPublic + publicConfirmPath, route => {
        confirmations.push(route.request().postDataJSON());
        return route.fulfill({ status: 202, json: accepted(route.request().postDataJSON()) });
      });
      await page.goto(stagingPublic + checkoutPath);
      await continueDemo(page).click();
      await expect(page.getByRole("heading", { name: "Verifica tu correo" })).toBeVisible();
      await expect(page.locator("#m-paid-demo-email")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Iniciar prueba de demostración" })).toHaveCount(0);
      await expect(page.locator("#m-card")).toHaveCount(0);
      await page.evaluate(token => { location.hash = "checkoutToken=" + token; }, verificationToken);
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await expect(page.locator("#m-paid-demo-email")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Iniciar prueba de demostración" })).toHaveCount(0);
      await fillMockCard(page);
      await confirmButton(page).click();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.equal(confirmations.length, 1);
      assert.equal(confirmations[0].verificationToken, verificationToken);
      assert.deepEqual(mutations, [stagingPublic + statusPath, stagingPublic + publicConfirmPath]);
      assert.ok(!mutations.some(url => url.endsWith(confirmPath)));
      await assertNoSecrets(page);
    }));

  await verify("sin flag público la simulación local conserva Luhn, no llama al backend e ignora los fragmentos", () =>
    testPage(browser, privateBase, devices["Desktop Chrome"], async (page, mutations) => {
      for (const suffix of ["#checkoutToken=" + verificationToken, "#checkout-test=" + fixtureProof]) {
        await page.goto(privateBase + checkoutPath + suffix);
        await expect(page.locator(".m-summary").getByRole("button", { name: "Continuar a la demostración" })).toBeVisible();
      }
      await continueDemo(page).click();
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await expect(page.locator("#m-verify-email")).toHaveCount(0);
      await expect(page.locator('input[type="email"]')).toHaveCount(0);
      await fillMockCard(page, "4242 4242 4242 4241");
      await page.getByRole("button", { name: /^Simular pago/ }).click();
      await expect(page.locator("#m-card-error")).toContainText("no es válido");
      await fillMockCard(page);
      await page.getByRole("button", { name: /^Simular pago/ }).click();
      const membership = page.getByRole("region", { name: "Estado de la membresía de demostración" });
      await expect(membership.getByRole("status")).toHaveText("Activa");
      assert.deepEqual(mutations, []);
    }));

  await verify("staging sin flag público conserva la demo conectada con correo editable y prueba", () =>
    testPage(browser, stagingPrivate, devices["Desktop Chrome"], async (page, mutations) => {
      await page.goto(stagingPrivate + checkoutPath + "#checkoutToken=" + verificationToken);
      await expect(page).toHaveURL(stagingPrivate + checkoutPath);
      await continueDemo(page).click();
      await expect(page.locator("#m-paid-demo-email")).toBeEditable();
      await expect(page.getByRole("button", { name: "Iniciar prueba de demostración" })).toBeVisible();
      await expect(page.locator("#m-verify-email")).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Verifica tu correo" })).toHaveCount(0);
      assert.deepEqual(mutations, []);
    }));
} finally {
  await browser.close();
  await Promise.all(servers.map(server => server.close()));
  rmSync(scratch, { recursive: true, force: true });
}

console.log(`${cases - failures}/${cases} casos KAN-195 pasaron.`);
if (failures) process.exitCode = 1;
