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
  await verify("membresía pública solicita correo sin código y explica que no hay cobro", () =>
    testPage(browser, publicBase, devices["Desktop Chrome"], async (page, mutations) => {
      const requests = [];
      await page.route(publicBase + publicConfirmPath, route => {
        requests.push(route.request());
        return route.fulfill({ status: 202, json: accepted(route.request().postDataJSON()) });
      });
      await checkout(page, publicBase, "", "4242424242424243");
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await expect(page.getByText(/No se realizará ningún cobro/)).toBeVisible();
      await confirmButton(page).click();
      await expect(page.locator("#m-card-error")).toContainText("no es válido");
      assert.deepEqual(mutations, []);
      await page.locator("#m-card").fill("4242424242424242");
      await confirmButton(page).click();
      await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
      await expect(page.getByText("AW-100245", { exact: true })).toBeVisible();
      assert.deepEqual(mutations, [publicBase + publicConfirmPath]);
      assert.equal(requests[0].headers()["x-wellness-checkout-test"], undefined);
      assert.deepEqual(Object.keys(requests[0].postDataJSON()).sort(),
        ["checkoutKey", "email", "language", "memberName", "paymentId", "plan", "trial"]);
      assert.equal(requests[0].postDataJSON().email, email);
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
