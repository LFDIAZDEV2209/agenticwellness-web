import type { PlanId } from "./data";

export interface LiveCheckoutAttempt {
  paymentId: string;
  plan: PlanId;
  email: string;
  memberName: string;
  language: "es" | "en";
  trial: false;
  checkoutKey: string;
}

export type LiveCheckoutResult =
  | { supportReference: string }
  | "recipientNotEnabled"
  | "rate"
  | "inUse"
  | "invalidAvailability"
  | "paymentError";

export async function requestLivePaidWelcome(
  attempt: LiveCheckoutAttempt,
  proof: string | undefined,
  signal: AbortSignal,
  // Solo el checkout público lo envía, y solo a confirm-public.
  availabilityToken?: string,
): Promise<LiveCheckoutResult> {
  try {
    const path = proof ? "confirm" : "confirm-public";
    const response = await fetch(`/api/auth/paid-activation/demo/${path}`, {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: {
        "Content-Type": "application/json",
        ...(proof ? { "X-Wellness-Checkout-Test": proof } : {}),
      },
      body: JSON.stringify(!proof && availabilityToken ? { ...attempt, availabilityToken } : attempt),
      signal,
    });
    if (response.status === 429) return "rate";
    if (!proof && availabilityToken) {
      // El correo pasó a estar en uso entre la comprobación y la confirmación: sin recibo.
      if (response.status === 409) return "inUse";
      if (response.status === 400) {
        // La comprobación venció o ya no corresponde: se vuelve a comprobar.
        const error = await response.json().catch(() => null);
        if (error?.code === "invalid_checkout_availability") return "invalidAvailability";
      }
    }
    if (response.status === 403) {
      const error = await response.json();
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
      ? { supportReference: receipt.supportReference }
      : "paymentError";
  } catch {
    return "paymentError";
  }
}
