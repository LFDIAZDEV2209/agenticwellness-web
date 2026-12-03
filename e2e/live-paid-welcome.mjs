import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { preview } from "vite";

const root = path.resolve(import.meta.dirname, "..");
const app = process.env.COP_PLAYWRIGHT_APP_DIR ?? path.resolve(root, "../paid-welcome-app");
assert.ok(existsSync(path.join(app, "node_modules/playwright")),
  "Indica el directorio de la app con Playwright en COP_PLAYWRIGHT_APP_DIR.");
const { chromium, devices, expect: browserExpect } = createRequire(path.join(app, "package.json"))("playwright/test");
const expect = browserExpect.configure({ timeout: 4000 });

const scratch = mkdtempSync(path.join(tmpdir(), "agentic-live-paid-welcome-"));
const servers = [];
const fixtureProof = Buffer.alloc(32, 91).toString("base64url");
const checkoutPath = "/membresia";
const confirmPath = "/api/auth/paid-activation/demo/confirm";
const publicConfirmPath = "/api/auth/paid-activation/demo/confirm-public";
const startPath = "/api/auth/paid-activation/demo/checkout/start";
const statusPath = "/api/auth/paid-activation/demo/checkout/status";
const recoverPath = "/api/auth/paid-activation/demo/checkout/recover";
const verificationToken = "vt_" + Buffer.alloc(30, 7).toString("base64url");
const activationFragment = "#paymentId=22d4f47c-3585-4d35-b63b-5b653e6e0116&token=fixture-not-for-store";
const email = "qa@example.invalid";
const iosListing = "https://apps.apple.com/us/app/agentic-wellness/id123456789";
const androidPackage = "ai.example.wellness";
const androidListing = "https://play.google.com/store/apps/details?id=" + androidPackage;
let failures = 0;
let cases = 0;

async function site(env = {}) {
  const outDir = path.join(scratch, String(servers.length));
  execFileSync(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "build",
    "--mode", "production", "--outDir", outDir, "--logLevel", "error"], {
    cwd: root,
    env: {
      ...process.env,
      VITE_PUBLIC_DEMO_WELCOME: "",
      VITE_IOS_APP_STORE_URL: "",
      VITE_ANDROID_PLAY_STORE_URL: "",
      VITE_PAID_WELCOME_ANDROID_PACKAGE: "",
      ...env,
    },
    stdio: "inherit",
  });
  const server = await preview({
    root, mode: "production", logLevel: "error",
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
    await context.route(url => url.origin !== base, async route => {
      external.push({ url: route.request().url(), referrer: route.request().headers().referer });
      await route.fulfill({ contentType: "text/html", body: "<h1>Store intercepted in browser test</h1>" });
    });
    const page = await context.newPage();
    page.on("request", request => {
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) mutations.push(request.url());
    });
    await run(page, mutations, external, context);
  } finally {
    await context.close();
  }
}

async function checkout(page, base, suffix = "", card = "4242424242424242") {
  await page.goto(base + checkoutPath + suffix);
  await page.locator(".m-summary").getByRole("button", { name: /^Continuar/ }).click();
  await page.locator("#m-name").fill("Persona QA de contacto");
  await page.locator("#m-email").fill(email);
  await page.locator("#m-card").fill(card);
  await page.locator("#m-exp").fill("1234");
  await page.locator("#m-csc").fill("315");
}

const confirmButton = page => page.getByRole("button", { name: "Confirmar pago simulado" });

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

const browser = await chromium.launch();
try {
  const base = await site();
  const listing = await site({
    VITE_IOS_APP_STORE_URL: iosListing + "?ref=drop-me#drop-me",
    VITE_ANDROID_PLAY_STORE_URL: androidListing + "&ref=drop-me#drop-me",
    VITE_PAID_WELCOME_ANDROID_PACKAGE: androidPackage,
  });

  const publicBase = await site({ VITE_PUBLIC_DEMO_WELCOME: "true" });
  const continueDemo = page => page.locator(".m-summary").getByRole("button", { name: "Continuar a la demostración" });
  const statusRoute = (page, ...responses) => {
    const bodies = [];
    return page.route(publicBase + statusPath, route => {
      bodies.push(route.request().postDataJSON());
      const [status, json] = responses[Math.min(bodies.length, responses.length) - 1];
      return status === 0 ? route.abort("connectionreset") : route.fulfill({ status, json });
    }).then(() => bodies);
  };
  const fillCard = async page => {
    await page.locator("#m-name").fill("Persona QA de contacto");
    await page.locator("#m-card").fill("4242424242424242");
    await page.locator("#m-exp").fill("1234");
    await page.locator("#m-csc").fill("315");
  };
  const assertNoToken = async page => {
    const stored = await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage, history.state]));
    assert.ok(!stored.includes(verificationToken));
  };

  await verify("checkout público pide verificar el correo antes de mostrar el pago simulado", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const starts = [];
      await page.route(publicBase + startPath, route => {
        starts.push({ body: route.request().postDataJSON(), headers: route.request().headers() });
        return starts.length === 1
          ? route.fulfill({ status: 429, json: { code: "rate_limited" } })
          : route.fulfill({ status: 202, json: { status: "accepted" } });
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
      await expect(page.getByText(/Si podemos usar ese correo/)).toBeVisible();
      assert.equal(starts.length, 2);
      for (const { body, headers } of starts) {
        assert.deepEqual(body, { email, language: "es" });
        assert.equal(headers.cookie, undefined);
        assert.equal(headers.referer, undefined);
      }
      assert.deepEqual(mutations, [publicBase + startPath, publicBase + startPath]);
    }));

  await verify("enlace verificado en pestaña nueva elige plan y confirma con el token solo en confirm-public", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const statuses = await statusRoute(page, [200, { status: "eligible", email }]);
      const confirmations = [];
      await page.route(publicBase + publicConfirmPath, route => {
        confirmations.push(route.request());
        return route.fulfill({ status: 202, json: accepted(route.request().postDataJSON()) });
      });
      await page.goto(publicBase + checkoutPath + "#checkoutToken=" + verificationToken);
      await expect(page).toHaveURL(publicBase + checkoutPath);
      await expect(page.getByRole("status").filter({ hasText: "Correo verificado. Elige tu plan" })).toContainText(email);
      await page.locator("label.m-plan").filter({ hasText: "Mismo programa, pago mes a mes" }).click();
      await continueDemo(page).click();
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await expect(page.locator("#m-email")).toHaveValue(email);
      await expect(page.locator("#m-email")).toHaveAttribute("readonly", "");
      await fillCard(page);
      await confirmButton(page).click();
      await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.deepEqual(statuses, [{ verificationToken }]);
      assert.equal(confirmations.length, 1);
      const body = confirmations[0].postDataJSON();
      assert.deepEqual(Object.keys(body).sort(),
        ["checkoutKey", "email", "language", "memberName", "paymentId", "plan", "trial", "verificationToken"]);
      assert.equal(body.verificationToken, verificationToken);
      assert.equal(body.email, email);
      assert.equal(body.plan, "monthly");
      assert.equal(confirmations[0].headers()["x-wellness-checkout-test"], undefined);
      assert.deepEqual(mutations, [publicBase + statusPath, publicBase + publicConfirmPath]);
      await assertNoToken(page);
    }));

  await verify("enlace en inglés en una pestaña abierta conserva el plan elegido y reintenta el estado", () =>
    testPage(browser, publicBase, devices["Pixel 7"], async (page, mutations) => {
      const statuses = await statusRoute(page, [0], [200, { status: "eligible", email }]);
      await page.goto(publicBase + "/membership");
      await page.locator("label.m-plan").filter({ hasText: "Mismo programa, pago mes a mes" }).click();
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
      await assertNoToken(page);
    }));

  await verify("membresía activa no puede pagar y ofrece instrucciones de acceso", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      await statusRoute(page, [200, { status: "active_membership", email }]);
      const recoveries = [];
      await page.route(publicBase + recoverPath, route => {
        recoveries.push(route.request().postDataJSON());
        return recoveries.length === 1
          ? route.fulfill({ status: 429, json: {} })
          : route.fulfill({ status: 202, json: { status: "accepted" } });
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
      // Volver al plan y continuar no abre el pago.
      await page.getByRole("button", { name: "Volver a mi plan" }).click();
      await continueDemo(page).click();
      await expect(page.getByRole("heading", { name: "Ya tienes una membresía activa" })).toBeVisible();
      await expect(confirmButton(page)).toHaveCount(0);
      assert.deepEqual(recoveries, [{ verificationToken }, { verificationToken }]);
      assert.ok(!mutations.includes(publicBase + publicConfirmPath));
    }));

  await verify("activación pendiente no permite segundo pago y reenvía; un 409 vuelve a consultar el estado", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const statuses = await statusRoute(page,
        [200, { status: "activation_pending", email }],
        [200, { status: "active_membership", email }]);
      await page.route(publicBase + recoverPath, route => route.fulfill({ status: 409, json: { code: "checkout_state_changed" } }));
      await page.goto(publicBase + checkoutPath + "#checkoutToken=" + verificationToken);
      await expect(page.getByRole("heading", { name: "Tu activación está pendiente" })).toBeVisible();
      await expect(page.getByText(/No hace falta pagar de nuevo/)).toBeVisible();
      await expect(confirmButton(page)).toHaveCount(0);
      await page.getByRole("button", { name: "Reenviar correo de activación" }).click();
      await expect(page.getByRole("heading", { name: "Ya tienes una membresía activa" })).toBeVisible();
      await expect(page.getByRole("alert").filter({ hasText: "El estado de tu membresía cambió" })).toBeVisible();
      assert.equal(statuses.length, 2);
      assert.ok(!mutations.includes(publicBase + publicConfirmPath));
    }));

  await verify("si la membresía cambia al confirmar no hay recibo y se revisa el estado", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const statuses = await statusRoute(page,
        [200, { status: "eligible", email }],
        [200, { status: "activation_pending", email }]);
      await page.route(publicBase + publicConfirmPath, route => route.fulfill({ status: 409, json: { code: "membership_changed" } }));
      await page.goto(publicBase + checkoutPath + "#checkoutToken=" + verificationToken);
      await continueDemo(page).click();
      await fillCard(page);
      await confirmButton(page).click();
      await expect(page.getByRole("heading", { name: "Tu activación está pendiente" })).toBeVisible();
      await expect(page.getByRole("alert").filter({ hasText: "No se generó un recibo" })).toBeVisible();
      await expect(page.getByText("AW-100245", { exact: true })).toHaveCount(0);
      assert.deepEqual(statuses, [{ verificationToken }, { verificationToken }]);
      assert.equal(mutations.filter(url => url === publicBase + publicConfirmPath).length, 1);
    }));

  await verify("enlace inválido o vencido vuelve a pedir el correo sin pago", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      await statusRoute(page, [400, { code: "invalid_checkout_verification" }]);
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

  await verify("build público descarta la clave privada (fragmento frío, hash en la misma pestaña) y exige verificar", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const statuses = await statusRoute(page, [200, { status: "eligible", email }]);
      const confirmations = [];
      await page.route(publicBase + confirmPath, route => route.fulfill({ status: 500, json: {} }));
      await page.route(publicBase + publicConfirmPath, route => {
        confirmations.push(route.request());
        return route.fulfill({ status: 202, json: accepted(route.request().postDataJSON()) });
      });
      // Enlace privado viejo abierto en frío en el build público.
      await page.goto(publicBase + checkoutPath + "#checkout-test=" + fixtureProof);
      await expect(page).toHaveURL(publicBase + checkoutPath);
      await continueDemo(page).click();
      await expect(page.getByRole("heading", { name: "Verifica tu correo" })).toBeVisible();
      await expect(page.locator("#m-card")).toHaveCount(0);
      await expect(page.locator("#m-email")).toHaveCount(0);
      await expect(confirmButton(page)).toHaveCount(0);
      // Mismo fragmento en la pestaña ya abierta (hashchange del SPA).
      await page.evaluate(proof => { location.hash = "checkout-test=" + proof; }, fixtureProof);
      await expect(page).toHaveURL(publicBase + checkoutPath);
      await expect(page.getByRole("heading", { name: "Verifica tu correo" })).toBeVisible();
      await expect(page.locator("#m-card")).toHaveCount(0);
      // La verificación sigue funcionando y una clave posterior no la reemplaza.
      await page.evaluate(token => { location.hash = "checkoutToken=" + token; }, verificationToken);
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await page.evaluate(proof => { location.hash = "checkout-test=" + proof; }, fixtureProof);
      await expect(page).toHaveURL(publicBase + checkoutPath);
      await expect(page.locator("#m-email")).toHaveValue(email);
      await expect(page.locator("#m-email")).toHaveAttribute("readonly", "");
      await fillCard(page);
      await confirmButton(page).click();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.deepEqual(statuses, [{ verificationToken }]);
      assert.equal(confirmations.length, 1);
      assert.equal(confirmations[0].headers()["x-wellness-checkout-test"], undefined);
      assert.ok(!JSON.stringify(confirmations[0].postDataJSON()).includes(fixtureProof));
      assert.equal(confirmations[0].postDataJSON().verificationToken, verificationToken);
      assert.deepEqual(mutations, [publicBase + statusPath, publicBase + publicConfirmPath]);
      const stored = await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage, history.state]));
      assert.ok(!stored.includes(fixtureProof));
    }));

  await verify("confirmación con verificación vencida pide un enlace nuevo sin error genérico de pago", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const statuses = await statusRoute(page, [200, { status: "eligible", email }]);
      await page.route(publicBase + publicConfirmPath, route =>
        route.fulfill({ status: 400, json: { code: "invalid_checkout_verification" } }));
      const starts = [];
      await page.route(publicBase + startPath, route => {
        starts.push(route.request().postDataJSON());
        return route.fulfill({ status: 202, json: {} });
      });
      await page.goto(publicBase + checkoutPath + "#checkoutToken=" + verificationToken);
      await continueDemo(page).click();
      await fillCard(page);
      await confirmButton(page).click();
      await expect(page.getByRole("alert").filter({ hasText: "El enlace no es válido o ya venció" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Verifica tu correo" })).toBeFocused();
      await expect(page.locator("#m-verify-email")).toBeVisible();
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
      await assertNoToken(page);
    }));

  await verify("en inglés la verificación usa el idioma de la interfaz", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      const starts = [];
      await page.route(publicBase + startPath, route => {
        starts.push(route.request().postDataJSON());
        return route.fulfill({ status: 202, json: {} });
      });
      await page.goto(publicBase + "/membership");
      await page.getByRole("button", { name: /^ES,/ }).click();
      await page.locator(".m-summary").getByRole("button", { name: "Continue to the demo" }).click();
      await expect(page.getByRole("heading", { name: "Verify your email" })).toBeVisible();
      await page.getByLabel("Email", { exact: true }).fill(email);
      await page.getByRole("button", { name: "Send verification link" }).click();
      await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
      assert.deepEqual(starts, [{ email, language: "en" }]);
    }));

  for (const [name, suffix] of [
    ["checkout público conserva Luhn y no llama al backend", ""],
    ["un fragmento con codificación inválida no abre la prueba", "#checkout-test=" + fixtureProof.slice(0, -1) + "x"],
    ["la prueba no se habilita con un parámetro de búsqueda", "?checkout-test=" + fixtureProof],
  ]) {
    await verify(name, () => testPage(browser, base, devices["Desktop Chrome"], async (page, mutations) => {
      await checkout(page, base, suffix, "4242424242424243");
      await page.getByRole("button", { name: /^Pagar / }).click();
      await expect(page.locator("#m-card-error")).toContainText("no es válido");
      await page.locator("#m-card").fill("4242424242424242");
      await page.getByRole("button", { name: /^Pagar / }).click();
      await expect(page.getByRole("heading", { name: "¡Tu membresía está lista!" })).toBeVisible();
      assert.deepEqual(mutations, []);
    }));
  }

  await verify("abrir el enlace en una pestaña de membresía ya cargada quita el fragmento y cambia de modo", () =>
    testPage(browser, base, devices["Desktop Chrome"], async (page, mutations) => {
      await page.goto(base + checkoutPath);
      const summary = page.locator(".m-summary");
      await expect(summary.getByRole("button", { name: "Continuar al pago seguro" })).toBeVisible();
      await page.evaluate(proof => { location.hash = "checkout-test=" + proof; }, fixtureProof);
      await expect(page).toHaveURL(base + checkoutPath);
      await expect(summary.getByRole("button", { name: "Continuar a la demostración" })).toBeVisible();
      await page.evaluate(() => { location.hash = "checkout-test=invalid"; });
      await expect(page).toHaveURL(base + checkoutPath);
      await expect(summary.getByRole("button", { name: "Continuar al pago seguro" })).toBeVisible();
      assert.deepEqual(mutations, []);
    }));

  await verify("checkout de prueba protege la clave y reintenta el mismo pago sin enviar datos de tarjeta", () =>
    testPage(browser, base, devices["Desktop Chrome"], async (page, mutations, external, context) => {
      const confirmations = [];
      await context.addCookies([{ name: "auth-fixture", value: "must-not-send", url: base }]);
      await page.route(base + confirmPath, async route => {
        const request = route.request();
        const body = request.postDataJSON();
        confirmations.push({ body, headers: request.headers() });
        if (confirmations.length === 1) return route.abort("connectionreset");
        return route.fulfill({ status: 202, json: accepted(body) });
      });
      await checkout(page, base, "#checkout-test=" + fixtureProof, "4242424242424243");
      await expect(page).toHaveURL(base + checkoutPath);
      await confirmButton(page).click();
      await expect(page.locator("#m-card-error")).toContainText("no es válido");
      assert.deepEqual(mutations, []);
      await page.locator("#m-card").fill("4242424242424242");
      await page.locator("form.m-checkout").evaluate(form => {
        form.requestSubmit();
        form.requestSubmit();
      });
      await expect(page.getByRole("alert").filter({ hasText: "No pudimos confirmar el pago simulado" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toHaveCount(0);
      assert.equal(confirmations.length, 1);
      await confirmButton(page).click();
      await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      await expect(page.getByText(/Solicitamos el correo de bienvenida. Cuando llegue/)).toBeVisible();
      assert.equal(confirmations.length, 2);
      assert.deepEqual(confirmations[0].body, confirmations[1].body);
      const body = confirmations[0].body;
      assert.deepEqual(Object.keys(body).sort(), ["checkoutKey", "email", "language", "memberName", "paymentId", "plan", "trial"]);
      assert.equal(body.email, email);
      assert.equal(body.language, "es");
      assert.equal(body.plan, "annual");
      assert.equal(body.trial, false);
      assert.match(body.paymentId, /^[0-9a-f-]{36}$/);
      assert.match(body.checkoutKey, /^[0-9a-f-]{36}$/);
      for (const { headers } of confirmations) {
        assert.equal(headers["x-wellness-checkout-test"], fixtureProof);
        assert.equal(headers.cookie, undefined);
        assert.equal(headers.referer, undefined);
      }
      const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage, history.state]));
      assert.ok(!stored.includes(fixtureProof));
      assert.ok(!stored.includes(body.checkoutKey));
      assert.deepEqual(mutations, [base + confirmPath, base + confirmPath]);
      assert.deepEqual(external, []);
    }));

  for (const [description, status, response, message] of [
    ["destinatario excluido", 403, { code: "demo_recipient_not_enabled" }, "Este correo no está habilitado para esta prueba."],
    ["recibo ajeno", 202, { paymentId: "wrong-payment", plan: "annual", membershipPaid: true }, "No pudimos confirmar el pago simulado"],
  ]) {
    await verify(description + " no presenta un correo como solicitado", () =>
      testPage(browser, base, devices["Desktop Chrome"], async page => {
        await page.route(base + confirmPath, route => route.fulfill({ status, json: response }));
        await checkout(page, base, "#checkout-test=" + fixtureProof);
        await confirmButton(page).click();
        await expect(page.getByRole("alert").filter({ hasText: message })).toBeVisible();
        await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toHaveCount(0);
      }));
  }

  await verify("la app sin ficha muestra su estado y quita el fragmento sin llamar a Auth", () =>
    testPage(browser, base, devices["iPhone 13"], async (page, mutations, external) => {
      await page.goto(base + "/activar-membresia" + activationFragment);
      await expect(page.getByRole("heading", { name: "Abre la app en tu teléfono" })).toBeVisible();
      await expect(page.getByText("App Store · Próximamente", { exact: true })).toBeVisible();
      await expect(page).toHaveURL(base + "/activar-membresia");
      assert.deepEqual(mutations, []);
      assert.deepEqual(external, []);
      for (const file of ["apple-app-site-association", "assetlinks.json"]) {
        const response = await page.request.get(base + "/.well-known/" + file);
        assert.doesNotMatch(response.headers()["content-type"] ?? "", /application\/json/);
      }
    }));

  for (const [name, device, destination, route] of [
    ["iPhone", devices["iPhone 13"], iosListing, "/activar-membresia"],
    ["Android", devices["Pixel 7"], androidListing, "/activate-membership"],
  ]) {
    await verify(name + " abre la ficha configurada sin enviar el token", () =>
      testPage(browser, listing, device, async (page, mutations, external) => {
        await page.goto(listing + route + activationFragment);
        await expect(page).toHaveURL(destination);
        await expect(page.getByRole("heading", { name: "Store intercepted in browser test" })).toBeVisible();
        assert.deepEqual(external, [{ url: destination, referrer: undefined }]);
        assert.deepEqual(mutations, []);
      }));
  }

  await verify("la ruta en inglés muestra las fichas en escritorio sin navegar", () =>
    testPage(browser, listing, devices["Desktop Chrome"], async (page, mutations, external) => {
      await page.goto(listing + "/activate-membership" + activationFragment);
      await expect(page.getByRole("heading", { name: "Open the app on your phone" })).toBeVisible();
      await expect(page.getByRole("link", { name: "Download on the App Store" })).toHaveAttribute("href", iosListing);
      await expect(page.getByRole("link", { name: "Get it on Google Play" })).toHaveAttribute("href", androidListing);
      await expect(page).toHaveURL(listing + "/activate-membership");
      assert.deepEqual(external, []);
      assert.deepEqual(mutations, []);
    }));
} finally {
  await browser.close();
  for (const server of servers) await server.close();
  rmSync(scratch, { recursive: true, force: true });
}

console.log((cases - failures) + "/" + cases + " escenarios Playwright aprobados.");
if (failures) process.exitCode = 1;
