// KAN-195 en dev: checkout público con el formulario original (nombre completo,
// correo y tarjeta).
// El correo se comprueba en línea (debounce y al salir del campo) y solo un
// correo disponible habilita la confirmación. Cubre respuestas viejas, carreras,
// vencimiento y que sin el flag la simulación local y staging siguen igual.
// También el código privado de activación de un solo uso que confirm-public
// puede añadir al recibo, con su enlace a la app solo si es del mismo origen.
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
const availabilityPath = demoPath + "/checkout/availability";
const verificationToken = "vt_" + Buffer.alloc(30, 7).toString("base64url");
const tokenFor = n => "at_" + Buffer.alloc(30, n).toString("base64url");
const fixtureProof = Buffer.alloc(32, 91).toString("base64url");
const email = "qa@example.invalid";
const memberName = "Ana Pérez";
const usedEmail = "usado@example.invalid";
const inUseEs = "Este correo ya está en uso.";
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
    await run(page, mutations, external, context);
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

/**
 * Simula checkout/availability. `decide(email, n)` devuelve [status, json, delayMs?]
 * o [0] para cortar la conexión. Registra cada cuerpo recibido.
 */
const availabilityRoute = async (page, base, decide) => {
  const bodies = [];
  await page.route(base + availabilityPath, async route => {
    const request = route.request();
    const body = request.postDataJSON();
    bodies.push({ body, headers: request.headers() });
    const [status, json, delay = 0] = decide(body.email, bodies.length);
    if (delay) await new Promise(resolve => setTimeout(resolve, delay));
    try {
      if (status === 0) await route.abort("connectionreset");
      else await route.fulfill({ status, json });
    } catch {
      // La página abortó la solicitud vieja: es lo esperado.
    }
  });
  return bodies;
};
const available = n => [200, { inUse: false, availabilityToken: tokenFor(n) }];
const inUse = () => [200, { inUse: true }];
const emailsOf = bodies => bodies.map(({ body }) => body.email);

const confirmRoute = async (page, base, respond = body => [202, accepted(body)]) => {
  const requests = [];
  await page.route(base + publicConfirmPath, route => {
    requests.push(route.request());
    const [status, json] = respond(route.request().postDataJSON(), requests.length);
    return route.fulfill({ status, json });
  });
  return requests;
};

const emailError = page => page.locator("#m-email-error");
const nameError = page => page.locator("#m-name-error");
const fillName = (page, value = memberName) => page.locator("#m-name").fill(value);
const openCheckout = async (page, base, path = checkoutPath) => {
  await page.goto(base + path);
  await continueDemo(page).click();
  await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
};

const assertNoSecrets = async page => {
  const stored = await page.evaluate(() => JSON.stringify([location.href, localStorage, sessionStorage, history.state]));
  assert.ok(!stored.includes(verificationToken));
  for (const n of [1, 2, 3, 4]) assert.ok(!stored.includes(tokenFor(n)));
  assert.ok(!stored.includes(fixtureProof));
  assert.ok(!stored.includes("4242"));
};

// Código privado y enlace de bienvenida que confirm-public puede añadir al recibo.
const activationCode = "K7MP-4X9T";
const handoffToken = "fixture-handoff-" + "q".repeat(24);
const withActivation = (origin, overrides = {}) => body => [202, {
  ...accepted(body),
  activationCode,
  activationCodeExpiresAt: "2036-12-04T15:30:00Z",
  activationUrl: origin + "/activar-membresia#paymentId=" + body.paymentId + "&token=" + handoffToken + "&lang=es",
  ...(typeof overrides === "function" ? overrides(body) : overrides),
}];
const activationPanel = page => page.getByRole("region", { name: /código de activación|activation code/i });
const payPublic = async (page, base) => {
  await openCheckout(page, base);
  await fillName(page);
  await page.locator("#m-email").fill(email);
  await fillMockCard(page);
  await confirmButton(page).click();
};
const assertNoHandoff = async page => {
  const stored = await page.evaluate(() =>
    JSON.stringify([location.href, localStorage, sessionStorage, history.state, document.cookie]));
  assert.ok(!stored.includes(handoffToken), "El token del enlace no se guarda ni queda en la URL");
  assert.ok(!stored.includes(activationCode), "El código no se guarda");
};

const browser = await chromium.launch();
try {
  const publicBase = await site("production", { VITE_PUBLIC_DEMO_WELCOME: "true" });
  // Staging con la demo conectada Y el flag público: manda el checkout público.
  const stagingPublic = await site("staging", {
    VITE_PUBLIC_DEMO_WELCOME: "true",
    VITE_PAID_ACTIVATION_DEMO: "true",
    VITE_GATEWAY_BASE_URL: gateway,
  });
  // Build público con la página de bienvenida nativa para seguir el enlace a la app.
  const publicNative = await site("production", {
    VITE_PUBLIC_DEMO_WELCOME: "true",
    VITE_PAID_WELCOME_NATIVE: "true",
  });
  const privateBase = await site("production");
  const stagingPrivate = await site("staging", {
    VITE_PAID_ACTIVATION_DEMO: "true",
    VITE_GATEWAY_BASE_URL: gateway,
  });

  await verify("formulario original: nombre, correo y tarjeta en el mismo paso, sin panel de código ni enlace", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      await openCheckout(page, publicBase);
      const form = page.locator("form.m-checkout");
      const contact = form.getByRole("group", { name: "Tus datos" });
      await expect(contact.getByLabel("Nombre completo")).toBeEditable();
      await expect(contact.getByLabel("Correo electrónico")).toBeEditable();
      await expect(contact.locator("#m-name")).toHaveAttribute("autocomplete", "name");
      await expect(contact.locator("#m-name")).toHaveAttribute("maxlength", "120");
      await expect(form.getByLabel("Nombre que aparece en la tarjeta")).toHaveAttribute("id", "m-ccname");
      await expect(form.locator("#m-card")).toBeVisible();
      await expect(form.locator("#m-exp")).toBeVisible();
      await expect(form.locator("#m-csc")).toBeVisible();
      await expect(form.locator('input[type="tel"], [autocomplete="tel"], [autocomplete^="address"], [autocomplete="street-address"]')).toHaveCount(0);
      const order = await form.evaluate(el =>
        [...el.querySelectorAll("#m-name, #m-email, #m-card, #m-ccname, #m-exp, #m-csc, button[type=submit]")]
          .map(node => node.id || "submit"));
      assert.deepEqual(order, ["m-name", "m-email", "m-card", "m-ccname", "m-exp", "m-csc", "submit"]);
      await expect(page.locator(".m-verify, #m-verify-email, #m-code")).toHaveCount(0);
      await expect(page.getByRole("button", { name: /enlace|código|Usar otro correo/i })).toHaveCount(0);
      await expect(confirmButton(page)).toBeDisabled();
      assert.deepEqual(mutations, []);
    }));

  await verify("correo disponible: silencioso, una sola comprobación con debounce y un solo POST de confirmación", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const checks = await availabilityRoute(page, publicBase, (_, n) => [...available(n), 400]);
      const confirmations = await confirmRoute(page, publicBase);
      await page.goto(publicBase + checkoutPath);
      await page.locator('label.m-plan:has(input[value="monthly"])').click();
      await continueDemo(page).click();
      // El nombre se envía recortado.
      await fillName(page, "  " + memberName + "  ");
      // Escritura rápida carácter a carácter: el debounce deja una sola llamada.
      await page.locator("#m-email").pressSequentially(email, { delay: 15 });
      await fillMockCard(page);
      await expect(confirmButton(page)).toBeDisabled();
      await expect(confirmButton(page)).toBeEnabled();
      assert.deepEqual(emailsOf(checks), [email]);
      // La comprobación de disponibilidad solo recibe el correo.
      assert.deepEqual(Object.keys(checks[0].body), ["email"]);
      assert.equal(checks[0].headers.cookie, undefined);
      assert.equal(checks[0].headers.referer, undefined);
      await expect(emailError(page)).toHaveText("");
      await expect(page.locator("#m-email")).not.toHaveAttribute("aria-invalid", /.*/);
      await expect(page.locator(".m-checkout [role=status]")).toHaveCount(0);
      await confirmButton(page).click();
      await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.equal(confirmations.length, 1);
      const sent = confirmations[0].postDataJSON();
      assert.deepEqual(Object.keys(sent).sort(),
        ["availabilityToken", "checkoutKey", "email", "language", "memberName", "paymentId", "plan", "trial"]);
      assert.equal(sent.availabilityToken, tokenFor(1));
      assert.equal(sent.email, email);
      assert.equal(sent.memberName, memberName);
      assert.equal(sent.plan, "monthly");
      assert.equal(sent.trial, false);
      assert.ok(!JSON.stringify(sent).includes("4242"));
      assert.equal(confirmations[0].headers().cookie, undefined);
      assert.deepEqual(mutations, [publicBase + availabilityPath, publicBase + publicConfirmPath]);
      await assertNoSecrets(page);
    }));

  await verify("salir del campo comprueba de inmediato; correo inválido no llama y muestra error en línea", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const checks = await availabilityRoute(page, publicBase, (_, n) => available(n));
      await openCheckout(page, publicBase);
      await page.locator("#m-email").fill("no-es-correo");
      await page.locator("#m-email").blur();
      await expect(emailError(page)).toHaveText("Escribe un correo válido.");
      await expect(page.locator("#m-email")).toHaveAttribute("aria-invalid", "true");
      assert.deepEqual(mutations, []);
      await page.locator("#m-email").fill(email);
      await expect(emailError(page)).toHaveText("");
      await page.locator("#m-email").blur();
      // El blur dispara antes del debounce y el debounce pendiente se cancela.
      await expect.poll(() => checks.length, { timeout: 300 }).toBe(1);
      await expect(confirmButton(page)).toBeEnabled();
      await page.waitForTimeout(900);
      assert.deepEqual(emailsOf(checks), [email]);
    }));

  await verify("correo en uso: mensaje único en línea, sin confirmación ni envío con Enter", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const checks = await availabilityRoute(page, publicBase, () => inUse());
      const confirmations = await confirmRoute(page, publicBase);
      await openCheckout(page, publicBase);
      await fillMockCard(page);
      await page.locator("#m-email").fill(usedEmail);
      await expect(emailError(page)).toHaveText(inUseEs);
      await expect(emailError(page)).toHaveAttribute("role", "alert");
      await expect(page.locator("#m-email")).toHaveAttribute("aria-invalid", "true");
      await expect(page.locator("#m-email")).toHaveAttribute("aria-describedby", /m-email-error/);
      await expect(page.getByText(/membresía activa|activación|pendiente/i)).toHaveCount(0);
      await expect(confirmButton(page)).toBeDisabled();
      await page.locator("#m-email").press("Enter");
      await page.locator("#m-email").blur();
      await page.waitForTimeout(300);
      assert.equal(confirmations.length, 0);
      assert.deepEqual(emailsOf(checks), [usedEmail]);
      assert.deepEqual(mutations, [publicBase + availabilityPath]);
      // Cambiar el correo borra el mensaje y vuelve a comprobar.
      await page.locator("#m-email").fill(email);
      await expect(emailError(page)).toHaveText("");
    }));

  await verify("ediciones rápidas: una respuesta vieja no pisa el correo actual", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      // El correo usado responde tarde; el nuevo, enseguida.
      const checks = await availabilityRoute(page, publicBase, (value, n) =>
        value === usedEmail ? [...inUse(), 1200] : available(n));
      const confirmations = await confirmRoute(page, publicBase);
      await openCheckout(page, publicBase);
      await page.locator("#m-email").fill(usedEmail);
      await page.locator("#m-email").blur();
      await expect.poll(() => checks.length).toBe(1);
      await page.locator("#m-email").fill(email);
      await page.locator("#m-email").blur();
      await expect(confirmButton(page)).toBeEnabled();
      await page.waitForTimeout(1500);
      await expect(emailError(page)).toHaveText("");
      await expect(confirmButton(page)).toBeEnabled();
      // Y al revés: volver al correo usado no reutiliza el token del anterior.
      await page.locator("#m-email").fill(usedEmail);
      await expect(confirmButton(page)).toBeDisabled();
      await expect(emailError(page)).toHaveText(inUseEs);
      await page.locator("#m-email").fill(email);
      await expect(confirmButton(page)).toBeEnabled();
      await fillName(page);
      await fillMockCard(page);
      await confirmButton(page).click();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.equal(confirmations.length, 1);
      assert.equal(confirmations[0].postDataJSON().email, email);
      assert.equal(confirmations[0].postDataJSON().availabilityToken, tokenFor(checks.length));
      assert.equal(mutations.filter(url => url.endsWith(publicConfirmPath)).length, 1);
    }));

  await verify("carrera: 409 al confirmar muestra el mismo mensaje, sin recibo, y conserva nombre, plan y tarjeta", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      const checks = await availabilityRoute(page, publicBase, (_, n) => available(n));
      const confirmations = await confirmRoute(page, publicBase,
        () => [409, { code: "checkout_email_in_use" }]);
      await page.goto(publicBase + checkoutPath);
      await page.locator('label.m-plan:has(input[value="monthly"])').click();
      await continueDemo(page).click();
      await fillName(page);
      await page.locator("#m-email").fill(email);
      await fillMockCard(page);
      await confirmButton(page).click();
      await expect(emailError(page)).toHaveText(inUseEs);
      await expect(page.locator("#m-email")).toBeFocused();
      await expect(page.getByText("AW-100245", { exact: true })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await expect(confirmButton(page)).toBeDisabled();
      await expect(page.locator("#m-card")).toHaveValue("4242 4242 4242 4242");
      await expect(page.locator("#m-name")).toHaveValue(memberName);
      await expect(page.locator("#m-name")).toBeEditable();
      await expect(nameError(page)).toHaveText("");
      await expect(page.locator(".m-summary")).toContainText("Plan mensual");
      await expect(page.getByText("No pudimos confirmar el pago simulado")).toHaveCount(0);
      assert.equal(confirmations.length, 1);
      assert.equal(checks.length, 1);
    }));

  await verify("comprobación vencida (400): vuelve a comprobar en silencio y espera otro clic", () =>
    testPage(browser, publicBase, devices["Pixel 7"], async page => {
      const checks = await availabilityRoute(page, publicBase, (_, n) => available(n));
      const confirmations = await confirmRoute(page, publicBase, (body, n) =>
        n === 1 ? [400, { code: "invalid_checkout_availability" }] : [202, accepted(body)]);
      await openCheckout(page, publicBase);
      await fillName(page);
      await page.locator("#m-email").fill(email);
      await fillMockCard(page);
      await expect(confirmButton(page)).toBeEnabled();
      await confirmButton(page).click();
      await expect.poll(() => checks.length).toBe(2);
      await expect(confirmButton(page)).toBeEnabled();
      await page.waitForTimeout(500);
      assert.equal(confirmations.length, 1, "No debe confirmar solo.");
      await expect(emailError(page)).toHaveText("");
      await expect(page.getByText("No pudimos confirmar el pago simulado")).toHaveCount(0);
      await expect(page.locator("#m-card")).toHaveValue("4242 4242 4242 4242");
      await confirmButton(page).click();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.equal(confirmations.length, 2);
      const [first, second] = confirmations.map(request => request.postDataJSON());
      assert.equal(first.availabilityToken, tokenFor(1));
      assert.equal(second.availabilityToken, tokenFor(2));
      // El mismo intento se repite con el token nuevo.
      assert.equal(second.paymentId, first.paymentId);
      assert.equal(second.checkoutKey, first.checkoutKey);
      assert.equal(second.memberName, memberName);
    }));

  await verify("nombre completo: validación original, foco y reintento ligado a nombre y correo", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      const checks = await availabilityRoute(page, publicBase, (_, n) => available(n));
      const confirmations = await confirmRoute(page, publicBase, (body, n) =>
        n === 1 ? [500, {}] : [202, accepted(body)]);
      await openCheckout(page, publicBase);
      await page.locator("#m-email").fill(email);
      await fillMockCard(page);
      await expect(confirmButton(page)).toBeEnabled();
      // Sin nombre (o con un solo carácter) no se confirma: mensaje original y foco.
      for (const value of ["", " A "]) {
        await fillName(page, value);
        await confirmButton(page).click();
        await expect(nameError(page)).toHaveText("Completa los campos marcados.");
        await expect(page.locator("#m-name")).toHaveAttribute("aria-invalid", "true");
        await expect(page.locator("#m-name")).toBeFocused();
      }
      assert.equal(confirmations.length, 0);
      // Escribir borra el error.
      await fillName(page, "Ana");
      await expect(nameError(page)).toHaveText("");
      await expect(page.locator("#m-name")).not.toHaveAttribute("aria-invalid", /.*/);
      // Un error del servidor permite reintentar el mismo intento.
      await confirmButton(page).click();
      await expect(page.getByText("No pudimos confirmar el pago simulado. Intenta de nuevo.")).toBeVisible();
      await confirmButton(page).click();
      await expect.poll(() => confirmations.length).toBe(2);
      const [first, second] = confirmations.map(request => request.postDataJSON());
      assert.equal(first.memberName, "Ana");
      assert.equal(second.paymentId, first.paymentId);
      assert.equal(second.checkoutKey, first.checkoutKey);
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.equal(checks.length, 1);
    }));

  await verify("cambiar el nombre tras un error crea un intento nuevo", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      await availabilityRoute(page, publicBase, (_, n) => available(n));
      const confirmations = await confirmRoute(page, publicBase, (body, n) =>
        n === 1 ? [500, {}] : [202, accepted(body)]);
      await openCheckout(page, publicBase);
      await fillName(page);
      await page.locator("#m-email").fill(email);
      await fillMockCard(page);
      await confirmButton(page).click();
      await expect(page.getByText("No pudimos confirmar el pago simulado. Intenta de nuevo.")).toBeVisible();
      await fillName(page, "Ana María Pérez");
      await expect(page.getByText("No pudimos confirmar el pago simulado")).toHaveCount(0);
      await confirmButton(page).click();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      const [first, second] = confirmations.map(request => request.postDataJSON());
      assert.equal(second.memberName, "Ana María Pérez");
      assert.notEqual(second.paymentId, first.paymentId);
      assert.notEqual(second.checkoutKey, first.checkoutKey);
      // El recibo limpia el formulario.
      await expect(page.locator("#m-name")).toHaveCount(0);
    }));

  await verify("límite (429) y corte de red: aviso en línea y reintento automático", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      const checks = await availabilityRoute(page, publicBase, (_, n) =>
        n === 1 ? [429, { code: "rate_limited" }] : n === 2 ? [0] : available(n));
      await openCheckout(page, publicBase);
      await page.locator("#m-email").fill(email);
      await expect(emailError(page)).toContainText("No pudimos comprobar el correo");
      await expect(confirmButton(page)).toBeDisabled();
      await expect(confirmButton(page)).toBeEnabled({ timeout: 12000 });
      await expect(emailError(page)).toHaveText("");
      assert.equal(checks.length, 3);
    }));

  await verify("en inglés el mensaje de correo en uso es el mismo para cualquier caso", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      await availabilityRoute(page, publicBase, () => inUse());
      await page.goto(publicBase + "/membership");
      await page.getByRole("button", { name: "Cambiar a inglés" }).click();
      await page.locator(".m-summary").getByRole("button", { name: "Continue to the demo" }).click();
      const contact = page.getByRole("group", { name: "Your details" });
      await expect(contact.getByLabel("Full name")).toBeEditable();
      await expect(contact.getByLabel("Email address")).toBeEditable();
      await fillName(page, "J");
      await page.locator("#m-email").fill(usedEmail);
      await expect(emailError(page)).toHaveText("This email is already in use.");
      await expect(nameError(page)).toHaveText("");
    }));

  await verify("móvil: mismo formulario, sin desbordes, mensaje bajo el correo", () =>
    testPage(browser, publicBase, devices["Pixel 7"], async page => {
      await availabilityRoute(page, publicBase, () => inUse());
      await openCheckout(page, publicBase);
      await page.locator("#m-email").fill(usedEmail);
      await expect(emailError(page)).toHaveText(inUseEs);
      const box = id => page.locator(id).boundingBox();
      const [name, input, error, card] = [await box("#m-name"), await box("#m-email"), await box("#m-email-error"), await box("#m-card")];
      assert.ok(name.y < input.y, "El nombre va antes del correo.");
      assert.ok(input.y < error.y && error.y < card.y, "El mensaje va entre el correo y la tarjeta.");
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      await page.screenshot({ path: path.join(tmpdir(), "public-checkout-availability-mobile.png"), fullPage: true });
    }));

  await verify("enlaces antiguos y clave privada se quitan de la URL sin llamadas ni paneles", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      for (const suffix of ["#checkoutToken=" + verificationToken, "#checkout-test=" + fixtureProof]) {
        await page.goto(publicBase + checkoutPath + suffix);
        await expect(page).toHaveURL(publicBase + checkoutPath);
        await expect(continueDemo(page)).toBeVisible();
      }
      await continueDemo(page).click();
      await expect(page.locator("#m-email")).toBeEditable();
      await expect(page.locator("#m-email")).toHaveValue("");
      await expect(page.locator("#m-name")).toHaveValue("");
      assert.deepEqual(mutations, []);
      await assertNoSecrets(page);
    }));

  await verify("staging con flag público: formulario público, sin prueba, y llama al mismo origen", () =>
    testPage(browser, stagingPublic, devices["Desktop Chrome"], async (page, mutations) => {
      await availabilityRoute(page, stagingPublic, (_, n) => available(n));
      const confirmations = await confirmRoute(page, stagingPublic);
      await openCheckout(page, stagingPublic);
      await expect(page.locator("#m-paid-demo-email")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Iniciar prueba de demostración" })).toHaveCount(0);
      await fillName(page);
      await page.locator("#m-email").fill(email);
      await fillMockCard(page);
      await confirmButton(page).click();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.equal(confirmations.length, 1);
      assert.equal(confirmations[0].postDataJSON().memberName, memberName);
      assert.deepEqual(mutations, [stagingPublic + availabilityPath, stagingPublic + publicConfirmPath]);
      assert.ok(!mutations.some(url => url.endsWith(confirmPath)));
    }));

  await verify("código privado: separado de la referencia, copiar y continuar en la app sin referrer ni almacenamiento", () =>
    testPage(browser, publicNative, devices["Pixel 7"], async (page, mutations, external, context) => {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: publicNative });
      const logs = [];
      page.on("console", message => logs.push(message.text()));
      page.on("pageerror", error => logs.push(String(error)));
      await availabilityRoute(page, publicNative, (_, n) => available(n));
      const confirmations = await confirmRoute(page, publicNative, withActivation(publicNative));
      await payPublic(page, publicNative);
      await expect(page.getByRole("heading", { name: "Tu membresía está activa" })).toBeVisible();
      await expect(page.getByText("Tu membresía está activa. Continúa en la app o usa este código con tu correo.",
        { exact: false })).toBeVisible();
      const reference = page.locator(".m-ref");
      await expect(reference).toContainText("AW-100245");
      await expect(reference).not.toContainText(activationCode);
      const panel = activationPanel(page);
      await expect(panel.getByRole("heading", { name: "Tu código de activación" })).toBeVisible();
      await expect(panel.getByText(activationCode, { exact: true })).toBeVisible();
      await expect(panel).not.toContainText("AW-100245");
      await expect(panel).toContainText("Es privado: no lo compartas.");
      await expect(panel).toContainText("escribe el correo de tu compra junto con este código");
      await expect(panel).toContainText(/Vence: .*2036/);
      await panel.getByRole("button", { name: "Copiar código" }).click();
      await expect(panel.getByRole("status")).toHaveText("Código copiado.");
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), activationCode);
      await page.evaluate(() => navigator.clipboard.writeText(""));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
      const link = panel.getByRole("link", { name: "Continuar en la app" });
      const paymentId = confirmations[0].postDataJSON().paymentId;
      const expected = publicNative + "/activar-membresia#paymentId=" + paymentId + "&token=" + handoffToken + "&lang=es";
      await expect(link).toHaveAttribute("href", expected);
      await expect(link).toHaveAttribute("rel", "noreferrer");
      await expect(link).toHaveAttribute("referrerpolicy", "no-referrer");
      await expect(link).not.toHaveAttribute("target", /.*/);
      await assertNoHandoff(page);
      const navigation = page.waitForRequest(request =>
        request.isNavigationRequest() && new URL(request.url()).pathname === "/activar-membresia");
      await link.click();
      const headers = await (await navigation).allHeaders();
      assert.equal(headers.referer, undefined, "El enlace no envía referrer");
      await expect(page.getByRole("heading", { name: "Abre la app en tu teléfono" })).toBeVisible();
      await expect(page).toHaveURL(publicNative + "/activar-membresia");
      await assertNoHandoff(page);
      assert.equal(confirmations.length, 1);
      assert.deepEqual(mutations, [publicNative + availabilityPath, publicNative + publicConfirmPath]);
      assert.deepEqual(external, []);
      assert.ok(!logs.join("\n").includes(handoffToken) && !logs.join("\n").includes(activationCode),
        "Ni el código ni el token aparecen en la consola");
    }));

  await verify("código privado en inglés con su explicación y enlace a la ruta aprobada", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
      await availabilityRoute(page, publicBase, (_, n) => available(n));
      await confirmRoute(page, publicBase, withActivation(publicBase, body => ({
        activationUrl: publicBase + "/activate-membership#paymentId=" + body.paymentId + "&token=" + handoffToken + "&lang=en",
      })));
      await page.goto(publicBase + "/membership");
      await page.getByRole("button", { name: "Cambiar a inglés" }).click();
      await page.locator(".m-summary").getByRole("button", { name: "Continue to the demo" }).click();
      await fillName(page);
      await page.locator("#m-email").fill(email);
      await fillMockCard(page);
      await page.getByRole("button", { name: "Confirm simulated payment" }).click();
      await expect(page.getByRole("heading", { name: "Your membership is active" })).toBeVisible();
      const panel = activationPanel(page);
      await expect(panel.getByRole("heading", { name: "Your activation code" })).toBeVisible();
      await expect(panel.getByText(activationCode, { exact: true })).toBeVisible();
      await expect(panel).toContainText("Keep it private.");
      await expect(panel).toContainText("enter the email you used to pay together with this code");
      await expect(panel).toContainText(/Expires: .*2036/);
      await expect(panel.getByRole("button", { name: "Copy code" })).toBeVisible();
      await expect(panel.getByRole("link", { name: "Continue in the app" }))
        .toHaveAttribute("href", new RegExp("^" + publicBase + "/activate-membership#paymentId="));
      await expect(page.locator(".m-ref")).toContainText("AW-100245");
    }));

  for (const [description, override] of [
    ["otro origen", body => ({ activationUrl: "https://evil.example.test/activar-membresia#paymentId=" + body.paymentId + "&token=" + handoffToken })],
    ["otro host del mismo sitio", body => ({ activationUrl: publicBase.replace("127.0.0.1", "localhost") + "/activar-membresia#paymentId=" + body.paymentId + "&token=" + handoffToken })],
    ["ruta no aprobada", body => ({ activationUrl: publicBase + "/membresia#paymentId=" + body.paymentId + "&token=" + handoffToken })],
    ["otro pago", () => ({ activationUrl: publicBase + "/activar-membresia#paymentId=11111111-1111-4111-8111-111111111111&token=" + handoffToken })],
    ["parámetros de búsqueda", body => ({ activationUrl: publicBase + "/activar-membresia?x=1#paymentId=" + body.paymentId + "&token=" + handoffToken })],
    ["esquema javascript", () => ({ activationUrl: "javascript:alert(1)" })],
    ["sin enlace", () => ({ activationUrl: undefined })],
  ]) {
    await verify("enlace no confiable (" + description + "): muestra el código pero no el botón", () =>
      testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations, external) => {
        await availabilityRoute(page, publicBase, (_, n) => available(n));
        await confirmRoute(page, publicBase, withActivation(publicBase, override));
        await payPublic(page, publicBase);
        const panel = activationPanel(page);
        await expect(panel.getByText(activationCode, { exact: true })).toBeVisible();
        await expect(panel).toContainText("escribe el correo de tu compra");
        await expect(page.getByRole("link", { name: "Continuar en la app" })).toHaveCount(0);
        await expect(page.locator("a[href*='token=']")).toHaveCount(0);
        // Sin enlace, la acción principal vuelve a ser la de siempre.
        await expect(page.getByRole("button", { name: "Volver al inicio" })).toHaveClass("button");
        assert.deepEqual(external, []);
      }));
  }

  for (const [description, override] of [
    ["sin campos nuevos", body => accepted(body)],
    ["código con formato inválido", body => ({ ...accepted(body), activationCode: "<b>x</b>",
      activationUrl: publicBase + "/activar-membresia#paymentId=" + body.paymentId + "&token=" + handoffToken })],
  ]) {
    await verify("respaldo " + description + ": recibo y referencia actuales, sin código ni botón", () =>
      testPage(browser, publicBase, devices["Desktop Chrome"], async page => {
        await availabilityRoute(page, publicBase, (_, n) => available(n));
        await confirmRoute(page, publicBase, body => [202, override(body)]);
        await payPublic(page, publicBase);
        await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
        await expect(page.getByText(/Solicitamos el correo de bienvenida. Cuando llegue/)).toBeVisible();
        await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
        await expect(activationPanel(page)).toHaveCount(0);
        await expect(page.getByRole("link", { name: "Continuar en la app" })).toHaveCount(0);
      }));
  }

  await verify("sin flag público la simulación local conserva Luhn, no llama al backend e ignora los fragmentos", () =>
    testPage(browser, privateBase, devices["Desktop Chrome"], async (page, mutations) => {
      for (const suffix of ["#checkoutToken=" + verificationToken, "#checkout-test=" + fixtureProof]) {
        await page.goto(privateBase + checkoutPath + suffix);
        await expect(continueDemo(page)).toBeVisible();
      }
      await continueDemo(page).click();
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await expect(page.locator('input[type="email"]')).toHaveCount(0);
      await expect(page.locator("#m-name")).toHaveCount(0);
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
      await expect(page.locator("#m-email")).toHaveCount(0);
      await expect(page.locator("#m-name")).toHaveCount(0);
      await page.locator("#m-paid-demo-email").fill(email);
      await page.waitForTimeout(900);
      assert.deepEqual(mutations, []);
    }));
} finally {
  await browser.close();
  await Promise.all(servers.map(server => server.close()));
  rmSync(scratch, { recursive: true, force: true });
}

console.log(`${cases - failures}/${cases} casos KAN-195 pasaron.`);
if (failures) process.exitCode = 1;
