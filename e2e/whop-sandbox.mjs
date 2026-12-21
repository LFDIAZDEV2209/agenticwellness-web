// Compra real contra el sandbox de Whop: tarjeta rechazada (se queda en el pago) y
// tarjeta aprobada (la web espera al servidor y muestra la activación). Requiere la web
// con VITE_WHOP_ENVIRONMENT=sandbox, Auth con Whop sandbox y Mailpit, todo en loopback.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";

function loopback(name) {
  const url = new URL(process.env[name]);
  assert.ok(
    ["127.0.0.1", "localhost"].includes(url.hostname),
    `${name} must be loopback`,
  );
  return url.origin;
}

const web = loopback("COP_WHOP_WEB_URL");
const inbox = loopback("COP_WHOP_INBOX_URL");
const app = path.resolve(
  process.env.COP_PLAYWRIGHT_APP_DIR ??
    path.join(import.meta.dirname, "../../paid-welcome-app"),
);
const { chromium, expect } = createRequire(path.join(app, "package.json"))(
  "playwright/test",
);
const ordersPath = "/api/auth/paid-activation/checkout/orders";

async function welcomeMails(email) {
  const response = await fetch(`${inbox}/api/v1/messages`);
  assert.ok(response.ok);
  const { messages } = await response.json();
  return messages.filter((message) =>
    message.To.some((recipient) => recipient.Address === email),
  );
}

/** Llega al checkout embebido con una orden nueva y devuelve el iframe de Whop. */
async function openCheckout(page, email) {
  await page.goto(`${web}/membresia`);
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page
    .locator(".m-summary")
    .getByRole("button", { name: /^Continuar/ })
    .click();
  await page.locator("#m-name").fill("Ana Prueba Whop");
  await page.locator("#m-email").fill(email);
  await page.locator("#m-email").blur();
  await expect(
    page.getByRole("button", { name: "Continuar al pago", exact: true }),
  ).toBeEnabled({ timeout: 15000 });
  const created = page.waitForResponse(
    (response) => new URL(response.url()).pathname === ordersPath,
  );
  await page
    .getByRole("button", { name: "Continuar al pago", exact: true })
    .click();
  const order = await created;
  assert.equal(order.status(), 200, "Auth crea la orden y su checkout en Whop");
  const body = await order.json();
  assert.equal(body.environment, "sandbox");
  assert.match(body.checkoutConfigurationId, /^ch_/);
  const whop = page.frameLocator(".m-whop iframe").first();
  await whop
    .getByRole("button", { name: "Suscribirse" })
    .waitFor({ timeout: 30000 });
  await expect(
    whop.getByRole("textbox", { name: "Nombre completo" }).first(),
  ).toHaveValue("Ana Prueba Whop");
  return whop;
}

async function pay(page, whop, card) {
  await page.waitForTimeout(2500); // los campos de tarjeta cargan después del botón
  const number = whop
    .frameLocator('iframe[src*="card-number"]')
    .getByRole("textbox");
  await number.click();
  await number.pressSequentially(card, { delay: 40 });
  await whop
    .frameLocator('iframe[src*="card-expiration"]')
    .getByRole("textbox")
    .pressSequentially("1230");
  await whop
    .frameLocator('iframe[src*="card-verification"]')
    .getByRole("textbox")
    .pressSequentially("123");
  await whop.getByLabel("País").first().selectOption("Estados Unidos");
  const address = whop.getByRole("combobox", { name: "Dirección" });
  await address.pressSequentially("200 Main St", { delay: 40 });
  await page.waitForTimeout(1500);
  await address.press("ArrowDown");
  await address.press("Enter");
  await page.waitForTimeout(1500);
  // El sandbox a veces ignora el primer clic tras cerrar las sugerencias de dirección.
  const submit = whop.getByRole("button", { name: "Suscribirse" });
  const declined = whop.getByText(/could not be processed|no se pudo procesar/i);
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!(await submit.isVisible().catch(() => false))) return; // la web ya pasó a confirmar
    await submit.click();
    const deadline = Date.now() + 20000;
    while (Date.now() < deadline) {
      if (await declined.isVisible().catch(() => false)) return;
      if (!(await page.locator(".m-whop").isVisible())) return;
      await page.waitForTimeout(500);
    }
  }
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    locale: "es-CO",
    reducedMotion: "reduce",
  });
  const page = await context.newPage();

  const declinedEmail = `whop-declined-${randomUUID()}@example.test`;
  await pay(page, await openCheckout(page, declinedEmail), "4000000000000002");
  await expect(
    page
      .frameLocator(".m-whop iframe")
      .first()
      .getByText(/could not be processed|no se pudo procesar/i),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Pago seguro" }),
  ).toBeVisible();
  assert.equal(
    new URL(page.url()).origin,
    web,
    "Un rechazo no saca al comprador de la web",
  );
  console.log("Rechazo: el comprador sigue en el pago y puede reintentar.");

  const email = `whop-paid-${randomUUID()}@example.test`;
  await pay(page, await openCheckout(page, email), "4242424242424242");
  // En https Whop vuelve solo a /membresia (redirect_url del checkout). En loopback http
  // no se puede enviar, así que Whop lleva a su propia página y aquí se replica la vuelta.
  await page.waitForURL(url => url.origin !== web || url.pathname === "/membresia", { timeout: 60000 });
  await page.waitForTimeout(3000);
  if (new URL(page.url()).origin !== web) {
    await page.goto(`${web}/membresia?payment_id=local-return&status=success`);
  }
  await expect(page.getByText("¡Te damos la bienvenida!")).toBeVisible({
    timeout: 90000,
  });
  await expect(page.locator(".m-ref strong")).toHaveText(/^AW-\d+$/);
  const activation = new URL(
    await page
      .getByRole("link", { name: "Activar mi cuenta" })
      .getAttribute("href"),
  );
  assert.equal(
    activation.origin,
    web,
    "El enlace de activación es del mismo origen",
  );
  assert.equal(
    await page.evaluate(() => sessionStorage.getItem("aw.whop-order")),
    null,
    "La orden se olvida al terminar",
  );
  await expect
    .poll(async () => (await welcomeMails(email)).length, { timeout: 30000 })
    .toBe(1);
  console.log(
    "Aprobado: Whop cobra, el servidor activa y llega exactamente un correo de bienvenida.",
  );
} finally {
  await browser.close();
}
