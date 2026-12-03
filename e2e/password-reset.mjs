// Recuperación de contraseña por enlace de correo (AWA-110) contra el build de
// producción servido en loopback. Auth se simula en el navegador: sin cuentas
// reales ni red externa.
// Uso: COP_PLAYWRIGHT_APP_DIR=<app con playwright> node e2e/password-reset.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import vm from "node:vm";
import { preview } from "vite";

const root = path.resolve(import.meta.dirname, "..");
const app = process.env.COP_PLAYWRIGHT_APP_DIR ?? path.resolve(root, "../paid-welcome-app");
assert.ok(existsSync(path.join(app, "node_modules/playwright")),
  "Indica el directorio de la app con Playwright en COP_PLAYWRIGHT_APP_DIR.");
const { chromium, expect: browserExpect } = createRequire(path.join(app, "package.json"))("playwright/test");
const expect = browserExpect.configure({ timeout: 4000 });

const confirmPath = "/api/auth/account/password-reset/confirm";
const userId = "6f1c2b8e-3d4a-4f5b-9c6d-7e8f9a0b1c2d";
// Forma de Base64url que emite Auth; valor sintético.
const token = Buffer.from("fixture-reset-token-not-real-" + "x".repeat(120)).toString("base64url");
const fragment = (lang = "es") => `#userId=${userId}&token=${token}&lang=${lang}`;
const newPassword = "Nueva-Clave-2026";

const scratch = mkdtempSync(path.join(tmpdir(), "agentic-password-reset-"));
let server;
let failures = 0;
let cases = 0;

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

/** Contexto aislado: registra lo que sale del navegador y lo que podría filtrar el token. */
async function session(browser, base, respond) {
  const context = await browser.newContext({ locale: "es-CO", reducedMotion: "reduce" });
  const external = [];
  const posts = [];
  const leaks = [];
  await context.addCookies([{ name: "probe", value: "1", url: base }]);
  await context.route(url => url.origin !== base, route => {
    external.push(route.request().url());
    return route.abort();
  });
  await context.route(base + "/api/**", async route => {
    const request = route.request();
    if (request.method() === "POST" && new URL(request.url()).pathname === confirmPath) {
      posts.push({ url: request.url(), headers: await request.allHeaders(), body: request.postDataJSON() });
      return respond ? respond(route, posts.length) : route.fulfill({ status: 204 });
    }
    return route.fulfill({ status: 401, contentType: "application/json", body: "{}" });
  });
  // Registra la URL en cada cambio de historial y en el primer render.
  await context.addInitScript(() => {
    const seen = (window.__resetAudit = { replaced: [], firstRender: null, length: history.length });
    const original = history.replaceState.bind(history);
    history.replaceState = (state, title, url) => {
      seen.replaced.push({ before: location.href, after: String(url) });
      return original(state, title, url);
    };
    new MutationObserver((_, observer) => {
      const root = document.getElementById("root");
      if (root?.childElementCount) {
        seen.firstRender = location.href;
        observer.disconnect();
      }
    }).observe(document, { childList: true, subtree: true });
  });
  const page = await context.newPage();
  const chunkRequests = [];
  // El chunk diferido de la página se pide cuando la URL ya no lleva el enlace.
  await context.route(url => /\/assets\/ResetPasswordPage-[^/]+\.js$/.test(url.pathname), async route => {
    chunkRequests.push(await page.evaluate(() => location.href));
    return route.continue();
  });
  page.on("console", message => {
    if (message.text().includes(token)) leaks.push("console: " + message.text());
  });
  page.on("request", request => {
    if (request.url().includes(token)) leaks.push("url: " + request.url());
    const referer = request.headers().referer ?? "";
    if (referer.includes("#") || referer.includes(token)) leaks.push("referer: " + referer);
  });
  return { context, page, external, posts, leaks, chunkRequests };
}

async function assertScrubbed(page, leaks, chunkRequests) {
  assert.ok(chunkRequests.length >= 1 && chunkRequests.every(href => !href.includes("#")),
    "Fragment is gone before the page chunk is requested");
  const audit = await page.evaluate(() => window.__resetAudit);
  assert.ok(audit.firstRender && !audit.firstRender.includes("#"), "React renders after the fragment is gone");
  assert.ok(!page.url().includes("#") && !page.url().includes(token), "Address bar has no fragment");
  assert.equal(await page.evaluate(() => history.length), audit.length, "Scrub replaces the entry instead of adding one");
  assert.ok(audit.replaced.length >= 1 && audit.replaced.every(entry => !entry.after.includes("#")));
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
  assert.ok(!stored.includes(token), "Token never reaches web storage");
  assert.deepEqual(leaks, []);
}

async function fill(page, password = newPassword, confirmation = password) {
  await page.getByLabel("Nueva contraseña").fill(password);
  await page.getByLabel("Confirmar contraseña").fill(confirmation);
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
}

function rewriterResult(uri) {
  const sandbox = {};
  vm.runInNewContext(readFileSync(path.join(root, "ops/spa-rewriter.js"), "utf8") + "\nresult = handler(event);",
    Object.assign(sandbox, { event: { request: { uri } } }));
  return sandbox.result.uri;
}

try {
  await verify("CloudFront rewriter serves the shell for both reset routes", async () => {
    for (const uri of ["/recuperar-cuenta", "/recover-account", "/recuperar-cuenta/"]) {
      assert.equal(rewriterResult(uri), "/index.html", uri);
    }
  });

  const outDir = path.join(scratch, "dist");
  execFileSync(process.execPath, [path.join(root, "node_modules/vite/bin/vite.js"), "build",
    "--mode", "production", "--outDir", outDir, "--logLevel", "error"], {
    cwd: root,
    env: { ...process.env, VITE_GATEWAY_BASE_URL: "" },
    stdio: "inherit",
  });
  server = await preview({
    root, mode: "production", logLevel: "error",
    build: { outDir },
    preview: { host: "127.0.0.1", port: 0, strictPort: true },
  });
  const base = "http://127.0.0.1:" + server.httpServer.address().port;
  const browser = await chromium.launch();
  try {
    await verify("link is scrubbed before render and reset posts same-origin without leaks", async () => {
      const { context, page, external, posts, leaks, chunkRequests } = await session(browser, base);
      try {
        await page.goto(base + "/recuperar-cuenta" + fragment());
        await expect(page.getByRole("heading", { name: "Restablecer contraseña" })).toBeVisible();
        await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1);
        await assertScrubbed(page, leaks, chunkRequests);
        await fill(page);
        await expect(page.getByRole("heading", { name: "Contraseña actualizada" })).toBeVisible();
        await expect(page.getByRole("status")).toHaveText("Abre la app e inicia sesión con tu nueva contraseña.");
        await expect(page.getByLabel("Nueva contraseña")).toHaveCount(0);
        assert.equal(posts.length, 1);
        assert.equal(posts[0].url, base + confirmPath, "POST goes to the page origin");
        assert.deepEqual(posts[0].body, { userId, token, newPassword });
        assert.equal(posts[0].headers.cookie, undefined, "No cookies are sent");
        assert.equal(posts[0].headers.referer, undefined, "No referrer is sent");
        assert.deepEqual(external, []);
        assert.deepEqual(leaks, []);
      } finally {
        await context.close();
      }
    });

    await verify("used or expired link shows recovery guidance and drops the token", async () => {
      const { context, page, posts, leaks } = await session(browser, base, route =>
        route.fulfill({ status: 400, contentType: "application/json", body: '{"code":"invalid_reset_link"}' }));
      try {
        await page.goto(base + "/recuperar-cuenta" + fragment());
        await fill(page);
        await expect(page.getByRole("alert")).toHaveText("El enlace no es válido, ya se usó o venció.");
        await expect(page.getByText("solicita un nuevo enlace")).toBeVisible();
        await expect(page.getByRole("button", { name: "Guardar contraseña" })).toHaveCount(0);
        assert.equal(posts.length, 1);
        assert.deepEqual(leaks, []);
      } finally {
        await context.close();
      }
    });

    await verify("policy, rate limit, outage and mismatch keep the form", async () => {
      const replies = [
        { status: 400, body: '{"code":"password_policy"}', text: "La contraseña no cumple los requisitos." },
        { status: 429, body: "", text: "Demasiados intentos. Espera unos minutos y vuelve a intentarlo." },
        { status: 503, body: '{"code":"password_reset_unavailable"}', text: "La recuperación no está disponible en este momento. Intenta más tarde." },
        { status: 500, body: "<html>", text: "No pudimos guardar la contraseña. Intenta de nuevo." },
      ];
      const { context, page, posts, leaks } = await session(browser, base, (route, n) =>
        route.fulfill({ status: replies[n - 1].status, contentType: "application/json", body: replies[n - 1].body }));
      try {
        await page.goto(base + "/recuperar-cuenta" + fragment());
        await fill(page, newPassword, newPassword + "x");
        await expect(page.getByRole("alert")).toHaveText("Las contraseñas no coinciden.");
        assert.equal(posts.length, 0, "Mismatch never reaches Auth");
        for (const [index, reply] of replies.entries()) {
          await fill(page);
          await expect(page.getByRole("alert")).toHaveText(reply.text);
          assert.equal(posts.length, index + 1);
        }
        assert.ok(posts.every(post => post.body.token === token), "Same in-memory link is retried");
        assert.deepEqual(leaks, []);
      } finally {
        await context.close();
      }
    });

    await verify("missing or malformed link never posts", async () => {
      const { context, page, posts } = await session(browser, base);
      try {
        for (const target of ["/recuperar-cuenta", "/recuperar-cuenta#userId=nope&token=" + token]) {
          await page.goto(base + target);
          await expect(page.getByRole("alert")).toHaveText("El enlace no es válido, ya se usó o venció.");
          assert.ok(!page.url().includes("#"));
        }
        assert.equal(posts.length, 0);
      } finally {
        await context.close();
      }
    });

    await verify("English link and English route", async () => {
      const { context, page, leaks, chunkRequests } = await session(browser, base);
      try {
        await page.goto(base + "/recuperar-cuenta" + fragment("en"));
        await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
        await assertScrubbed(page, leaks, chunkRequests);
        await page.goto(base + "/recover-account");
        await expect(page.getByRole("heading", { name: "Reset your password" })).toBeVisible();
        await expect(page.getByRole("alert")).toHaveText("This link is invalid, was already used, or has expired.");
      } finally {
        await context.close();
      }
    });

    await verify("link pasted into an open reset tab is scrubbed and usable", async () => {
      const { context, page, posts, leaks } = await session(browser, base);
      try {
        await page.goto(base + "/recuperar-cuenta");
        await expect(page.getByRole("alert")).toBeVisible();
        await page.evaluate(hash => { location.hash = hash; }, fragment());
        await expect(page.getByLabel("Nueva contraseña")).toBeVisible();
        assert.ok(!page.url().includes("#"));
        await fill(page);
        await expect(page.getByRole("heading", { name: "Contraseña actualizada" })).toBeVisible();
        assert.equal(posts.length, 1);
        assert.deepEqual(leaks, []);
      } finally {
        await context.close();
      }
    });

    await verify("deletion and checkout routes still mount", async () => {
      const { context, page } = await session(browser, base);
      try {
        await page.goto(base + "/eliminar-cuenta");
        await expect(page.getByRole("heading", { name: "Eliminar tu cuenta" })).toBeVisible();
        await page.goto(base + "/membresia#checkoutToken=" + "a".repeat(32));
        await expect(page.locator(".m-summary, .m-checkout, main").first()).toBeVisible();
        assert.ok(!page.url().includes("#"), "Checkout token is still scrubbed");
      } finally {
        await context.close();
      }
    });
  } finally {
    await browser.close();
  }
} finally {
  await new Promise(resolve => server ? server.httpServer.close(resolve) : resolve());
  rmSync(scratch, { recursive: true, force: true });
}

console.log(`${cases - failures}/${cases} passed`);
if (failures) process.exit(1);
