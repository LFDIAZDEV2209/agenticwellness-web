// Comprobación del correo del checkout público de demostración. Mismo origen
// (proxy de Vite en desarrollo, CloudFront en producción), sin cookies ni
// referer. El token de disponibilidad vive solo en memoria.
const AVAILABILITY_PATH = "/api/auth/paid-activation/demo/checkout/availability";

/**
 * Resultado de la comprobación del correo. `inUse` cubre tanto una cuenta
 * existente como un pago pendiente de activación: la UI no los distingue.
 */
export type AvailabilityResult =
  | { inUse: true }
  | { inUse: false; availabilityToken: string }
  | "invalid"
  | "recipientNotEnabled"
  | "rate"
  | "error";

export async function checkCheckoutEmail(email: string, signal: AbortSignal): Promise<AvailabilityResult> {
  try {
    const response = await fetch(AVAILABILITY_PATH, {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      signal,
    });
    if (response.status === 400) return "invalid";
    if (response.status === 429) return "rate";
    if (response.status === 403) {
      const error = await response.json().catch(() => null);
      return error?.code === "demo_recipient_not_enabled" ? "recipientNotEnabled" : "error";
    }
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
