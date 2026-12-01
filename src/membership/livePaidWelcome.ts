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

export type LiveCheckoutResult = { supportReference: string } | "recipientNotEnabled" | "rate" | "paymentError";

export async function requestLivePaidWelcome(
  attempt: LiveCheckoutAttempt,
  proof: string | undefined,
  signal: AbortSignal,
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
      body: JSON.stringify(attempt),
      signal,
    });
    if (response.status === 429) return "rate";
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
