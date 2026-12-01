import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";

function loopback(name) {
  const url = new URL(process.env[name]);
  assert.equal(url.origin, `http://127.0.0.1:${url.port}`, `${name} must be loopback`);
  return url.origin;
}

const web = loopback("COP_PUBLIC_DEMO_WEB_URL");
const inbox = loopback("COP_PUBLIC_DEMO_INBOX_URL");
const email = `public-demo-${randomUUID()}@example.test`;
const admin = process.env.COP_PUBLIC_DEMO_ADMIN;
const password = process.env.COP_PUBLIC_DEMO_ADMIN_PASSWORD;
assert.ok(admin?.endsWith("@example.test") && password, "Use a synthetic ERP account");
const app = path.resolve(process.env.COP_PLAYWRIGHT_APP_DIR ?? path.join(import.meta.dirname, "../../paid-welcome-app"));
const { chromium, expect } = createRequire(path.join(app, "package.json"))("playwright/test");
const endpoint = "/api/auth/paid-activation/demo/confirm-public";
const trace = "/api/auth/erp/subscriptions";

async function messages() {
  const response = await fetch(`${inbox}/api/v1/messages`);
  assert.ok(response.ok);
  const result = await response.json();
  return result.messages.filter(message => message.To.some(recipient => recipient.Address === email));
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ locale: "es-CO", reducedMotion: "reduce" });
  await context.route(url => url.origin !== web, route => route.abort());
  const page = await context.newPage();
  await page.goto(`${web}/membresia`);
  await page.locator(".m-summary").getByRole("button", { name: /^Continuar/ }).click();
  await page.locator("#m-name").fill("Solo en el navegador");
  await page.locator("#m-email").fill(email);
  await page.locator("#m-card").fill("4242424242424242");
  await page.locator("#m-exp").fill("1234");
  await page.locator("#m-csc").fill("123");
  const pending = page.waitForResponse(response => new URL(response.url()).pathname === endpoint
    && response.request().method() === "POST");
  await page.getByRole("button", { name: "Confirmar pago simulado" }).click();
  const confirmed = await pending;
  assert.equal(confirmed.status(), 202, "Public checkout submitted through Vite to real Auth");
  const data = confirmed.request().postDataJSON();
  assert.deepEqual(Object.keys(data).sort(), ["checkoutKey", "email", "language", "paymentId", "plan", "trial"]);
  await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
  await expect(page.getByText(data.paymentId, { exact: true })).toBeVisible();

  const post = (body, origin = web) => context.request.post(web + endpoint, { data: body, headers: { origin } });
  assert.equal((await post(data)).status(), 202, "Exact retry remains idempotent");
  assert.equal((await post({ ...data, paymentId: randomUUID(), checkoutKey: randomUUID() })).status(), 429,
    "Immediate new checkout for same recipient is rate limited");
  assert.equal((await post(data, "https://other.example.test")).status(), 404, "Other origins are rejected");
  await expect.poll(async () => (await messages()).length, { timeout: 25_000 }).toBe(1);
  const message = await fetch(`${inbox}/api/v1/message/${(await messages())[0].ID}`).then(r => r.json());
  assert.ok(message.Text.includes(`/activar-membresia#paymentId=${data.paymentId}`));

  assert.equal((await context.request.get(web + trace)).status(), 401, "Trace remains private");
  const login = await context.request.post(web + "/api/auth/login", {
    data: { email: admin, password, application: "erp" },
  });
  assert.equal(login.status(), 200);
  const { accessToken } = await login.json();
  const headers = { authorization: `Bearer ${accessToken}` };
  const response = await context.request.get(`${web}${trace}?q=${encodeURIComponent(email)}`, { headers });
  assert.equal(response.status(), 200);
  const result = await response.json();
  assert.equal(result.total, 1);
  assert.equal(result.items[0].paymentId, data.paymentId);
  assert.equal(result.items[0].mode, "simulated");
  const traceResponse = await context.request.get(`${web}${trace}/${data.paymentId}`, { headers });
  assert.equal(traceResponse.status(), 200);
  const detail = await traceResponse.json();
  assert.equal(detail.email.status, "accepted");
  assert.ok(detail.events.some(event => event.kind === "smtp_accepted"));
  assert.equal(JSON.stringify(detail).includes(data.checkoutKey), false);
  console.log("Public checkout → PostgreSQL → exactly one Mailpit welcome email → authorized simulated ERP trace.");
} finally {
  await browser.close();
}
