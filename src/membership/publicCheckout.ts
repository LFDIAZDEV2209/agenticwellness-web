import type { PlanId } from "./data";

// Checkout público de demostración. Siempre mismo origen (rutas relativas:
// proxy de Vite en desarrollo, CloudFront en producción), sin cookies ni
// referer. El token de disponibilidad vive solo en memoria.
const AVAILABILITY_PATH = "/api/auth/paid-activation/demo/checkout/availability";
const CONFIRM_PATH = "/api/auth/paid-activation/demo/confirm-public";

/** Build público: el checkout comprueba el correo antes del pago simulado. */
export const PUBLIC_CHECKOUT = import.meta.env.VITE_PUBLIC_DEMO_WELCOME === "true";

/**
 * Resultado de la comprobación del correo. `inUse` cubre tanto una cuenta
 * existente como un pago pendiente de activación: la UI no los distingue.
 */
export type AvailabilityResult =
  | { inUse: true }
  | { inUse: false; availabilityToken: string }
  | "invalid"
  | "rate"
  | "error";

function post(path: string, body: unknown, signal: AbortSignal) {
  return fetch(path, {
    method: "POST",
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "no-referrer",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
}

export async function checkCheckoutEmail(email: string, signal: AbortSignal): Promise<AvailabilityResult> {
  try {
    const response = await post(AVAILABILITY_PATH, { email }, signal);
    if (response.status === 400) return "invalid";
    if (response.status === 429) return "rate";
    if (response.status !== 200) return "error";
    const result = await response.json();
    if (result?.inUse === true) return { inUse: true };
    return result?.inUse === false && typeof result.availabilityToken === "string" && result.availabilityToken
      ? { inUse: false, availabilityToken: result.availabilityToken }
      : "error";
  } catch {
    return "error";
  }
}

export interface PublicCheckoutAttempt {
  paymentId: string;
  plan: PlanId;
  email: string;
  /** Nombre completo recortado; Auth lo guarda como nombre de contacto. */
  memberName: string;
  language: "es" | "en";
  trial: false;
  checkoutKey: string;
}

export type ConfirmResult =
  | { supportReference: string; plan: PlanId }
  | "recipientNotEnabled"
  | "rate"
  | "inUse"
  | "invalidAvailability"
  | "paymentError";

/**
 * Pago simulado del checkout público. Solo va a confirm-public, siempre con el
 * token de disponibilidad y nunca con la clave privada ni los datos de tarjeta.
 */
export async function confirmPublicCheckout(
  attempt: PublicCheckoutAttempt,
  availabilityToken: string,
  signal: AbortSignal,
): Promise<ConfirmResult> {
  try {
    const response = await post(CONFIRM_PATH, { ...attempt, availabilityToken }, signal);
    if (response.status === 429) return "rate";
    // El correo pasó a estar en uso entre la comprobación y la confirmación: sin recibo.
    if (response.status === 409) return "inUse";
    if (response.status === 400) {
      // La comprobación venció o ya no corresponde: se vuelve a comprobar.
      const error = await response.json().catch(() => null);
      return error?.code === "invalid_checkout_availability" ? "invalidAvailability" : "paymentError";
    }
    if (response.status === 403) {
      const error = await response.json().catch(() => null);
      return error?.code === "demo_recipient_not_enabled" ? "recipientNotEnabled" : "paymentError";
    }
    if (response.status !== 202) return "paymentError";
    const receipt = await response.json();
    return receipt?.paymentId === attempt.paymentId &&
      receipt.plan === attempt.plan &&
      receipt.membershipStatus === "active" &&
      receipt.membershipPaid === true &&
      typeof receipt.supportReference === "string" &&
      /^AW-[0-9]{6,19}$/.test(receipt.supportReference)
      ? { supportReference: receipt.supportReference, plan: attempt.plan }
      : "paymentError";
  } catch {
    return "paymentError";
  }
}
