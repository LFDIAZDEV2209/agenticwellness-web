// Verificación de correo del checkout público de demostración. Mismo origen,
// sin cookies ni referer. El token de verificación vive solo en memoria.
const BASE = "/api/auth/paid-activation/demo/checkout";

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
