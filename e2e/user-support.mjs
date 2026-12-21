// Atención al usuario contra el build de producción servido en loopback: URL
// vigente, redirección de la URL anterior, textos, correo y desbordamiento.
// Uso: COP_PLAYWRIGHT_APP_DIR=<app con playwright> [SHOTS=<dir>] node e2e/user-support.mjs
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { preview } from "vite";

const root = path.resolve(import.meta.dirname, "..");
const app = path.resolve(
  process.env.COP_PLAYWRIGHT_APP_DIR ?? path.join(root, "../paid-welcome-app"),
);
const { chromium } = createRequire(path.join(app, "package.json"))(
  "playwright",
);

const CURRENT = "/atencion-al-usuario";
const LEGACY = "/atencion-al-paciente";
const EMAIL = "info@antaresbiohacking.com";
const WIDTHS = [320, 390, 768, 1440];

const server = await preview({
  root,
  preview: { host: "127.0.0.1", port: 4199, strictPort: false },
});
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
const browser = await chromium.launch();

async function checkPage(language, theme, width) {
  const label = `${language}-${theme}-${width}`;
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on(
      "console",
      (message) => message.type() === "error" && errors.push(message.text()),
    );
    page.on(
      "response",
      (response) => response.status() >= 400 && errors.push(response.url()),
    );
    await page.goto(base + LEGACY);
    await page.locator("h1").waitFor();
    assert.equal(
      new URL(page.url()).pathname,
      CURRENT,
      "la URL anterior lleva a la vigente",
    );
    if ((await page.locator("html").getAttribute("lang")) !== language)
      await page.locator(".language-control").click();
    if ((await page.locator("html").getAttribute("data-theme")) !== theme)
      await page.locator(".theme-control").click();
    const heading = language === "es" ? "Atención al usuario" : "User support";
    await page
      .getByRole("heading", { level: 1, name: heading, exact: true })
      .waitFor();
    assert.doesNotMatch(
      await page.locator("body").innerText(),
      /pacient|patient/i,
    );
    assert.doesNotMatch(await page.title(), /pacient|patient/i);
    assert.equal(await page.locator(`a[href="mailto:${EMAIL}"]`).count(), 2);
    assert.ok(
      (
        await page.locator('link[rel="canonical"]').getAttribute("href")
      ).endsWith(CURRENT),
    );
    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    assert.ok(overflow <= 0, `desbordamiento horizontal de ${overflow}px`);
    assert.deepEqual(errors, []);
    if (process.env.SHOTS)
      await page.screenshot({
        path: path.join(process.env.SHOTS, `${label}.png`),
        fullPage: true,
      });
    console.log(`PASS ${label}`);
  } finally {
    await context.close();
  }
}

async function checkFooterLink() {
  const page = await browser.newPage();
  try {
    await page.goto(base);
    await page.locator(`.aw-footer a[href="${CURRENT}"]`).click();
    await page.locator(".support-page h1").waitFor();
    assert.equal(new URL(page.url()).pathname, CURRENT);
    console.log("PASS enlace del pie");
  } finally {
    await page.close();
  }
}

try {
  await Promise.all(
    ["es", "en"].map(async (language) => {
      for (const theme of ["light", "dark"])
        for (const width of WIDTHS) await checkPage(language, theme, width);
    }),
  );
  await checkFooterLink();
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
