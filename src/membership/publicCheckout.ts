import type { PlanId } from "./data";

// Verificación de correo del checkout público de demostración. Siempre mismo
// origen (rutas relativas: proxy de Vite en desarrollo, CloudFront en
// producción), sin cookies ni referer. El token vive solo en memoria.
const BASE = "/api/auth/paid-activation/demo/checkout";
const CONFIRM_PATH = "/api/auth/paid-activation/demo/confirm-public";

/** Build público: la verificación de correo manda sobre cualquier otro checkout. */
export const PUBLIC_CHECKOUT = import.meta.env.VITE_PUBLIC_DEMO_WELCOME === "true";

export type CheckoutStatus = "eligible" | "active_membership" | "activation_pending";
export type StartResult = "sent" | "rate" | "error";
export type StatusResult = { status: CheckoutStatus; email: string } | "invalid" | "error";
export type RecoverResult = "sent" | "rate" | "changed" | "error";

const STATUSES: readonly string[] = ["eligible", "active_membership", "activation_pending"];

function post(path: string, body: unknown, signal: AbortSignal) {
  return fetch(`${BASE}/${path}`, {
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

export async function startCheckoutVerification(
  email: string,
  language: "es" | "en",
  signal: AbortSignal,
): Promise<StartResult> {
  try {
    const response = await post("start", { email, language }, signal);
    if (response.status === 202) return "sent";
    if (response.status === 429) return "rate";
    return "error";
  } catch {
    return "error";
  }
}

export async function readCheckoutStatus(
  verificationToken: string,
  signal: AbortSignal,
): Promise<StatusResult> {
  try {
    const response = await post("status", { verificationToken }, signal);
    if (response.status === 400) {
      const error = await response.json().catch(() => null);
      return error?.code === "invalid_checkout_verification" ? "invalid" : "error";
    }
    if (response.status !== 200) return "error";
    const result = await response.json();
    return STATUSES.includes(result?.status) && typeof result.email === "string" && result.email.includes("@")
      ? { status: result.status as CheckoutStatus, email: result.email }
      : "error";
  } catch {
    return "error";
  }
}

export async function recoverCheckoutAccess(
  verificationToken: string,
  signal: AbortSignal,
): Promise<RecoverResult> {
  try {
    const response = await post("recover", { verificationToken }, signal);
    if (response.status === 202) return "sent";
    if (response.status === 429) return "rate";
    if (response.status === 409) return "changed";
    return "error";
  } catch {
    return "error";
  }
}

export interface PublicCheckoutAttempt {
  paymentId: string;
  plan: PlanId;
  email: string;
  language: "es" | "en";
  trial: false;
  checkoutKey: string;
}

export type ConfirmResult =
  | { supportReference: string; plan: PlanId }
  | "recipientNotEnabled"
  | "rate"
  | "changed"
  | "invalidVerification"
  | "paymentError";

/**
 * Pago simulado del checkout público. Solo va a confirm-public, siempre con el
 * token de verificación y nunca con la clave privada ni los datos de tarjeta.
 */
export async function confirmPublicCheckout(
  attempt: PublicCheckoutAttempt,
  verificationToken: string,
  signal: AbortSignal,
): Promise<ConfirmResult> {
  try {
    const response = await fetch(CONFIRM_PATH, {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...attempt, verificationToken }),
      signal,
    });
    if (response.status === 429) return "rate";
    // La membresía cambió entre la verificación y la confirmación: sin recibo.
    if (response.status === 409) return "changed";
    if (response.status === 400) {
      // El enlace venció o ya no es válido: hay que pedir otro.
      const error = await response.json().catch(() => null);
      return error?.code === "invalid_checkout_verification" ? "invalidVerification" : "paymentError";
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
