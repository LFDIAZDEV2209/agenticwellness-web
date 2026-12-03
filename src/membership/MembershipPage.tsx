import { useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { usePreferences } from "../i18n/usePreferences";
import { ROUTES, navigate } from "../router";
import { whatsappUrl } from "../config/contact";
import { Icon } from "../components/Icon";
import { BrandMark } from "../components/BrandMark";
import { CHECKOUT_URL, PLANS, selectionReference, totalsOf, usd } from "./data";
import type { PlanId } from "./data";
import { membershipContent } from "./content";
import { EMPTY_CARD, MockCardFields, focusFirstInvalid, invalidCardFields } from "./MockCardFields";
import type { MockCard } from "./MockCardFields";
import {
  activateDemoMembership,
  currentDemoStatus,
  readDemoMembership,
  renewDemoMembership,
  saveDemoMembership,
} from "./demoMembership";
import type { DemoMembership } from "./demoMembership";
import {
  getPaidDemoReceipt,
  paidActivationDemoConfigured,
  paidActivationStaging,
  postPaidDemo,
  postMembershipEvent,
  readPaidDemoAttempt,
  readPaidDemoReceipt,
  savePaidDemoAttempt,
} from "./paidActivationDemo";
import type { MembershipEvent, MembershipEventKind, PaidDemoReceipt } from "./paidActivationDemo";
import { PUBLIC_CHECKOUT, checkCheckoutEmail, confirmPublicCheckout } from "./publicCheckout";
import type { ConfirmResult, PublicCheckoutAttempt } from "./publicCheckout";
import "../styles/membership.css";

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Anima el monto del resumen con interpolación suave (respeta reduce). */
function useCountUp(target: number): number {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    current.current = value;
  }, [value]);
  useEffect(() => {
    if (current.current === target || prefersReducedMotion()) {
      setValue(target);
      return;
    }
    const from = current.current;
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / 480);
      setValue(from + (target - from) * (1 - (1 - p) ** 3));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return value;
}

/* ------------------------------------------------------------------ */
/* Piezas de UI                                                        */
/* ------------------------------------------------------------------ */

type CardForm = {
  name: string;
  email: string;
};

const EMPTY_FORM: CardForm = {
  name: "",
  email: "",
};

type Step = "plan" | "checkout" | "processing" | "done";
type PaidDemoConfirmation = {
  paymentId: string;
  email: string;
  plan: PlanId;
  language: "es" | "en";
  checkoutKey: string;
  trial: boolean;
};
type PaidDemoError = "paymentError" | "recipientNotEnabled" | "resendError" | "rate" | "eventError" | "eventConflict";
type PaidDemoFeedback =
  | { kind: "idle" | "busy" | "recovering" | "resent" }
  | { kind: "error"; message: PaidDemoError };

/** Token opaco de un enlace de verificación antiguo; el checkout ya no lo usa. */
export type CheckoutTokenArrival = { value: string | null };

/**
 * Comprobación del correo del checkout público, siempre ligada al correo
 * exacto que se comprobó. `available` no se muestra: solo habilita el pago.
 */
type Availability =
  | { kind: "idle" }
  | { kind: "checking" | "inUse" | "invalid" | "retry"; email: string }
  | { kind: "available"; email: string; token: string };

type PublicError = Exclude<Extract<ConfirmResult, string>, "inUse" | "invalidAvailability">;
type PublicReceipt = Exclude<ConfirmResult, string>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REQUEST_TIMEOUT_MS = 15_000;
const AVAILABILITY_DEBOUNCE_MS = 600;
const AVAILABILITY_RETRY_MS = 4_000;

const STEP_ORDER: Step[] = ["plan", "checkout", "processing", "done"];
const PROCESS_STAGE_MS = 900;
// Con el flag público el checkout comprueba el correo y tiene prioridad sobre
// la demo conectada de staging y la simulación local: el pago simulado solo se
// confirma con un correo disponible y solo se envía a confirm-public.
const publicCheckout = PUBLIC_CHECKOUT && !CHECKOUT_URL;
const showPaidActivationDemo = paidActivationDemoConfigured && !publicCheckout;

function SectionHead({
  index,
  title,
  hint,
  id,
}: {
  index: string;
  title: string;
  hint?: string;
  id?: string;
}) {
  return (
    <div className="m-section-head">
      <span className="m-section-index" aria-hidden="true">
        {index}
      </span>
      <div>
        <h3 id={id} tabIndex={id ? -1 : undefined}>
          {title}
        </h3>
        {hint && <p>{hint}</p>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Página                                                              */
/* ------------------------------------------------------------------ */

// Los enlaces antiguos (#checkoutToken=) se quitan de la URL antes de montar la
// página; el checkout ya no los necesita, así que solo se aceptan por compatibilidad.
export function MembershipPage(_props: { checkoutToken?: CheckoutTokenArrival } = {}) {
  const { language, theme, toggleLanguage, toggleTheme } = usePreferences();
  const c = membershipContent[language];
  const paidDescription = paidActivationStaging ? c.paidDemo.stagingDescription : c.paidDemo.description;
  const paidReceiptHint = paidActivationStaging ? c.paidDemo.stagingReceiptHint : c.paidDemo.receiptHint;

  const [demoMembership, setDemoMembership] = useState(() =>
    CHECKOUT_URL || showPaidActivationDemo || publicCheckout ? null : readDemoMembership(),
  );
  const [savedAttempt] = useState(() =>
    showPaidActivationDemo ? readPaidDemoAttempt() : null,
  );
  const [paidReceipt, setPaidReceipt] = useState<PaidDemoReceipt | null>(null);
  const [plan, setPlan] = useState<PlanId>(demoMembership?.plan ?? savedAttempt?.plan ?? "annual");
  const [step, setStep] = useState<Step>(demoMembership ? "done" : savedAttempt ? "checkout" : "plan");
  const [stage, setStage] = useState(0);
  const [form, setForm] = useState<CardForm>(EMPTY_FORM);
  // Tarjeta de demostración: solo en memoria, nunca se guarda ni se envía.
  const [card, setCard] = useState<MockCard>(EMPTY_CARD);
  const [cardErrors, setCardErrors] = useState<ReturnType<typeof invalidCardFields>>([]);
  const [paidFeedback, setPaidFeedback] = useState<PaidDemoFeedback>({
    kind: savedAttempt ? "recovering" : "idle",
  });
  const paidBusy = paidFeedback.kind === "busy" || paidFeedback.kind === "recovering";
  const paidError = paidFeedback.kind === "error" ? c.paidDemo[paidFeedback.message] : null;
  const demoStatus = demoMembership ? currentDemoStatus(demoMembership) : null;

  // Checkout público: token de disponibilidad, intento y recibo solo en memoria.
  const [availability, setAvailability] = useState<Availability>({ kind: "idle" });
  const [emailShowError, setEmailShowError] = useState(false);
  const [nameShowError, setNameShowError] = useState(false);
  // Pide enfocar el correo cuando el campo vuelva a estar habilitado.
  const [focusEmail, setFocusEmail] = useState(0);
  const [publicPaying, setPublicPaying] = useState(false);
  const [publicError, setPublicError] = useState<PublicError>();
  const [publicReceipt, setPublicReceipt] = useState<PublicReceipt | null>(null);
  // Código y enlace privados del recibo público: solo en memoria y solo aquí.
  const [codeCopy, setCodeCopy] = useState<"idle" | "copied" | "failed">("idle");
  const activation = publicReceipt?.activation;
  const availabilityRequest = useRef<AbortController | null>(null);
  const availabilityTimer = useRef<number | undefined>(undefined);
  const publicRequest = useRef<AbortController | null>(null);
  const publicAttempt = useRef<PublicCheckoutAttempt | null>(null);
  const publicPayingRef = useRef(false);
  const checkoutBusy = paidBusy || publicPaying;

  const paidAttempt = useRef(savedAttempt);
  const paidRequestPending = useRef(false);
  const pendingEvent = useRef<MembershipEvent | null>(null);
  const timers = useRef<number[]>([]);
  const firstRun = useRef(true);

  useEffect(() => {
    if (focusEmail) document.getElementById("m-email")?.focus();
  }, [focusEmail]);

  const totals = totalsOf({ plan });
  const dueToday = useCountUp(totals.dueToday);

  useEffect(() => {
    document.title = c.metaTitle;
  }, [c.metaTitle]);

  useEffect(() => {
    if (!savedAttempt) return;
    let active = true;

    async function recoverReceipt(paymentId: string) {
      try {
        const response = await getPaidDemoReceipt(paymentId);
        if (!active) return;
        if (response.status === 404) {
          setPaidFeedback({ kind: "idle" });
          return;
        }
        if (!response.ok) throw new Error("No se pudo recuperar el comprobante");
        const receipt = await readPaidDemoReceipt(response, paymentId);
        if (active) openPaidReceipt(receipt);
      } catch {
        if (active) setPaidFeedback({ kind: "error", message: "paymentError" });
      }
    }

    void recoverReceipt(savedAttempt.paymentId);
    return () => { active = false; };
  }, [savedAttempt]);

  // Al cambiar de paso se vuelve al inicio y se anuncia el título del paso.
  useEffect(() => {
    if (firstRun.current) {
      firstRun.current = false;
      return;
    }
    if (step === "processing") return;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
    document.getElementById("m-step-heading")?.focus({ preventScroll: true });
  }, [step]);

  // Limpieza de los temporizadores y las solicitudes al desmontar.
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      window.clearTimeout(availabilityTimer.current);
      availabilityRequest.current?.abort();
      availabilityRequest.current = null;
      publicRequest.current?.abort();
      publicRequest.current = null;
    },
    [],
  );

  const summaryRows =
    plan === "annual"
      ? [
          {
            label: c.summary.planAnnual,
            value: `${usd(totals.planYear)} ${c.sections.recurring}`,
          },
          {
            label: c.summary.equivalentRow,
            value: `${usd(totals.monthly)} ${c.sections.recurringMonth}`,
            faint: true,
          },
          {
            label: c.summary.monthlyYearRow,
            value: `${usd(totals.monthlyTotal)} ${c.sections.recurring}`,
            faint: true,
          },
          {
            label: c.summary.taxesRow,
            value: c.summary.taxesHint,
            faint: true,
          },
        ]
      : [
          {
            label: c.summary.planMonthly,
            value: `${usd(totals.monthly)} ${c.sections.recurringMonth}`,
          },
          {
            label: c.summary.monthlyYearRow,
            value: `${usd(totals.monthlyTotal)} ${c.sections.recurring}`,
            faint: true,
          },
          {
            label: c.summary.annualRow,
            value: `${usd(totals.annualTotal)} (${usd(totals.annualTotal / 12)} ${c.sections.recurringMonth})`,
            faint: true,
          },
          {
            label: c.summary.taxesRow,
            value: c.summary.taxesHint,
            faint: true,
          },
        ];

  const goCheckout = () => {
    setStep("checkout");
  };
  const clearCard = () => {
    setCard(EMPTY_CARD);
    setCardErrors([]);
  };
  /** Valida la tarjeta de demostración; si falla, marca y enfoca el primer campo. */
  const cardBlocksPayment = () => {
    const invalid = invalidCardFields(card);
    setCardErrors(invalid);
    focusFirstInvalid(invalid);
    return invalid.length > 0;
  };
  const goBack = () => {
    if (paidRequestPending.current || paidBusy || publicPayingRef.current) return;
    setPublicReceipt(null);
    if (showPaidActivationDemo && paidReceipt) {
      savePaidDemoAttempt(null);
      setPaidReceipt(null);
      setForm(EMPTY_FORM);
      paidAttempt.current = null;
    }
    clearCard();
    setPaidFeedback({ kind: "idle" });
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setStage(0);
    setStep("plan");
  };

  /* ---------------- Checkout público: disponibilidad del correo ---------------- */

  const publicName = form.name.trim();
  const publicNameOk = publicName.length >= 2;
  const nameError = nameShowError && !publicNameOk;
  const publicEmail = form.email.trim();
  const publicEmailOk = EMAIL_PATTERN.test(publicEmail);
  // Solo cuenta la comprobación del correo que está escrito ahora mismo.
  const current = availability.kind !== "idle" && availability.email === publicEmail ? availability : null;
  const availableToken = current?.kind === "available" ? current.token : null;
  const emailInUse = current?.kind === "inUse";
  const emailFormatError = publicEmail !== "" && ((emailShowError && !publicEmailOk) || current?.kind === "invalid");

  const cancelAvailability = () => {
    window.clearTimeout(availabilityTimer.current);
    availabilityTimer.current = undefined;
    availabilityRequest.current?.abort();
    availabilityRequest.current = null;
  };

  /** Una sola comprobación en curso; las respuestas de un correo anterior se ignoran. */
  const checkAvailability = async (email: string) => {
    cancelAvailability();
    const controller = new AbortController();
    availabilityRequest.current = controller;
    setAvailability({ kind: "checking", email });
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const result = await checkCheckoutEmail(email, controller.signal);
    window.clearTimeout(timeout);
    if (availabilityRequest.current !== controller) return;
    availabilityRequest.current = null;
    if (result === "rate" || result === "error") {
      // Límite de frecuencia, red o tiempo agotado: se reintenta solo, sin pagar.
      setAvailability({ kind: "retry", email });
      availabilityTimer.current = window.setTimeout(() => void checkAvailability(email), AVAILABILITY_RETRY_MS);
      return;
    }
    if (result === "invalid") setAvailability({ kind: "invalid", email });
    else if (result.inUse) setAvailability({ kind: "inUse", email });
    else setAvailability({ kind: "available", email, token: result.availabilityToken });
  };

  const onPublicEmailChange = (value: string) => {
    setForm((previous) => ({ ...previous, email: value }));
    setEmailShowError(false);
    setPublicError(undefined);
    const email = value.trim();
    if (current?.email === email) return;
    cancelAvailability();
    setAvailability({ kind: "idle" });
    if (EMAIL_PATTERN.test(email)) {
      availabilityTimer.current = window.setTimeout(() => void checkAvailability(email), AVAILABILITY_DEBOUNCE_MS);
    }
  };

  const onPublicEmailBlur = () => {
    if (!publicEmailOk) {
      if (publicEmail) setEmailShowError(true);
      return;
    }
    // Al salir del campo se comprueba ya, salvo que ese correo esté resuelto o en curso.
    if (current && current.kind !== "retry") return;
    void checkAvailability(publicEmail);
  };

  const confirmPublic = async (token: string) => {
    if (typeof crypto.randomUUID !== "function") {
      setPublicError("paymentError");
      return;
    }
    publicPayingRef.current = true;
    setPublicPaying(true);
    setPublicError(undefined);
    const email = publicEmail;
    const memberName = publicName;
    const previous = publicAttempt.current;
    // Repetir exactamente el mismo intento si se perdió la respuesta; si cambian
    // el nombre, el correo o el plan, es un intento nuevo.
    const attempt: PublicCheckoutAttempt =
      previous?.email === email && previous.memberName === memberName && previous.plan === plan
        ? previous
        : {
            paymentId: crypto.randomUUID(),
            plan,
            email,
            memberName,
            language,
            trial: false,
            checkoutKey: crypto.randomUUID(),
          };
    publicAttempt.current = attempt;
    const controller = new AbortController();
    publicRequest.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const result = await confirmPublicCheckout(attempt, token, controller.signal);
    window.clearTimeout(timeout);
    if (publicRequest.current !== controller) return;
    publicRequest.current = null;
    publicPayingRef.current = false;
    setPublicPaying(false);
    if (result === "inUse") {
      // El correo pasó a estar en uso: sin recibo; se conservan nombre, plan y tarjeta.
      publicAttempt.current = null;
      cancelAvailability();
      setAvailability({ kind: "inUse", email });
      setFocusEmail((n) => n + 1);
      return;
    }
    if (result === "invalidAvailability") {
      // La comprobación venció: se repite en silencio y el usuario vuelve a confirmar.
      void checkAvailability(email);
      return;
    }
    if (typeof result === "string") {
      setPublicError(result);
      return;
    }
    publicAttempt.current = null;
    cancelAvailability();
    setAvailability({ kind: "idle" });
    clearCard();
    setForm(EMPTY_FORM);
    setCodeCopy("idle");
    setPublicReceipt(result);
    setStep("done");
  };

  const copyActivationCode = async () => {
    if (!activation) return;
    try {
      await navigator.clipboard.writeText(activation.code);
      setCodeCopy("copied");
    } catch {
      setCodeCopy("failed");
    }
  };

  const selectionText =
    plan === "annual"
      ? `${c.summary.planAnnual} (${usd(totals.planYear)} ${c.sections.recurring})`
      : `${c.summary.planMonthly} (${usd(totals.monthly)} ${c.sections.recurringMonth})`;

  const updateDemoMembership = (next: DemoMembership) => {
    setDemoMembership(next);
    saveDemoMembership(next);
  };

  const startProcessing = () => {
    if (timers.current.length > 0) return;
    clearCard();
    setStage(0);
    setStep("processing");
    for (let i = 1; i <= 3; i++) {
      timers.current.push(
        window.setTimeout(() => setStage(i), i * PROCESS_STAGE_MS),
      );
    }
    timers.current.push(window.setTimeout(() => {
      timers.current = [];
      updateDemoMembership(activateDemoMembership(plan));
      setStep("done");
    }, 3 * PROCESS_STAGE_MS + 400));
  };

  function openPaidReceipt(receipt: PaidDemoReceipt) {
    const { paymentId, plan: settledPlan } = receipt;
    const checkoutKey = paidAttempt.current?.paymentId === paymentId ? paidAttempt.current.checkoutKey : undefined;
    paidAttempt.current = { paymentId, plan: settledPlan, checkoutKey };
    savePaidDemoAttempt(paidAttempt.current);
    setPaidReceipt(receipt);
    setPlan(settledPlan);
    setForm(EMPTY_FORM);
    clearCard();
    setPaidFeedback({ kind: "idle" });
    setStep("done");
  }

  async function sendPaidRequest(request:
    | { action: "confirm"; body: PaidDemoConfirmation }
    | { action: "resend"; body: { paymentId: string; checkoutKey?: string } },
  ) {
    if (paidRequestPending.current) return;
    paidRequestPending.current = true;
    setPaidFeedback({ kind: "busy" });
    const { action, body } = request;
    const failure = action === "confirm" ? "paymentError" : "resendError";
    try {
      const response = await postPaidDemo(action, body);
      if (response.status !== 202) {
        const result = response.status === 403 && action === "confirm"
          ? await response.json().catch(() => null) as { code?: string } | null : null;
        setPaidFeedback({
          kind: "error",
          message: result?.code === "demo_recipient_not_enabled" ? "recipientNotEnabled" : response.status === 429 ? "rate" : failure,
        });
        return;
      }
      if (action === "resend") {
        setPaidFeedback({ kind: "resent" });
        return;
      }
      openPaidReceipt(await readPaidDemoReceipt(response, body.paymentId));
    } catch {
      setPaidFeedback({ kind: "error", message: failure });
    } finally {
      paidRequestPending.current = false;
    }
  }

  async function applyMembershipEvent(kind: MembershipEventKind) {
    const checkoutKey = paidAttempt.current?.checkoutKey;
    if (!paidReceipt || !checkoutKey || paidRequestPending.current) return;
    paidRequestPending.current = true;
    setPaidFeedback({ kind: "busy" });
    const { paymentId, membershipRevision: expectedRevision } = paidReceipt;
    let event = pendingEvent.current;
    if (!event || event.kind !== kind || event.paymentId !== paymentId || event.expectedRevision !== expectedRevision) {
      event = { paymentId, checkoutKey, kind, expectedRevision, eventId: crypto.randomUUID() };
      pendingEvent.current = event;
    }
    try {
      const response = await postMembershipEvent(event);
      if (response.status === 409) {
        pendingEvent.current = null;
        const refreshed = await getPaidDemoReceipt(paymentId);
        if (refreshed.ok) openPaidReceipt(await readPaidDemoReceipt(refreshed, paymentId));
        setPaidFeedback({ kind: "error", message: "eventConflict" });
      } else if (response.ok) {
        openPaidReceipt(await readPaidDemoReceipt(response, paymentId));
        pendingEvent.current = null;
      } else {
        setPaidFeedback({ kind: "error", message: response.status === 429 ? "rate" : "eventError" });
      }
    } catch {
      setPaidFeedback({ kind: "error", message: "eventError" });
    } finally {
      paidRequestPending.current = false;
    }
  }

  const onPay = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (publicCheckout) {
      // Solo con el correo actual comprobado y disponible; la tarjeta nunca se envía.
      if (publicPayingRef.current) return;
      // Como el formulario original: se marcan todos los campos y se enfoca el primero.
      const invalidCard = invalidCardFields(card);
      setNameShowError(!publicNameOk);
      setEmailShowError(!publicEmailOk);
      setCardErrors(invalidCard);
      if (!publicNameOk) {
        document.getElementById("m-name")?.focus();
        return;
      }
      if (!publicEmailOk) {
        document.getElementById("m-email")?.focus();
        return;
      }
      if (!availableToken) return;
      if (invalidCard.length) {
        focusFirstInvalid(invalidCard);
        return;
      }
      void confirmPublic(availableToken);
      return;
    }
    if (showPaidActivationDemo) {
      if (paidRequestPending.current || paidBusy) return;
      const email = form.email.trim();
      const trial = ((event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null)?.value === "trial";
      // El pago simulado exige una tarjeta de demostración válida (Luhn); la prueba no la necesita.
      // La tarjeta nunca forma parte del cuerpo enviado.
      if (trial) setCardErrors([]);
      else if (cardBlocksPayment()) return;
      try {
        const paymentId = paidAttempt.current?.paymentId ?? crypto.randomUUID();
        const checkoutKey = paidAttempt.current?.checkoutKey ?? crypto.randomUUID();
        // La referencia y su autorización sobreviven a una respuesta perdida.
        paidAttempt.current = { paymentId, plan, checkoutKey };
        savePaidDemoAttempt(paidAttempt.current);
        void sendPaidRequest({ action: "confirm", body: { paymentId, email, plan, language, trial, checkoutKey } });
      } catch {
        setPaidFeedback({ kind: "error", message: "paymentError" });
      }
      return;
    }
    if (CHECKOUT_URL) {
      // Pasarela alojada: la tarjeta se ingresa solo en el proveedor; aquí únicamente viaja el plan.
      const url = `${CHECKOUT_URL}${CHECKOUT_URL.includes("?") ? "&" : "?"}client_reference_id=${encodeURIComponent(selectionReference({ plan }))}`;
      window.location.assign(url);
      return;
    }
    if (cardBlocksPayment()) return;
    startProcessing();
  };

  const whatsappMessage = c.whatsappMessage(
    selectionText,
    usd(totals.dueToday),
  );

  /* ---------------- Cabezal de pasos ---------------- */

  const stepper = (
    <ol className="m-stepper" aria-label={c.stepper[0]}>
      {c.stepper.map((label, i) => {
        const current = STEP_ORDER.indexOf(step);
        const state =
          i < current ? "is-done" : i === current ? "is-active" : "is-todo";
        const clickable = i === 0 && step === "checkout";
        return (
          <li key={label} className={`m-step-item ${state}`}>
            {clickable ? (
              <button type="button" className="m-step-btn" onClick={goBack}>
                <span className="m-step-dot">
                  <Icon name="check" size={13} />
                </span>
                <span>{label}</span>
              </button>
            ) : (
              <span
                className="m-step-label"
                aria-current={i === current ? "step" : undefined}
              >
                <span className="m-step-dot">
                  {i < current ? <Icon name="check" size={13} /> : i + 1}
                </span>
                <span>{label}</span>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );

  const summaryCard = (
    <aside className="m-summary" aria-label={c.summary.title}>
      <div className="m-summary-head">
        <Icon name="sparkles" size={16} />
        <h2>{c.summary.title}</h2>
        <span className="m-demo-chip">DEMO</span>
      </div>
      <p className="m-total" aria-live="polite">
        <strong>{usd(dueToday)}</strong>
        <small>
          {plan === "annual" ? c.summary.dueAnnual : c.summary.dueMonthly}
        </small>
      </p>
      {plan === "annual" ? (
        <p className="m-save-chip">
          {c.summary.savingsRow}: <strong>{usd(totals.savings)}</strong>{" "}
          {c.sections.recurring}
        </p>
      ) : (
        <p className="m-save-chip ghost">
          {c.summary.planAnnual}: <strong>{usd(totals.annualTotal)}</strong>{" "}
          {c.sections.recurring}
        </p>
      )}
      <div className="m-rows">
        {summaryRows.map((row) => (
          <div className="m-row" key={row.label}>
            <span>{row.label}</span>
            <b className={row.faint ? "m-faint" : ""}>{row.value}</b>
          </div>
        ))}
      </div>
      {step === "plan" ? (
        <button className="button m-cta" type="button" onClick={goCheckout}>
          {CHECKOUT_URL ? c.summary.continue : c.simulation.continue}
          <Icon name="arrow" size={18} />
        </button>
      ) : null}
      <p className="m-secure">
        <Icon name={step === "plan" ? "lock" : "info"} size={14} />
        {step === "plan" ? c.summary.secure : c.summary.demo}
      </p>
    </aside>
  );

  const planStep = (
    <div className="m-step" key="plan">
      <section className="m-card">
        <SectionHead id="m-step-heading" index="1" title={c.sections.plan} />
        <div
          className="m-plan-grid"
          role="radiogroup"
          aria-label={c.sections.plan}
        >
          {(["annual", "monthly"] as const).map((id) => {
            const info = PLANS[id];
            const selected = plan === id;
            return (
              <label key={id} className={`m-plan${selected ? " is-on" : ""}`}>
                <input
                  type="radio"
                  name="m-plan"
                  value={id}
                  className="m-sr"
                  checked={selected}
                  onChange={() => setPlan(id)}
                />
                <span className="m-plan-badge">
                  {id === "annual" ? (
                    <Icon name="sparkles" size={13} />
                  ) : (
                    <Icon name="sunrise" size={13} />
                  )}
                  {c.plans[id].badge}
                </span>
                <strong>{c.plans[id].name}</strong>
                <span className="m-plan-price">
                  {usd(info.fullYear / 12)}
                  <small>{c.plans.perMonth}</small>
                </span>
                <span className="m-plan-sub">
                  {usd(info.fullYear)} {c.sections.recurring}
                </span>
                <span className="m-plan-note">{c.plans[id].note}</span>
                <span className="m-check-mark" aria-hidden="true">
                  <Icon name="check" size={12} />
                </span>
              </label>
            );
          })}
        </div>
      </section>

      <section className="m-card">
        <SectionHead
          index="2"
          title={c.sections.included}
          hint={c.sections.includedHint}
        />
        <div className="m-core-grid">
          {c.core.map((m) => (
            <article className="m-core-item" key={m.id}>
              <span className="m-core-tag">{c.sections.includedTag}</span>
              <span className="m-icon-tile">
                <Icon name={m.icon} size={20} />
              </span>
              <h4>{m.name}</h4>
              <p>{m.description}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );

  const checkoutStep = (
    <div className="m-step" key="checkout">
      <form
        className="m-card m-checkout"
        onSubmit={onPay}
        noValidate={!showPaidActivationDemo}
        aria-busy={checkoutBusy}
      >
        <button type="button" className="m-back" onClick={goBack} disabled={checkoutBusy}>
          {c.checkout.back}
          <Icon name="chevron" size={16} />
        </button>
        <p className="m-step-eyebrow">
          <span className="m-progress-dot" aria-hidden="true" />
          {c.checkout.eyebrow}
        </p>
        <h2 id="m-step-heading" tabIndex={-1}>
          {CHECKOUT_URL ? c.checkout.title : c.simulation.checkoutTitle}
        </h2>
        <p className="m-step-desc" id="m-checkout-description">
          {CHECKOUT_URL ? c.checkout.description
            : publicCheckout ? c.publicCheckout.description
              : showPaidActivationDemo ? paidDescription : c.simulation.checkoutDescription}
        </p>

        {showPaidActivationDemo && (
          <div className="m-field">
            <label htmlFor="m-paid-demo-email">{c.paidDemo.email}</label>
            <input
              id="m-paid-demo-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder={c.checkout.emailPlaceholder}
              maxLength={254}
              aria-describedby="m-checkout-description"
              required
              disabled={paidBusy}
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
            />
          </div>
        )}
        {publicCheckout && (
          <fieldset className="m-fieldset" disabled={publicPaying}>
            <legend>{c.checkout.contactTitle}</legend>
            <div className={`m-field${nameError ? " has-error" : ""}`}>
              <label htmlFor="m-name">{c.checkout.name}</label>
              <input
                id="m-name"
                name="name"
                autoComplete="name"
                maxLength={120}
                aria-invalid={nameError || undefined}
                aria-describedby="m-name-error"
                enterKeyHint="next"
                value={form.name}
                onChange={(event) => {
                  const name = event.target.value;
                  setForm((previous) => ({ ...previous, name }));
                  setNameShowError(false);
                  setPublicError(undefined);
                }}
              />
              <span className="m-error" id="m-name-error" role="alert">
                {nameError ? c.checkout.errorForm : ""}
              </span>
            </div>
            <div className={`m-field${emailInUse || emailFormatError ? " has-error" : ""}`}>
              <label htmlFor="m-email">{c.checkout.email}</label>
              <input
                id="m-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder={c.checkout.emailPlaceholder}
                maxLength={254}
                aria-describedby="m-email-error m-checkout-description"
                aria-invalid={emailInUse || emailFormatError || undefined}
                disabled={publicPaying}
                value={form.email}
                onChange={(event) => onPublicEmailChange(event.target.value)}
                onBlur={onPublicEmailBlur}
              />
              {/* Siempre presente para que los lectores de pantalla anuncien el cambio. */}
              <span className="m-error" id="m-email-error" role="alert">
                {emailInUse
                  ? c.publicCheckout.emailInUse
                  : emailFormatError
                    ? c.publicCheckout.emailError
                    : current?.kind === "retry"
                      ? c.publicCheckout.checkRetry
                      : ""}
              </span>
            </div>
          </fieldset>
        )}
        {/* La pasarela alojada (CHECKOUT_URL) recibe la tarjeta en su propia página: aquí no hay campos. */}
        {(showPaidActivationDemo || publicCheckout || !CHECKOUT_URL) && (
          <MockCardFields
            card={card}
            errors={cardErrors}
            disabled={checkoutBusy}
            copy={c.checkout}
            onChange={(next) => {
              setCard(next);
              setCardErrors([]);
            }}
          />
        )}

        {paidFeedback.kind === "recovering" && <p className="m-step-desc" role="status">{c.paidDemo.recovering}</p>}
        {paidError && <p className="m-step-desc" role="alert">{paidError}</p>}
        {publicError && <p className="m-step-desc" role="alert">{c.publicCheckout[publicError]}</p>}
        <button
          className="button m-cta"
          type="submit"
          disabled={checkoutBusy || (publicCheckout && !availableToken)}
          aria-busy={publicPaying || undefined}
        >
          {publicPaying ? <span className="m-inline-spinner" aria-hidden="true" /> : <Icon name="lock" size={16} />}
          {publicCheckout
            ? c.publicCheckout.confirm
            : showPaidActivationDemo
              ? c.paidDemo.confirm
              : `${CHECKOUT_URL ? c.checkout.pay : c.simulation.pay} ${usd(totals.dueToday)}`}
        </button>
        {showPaidActivationDemo && (
          <button className="m-ghost" type="submit" value="trial" disabled={paidBusy}>
            {c.paidDemo.startTrial}
          </button>
        )}
        {!showPaidActivationDemo && (
          <p className="m-secure">
            <Icon name="lock" size={14} />
            {CHECKOUT_URL ? c.checkout.secureNote : c.processing.note}
          </p>
        )}
        <a
          className="m-whatsapp-link"
          href={whatsappUrl(whatsappMessage)}
          target="_blank"
          rel="noopener noreferrer"
        >
          {c.checkout.whatsapp} <Icon name="diagonal" size={15} />
        </a>
      </form>
    </div>
  );


  const processingStep = (
    <div className="m-step" key="processing">
      <div className="m-card m-processing" aria-live="polite">
        <span className="m-spinner" aria-hidden="true" />
        <p className="m-step-eyebrow">{c.checkout.eyebrow}</p>
        <h2>{c.processing.title}</h2>
        <div
          className="m-progress"
          role="progressbar"
          aria-label={c.processing.title}
          aria-valuenow={stage}
          aria-valuemin={0}
          aria-valuemax={3}
        >
          <span style={{ inlineSize: `${Math.round((stage / 3) * 100)}%` }} />
        </div>
        <ol>
          {(CHECKOUT_URL ? c.processing.steps : c.simulation.steps).map((label, i) => (
            <li key={label} className={stage > i ? "is-on" : ""}>
              <span className="m-dot">
                <Icon name="check" size={12} />
              </span>
              {label}
            </li>
          ))}
        </ol>
        <p className="m-demo-note">{c.processing.note}</p>
      </div>
    </div>
  );

  const doneStep = (
    <div className="m-step" key="done">
      <div className="m-card m-done">
        {(demoStatus === "active" || publicReceipt) && (
          <span className="m-done-check" aria-hidden="true">
            <svg viewBox="0 0 64 64" fill="none" stroke="currentColor">
              <circle cx="32" cy="32" r="30" strokeWidth="3" />
              <path d="M20 33.5 28.5 42 45 24" strokeWidth="4" />
            </svg>
          </span>
        )}
        <p className="m-step-eyebrow">{c.done.eyebrow}</p>
        <h2 id="m-step-heading" tabIndex={-1}>
          {CHECKOUT_URL ? c.done.title
            : publicReceipt
              ? activation ? c.publicCheckout.activation.receiptTitle : c.publicCheckout.receiptTitle
              : paidReceipt?.membershipStatus === "active" ? c.paidDemo.receiptTitle : c.simulation.receiptTitle}
        </h2>
        {publicReceipt && (
          <>
            <p className="m-step-desc">
              {activation ? c.publicCheckout.activation.receiptHint : c.publicCheckout.receiptHint}
            </p>
            <div className="m-ref">
              <span>{c.publicCheckout.supportReference}</span>
              <strong>{publicReceipt.supportReference}</strong>
            </div>
            {activation && (
              <section className="m-activation" aria-labelledby="m-activation-title">
                <h3 id="m-activation-title">{c.publicCheckout.activation.title}</h3>
                <div className="m-activation-row">
                  <strong className="m-activation-code" translate="no" aria-describedby="m-activation-private">
                    {activation.code}
                  </strong>
                  <button className="m-activation-copy" type="button" onClick={() => void copyActivationCode()}>
                    <Icon name="copy" size={15} />
                    {c.publicCheckout.activation.copy}
                  </button>
                </div>
                <p className="m-activation-status" role="status">
                  {codeCopy === "copied"
                    ? c.publicCheckout.activation.copied
                    : codeCopy === "failed" ? c.publicCheckout.activation.copyFailed : ""}
                </p>
                {activation.expiresAt && (
                  <p className="m-activation-expires">
                    {c.publicCheckout.activation.expires(
                      new Intl.DateTimeFormat(language === "es" ? "es-CO" : "en-US", {
                        dateStyle: "medium",
                        timeStyle: "short",
                      }).format(activation.expiresAt),
                    )}
                  </p>
                )}
                <p id="m-activation-private" className="m-activation-private">
                  <Icon name="lock" size={14} />
                  {c.publicCheckout.activation.privateNote}
                </p>
                <p className="m-activation-manual">{c.publicCheckout.activation.manual}</p>
                {activation.url && (
                  <a
                    className="button m-activation-continue"
                    href={activation.url}
                    rel="noreferrer"
                    referrerPolicy="no-referrer"
                  >
                    {c.publicCheckout.activation.continueApp}
                    <Icon name="arrow" size={17} />
                  </a>
                )}
              </section>
            )}
          </>
        )}
        {showPaidActivationDemo && paidReceipt && (
          <>
            <p className="m-step-desc">
              {paidReceipt.membershipStatus === "active" ? paidReceiptHint : c.paidDemo.inactiveHint}
            </p>
            <section aria-label={c.simulation.statusLabel}>
              <dl className="m-paid-receipt">
                <div>
                  <dt>{c.sections.plan}</dt>
                  <dd>{paidReceipt.plan === "annual" ? c.summary.planAnnual : c.summary.planMonthly}</dd>
                </div>
                {paidReceipt.membershipPaid && (
                  <div>
                    <dt>{c.paidDemo.receiptAmount}</dt>
                    <dd>{usd(paidReceipt.amountCents / 100)}</dd>
                  </div>
                )}
                <div>
                  <dt>{c.simulation.statusCaption}</dt>
                  <dd role="status">{paidReceipt.membershipStatus === "trial"
                    ? c.paidDemo.trialStatus : c.simulation.status[paidReceipt.membershipStatus]}</dd>
                </div>
                <div>
                  <dt>{c.simulation.expires}</dt>
                  <dd>
                    <time dateTime={paidReceipt.expiresAt.slice(0, 10)}>
                      {new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" })
                        .format(new Date(paidReceipt.expiresAt))}
                    </time>
                  </dd>
                </div>
              </dl>
            </section>
            {paidReceipt.membershipStatus === "active" && (!paidActivationStaging || paidAttempt.current?.checkoutKey) && (
              <button className="button" type="button" disabled={paidBusy}
                onClick={() => void sendPaidRequest({
                  action: "resend",
                  body: { paymentId: paidReceipt.paymentId, checkoutKey: paidAttempt.current?.checkoutKey },
                })}>
                {c.paidDemo.resend}
              </button>
            )}
            {paidAttempt.current?.checkoutKey && paidReceipt.membershipStatus !== "canceled" && (
              <div className="m-done-actions">
                {paidReceipt.membershipPaid ? (
                  <button className="m-ghost" type="button" disabled={paidBusy}
                    onClick={() => void applyMembershipEvent("renew")}>{c.simulation.renew}</button>
                ) : (
                  <button className="button" type="button" disabled={paidBusy}
                    onClick={() => void applyMembershipEvent("activate")}>{c.paidDemo.confirm}</button>
                )}
                {(paidReceipt.membershipStatus === "active" || paidReceipt.membershipStatus === "trial") && (
                  <button className="m-ghost" type="button" disabled={paidBusy}
                    onClick={() => void applyMembershipEvent("expire")}>{c.simulation.expire}</button>
                )}
                <button className="m-ghost" type="button" disabled={paidBusy}
                  onClick={() => void applyMembershipEvent("cancel")}>{c.simulation.cancel}</button>
              </div>
            )}
            {paidFeedback.kind === "resent" && <p className="m-step-desc" role="status">{c.paidDemo.resent}</p>}
            {paidError && <p className="m-step-desc" role="alert">{paidError}</p>}
          </>
        )}
        {demoMembership && demoStatus && (
          <>
            <section aria-label={c.simulation.statusLabel}>
              <div className="m-ref">
                <span>{c.done.reference}</span>
                <strong>{demoMembership.reference}</strong>
              </div>
              <div className="m-rows">
                <div className="m-row">
                  <span>{c.simulation.statusCaption}</span>
                  <b role="status">{c.simulation.status[demoStatus]}</b>
                </div>
                <div className="m-row">
                  <span>{c.simulation.expires}</span>
                  <b>
                    <time dateTime={new Date(demoMembership.expiresAt).toISOString().slice(0, 10)}>
                      {new Intl.DateTimeFormat(language, { dateStyle: "medium", timeZone: "UTC" })
                        .format(demoMembership.expiresAt)}
                    </time>
                  </b>
                </div>
              </div>
            </section>
            {demoStatus !== "canceled" && (
              <div className="m-done-actions">
                <button
                  className="button"
                  type="button"
                  onClick={() => updateDemoMembership(renewDemoMembership(demoMembership))}
                >
                  {c.simulation.renew}
                </button>
                {demoStatus === "active" && (
                  <button
                    className="m-ghost"
                    type="button"
                    onClick={() => updateDemoMembership({
                      ...demoMembership,
                      expiresAt: Date.now(),
                      status: "expired",
                    })}
                  >
                    {c.simulation.expire}
                  </button>
                )}
                <button
                  className="m-ghost"
                  type="button"
                  onClick={() => updateDemoMembership({ ...demoMembership, status: "canceled" })}
                >
                  {c.simulation.cancel}
                </button>
              </div>
            )}
          </>
        )}
        {CHECKOUT_URL && (
          <>
            <p className="m-step-desc">{c.done.description}</p>
            <h3>{c.done.nextTitle}</h3>
            <ul className="m-next-list">
              {c.done.next.map((line, i) => (
                <li key={line}>
                  <span className="m-dot">
                    {i === 0 ? (
                      <Icon name="check" size={12} />
                    ) : i === 1 ? (
                      <Icon name="person" size={12} />
                    ) : (
                      <Icon name="sparkles" size={12} />
                    )}
                  </span>
                  {line}
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="m-done-actions">
          <button
            // Con el enlace a la app, la acción principal es continuar en la app.
            className={activation?.url ? "m-ghost" : "button"}
            type="button"
            onClick={() => navigate(ROUTES.home)}
          >
            {c.done.home}
            <Icon name="arrow" size={17} />
          </button>
          {!publicReceipt && (
            <button className="m-ghost" type="button" onClick={goBack} disabled={paidBusy}>
              {c.done.again}
            </button>
          )}
          <a
            className="m-ghost"
            href={whatsappUrl(whatsappMessage)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {c.done.whatsapp}
            <Icon name="diagonal" size={15} />
          </a>
        </div>
        {!paidReceipt && (
          <p className="m-demo-note">
            {CHECKOUT_URL ? c.done.disclaimer : publicReceipt ? c.processing.note : c.simulation.disclaimer}
          </p>
        )}
      </div>
    </div>
  );

  const bodyWidth =
    step === "processing" || step === "done"
      ? "m-layout is-centered"
      : "m-layout";
  const compact = showPaidActivationDemo && step !== "plan";
  const body: ReactNode =
    step === "plan"
      ? planStep
      : step === "checkout"
        ? checkoutStep
        : step === "processing"
          ? processingStep
          : doneStep;

  return (
    <div className="m-page">
      <a className="skip-link" href="#main">
        {language === "en" ? "Skip to content" : "Saltar al contenido"}
      </a>
      <header className="m-top">
        <div className="container m-top-inner">
          <a
            className="m-brand"
            href={ROUTES.home}
            onClick={(e) => {
              e.preventDefault();
              navigate(ROUTES.home);
            }}
            aria-label={c.home}
          >
            <span className="brand-symbol">
              <BrandMark />
            </span>
            <span>
              Agentic Wellness <b className="brand-ai">AI</b>
            </span>
          </a>
          <div className="m-top-controls">
            <button
              className="m-back-site"
              type="button"
              onClick={() => navigate(ROUTES.home)}
              aria-label={c.backSite}
            >
              <Icon name="arrow" size={16} />
              <span>{c.backSite}</span>
            </button>
            <button
              className="language-control"
              onClick={toggleLanguage}
              type="button"
              aria-label={c.language}
            >
              <Icon name="globe" size={17} />
              <span>{language.toUpperCase()}</span>
            </button>
            <span className="control-divider" />
            <button
              className="icon-button theme-control"
              onClick={toggleTheme}
              type="button"
              aria-label={theme === "light" ? c.dark : c.light}
            >
              <Icon name={theme === "light" ? "moon" : "sun"} size={19} />
            </button>
          </div>
        </div>
      </header>

      <main id="main" className={compact ? "container m-main is-compact" : "container m-main"}>
        {!compact && <div className="m-hero">
          <p className="eyebrow">
            <span />
            {c.eyebrow}
          </p>
          <h1>
            {c.hero.title[0]}
            {"\n"}
            {c.hero.title[1]}
          </h1>
          <p className="m-hero-desc">{c.hero.description}</p>
          <ul className="m-facts">
            {c.hero.facts.map((fact) => (
              <li key={fact}>
                <Icon name="check" size={14} />
                {fact}
              </li>
            ))}
          </ul>
        </div>}
        {stepper}
        <div className={bodyWidth}>
          {body}
          {step !== "processing" && !paidReceipt && !publicReceipt && summaryCard}
        </div>

        <section className="m-legal">
          <h3>{c.legalTitle}</h3>
          <p>{c.legal}</p>
        </section>
      </main>

      <footer className="m-foot">
        <div className="container m-foot-inner">
          <span>
            © {new Date().getFullYear()} Agentic Wellness AI.{" "}
            {language === "en"
              ? "All rights reserved."
              : "Todos los derechos reservados."}
          </span>
          <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer">
            WhatsApp · +1 (954) 682-2141
          </a>
        </div>
      </footer>
    </div>
  );
}
