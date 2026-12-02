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
const erp = process.env.COP_PUBLIC_DEMO_ERP_URL ? loopback("COP_PUBLIC_DEMO_ERP_URL") : undefined;
const fixtureId = randomUUID();
const email = `public-demo-${fixtureId}@example.test`;
const admin = process.env.COP_PUBLIC_DEMO_ADMIN;
const password = process.env.COP_PUBLIC_DEMO_ADMIN_PASSWORD;
assert.ok(admin?.endsWith("@example.test") && password, "Use a synthetic ERP account");
const app = path.resolve(process.env.COP_PLAYWRIGHT_APP_DIR ?? path.join(import.meta.dirname, "../../paid-welcome-app"));
const { chromium, expect } = createRequire(path.join(app, "package.json"))("playwright/test");
const memberName = `Mariana Córdoba ${fixtureId.slice(0, 8)} de Prueba`;
const partialName = `córdoba ${fixtureId.slice(0, 8)}`;
const demoCardholderName = "Titular simulado distinto";
const endpoint = "/api/auth/paid-activation/demo/confirm-public";
const startPath = "/api/auth/paid-activation/demo/checkout/start";
const trace = "/api/auth/erp/subscriptions";

async function messages() {
  const response = await fetch(`${inbox}/api/v1/messages`);
  assert.ok(response.ok);
  const result = await response.json();
  return result.messages.filter(message => message.To.some(recipient => recipient.Address === email));
}

async function fullMessages() {
  return Promise.all((await messages()).map(({ ID }) => fetch(`${inbox}/api/v1/message/${ID}`).then(r => r.json())));
}

const verificationLink = /\/(?:membresia|membership)#checkoutToken=([A-Za-z0-9._~-]+)/;

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ locale: "es-CO", reducedMotion: "reduce" });
  await context.route(url => url.origin !== web, route => route.abort());
  const page = await context.newPage();
  await page.goto(`${web}/membresia`);
  await page.locator(".m-summary").getByRole("button", { name: /^Continuar/ }).click();
  // El pago simulado solo aparece después de verificar el correo.
  await expect(page.locator("#m-card")).toHaveCount(0);
  await page.locator("#m-verify-email").fill(email);
  const started = page.waitForResponse(response => new URL(response.url()).pathname === startPath);
  await page.getByRole("button", { name: "Enviar enlace de verificación" }).click();
  assert.equal((await started).status(), 202, "Verification start is accepted generically");
  await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
  let verificationToken;
  await expect.poll(async () => {
    for (const message of await fullMessages()) verificationToken ??= verificationLink.exec(message.Text)?.[1];
    return Boolean(verificationToken);
  }, { timeout: 25_000 }).toBe(true);
  await page.goto(`${web}/membresia#checkoutToken=${verificationToken}`);
  await expect(page).toHaveURL(`${web}/membresia`);
  await page.locator(".m-summary").getByRole("button", { name: /^Continuar/ }).click();
  await expect(page.locator("#m-email")).toHaveValue(email);
  await page.locator("#m-name").fill(memberName);
  await page.locator("#m-card").fill("4242424242424242");
  await page.locator("#m-ccname").fill(demoCardholderName);
  await page.locator("#m-exp").fill("1234");
  await page.locator("#m-csc").fill("123");
  const pending = page.waitForResponse(response => new URL(response.url()).pathname === endpoint
    && response.request().method() === "POST");
  await page.getByRole("button", { name: "Confirmar pago simulado" }).click();
  const confirmed = await pending;
  assert.equal(confirmed.status(), 202, "Public checkout submitted through Vite to real Auth");
  const data = confirmed.request().postDataJSON();
  const receipt = await confirmed.json();
  assert.match(receipt.supportReference ?? "", /^AW-[0-9]{6,}$/, "The database assigns a stable support reference");
  assert.deepEqual(Object.keys(data).sort(),
    ["checkoutKey", "email", "language", "memberName", "paymentId", "plan", "trial", "verificationToken"]);
  assert.equal(data.verificationToken, verificationToken);
  assert.equal(data.memberName, memberName);
  assert.ok(!JSON.stringify(data).includes(demoCardholderName));
  await expect(page.getByRole("heading", { name: "Revisa tu correo" })).toBeVisible();
  await expect(page.getByText(receipt.supportReference, { exact: true })).toBeVisible();

  const post = (body, origin = web) => context.request.post(web + endpoint, { data: body, headers: { origin } });
  const retry = await post(data);
  assert.equal(retry.status(), 202, "Exact retry remains idempotent");
  assert.equal((await retry.json()).supportReference, receipt.supportReference);
  assert.ok([409, 429].includes((await post({ ...data, paymentId: randomUUID(), checkoutKey: randomUUID() })).status()),
    "A new checkout for the same recipient is blocked");
  assert.equal((await post(data, "https://other.example.test")).status(), 404, "Other origins are rejected");
  const welcome = async () => (await fullMessages()).filter(message => message.Text.includes("#paymentId="));
  await expect.poll(async () => (await welcome()).length, { timeout: 25_000 }).toBe(1);
  const [message] = await welcome();
  assert.ok(message.Text.includes(`/activar-membresia#paymentId=${data.paymentId}`));
  assert.ok(message.Text.includes(`Referencia de soporte: ${receipt.supportReference}`));
  assert.ok(message.HTML.includes(`Referencia de soporte: ${receipt.supportReference}`));

  assert.equal((await context.request.get(web + trace)).status(), 401, "Trace remains private");
  const login = await context.request.post(web + "/api/auth/login", {
    data: { email: admin, password, application: "erp" },
  });
  assert.equal(login.status(), 200);
  const { accessToken } = await login.json();
  const headers = { authorization: `Bearer ${accessToken}` };
  for (const q of [email, partialName, receipt.supportReference.toLowerCase(), data.paymentId]) {
    const response = await context.request.get(`${web}${trace}?q=${encodeURIComponent(q)}`, { headers });
    assert.equal(response.status(), 200);
    const result = await response.json();
    assert.equal(result.total, 1, `Unique ERP trace for ${q}`);
    assert.equal(result.items[0].paymentId, data.paymentId);
    assert.equal(result.items[0].mode, "simulated");
    assert.equal(result.items[0].supportReference, receipt.supportReference);
    assert.equal(result.items[0].memberName, memberName);
  }
  const traceResponse = await context.request.get(`${web}${trace}/${data.paymentId}`, { headers });
  assert.equal(traceResponse.status(), 200);
  const detail = await traceResponse.json();
  assert.equal(detail.subscription.supportReference, receipt.supportReference);
  assert.equal(detail.subscription.memberName, memberName);
  assert.equal(detail.email.status, "accepted");
  assert.ok(detail.events.some(event => event.kind === "smtp_accepted"));
  assert.equal(JSON.stringify(detail).includes(data.checkoutKey), false);
  if (erp) {
    const erpContext = await browser.newContext({ locale: "es-CO", viewport: { width: 1440, height: 900 }, serviceWorkers: "block" });
    await erpContext.route("**/*", route => new URL(route.request().url()).origin === erp ? route.continue() : route.abort());
    // Solo los endpoints del contexto general del dashboard son sintéticos.
    // El login y /api/auth/erp/subscriptions siguen usando Auth real.
    await erpContext.route("**/api/v1/**", route => {
      const userContext = new URL(route.request().url()).pathname === "/api/v1/me/context";
      return route.fulfill({ json: userContext ? {
        userId: "qa", employeeId: null, professionalId: null, organization: null,
        isProfessional: false, onboardingCompleted: true, clinics: [], activeClinicId: null,
      } : [] });
    });
    const signedIn = await erpContext.request.post(`${erp}/api/auth/login`, {
      data: { email: admin, password, application: "erp" },
    });
    assert.equal(signedIn.status(), 200);
    const erpPage = await erpContext.newPage();
    await erpPage.goto(`${erp}/subscriptions`);
    const row = erpPage.getByRole("table", { name: "Suscripciones registradas" });
    const search = erpPage.getByLabel("Referencia de pago o correo", { exact: true });
    for (const q of [partialName, receipt.supportReference.toLowerCase(), email, data.paymentId]) {
      await search.fill(q);
      const filtered = erpPage.waitForResponse(response => {
        const url = new URL(response.url());
        return url.pathname === trace && url.searchParams.get("q") === q && response.status() === 200;
      });
      await erpPage.getByRole("button", { name: "Aplicar filtros", exact: true }).click();
      const filteredPage = await (await filtered).json();
      assert.ok(filteredPage.items.some(item => item.paymentId === data.paymentId));
      await expect(row.getByRole("link", { name: data.paymentId, exact: true })).toBeVisible();
    }
    await row.getByRole("link", { name: data.paymentId, exact: true }).click();
    await expect(erpPage.getByRole("region", { name: "Correo de acceso" })).toContainText("Aceptado por el servidor SMTP");
    console.log("Existing ERP screen found the same membership by name, support reference, email, and UUID.");
  }
  console.log("Verified public checkout → PostgreSQL → exactly one Mailpit welcome email → authorized simulated ERP trace.");
} finally {
  await browser.close();
}
