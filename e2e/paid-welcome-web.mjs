import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { preview } from "vite";
import { fillMockCard, mockCardholder, mockCardNumber } from "./mock-card.mjs";

const root = path.resolve(import.meta.dirname, "..");
const app = process.env.COP_PLAYWRIGHT_APP_DIR ??
  ["../../paid-welcome-app", "../../mobile", "../../antares-paciente", "../../../wellness-implementation/mobile"]
    .map(dir => path.resolve(import.meta.dirname, dir))
    .find(dir => existsSync(path.join(dir, "node_modules/playwright")));
assert.ok(app, "Indica el directorio de la app con Playwright en COP_PLAYWRIGHT_APP_DIR.");
const { chromium, devices, expect: browserExpect } = createRequire(path.join(app, "package.json"))("playwright/test");
const expect = browserExpect.configure({ timeout: 4000 });

const scratch = mkdtempSync(path.join(tmpdir(), "copp-paid-welcome-web-"));
const iosStore = "https://apps.apple.com/co/app/agentic-wellness/id123456789";
const androidStore = "https://play.google.com/store/apps/details?id=com.coppadresd.app";
const fingerprint = Array(32).fill("AB").join(":"); // No corresponde a ningún firmante de despliegue.
const gateway = "https://paid-gateway.example.invalid";
const paymentPath = "/api/auth/paid-activation/demo";
const fragment = "#paymentId=22d4f47c-3585-4d35-b63b-5b653e6e0116&token=test-must-not-leak";
const invalidMockCard = "4242 4242 4242 4241";
const invalidCardMessage = "El número de tarjeta no es válido. Revísalo e inténtalo de nuevo.";
const browser = await chromium.launch();
const servers = [];
let cases = 0;
let failures = 0;

async function site(mode, env = {}) {
  const outDir = path.join(scratch, String(servers.length));
  execFileSync(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "build",
    "--mode", mode, "--outDir", outDir, "--logLevel", "error"], {
    cwd: root,
    env: {
      ...process.env,
      VITE_PAID_ACTIVATION_DEMO: "true",
      VITE_PAID_WELCOME_NATIVE: "true",
      VITE_GATEWAY_BASE_URL: gateway,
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
  return `http://127.0.0.1:${server.httpServer.address().port}`;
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
async function testPage(base, device, run) {
  const context = await browser.newContext({ locale: "es-CO", reducedMotion: "reduce", ...device });
  const external = [];
  const mutations = [];
  try {
    const page = await context.newPage();
    page.on("request", request => {
      if (!["GET", "HEAD", "OPTIONS"].includes(request.method())) mutations.push(request.url());
    });
    await context.route(url => url.origin !== base, async route => {
      external.push({ url: route.request().url(), referrer: route.request().headers().referer });
      await route.fulfill({ contentType: "text/html", body: "<h1>Store intercepted in browser test</h1>" });
    });
    await run(page, external, mutations);
  } finally {
    await context.close();
  }
}

async function assertNoStoredCard(page) {
  const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  assert.ok(!stored.includes(mockCardNumber) && !stored.includes(mockCardNumber.replaceAll(" ", "")));
  assert.ok(!stored.includes(mockCardholder));
}

try {
  const noListing = await site("staging", {
    VITE_PAID_WELCOME_NATIVE: "false",
    VITE_IOS_APP_STORE_URL: "https://apps.apple.com.untrusted.invalid/us/app/untrusted/id123456789",
  });
  const listed = await site("staging", {
    VITE_IOS_APP_STORE_URL: iosStore,
    VITE_ANDROID_PLAY_STORE_URL: androidStore,
    PAID_WELCOME_ANDROID_SHA256: fingerprint,
  });
  const prod = await site("production", { VITE_PAID_WELCOME_NATIVE: "false" });

  await verify("iOS pre-publicación evita una tienda no válida y no prepara la cuenta en la web", () =>
    testPage(noListing, devices["iPhone 13"], async (page, external, mutations) => {
      await page.goto(noListing + "/activar-membresia" + fragment + "&lang=es");
      await expect(page.getByRole("heading", { name: "Abre la app en tu teléfono" })).toBeVisible();
      await expect(page.getByText("App Store · Próximamente", { exact: true })).toBeVisible();
      await expect(page.getByText(/Después de instalarla, vuelve a abrir el enlace del correo/)).toBeVisible();
      assert.equal(new URL(page.url()).hash, "");
      assert.deepEqual(external, []);
      assert.deepEqual(mutations, []);
      const files = await page.request.get(noListing + "/.well-known/assetlinks.json");
      assert.doesNotMatch(files.headers()["content-type"] ?? "", /application\/json/);
    }));

  for (const [name, device, store, route] of [
    ["iPhone", devices["iPhone 13"], iosStore, "/activar-membresia"],
    ["Android", devices["Pixel 7"], androidStore, "/activate-membership"],
    ["iPad con agente de escritorio", devices["Desktop Safari"], iosStore, "/activate-membership"],
  ]) {
    await verify(name + " abre solo la tienda de su dispositivo sin reenviar credenciales", () =>
      testPage(listed, device, async (page, external, mutations) => {
        if (name.startsWith("iPad")) {
          await page.addInitScript(() => {
            Object.defineProperty(Navigator.prototype, "platform", { get: () => "MacIntel" });
            Object.defineProperty(Navigator.prototype, "maxTouchPoints", { get: () => 5 });
          });
        }
        await page.goto(listed + route + fragment);
        await expect(page).toHaveURL(store);
        await expect(page.getByRole("heading", { name: "Store intercepted in browser test" })).toBeVisible();
        assert.deepEqual(external, [{ url: store, referrer: undefined }]);
        assert.deepEqual(mutations, []);
      }));
  }

  await verify("Escritorio no redirige y publica asociaciones iOS y Android con alcance exacto", () =>
    testPage(listed, devices["Desktop Chrome"], async (page, external, mutations) => {
      await page.goto(listed + "/activate-membership" + fragment + "&lang=en");
      await expect(page.getByRole("heading", { name: "Open the app on your phone" })).toBeVisible();
      await expect(page.getByRole("banner").getByText("Agentic Wellness AI", { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "Download on the App Store" })).toHaveAttribute("href", iosStore);
      await expect(page.getByRole("link", { name: "Get it on Google Play" })).toHaveAttribute("href", androidStore);
      assert.equal(new URL(page.url()).hash, "");
      assert.deepEqual(external, []);
      assert.deepEqual(mutations, []);
      const aasa = await page.request.get(listed + "/.well-known/apple-app-site-association", { maxRedirects: 0 });
      assert.equal(aasa.status(), 200);
      assert.deepEqual(await aasa.json(), {
        applinks: { details: [{
          appIDs: ["XZSSM34MU6.com.coppadresd.mobile"],
          components: [{ "/": "/activar-membresia" }, { "/": "/activate-membership" }],
        }] },
      });
      const assetlinks = await page.request.get(listed + "/.well-known/assetlinks.json", { maxRedirects: 0 });
      assert.equal(assetlinks.status(), 200);
      assert.deepEqual(await assetlinks.json(), [{
        relation: ["delegate_permission/common.handle_all_urls"],
        target: {
          namespace: "android_app",
          package_name: "com.coppadresd.app",
          sha256_cert_fingerprints: [fingerprint],
        },
      }]);
    }));

  await verify("Checkout staging conserva Luhn, confirma sin enviar la tarjeta y permite reenviar", () =>
    testPage(listed, devices["Desktop Chrome"], async (page) => {
      const requests = [];
      let receipt;
      await page.route(gateway + paymentPath + "/**", async route => {
        const request = route.request();
        const suffix = new URL(request.url()).pathname.slice(paymentPath.length);
        const method = request.method();
        const headers = {
          "access-control-allow-origin": listed,
          "access-control-allow-methods": "GET, POST, OPTIONS",
          "access-control-allow-headers": "content-type",
          // Deliberately no Access-Control-Allow-Credentials.
        };
        if (method === "OPTIONS") return route.fulfill({ headers, status: 204 });
        requests.push({ suffix, method,
          body: method === "POST" ? request.postDataJSON() : null,
          cookie: request.headers().cookie,
        });
        if (suffix === "/confirm") {
          receipt = {
            paymentId: request.postDataJSON().paymentId, plan: "monthly", amountCents: 1996, currency: "USD",
            membershipStatus: "active", expiresAt: "2027-02-28T00:00:00Z", membershipRevision: 0, membershipPaid: true,
          };
          return route.fulfill({ headers, status: 202, json: receipt });
        }
        if (suffix === "/resend") return route.fulfill({ headers, status: 202 });
        if (suffix.startsWith("/receipt/")) return route.fulfill({ headers, json: receipt });
        return route.fulfill({ headers, status: 404 });
      });
      await page.goto(listed + "/membresia");
      await expect(page.getByRole("banner").getByText("Agentic Wellness AI", { exact: true })).toBeVisible();
      await page.locator('label.m-plan:has(input[value="monthly"])').click();
      await page.getByRole("button", { name: "Continuar a la demostración" }).click();
      const card = page.getByRole("textbox", { name: "Número de tarjeta", exact: true });
      await expect(card).toBeVisible();
      await expect(card).toHaveAttribute("autocomplete", "off");
      await page.getByRole("textbox", { name: "Correo electrónico", exact: true }).fill("qa@example.invalid", { timeout: 4000 });
      const submit = page.getByRole("button", { name: "Confirmar pago simulado" });
      await fillMockCard(page, invalidMockCard);
      await submit.click();
      await expect(page.getByText(invalidCardMessage, { exact: true })).toBeVisible();
      await expect(card).toBeFocused();
      assert.deepEqual(requests, []);

      await card.fill(mockCardNumber);
      await submit.click();
      await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
      await expect(page.getByText(/Solicitamos el correo de bienvenida/)).toBeVisible();
      await assertNoStoredCard(page);
      await page.reload();
      await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
      await page.getByRole("button", { name: "Reenviar correo de bienvenida" }).click();
      await expect(page.getByRole("status").filter({ hasText: "Solicitamos otro correo de bienvenida." })).toBeVisible();
      assert.equal(requests.length, 3);
      const [confirm, lookup, resend] = requests;
      assert.equal(confirm.suffix, "/confirm");
      assert.deepEqual(Object.keys(confirm.body).sort(), ["checkoutKey", "email", "language", "paymentId", "plan", "trial"]);
      assert.equal(confirm.body.email, "qa@example.invalid");
      assert.equal(confirm.body.trial, false);
      assert.match(confirm.body.checkoutKey, /^[a-f0-9-]{36}$/);
      assert.equal(lookup.suffix, "/receipt/" + confirm.body.paymentId);
      assert.equal(lookup.method, "GET");
      assert.equal(resend.suffix, "/resend");
      assert.deepEqual(resend.body, { paymentId: confirm.body.paymentId, checkoutKey: confirm.body.checkoutKey });
      assert.ok(requests.every(request => request.cookie === undefined));
    }));

  await verify("El build público valida la tarjeta y simula solo en el navegador", () =>
    testPage(prod, devices["Desktop Chrome"], async (page, external, mutations) => {
      await page.goto(prod + "/");
      await expect(page.getByRole("heading", { name: "Bienestar con IA, a tu ritmo." })).toBeVisible();
      await expect(page.locator(".aw-hero-phone img")).toBeVisible();
      await page.goto(prod + "/membresia");
      await page.getByRole("button", { name: "Continuar a la demostración" }).click();
      await expect(page.getByRole("heading", { name: "Pago de demostración" })).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Correo electrónico", exact: true })).toHaveCount(0);
      const card = page.getByRole("textbox", { name: "Número de tarjeta", exact: true });
      const submit = page.getByRole("button", { name: /^Simular pago/ });
      await expect(card).toBeVisible();
      await fillMockCard(page, invalidMockCard);
      await submit.click();
      await expect(page.getByText(invalidCardMessage, { exact: true })).toBeVisible();

      await card.fill(mockCardNumber);
      await submit.click();
      await expect(page.getByRole("region", { name: "Estado de la membresía de demostración" }).getByRole("status")).toHaveText("Activa");
      await assertNoStoredCard(page);
      assert.deepEqual(external, []);
      assert.deepEqual(mutations, []);
    }));
} finally {
  await browser.close();
  for (const server of servers) await server.close();
  rmSync(scratch, { recursive: true, force: true });
}

console.log(`${cases - failures}/${cases} escenarios Playwright aprobados.`);
if (failures) process.exitCode = 1;
