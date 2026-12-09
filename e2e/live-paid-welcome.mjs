import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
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
const availabilityPath = "/api/auth/paid-activation/demo/checkout/availability";
const tokenFor = n => "at_" + Buffer.alloc(30, n).toString("base64url");
// Enlaces de verificación antiguos: se quitan de la URL y se ignoran.
const legacyToken = "vt_" + Buffer.alloc(30, 7).toString("base64url");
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
  const inUseEs = "Este correo ya está en uso.";
  const memberName = "Persona QA de contacto";
  /**
   * Simula checkout/availability. `decide(email, n)` devuelve [status, json, delayMs?]
   * o [0] para cortar la conexión. Registra cada cuerpo recibido.
   */
  const availabilityRoute = async (page, decide) => {
    const checks = [];
    await page.route(publicBase + availabilityPath, async route => {
      const request = route.request();
      const body = request.postDataJSON();
      checks.push({ body, headers: request.headers() });
      const [status, json, delay = 0] = decide(body.email, checks.length);
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      try {
        if (status === 0) await route.abort("connectionreset");
        else await route.fulfill({ status, json });
      } catch {
        // La página abortó la solicitud vieja: es lo esperado.
      }
    });
    return checks;
  };
  const available = n => [200, { inUse: false, availabilityToken: tokenFor(n) }];
  const emailsOf = checks => checks.map(({ body }) => body.email);
  const confirmRoute = async (page, respond = body => [202, accepted(body)]) => {
    const requests = [];
    await page.route(publicBase + publicConfirmPath, route => {
      requests.push(route.request());
      const [status, json] = respond(route.request().postDataJSON(), requests.length);
      return route.fulfill({ status, json });
    });
    return requests;
  };
  const emailError = page => page.locator("#m-email-error");
  const fillCard = async page => {
    await page.locator("#m-card").fill("4242424242424242");
    await page.locator("#m-exp").fill("1234");
    await page.locator("#m-csc").fill("315");
  };
  const openPublic = async (page, route = checkoutPath) => {
    await page.goto(publicBase + route);
    await continueDemo(page).click();
    await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
  };
  const assertNoSecrets = async page => {
    const stored = await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage, history.state]));
    for (const n of [1, 2, 3, 4]) assert.ok(!stored.includes(tokenFor(n)));
    assert.ok(!stored.includes(legacyToken));
    assert.ok(!stored.includes("4242"));
  };

  await verify("checkout público conserva el formulario original: nombre completo, correo y tarjeta en un paso", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      await openPublic(page);
      const form = page.locator("form.m-checkout");
      const contact = form.getByRole("group", { name: "Tus datos" });
      await expect(contact.getByLabel("Nombre completo")).toBeEditable();
      await expect(contact.getByLabel("Correo electrónico")).toBeEditable();
      await expect(contact.locator("#m-name")).toHaveAttribute("autocomplete", "name");
      await expect(contact.locator("#m-name")).toHaveAttribute("maxlength", "120");
      await expect(form.getByText(/No se realizará ningún cobro/)).toBeVisible();
      const order = await form.evaluate(el =>
        [...el.querySelectorAll("#m-name, #m-email, #m-card, #m-ccname, #m-exp, #m-csc, button[type=submit]")]
          .map(node => node.id || "submit"));
      assert.deepEqual(order, ["m-name", "m-email", "m-card", "m-ccname", "m-exp", "m-csc", "submit"]);
      await expect(page.locator(".m-verify, #m-verify-email, .m-verified-notice")).toHaveCount(0);
      await expect(page.getByRole("button", { name: /enlace|Usar otro correo/i })).toHaveCount(0);
      await expect(confirmButton(page)).toBeDisabled();
      assert.deepEqual(mutations, []);
    }));

  await verify("correo disponible: silencioso, una comprobación con debounce y confirm-public con token y nombre", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const checks = await availabilityRoute(page, (_, n) => [...available(n), 400]);
      const confirmations = await confirmRoute(page);
      await page.goto(publicBase + checkoutPath);
      await page.locator("label.m-plan").filter({ hasText: "Mismo programa, pago mes a mes" }).click();
      await continueDemo(page).click();
      await page.locator("#m-name").fill("  " + memberName + "  ");
      await page.locator("#m-email").pressSequentially(email, { delay: 15 });
      await fillCard(page);
      await expect(confirmButton(page)).toBeDisabled();
      await expect(confirmButton(page)).toBeEnabled();
      assert.deepEqual(emailsOf(checks), [email]);
      assert.deepEqual(Object.keys(checks[0].body), ["email"]);
      assert.equal(checks[0].headers.cookie, undefined);
      assert.equal(checks[0].headers.referer, undefined);
      await expect(emailError(page)).toHaveText("");
      await expect(page.locator("#m-email")).not.toHaveAttribute("aria-invalid", /.*/);
      await confirmButton(page).click();
      await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.equal(confirmations.length, 1);
      const body = confirmations[0].postDataJSON();
      assert.deepEqual(Object.keys(body).sort(),
        ["availabilityToken", "checkoutKey", "email", "language", "memberName", "paymentId", "plan", "trial"]);
      assert.equal(body.availabilityToken, tokenFor(1));
      assert.equal(body.email, email);
      assert.equal(body.memberName, memberName);
      assert.equal(body.plan, "monthly");
      assert.equal(body.trial, false);
      assert.ok(!JSON.stringify(body).includes("4242"));
      assert.equal(confirmations[0].headers()["x-wellness-checkout-test"], undefined);
      assert.equal(confirmations[0].headers().cookie, undefined);
      assert.deepEqual(mutations, [publicBase + availabilityPath, publicBase + publicConfirmPath]);
      await assertNoSecrets(page);
    }));

  await verify("salir del campo comprueba de inmediato; correo inválido no llama y muestra error en línea", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const checks = await availabilityRoute(page, (_, n) => available(n));
      await openPublic(page);
      await page.locator("#m-email").fill("no-es-correo");
      await page.locator("#m-email").blur();
      await expect(emailError(page)).toHaveText("Escribe un correo válido.");
      await expect(page.locator("#m-email")).toHaveAttribute("aria-invalid", "true");
      assert.deepEqual(mutations, []);
      await page.locator("#m-email").fill(email);
      await expect(emailError(page)).toHaveText("");
      await page.locator("#m-email").blur();
      await expect.poll(() => checks.length, { timeout: 300 }).toBe(1);
      await expect(confirmButton(page)).toBeEnabled();
      await page.waitForTimeout(900);
      assert.deepEqual(emailsOf(checks), [email]);
    }));

  await verify("correo existente o pendiente: el mismo mensaje en línea, sin confirmación ni envío con Enter", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const checks = await availabilityRoute(page, (value, n) => value === email ? available(n) : [200, { inUse: true }]);
      const confirmations = await confirmRoute(page);
      await openPublic(page);
      await page.locator("#m-name").fill(memberName);
      await fillCard(page);
      for (const used of ["activa@example.invalid", "pendiente@example.invalid"]) {
        await page.locator("#m-email").fill(used);
        await expect(emailError(page)).toHaveText(inUseEs);
        await expect(emailError(page)).toHaveAttribute("role", "alert");
        await expect(page.locator("#m-email")).toHaveAttribute("aria-invalid", "true");
        await expect(confirmButton(page)).toBeDisabled();
        await page.locator("#m-email").press("Enter");
      }
      await expect(page.getByText(/membresía activa|activación|pendiente de/i)).toHaveCount(0);
      await page.waitForTimeout(300);
      assert.equal(confirmations.length, 0);
      assert.deepEqual(mutations, [publicBase + availabilityPath, publicBase + availabilityPath]);
      await page.locator("#m-email").fill(email);
      await expect(emailError(page)).toHaveText("");
      await expect(confirmButton(page)).toBeEnabled();
      assert.equal(checks.length, 3);
    }));

  await verify("ediciones rápidas: una respuesta vieja no pisa el correo actual", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const usedEmail = "usado@example.invalid";
      const checks = await availabilityRoute(page, (value, n) =>
        value === usedEmail ? [200, { inUse: true }, 1200] : available(n));
      const confirmations = await confirmRoute(page);
      await openPublic(page);
      await page.locator("#m-email").fill(usedEmail);
      await page.locator("#m-email").blur();
      await expect.poll(() => checks.length).toBe(1);
      await page.locator("#m-email").fill(email);
      await page.locator("#m-email").blur();
      await expect(confirmButton(page)).toBeEnabled();
      await page.waitForTimeout(1500);
      await expect(emailError(page)).toHaveText("");
      await expect(confirmButton(page)).toBeEnabled();
      await page.locator("#m-email").fill(usedEmail);
      await expect(confirmButton(page)).toBeDisabled();
      await expect(emailError(page)).toHaveText(inUseEs);
      await page.locator("#m-email").fill(email);
      await expect(confirmButton(page)).toBeEnabled();
      await page.locator("#m-name").fill(memberName);
      await fillCard(page);
      await confirmButton(page).click();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.equal(confirmations.length, 1);
      assert.equal(confirmations[0].postDataJSON().email, email);
      assert.equal(confirmations[0].postDataJSON().availabilityToken, tokenFor(checks.length));
      assert.equal(mutations.filter(url => url.endsWith(publicConfirmPath)).length, 1);
    }));

  await verify("carrera: 409 al confirmar muestra el mismo mensaje, sin recibo, y conserva nombre, plan y tarjeta", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      const checks = await availabilityRoute(page, (_, n) => available(n));
      const confirmations = await confirmRoute(page, () => [409, { code: "checkout_email_in_use" }]);
      await page.goto(publicBase + checkoutPath);
      await page.locator("label.m-plan").filter({ hasText: "Mismo programa, pago mes a mes" }).click();
      await continueDemo(page).click();
      await page.locator("#m-name").fill(memberName);
      await page.locator("#m-email").fill(email);
      await fillCard(page);
      await confirmButton(page).click();
      await expect(emailError(page)).toHaveText(inUseEs);
      await expect(page.locator("#m-email")).toBeFocused();
      await expect(page.getByText("AW-100245", { exact: true })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await expect(confirmButton(page)).toBeDisabled();
      await expect(page.locator("#m-card")).toHaveValue("4242 4242 4242 4242");
      await expect(page.locator("#m-name")).toHaveValue(memberName);
      await expect(page.locator(".m-summary")).toContainText("Plan mensual");
      await expect(page.getByText("No pudimos confirmar el pago simulado")).toHaveCount(0);
      assert.equal(confirmations.length, 1);
      assert.equal(checks.length, 1);
    }));

  await verify("comprobación vencida (400): vuelve a comprobar en silencio y espera otro clic", () =>
    testPage(browser, publicBase, devices["Pixel 7"], async page => {
      const checks = await availabilityRoute(page, (_, n) => available(n));
      const confirmations = await confirmRoute(page, (body, n) =>
        n === 1 ? [400, { code: "invalid_checkout_availability" }] : [202, accepted(body)]);
      await openPublic(page);
      await page.locator("#m-name").fill(memberName);
      await page.locator("#m-email").fill(email);
      await fillCard(page);
      await expect(confirmButton(page)).toBeEnabled();
      await confirmButton(page).click();
      await expect.poll(() => checks.length).toBe(2);
      await expect(confirmButton(page)).toBeEnabled();
      await page.waitForTimeout(500);
      assert.equal(confirmations.length, 1, "No debe confirmar solo.");
      await expect(emailError(page)).toHaveText("");
      await expect(page.getByText("No pudimos confirmar el pago simulado")).toHaveCount(0);
      await confirmButton(page).click();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      const [first, second] = confirmations.map(request => request.postDataJSON());
      assert.equal(first.availabilityToken, tokenFor(1));
      assert.equal(second.availabilityToken, tokenFor(2));
      assert.equal(second.paymentId, first.paymentId);
      assert.equal(second.checkoutKey, first.checkoutKey);
      assert.equal(second.memberName, memberName);
    }));

  await verify("nombre completo y Luhn: validación original y reintento del mismo intento", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      const checks = await availabilityRoute(page, (_, n) => available(n));
      const confirmations = await confirmRoute(page, (body, n) => n === 1 ? [500, {}] : [202, accepted(body)]);
      await openPublic(page);
      await page.locator("#m-email").fill(email);
      await page.locator("#m-card").fill("4242424242424243");
      await page.locator("#m-exp").fill("1234");
      await page.locator("#m-csc").fill("315");
      await expect(confirmButton(page)).toBeEnabled();
      await confirmButton(page).click();
      await expect(page.locator("#m-name-error")).toHaveText("Completa los campos marcados.");
      await expect(page.locator("#m-name")).toBeFocused();
      await expect(page.locator("#m-card-error")).toContainText("no es válido");
      assert.equal(confirmations.length, 0);
      await page.locator("#m-name").fill("Ana");
      await page.locator("#m-card").fill("4242424242424242");
      await confirmButton(page).click();
      await expect(page.getByText("No pudimos confirmar el pago simulado. Intenta de nuevo.")).toBeVisible();
      await confirmButton(page).click();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      const [first, second] = confirmations.map(request => request.postDataJSON());
      assert.equal(first.memberName, "Ana");
      assert.equal(second.paymentId, first.paymentId);
      assert.equal(second.checkoutKey, first.checkoutKey);
      assert.equal(checks.length, 1);
    }));

  await verify("límite o red al comprobar: aviso y reintento automático, sin confirmar", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      const checks = await availabilityRoute(page, (_, n) => n === 1 ? [429, {}] : n === 2 ? [0] : available(n));
      const confirmations = await confirmRoute(page);
      await openPublic(page);
      await page.locator("#m-email").fill(email);
      await page.locator("#m-email").blur();
      await expect(emailError(page)).toHaveText(/No pudimos comprobar el correo/);
      await expect(confirmButton(page)).toBeDisabled();
      await expect(confirmButton(page)).toBeEnabled({ timeout: 10_000 });
      await expect(emailError(page)).toHaveText("");
      assert.equal(checks.length, 3);
      assert.equal(confirmations.length, 0);
    }));

  await verify("destinatario no habilitado al comprobar: mensaje en línea, sin reintentos ni confirmación", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      const checks = await availabilityRoute(page, () => [403, { code: "demo_recipient_not_enabled" }]);
      await openPublic(page);
      await page.locator("#m-email").fill(email);
      await expect(emailError(page)).toHaveText("Este correo no está habilitado para esta prueba.");
      await expect(confirmButton(page)).toBeDisabled();
      await page.waitForTimeout(4500);
      assert.equal(checks.length, 1);
    }));

  await verify("enlaces antiguos #checkoutToken se quitan de la URL y se ignoran", () =>
    testPage(browser, publicBase, devices["Pixel 7"], async (page, mutations) => {
      await page.goto(publicBase + "/membership#checkoutToken=" + legacyToken);
      await expect(page).toHaveURL(publicBase + "/membership");
      await continueDemo(page).click();
      await expect(page.locator("#m-email")).toHaveValue("");
      await expect(page.locator("#m-email")).toBeEditable();
      await expect(confirmButton(page)).toBeDisabled();
      assert.deepEqual(mutations, []);
      await assertNoSecrets(page);
    }));

  await verify("en inglés el mensaje en uso es el mismo para cualquier caso", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      await availabilityRoute(page, () => [200, { inUse: true }]);
      await page.goto(publicBase + "/membership");
      await page.getByRole("button", { name: /^ES,/ }).click();
      await page.locator(".m-summary").getByRole("button", { name: "Continue to the demo" }).click();
      await page.getByLabel("Email address", { exact: true }).fill(email);
      await expect(emailError(page)).toHaveText("This email is already in use.");
      await expect(page.getByRole("button", { name: "Confirm simulated payment" })).toBeDisabled();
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
      const associationPath = "/.well-known/apple-app-site-association";
      const iosAssociation = await page.request.get(base + associationPath);
      assert.ok(iosAssociation.ok());
      assert.deepEqual(await iosAssociation.json(),
        JSON.parse(readFileSync(path.join(root, "public" + associationPath), "utf8")));
      const androidAssociation = await page.request.get(base + "/.well-known/assetlinks.json");
      assert.doesNotMatch(androidAssociation.headers()["content-type"] ?? "", /application\/json/);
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
