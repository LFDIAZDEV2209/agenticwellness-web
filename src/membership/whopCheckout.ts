import type { PlanId } from "./data";

// Compras reales con Whop. El navegador solo crea la orden y consulta su
// estado: la membresía la activa el servidor cuando Whop confirma el cobro.
const ORDERS_PATH = "/api/auth/paid-activation/checkout/orders";
const STORAGE_KEY = "aw.whop-order";

export type WhopEnvironment = "sandbox" | "production";

/** Pasarela activa en este build; `null` conserva la demostración. */
export const WHOP_ENVIRONMENT: WhopEnvironment | null = ((value) =>
  value === "sandbox" || value === "production" ? value : null)(
  import.meta.env.VITE_WHOP_ENVIRONMENT,
);

/**
 * Una compra en curso. Se repite tal cual si se pierde la respuesta, y vive en
 * `sessionStorage` para retomarla al volver de un paso externo (3DS, PayPal).
 */
export interface WhopOrder {
  orderId: string;
  checkoutKey: string;
  plan: PlanId;
  email: string;
  memberName: string;
  language: "es" | "en";
  checkoutConfigurationId?: string;
}

export type CreateOrderResult =
  | { checkoutConfigurationId: string }
  | "inUse"
  | "invalidAvailability"
  | "recipientNotEnabled"
  | "rate"
  | "unavailable"
  | "error";

export type OrderStatus =
  | { status: "pending" }
  | { status: "review" }
  | { status: "paid"; supportReference: string; activationUrl: string | null }
  | "notFound"
  | "error";

/** Fin del intento en la página de retorno; `null` si no se vuelve de Whop. */
export type ReturnStatus = "succeeded" | "failed" | "canceled" | null;

const post = (path: string, body: unknown, signal: AbortSignal) =>
  fetch(path, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

const errorCode = async (response: Response): Promise<string | undefined> =>
  (await response.json().catch(() => null))?.code;

export async function createOrder(
  order: WhopOrder,
  availabilityToken: string,
  signal: AbortSignal,
): Promise<CreateOrderResult> {
  try {
    const { checkoutConfigurationId: _, ...request } = order;
    const response = await post(
      ORDERS_PATH,
      { ...request, availabilityToken },
      signal,
    );
    if (response.status === 409) return "inUse";
    if (response.status === 429) return "rate";
    if (response.status === 404 || response.status === 503)
      return "unavailable";
    if (response.status === 400)
      return (await errorCode(response)) === "invalid_checkout_availability"
        ? "invalidAvailability"
        : "error";
    if (response.status === 403)
      return (await errorCode(response)) === "demo_recipient_not_enabled"
        ? "recipientNotEnabled"
        : "error";
    if (response.status !== 200) return "error";
    const created = await response.json();
    // Un checkout de otro entorno o de otra orden nunca se monta.
    return created?.orderId === order.orderId &&
      created.environment === WHOP_ENVIRONMENT &&
      typeof created.checkoutConfigurationId === "string" &&
      /^ch_[A-Za-z0-9]+$/.test(created.checkoutConfigurationId)
      ? { checkoutConfigurationId: created.checkoutConfigurationId }
      : "error";
  } catch {
    return "error";
  }
}

export async function orderStatus(
  order: WhopOrder,
  signal: AbortSignal,
): Promise<OrderStatus> {
  try {
    const response = await post(
      `${ORDERS_PATH}/status`,
      { orderId: order.orderId, checkoutKey: order.checkoutKey },
      signal,
    );
    if (response.status === 404) return "notFound";
    if (response.status !== 200) return "error";
    const view = await response.json();
    if (view?.status === "pending" || view?.status === "review")
      return { status: view.status };
    const receipt = view?.receipt;
    return view?.status === "paid" &&
      receipt?.paymentId === order.orderId &&
      typeof receipt.supportReference === "string" &&
      /^AW-[0-9]{6,19}$/.test(receipt.supportReference)
      ? {
          status: "paid",
          supportReference: receipt.supportReference,
          activationUrl: safeActivationUrl(receipt.activationUrl),
        }
      : "error";
  } catch {
    return "error";
  }
}

/** Solo un enlace de activación de este mismo sitio puede abrirse desde el recibo. */
function safeActivationUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.origin === window.location.origin ? url.href : null;
  } catch {
    return null;
  }
}

export function saveOrder(order: WhopOrder): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(order));
  } catch {
    // Sin almacenamiento la compra sigue; solo no se retoma tras un paso externo.
  }
}

export function loadOrder(): WhopOrder | null {
  try {
    const order = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    return typeof order?.orderId === "string" &&
      typeof order.checkoutKey === "string" &&
      (order.plan === "annual" || order.plan === "monthly") &&
      typeof order.email === "string" &&
      typeof order.memberName === "string" &&
      (order.language === "es" || order.language === "en")
      ? order
      : null;
  } catch {
    return null;
  }
}

export function clearOrder(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nada que limpiar.
  }
}

/** Lee y quita de la URL el resultado que Whop añade al volver de un paso externo. */
export function readReturnStatus(): ReturnStatus {
  // El checkout embebido añade `payment` y `status`; la redirección del plan,
  // `payment_id` y `status=success`. Ninguno prueba el pago: solo indica qué consultar.
  const params = new URL(window.location.href).searchParams;
  if (!params.has("payment") && !params.has("payment_id")) return null;
  const status = params.get("status");
  if (status === "succeeded" || status === "success") return "succeeded";
  return status === "canceled" ? "canceled" : "failed";
}

/** Quita el resultado de la URL para que recargar no lo repita. */
export function clearReturnParams(): void {
  const url = new URL(window.location.href);
  for (const key of ["payment", "payment_id", "receipt_id", "status", "checkout_status", "state_id"])
    url.searchParams.delete(key);
  window.history.replaceState(window.history.state, "", url);
}

/** Whop solo acepta https, o http en localhost. Sin retorno, el pago termina en la página. */
export function returnUrl(): string | undefined {
  const { protocol, hostname, origin, pathname } = window.location;
  return protocol === "https:" || hostname === "localhost"
    ? `${origin}${pathname}`
    : undefined;
}
