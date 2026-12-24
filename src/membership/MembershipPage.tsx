import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { FormEvent, ReactNode } from "react";
import { usePreferences } from "../i18n/usePreferences";
import { ROUTES, navigate, privacyUrl } from "../router";
import { usePageMeta } from "../seo/usePageMeta";
import { whatsappUrl } from "../config/contact";
import { Icon } from "../components/Icon";
import { BrandMark } from "../components/BrandMark";
import { LivePearl } from "../components/pearl/LivePearl";
import type { LivePearlHandle } from "../components/pearl/LivePearl";
import { CHECKOUT_URL, PLANS, selectionReference, totalsOf, usd } from "./data";
import type { PlanId } from "./data";
import {
  CalendarBlank,
  CheckCircle,
  CreditCard,
  EnvelopeSimple,
  IdentificationCard,
  LockKey,
  User,
} from "@phosphor-icons/react";
import type { ReactNode as IconNode } from "react";
import { membershipContent } from "./content";
import { requestLivePaidWelcome } from "./livePaidWelcome";
import type {
  LiveCheckoutAttempt,
  LiveCheckoutResult,
} from "./livePaidWelcome";
import { checkCheckoutEmail } from "./publicCheckout";
import {
  WHOP_ENVIRONMENT,
  clearOrder,
  clearReturnParams,
  createOrder,
  loadOrder,
  orderStatus,
  readReturnStatus,
  saveOrder,
} from "./whopCheckout";
import type { CreateOrderResult, WhopOrder } from "./whopCheckout";

// El SDK de Whop solo se descarga al llegar al pago.
const WhopPayment = lazy(() => import("./WhopPayment"));
import "../styles/membership.css";
import "../styles/membership-nacar.css";

/** Marca de la tarjeta por su primer dígito (solo rótulo visual de la demo). */
const cardBrand = (digits: string) =>
  digits.startsWith("4")
    ? "VISA"
    : /^5[1-5]/.test(digits)
      ? "MASTERCARD"
      : /^3[47]/.test(digits)
        ? "AMEX"
        : "";

/**
 * Tarjeta en vivo: refleja lo que se escribe y se voltea al enfocar el código
 * de seguridad. Decorativa: los datos ya están en los campos etiquetados.
 */
function CardPreview({
  number,
  name,
  exp,
  csc,
  flipped,
  labels,
}: {
  number: string;
  name: string;
  exp: string;
  csc: string;
  flipped: boolean;
  labels: { cardHolder: string; cardExpires: string };
}) {
  const digits = number.replace(/\D/g, "");
  const groups = Array.from({ length: 4 }, (_, i) =>
    (digits.slice(i * 4, i * 4 + 4) || "").padEnd(4, "•"),
  );
  const brand = cardBrand(digits);
  return (
    <div
      className="m-cardpv"
      aria-hidden="true"
      data-flipped={flipped || undefined}
    >
      <div className="m-cardpv-inner">
        <div className="m-cardpv-face m-cardpv-front">
          <span className="m-cardpv-sheen" />
          <div className="m-cardpv-top">
            <span className="m-cardpv-chip" />
            <span className="m-cardpv-brand" key={brand}>
              {brand || <CreditCard size={26} weight="duotone" />}
            </span>
          </div>
          <p className="m-cardpv-number">
            {groups.map((g, i) => (
              <span key={i}>{g}</span>
            ))}
          </p>
          <div className="m-cardpv-meta">
            <span>
              <small>{labels.cardHolder}</small>
              <b>{name.trim() || "··········"}</b>
            </span>
            <span>
              <small>{labels.cardExpires}</small>
              <b>{exp || "MM/AA"}</b>
            </span>
          </div>
        </div>
        <div className="m-cardpv-face m-cardpv-back">
          <span className="m-cardpv-stripe" />
          <span className="m-cardpv-csc">
            <small>CVC</small>
            <b>{csc ? "•".repeat(csc.length) : "•••"}</b>
          </span>
        </div>
      </div>
    </div>
  );
}

/** Campo con icono inicial y check animado al quedar válido. */
function InputShell({
  icon,
  ok,
  children,
}: {
  icon: IconNode;
  ok: boolean;
  children: IconNode;
}) {
  return (
    <span className="m-input" data-ok={ok || undefined}>
      <span className="m-input-icon" aria-hidden="true">
        {icon}
      </span>
      {children}
      <span className="m-input-ok" aria-hidden="true">
        <CheckCircle size={20} weight="fill" />
      </span>
    </span>
  );
}

/** Coincidencia de una media query, reactiva a cambios de tamaño. */
function useMedia(query: string): boolean {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return match;
}

/** Perla de la confirmación: celebra una vez al aparecer. */
function CelebratingPearl() {
  const pearl = useRef<LivePearlHandle>(null);
  useEffect(() => {
    // El motor llega en diferido: se espera un instante antes de celebrar.
    const id = window.setTimeout(() => pearl.current?.celebrate(), 700);
    return () => window.clearTimeout(id);
  }, []);
  return <LivePearl ref={pearl} expression="hello" />;
}

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const digitsOf = (value: string, max = 19) =>
  value.replace(/\D/g, "").slice(0, max);

/** Formato de tarjeta en grupos de 4 (1234 5678 9012 3456). */
const formatCardNumber = (value: string) =>
  digitsOf(value)
    .replace(/(\d{4})(?=\d)/g, "$1 ")
    .trim();

/** Vencimiento autoformateado como MM/AA. */
const formatExpiry = (value: string) => {
  const d = digitsOf(value, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

/** Verificación de Luhn: realismo del formulario demo (mínimo 13 dígitos). */
function luhnValid(value: string): boolean {
  const n = digitsOf(value);
  if (n.length < 13) return false;
  let sum = 0;
  let double = false;
  for (let i = n.length - 1; i >= 0; i--) {
    let digit = Number(n[i]);
    if (double) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    double = !double;
  }
  return sum % 10 === 0;
}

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
  cardName: string;
  email: string;
  card: string;
  exp: string;
  csc: string;
};

const EMPTY_FORM: CardForm = {
  name: "",
  cardName: "",
  email: "",
  card: "",
  exp: "",
  csc: "",
};

type Step = "plan" | "checkout" | "processing" | "done";

/** Token opaco de un enlace de verificación antiguo; el checkout ya no lo usa. */
export type CheckoutTokenArrival = { value: string | null };

/**
 * Comprobación del correo del checkout público, siempre ligada al correo
 * exacto que se comprobó. `available` no se muestra: solo habilita el pago.
 */
type Availability =
  | { kind: "idle" }
  | {
      kind: "checking" | "inUse" | "invalid" | "notEnabled" | "retry";
      email: string;
    }
  | { kind: "available"; email: string; token: string };

type WelcomeError = Exclude<
  Extract<LiveCheckoutResult, string>,
  "inUse" | "invalidAvailability"
>;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REQUEST_TIMEOUT_MS = 15_000;
const AVAILABILITY_DEBOUNCE_MS = 600;
const AVAILABILITY_RETRY_MS = 4_000;

const STEP_ORDER: Step[] = ["plan", "checkout", "processing", "done"];
const PROCESS_STAGE_MS = 900;

/** Avisos del pago real que se muestran junto al checkout. */
type WhopNotice = Exclude<
  CreateOrderResult,
  { checkoutConfigurationId: string } | "inUse" | "invalidAvailability"
> | "failed" | "canceled";
/** Desenlace mientras se espera la confirmación del servidor. */
type WhopOutcome = "waiting" | "slow" | "review" | "lost";

const STATUS_POLL_MS = 2_000;
const STATUS_SLOW_POLL_MS = 15_000;
const STATUS_SLOW_AFTER_MS = 90_000;
const STATUS_GIVE_UP_MS = 30 * 60_000;

/** Compra pendiente y resultado de Whop al volver de un paso externo (3DS, PayPal). */
function resumeWhopOrder() {
  if (!WHOP_ENVIRONMENT) return null;
  const order = loadOrder();
  if (!order?.checkoutConfigurationId) return null;
  return { order, returned: readReturnStatus() };
}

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
        <h2 id={id} tabIndex={id ? -1 : undefined}>
          {title}
        </h2>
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
export function MembershipPage({
  checkoutTest,
}: {
  checkoutTest?: string;
  checkoutToken?: CheckoutTokenArrival;
}) {
  const { language, theme, toggleLanguage, toggleTheme } = usePreferences();
  const c = membershipContent[language];
  const publicDemo = import.meta.env.VITE_PUBLIC_DEMO_WELCOME === "true";
  // Pasarela real: el cobro ocurre en el checkout embebido de Whop.
  const real = WHOP_ENVIRONMENT !== null;
  const liveTest = real || (!CHECKOUT_URL && (Boolean(checkoutTest) || publicDemo));
  // El checkout público comprueba el correo en línea antes de pagar.
  // La prueba privada con cabecera conserva su flujo sin comprobación.
  const publicCheckout = real || (!CHECKOUT_URL && publicDemo && !checkoutTest);

  // Se lee una sola vez: al volver de Whop se retoma la misma compra.
  const [resume] = useState(resumeWhopOrder);
  const [plan, setPlan] = useState<PlanId>(resume?.order.plan ?? "annual");
  const [step, setStep] = useState<Step>(
    !resume ? "plan" : resume.returned === "succeeded" ? "processing" : "checkout",
  );
  const [stage, setStage] = useState(0);
  const [orderRef, setOrderRef] = useState("");
  const [form, setForm] = useState<CardForm>(
    resume
      ? { ...EMPTY_FORM, name: resume.order.memberName, email: resume.order.email }
      : EMPTY_FORM,
  );
  const [order, setOrder] = useState<WhopOrder | null>(resume?.order ?? null);
  const [whopNotice, setWhopNotice] = useState<WhopNotice | null>(
    resume?.returned === "failed" || resume?.returned === "canceled" ? resume.returned : null,
  );
  const [whopOutcome, setWhopOutcome] = useState<WhopOutcome>("waiting");
  const [activationUrl, setActivationUrl] = useState<string | null>(null);
  const pendingOrder = useRef<WhopOrder | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [welcomeError, setWelcomeError] = useState<WelcomeError>();
  const liveAttempt = useRef<LiveCheckoutAttempt | null>(null);
  const liveRequest = useRef<AbortController | null>(null);
  // Checkout público: token de disponibilidad solo en memoria.
  const [availability, setAvailability] = useState<Availability>({
    kind: "idle",
  });
  const [emailBlurError, setEmailBlurError] = useState(false);
  const availabilityRequest = useRef<AbortController | null>(null);
  const availabilityTimer = useRef<number | undefined>(undefined);
  // Pide enfocar el correo cuando el campo vuelva a estar habilitado.
  const [focusEmail, setFocusEmail] = useState(0);

  const timers = useRef<number[]>([]);
  const firstRun = useRef(true);
  // Estado de carga del botón "Pagar": evita la doble activación y se anuncia con aria-busy.
  const [paying, setPaying] = useState(false);
  // Campo enfocado en el paso de pago: alimenta la Perla y la tarjeta en vivo.
  const [focusField, setFocusField] = useState<string | null>(null);
  const payingRef = useRef(false);
  // Barra fija móvil: visible solo mientras el CTA del resumen está fuera de pantalla.
  const summaryCtaRef = useRef<HTMLButtonElement>(null);
  const [barVisible, setBarVisible] = useState(false);

  const totals = totalsOf({ plan });
  const dueToday = useCountUp(totals.dueToday);

  usePageMeta({
    title: c.metaTitle,
    description: c.metaDescription,
    path: ROUTES.membership,
  });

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

  useEffect(() => {
    const target = summaryCtaRef.current;
    if (step !== "plan" || !target) {
      setBarVisible(false);
      return;
    }
    const observer = new IntersectionObserver(([entry]) =>
      setBarVisible(!entry.isIntersecting),
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [step]);

  // Al volver al formulario el botón de pago queda listo de nuevo.
  useEffect(() => {
    if (step === "checkout") {
      payingRef.current = false;
      setPaying(false);
    }
  }, [step]);

  // Limpieza del procesamiento local y la solicitud al desmontar.
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      liveRequest.current?.abort();
      liveRequest.current = null;
      window.clearTimeout(availabilityTimer.current);
      availabilityRequest.current?.abort();
      availabilityRequest.current = null;
    },
    [],
  );

  useEffect(() => {
    if (focusEmail) document.getElementById("m-email")?.focus();
  }, [focusEmail]);

  useEffect(() => {
    if (resume?.returned) clearReturnParams();
  }, [resume]);

  // Pago real: el servidor activa la membresía cuando Whop confirma el cobro.
  // Aquí solo se consulta el estado hasta que hay recibo o un desenlace claro.
  useEffect(() => {
    if (!real || step !== "processing" || !order) return;
    const controller = new AbortController();
    const started = Date.now();
    let timer: number | undefined;
    setStage(1);
    setWhopOutcome("waiting");
    const poll = async () => {
      const result = await orderStatus(order, controller.signal);
      if (controller.signal.aborted) return;
      if (result === "notFound" || (typeof result === "object" && result.status === "review")) {
        clearOrder();
        setWhopOutcome(result === "notFound" ? "lost" : "review");
        return;
      }
      if (typeof result === "object" && result.status === "paid") {
        clearOrder();
        setStage(3);
        setOrderRef(result.supportReference);
        setActivationUrl(result.activationUrl);
        timer = window.setTimeout(() => setStep("done"), 700);
        return;
      }
      const elapsed = Date.now() - started;
      setStage(2);
      if (elapsed >= STATUS_SLOW_AFTER_MS) setWhopOutcome("slow");
      if (elapsed < STATUS_GIVE_UP_MS)
        timer = window.setTimeout(
          poll,
          elapsed >= STATUS_SLOW_AFTER_MS ? STATUS_SLOW_POLL_MS : STATUS_POLL_MS,
        );
    };
    void poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [real, step, order]);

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

  const goCheckout = () => setStep("checkout");
  /** Otro plan, nombre o correo exige otro checkout: el de Whop no se reconfigura. */
  const discardOrder = () => {
    clearOrder();
    pendingOrder.current = null;
    setOrder(null);
    setWhopNotice(null);
  };
  const goBack = () => {
    if (liveTest && payingRef.current) return;
    if (real) discardOrder();
    timers.current.forEach(clearTimeout);
    setStage(0);
    setStep("plan");
  };

  const selectionText =
    plan === "annual"
      ? `${c.summary.planAnnual} (${usd(totals.planYear)} ${c.sections.recurring})`
      : `${c.summary.planMonthly} (${usd(totals.monthly)} ${c.sections.recurringMonth})`;

  const startProcessing = () => {
    timers.current.forEach(clearTimeout);
    setStage(0);
    setOrderRef(
      `CO-${Date.now().toString(36).toUpperCase().slice(-6).padStart(6, "0")}`,
    );
    setStep("processing");
    for (let i = 1; i <= 3; i++) {
      timers.current.push(
        window.setTimeout(() => setStage(i), i * PROCESS_STAGE_MS),
      );
    }
    timers.current.push(
      window.setTimeout(() => setStep("done"), 3 * PROCESS_STAGE_MS + 400),
    );
  };

  /* ---------------- Validación del formulario demo ---------------- */
  const nameOk = form.name.trim().length >= 2;
  const emailOk = EMAIL_PATTERN.test(form.email.trim());
  const cardOk = luhnValid(form.card);
  const expOk = /^(0[1-9]|1[0-2])\/\d{2}$/.test(form.exp);
  const cscOk = /^\d{3,4}$/.test(form.csc);
  // Con Whop la tarjeta se escribe en su formulario, no en el nuestro.
  const formOk = nameOk && emailOk && (real || (cardOk && expOk && cscOk));
  const cardNameOk = form.cardName.trim().length >= 2;
  const readyCount = [nameOk, emailOk, cardOk, expOk, cscOk].filter(
    Boolean,
  ).length;
  const vitaMood: "paying" | "caring" | "ready" | "listening" | "idle" = paying
    ? "paying"
    : showErrors && !formOk
      ? "caring"
      : formOk
        ? "ready"
        : focusField
          ? "listening"
          : "idle";
  const vitaExpression = (
    {
      paying: "thinking",
      caring: "caring",
      ready: "hello",
      listening: "listening",
      idle: "hello",
    } as const
  )[vitaMood];
  const vitaPearl = useRef<LivePearlHandle>(null);
  // Escritorio: Vita en el resumen lateral. Móvil: encima del formulario,
  // para que se vea reaccionar mientras se escribe (una sola instancia).
  const wide = useMedia("(min-width: 1024px)");
  const wasReady = useRef(false);
  useEffect(() => {
    // Celebra una sola vez cada vez que el formulario pasa a estar completo.
    if (formOk && !wasReady.current) vitaPearl.current?.celebrate();
    wasReady.current = formOk;
  }, [formOk]);

  /* ---------------- Checkout público: disponibilidad del correo ---------------- */

  const publicEmail = form.email.trim();
  // Solo cuenta la comprobación del correo que está escrito ahora mismo.
  const current =
    publicCheckout &&
    availability.kind !== "idle" &&
    availability.email === publicEmail
      ? availability
      : null;
  const availableToken = current?.kind === "available" ? current.token : null;
  const emailInUse = current?.kind === "inUse";
  const emailNotEnabled = current?.kind === "notEnabled";
  // Al salir del campo (o si Auth lo rechaza) el formato se marca enseguida.
  const emailInvalid =
    publicCheckout &&
    publicEmail !== "" &&
    ((emailBlurError && !emailOk) || current?.kind === "invalid");
  const emailFormatError = (showErrors && !emailOk) || emailInvalid;
  const emailHasError = emailFormatError || emailInUse || emailNotEnabled;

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
    const timeout = window.setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS,
    );
    const result = await checkCheckoutEmail(email, controller.signal);
    window.clearTimeout(timeout);
    if (availabilityRequest.current !== controller) return;
    availabilityRequest.current = null;
    if (result === "rate" || result === "error") {
      // Límite de frecuencia, red o tiempo agotado: se reintenta solo, sin pagar.
      setAvailability({ kind: "retry", email });
      availabilityTimer.current = window.setTimeout(
        () => void checkAvailability(email),
        AVAILABILITY_RETRY_MS,
      );
      return;
    }
    if (result === "invalid") setAvailability({ kind: "invalid", email });
    else if (result === "recipientNotEnabled")
      setAvailability({ kind: "notEnabled", email });
    else if (result.inUse) setAvailability({ kind: "inUse", email });
    else
      setAvailability({
        kind: "available",
        email,
        token: result.availabilityToken,
      });
  };

  const onEmailChange = (value: string) => {
    setForm((previous) => ({ ...previous, email: value }));
    setShowErrors(false);
    setWelcomeError(undefined);
    if (!publicCheckout) return;
    setEmailBlurError(false);
    const email = value.trim();
    if (current?.email === email) return;
    cancelAvailability();
    setAvailability({ kind: "idle" });
    if (EMAIL_PATTERN.test(email)) {
      availabilityTimer.current = window.setTimeout(
        () => void checkAvailability(email),
        AVAILABILITY_DEBOUNCE_MS,
      );
    }
  };

  const onEmailBlur = () => {
    if (!publicCheckout) return;
    if (!emailOk) {
      if (publicEmail) setEmailBlurError(true);
      return;
    }
    // Al salir del campo se comprueba ya, salvo que ese correo esté resuelto o en curso.
    if (current && current.kind !== "retry") return;
    void checkAvailability(publicEmail);
  };

  /** El correo dejó de servir entre la comprobación y el pago: se resuelve sin cobrar. */
  const onAvailabilityLost = (result: "inUse" | "invalidAvailability", email: string) => {
    if (result === "invalidAvailability") {
      // La comprobación venció: se repite en silencio y el usuario vuelve a confirmar.
      void checkAvailability(email);
      return;
    }
    cancelAvailability();
    setAvailability({ kind: "inUse", email });
    setFocusEmail((n) => n + 1);
  };

  /** Crea la orden en el servidor y monta su checkout de Whop. */
  const startWhopOrder = async (token: string) => {
    if (typeof crypto.randomUUID !== "function") {
      setWhopNotice("error");
      return;
    }
    payingRef.current = true;
    setPaying(true);
    setWhopNotice(null);
    const email = form.email.trim();
    const memberName = form.name.trim();
    const previous = pendingOrder.current;
    // Repetir exactamente la misma orden si se perdió la respuesta.
    const draft: WhopOrder =
      previous?.email === email && previous.memberName === memberName && previous.plan === plan
        ? previous
        : {
            orderId: crypto.randomUUID(),
            checkoutKey: crypto.randomUUID(),
            plan,
            email,
            memberName,
            language,
          };
    pendingOrder.current = draft;
    const controller = new AbortController();
    liveRequest.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    const result = await createOrder(draft, token, controller.signal);
    window.clearTimeout(timeout);
    if (liveRequest.current !== controller) return;
    liveRequest.current = null;
    payingRef.current = false;
    setPaying(false);
    if (result === "inUse" || result === "invalidAvailability") {
      if (result === "inUse") pendingOrder.current = null;
      onAvailabilityLost(result, email);
      return;
    }
    if (typeof result === "string") {
      setWhopNotice(result);
      return;
    }
    const created = { ...draft, checkoutConfigurationId: result.checkoutConfigurationId };
    saveOrder(created);
    setOrder(created);
  };

  const confirmLiveTest = async (proof?: string, token?: string) => {
    if (typeof crypto.randomUUID !== "function") {
      setWelcomeError("paymentError");
      return;
    }
    payingRef.current = true;
    setPaying(true);
    setWelcomeError(undefined);
    const email = form.email.trim();
    const memberName = form.name.trim();
    const previous = liveAttempt.current;
    // Repetir exactamente el mismo intento si se perdió la respuesta.
    const attempt: LiveCheckoutAttempt =
      previous?.email === email &&
      previous.memberName === memberName &&
      previous.plan === plan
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
    liveAttempt.current = attempt;
    const controller = new AbortController();
    liveRequest.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    const result = await requestLivePaidWelcome(
      attempt,
      proof,
      controller.signal,
      token,
    );
    window.clearTimeout(timeout);
    if (liveRequest.current !== controller) return;
    liveRequest.current = null;
    payingRef.current = false;
    setPaying(false);
    if (result === "inUse" || result === "invalidAvailability") {
      // Sin recibo; se conservan nombre, plan y tarjeta.
      if (result === "inUse") liveAttempt.current = null;
      onAvailabilityLost(result, email);
      return;
    }
    if (typeof result === "string") {
      setWelcomeError(result);
      return;
    }
    liveAttempt.current = null;
    cancelAvailability();
    setAvailability({ kind: "idle" });
    setOrderRef(result.supportReference);
    setForm(EMPTY_FORM);
    setStep("done");
  };

  const onPay = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (payingRef.current) return;
    if (CHECKOUT_URL) {
      payingRef.current = true;
      setPaying(true);
      // Pasarela real: mismo contrato client_reference_id que el mock original.
      const url = `${CHECKOUT_URL}${CHECKOUT_URL.includes("?") ? "&" : "?"}client_reference_id=${encodeURIComponent(selectionReference({ plan }))}`;
      window.location.assign(url);
      return;
    }
    if (!formOk) {
      setShowErrors(true);
      window.setTimeout(() => {
        document
          .querySelector<HTMLDivElement>(".m-checkout .m-field.has-error input")
          ?.focus();
      }, 30);
      return;
    }
    if (real) {
      // El checkout de Whop se prepara para el correo ya comprobado.
      if (availableToken) void startWhopOrder(availableToken);
      return;
    }
    if (publicCheckout) {
      // Solo con el correo actual comprobado y disponible; la tarjeta nunca se envía.
      if (availableToken) void confirmLiveTest(undefined, availableToken);
      return;
    }
    if (liveTest) {
      void confirmLiveTest(checkoutTest);
      return;
    }
    // Se pinta el estado de carga y en el siguiente fotograma arranca el mismo
    // procesamiento de siempre (mismas etapas y tiempos).
    payingRef.current = true;
    flushSync(() => setPaying(true));
    requestAnimationFrame(startProcessing);
  };

  const whatsappMessage = c.whatsappMessage(
    selectionText,
    usd(totals.dueToday),
  );
  const fieldClass = (ok: boolean) =>
    `m-field${showErrors && !ok ? " has-error" : ""}`;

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
                <span>
                  {real && i === 1
                    ? c.whop.checkoutTitle
                    : liveTest && i === 1
                      ? c.liveWelcome.checkoutTitle
                      : label}
                </span>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );

  const vitaPanel = (
    <div className="m-vita" data-mood={vitaMood}>
      <span className="m-vita-pearl" aria-hidden="true">
        <LivePearl ref={vitaPearl} expression={vitaExpression} followPointer />
      </span>
      <p className="m-vita-bubble" aria-live="polite" key={vitaMood}>
        <b>Vita</b>
        {c.checkout.vita[vitaMood]}
      </p>
    </div>
  );

  const summaryCard = (
    <aside className="m-summary" aria-label={c.summary.title}>
      <div className="m-summary-head">
        <Icon name="sparkles" size={16} />
        <h2>{c.summary.title}</h2>
        {!real ? (
          <span className="m-demo-chip">DEMO</span>
        ) : WHOP_ENVIRONMENT === "sandbox" ? (
          <span className="m-demo-chip">{c.whop.testChip}</span>
        ) : null}
      </div>
      {step === "checkout" && wide && vitaPanel}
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
            <span>
              <i className="m-row-dot" aria-hidden="true" />
              {row.label}
            </span>
            <b className={row.faint ? "m-faint" : ""}>{row.value}</b>
          </div>
        ))}
      </div>
      {step === "plan" ? (
        <button
          ref={summaryCtaRef}
          className="button m-cta aw-action"
          type="button"
          onClick={goCheckout}
        >
          <Icon name="cart" size={18} />
          {liveTest && !real ? c.liveWelcome.continue : c.summary.continue}
          <Icon name="arrow" size={18} />
        </button>
      ) : null}
      <p className="m-secure">
        <Icon name={step === "plan" ? "lock" : "info"} size={14} />
        {step === "plan"
          ? c.summary.secure
          : real
            ? c.whop.secureNote
            : c.summary.demo}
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
              <h3>{m.name}</h3>
              <p>{m.description}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );

  const paymentSection = order?.checkoutConfigurationId ? (
    <section className="m-whop" aria-labelledby="m-whop-title">
      <div className="m-whop-head">
        <h3 id="m-whop-title">
          <Icon name="card" size={17} />
          {c.whop.paymentTitle}
        </h3>
        <button type="button" className="m-ghost" onClick={discardOrder}>
          {c.whop.editDetails}
        </button>
      </div>
      {WHOP_ENVIRONMENT === "sandbox" && (
        <div className="m-whop-test" role="note">
          <span className="m-whop-test-chip">{c.whop.testChip}</span>
          <div>
            <strong>{c.whop.testNote}</strong>
            <span>
              {c.whop.testCard} <code translate="no">4242 4242 4242 4242</code>
            </span>
          </div>
        </div>
      )}
      <Suspense
        fallback={
          <p className="m-whop-loading" role="status">
            <span className="aw-action-spinner" aria-hidden="true" />
            {c.whop.loading}
          </p>
        }
      >
        <WhopPayment
          key={order.checkoutConfigurationId}
          environment={WHOP_ENVIRONMENT ?? "sandbox"}
          checkoutConfigurationId={order.checkoutConfigurationId}
          email={order.email}
          memberName={order.memberName}
          language={language}
          theme={theme}
          labels={{
            loading: c.whop.loading,
            loadError: c.whop.loadError,
            retry: c.whop.retry,
          }}
          onComplete={() => {
            setWhopNotice(null);
            setStep("processing");
          }}
        />
      </Suspense>
    </section>
  ) : null;

  const checkoutStep = (
    <div className="m-step" key="checkout">
      <form
        className="m-card m-checkout"
        onSubmit={onPay}
        noValidate
        onFocus={(e) => setFocusField(e.target.id || null)}
        onBlur={() => setFocusField(null)}
      >
        <button
          type="button"
          className="m-back"
          onClick={goBack}
          disabled={!!liveTest && paying}
        >
          {c.checkout.back}
          <Icon name="chevron" size={16} />
        </button>
        <p className="m-step-eyebrow">
          <span className="m-progress-dot" aria-hidden="true" />
          {c.checkout.eyebrow}
        </p>
        <h2 id="m-step-heading" tabIndex={-1}>
          {real
            ? c.whop.checkoutTitle
            : liveTest
              ? c.liveWelcome.checkoutTitle
              : c.checkout.title}
        </h2>
        <p className="m-step-desc">
          {real
            ? c.whop.description
            : liveTest
              ? c.liveWelcome.description
              : c.checkout.description}
        </p>

        {!wide && vitaPanel}
        {!real && (
        <div className="m-progress-meter">
          <div
            className="m-progress-bar"
            role="progressbar"
            aria-label={c.checkout.progress}
            aria-valuemin={0}
            aria-valuemax={5}
            aria-valuenow={readyCount}
          >
            <span style={{ inlineSize: `${(readyCount / 5) * 100}%` }} />
          </div>
          <span className="m-progress-count">
            <b>{readyCount}/5</b> {c.checkout.progress}
          </span>
        </div>
        )}

        <fieldset
          className="m-fieldset"
          disabled={(!!liveTest && paying) || order !== null}
        >
          <legend>{c.checkout.contactTitle}</legend>
          <div className={fieldClass(nameOk)}>
            <label htmlFor="m-name">{c.checkout.name}</label>
            <InputShell icon={<User size={19} weight="duotone" />} ok={nameOk}>
              <input
                id="m-name"
                name="name"
                autoComplete="name"
                maxLength={120}
                aria-invalid={(showErrors && !nameOk) || undefined}
                aria-describedby="m-name-error"
                enterKeyHint="next"
                value={form.name}
                onChange={(e) => {
                  setForm({ ...form, name: e.target.value });
                  setShowErrors(false);
                }}
              />
            </InputShell>
            <span className="m-error" id="m-name-error" role="alert">
              {showErrors && !nameOk ? c.checkout.errorForm : ""}
            </span>
          </div>
          <div className={`m-field${emailHasError ? " has-error" : ""}`}>
            <label htmlFor="m-email">{c.checkout.email}</label>
            <InputShell
              icon={<EnvelopeSimple size={19} weight="duotone" />}
              ok={emailOk && !emailHasError}
            >
              <input
                id="m-email"
                name="email"
                type="email"
                autoComplete="email"
                maxLength={publicCheckout ? 254 : undefined}
                aria-invalid={emailHasError || undefined}
                aria-describedby="m-email-error"
                enterKeyHint="next"
                value={form.email}
                onChange={(e) => onEmailChange(e.target.value)}
                onBlur={onEmailBlur}
              />
            </InputShell>
            {/* Siempre presente para que los lectores de pantalla anuncien el cambio. */}
            <span className="m-error" id="m-email-error" role="alert">
              {emailInUse
                ? c.liveWelcome.emailInUse
                : emailNotEnabled
                  ? c.liveWelcome.recipientNotEnabled
                  : emailInvalid
                    ? c.liveWelcome.emailError
                    : emailFormatError
                      ? c.checkout.errorForm
                      : current?.kind === "retry"
                        ? c.liveWelcome.checkRetry
                        : ""}
            </span>
          </div>
        </fieldset>

        {real ? (
          paymentSection
        ) : (
        <fieldset
          className="m-fieldset is-card"
          disabled={!!liveTest && paying}
        >
          <legend>
            <Icon name="card" size={17} />
            {c.checkout.cardTitle}
          </legend>
          <CardPreview
            number={form.card}
            name={form.cardName}
            exp={form.exp}
            csc={form.csc}
            flipped={focusField === "m-csc"}
            labels={c.checkout}
          />
          <div className={fieldClass(cardOk)}>
            <label htmlFor="m-card">{c.checkout.cardNumber}</label>
            <span className="m-hint" id="m-card-hint">
              {c.checkout.numberHint}
            </span>
            <InputShell
              icon={<CreditCard size={19} weight="duotone" />}
              ok={cardOk}
            >
              <input
                id="m-card"
                name="demo-card-number"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={19}
                aria-invalid={(showErrors && !cardOk) || undefined}
                aria-describedby="m-card-hint m-card-error"
                placeholder="1234 5678 9012 3456"
                enterKeyHint="next"
                value={form.card}
                onChange={(e) => {
                  setForm({ ...form, card: formatCardNumber(e.target.value) });
                  setShowErrors(false);
                }}
              />
            </InputShell>
            <span className="m-error" id="m-card-error" role="alert">
              {showErrors && !cardOk ? c.checkout.errorCard : ""}
            </span>
          </div>
          <div className="m-field">
            <label htmlFor="m-ccname">{c.checkout.cardName}</label>
            <InputShell
              icon={<IdentificationCard size={19} weight="duotone" />}
              ok={cardNameOk}
            >
              <input
                id="m-ccname"
                name="demo-card-name"
                type="text"
                autoComplete="off"
                maxLength={50}
                enterKeyHint="next"
                value={form.cardName}
                onChange={(e) => setForm({ ...form, cardName: e.target.value })}
              />
            </InputShell>
          </div>
          <div className="m-field-row">
            <div className={fieldClass(expOk)}>
              <label htmlFor="m-exp">{c.checkout.expiry}</label>
              <span className="m-hint" id="m-exp-hint">
                {c.checkout.expiryHint}
              </span>
              <InputShell
                icon={<CalendarBlank size={19} weight="duotone" />}
                ok={expOk}
              >
                <input
                  id="m-exp"
                  name="demo-card-expiry"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={5}
                  aria-invalid={(showErrors && !expOk) || undefined}
                  aria-describedby="m-exp-hint m-exp-error"
                  placeholder="MM/AA"
                  enterKeyHint="next"
                  value={form.exp}
                  onChange={(e) => {
                    setForm({ ...form, exp: formatExpiry(e.target.value) });
                    setShowErrors(false);
                  }}
                />
              </InputShell>
              <span className="m-error" id="m-exp-error" role="alert">
                {showErrors && !expOk ? c.checkout.errorForm : ""}
              </span>
            </div>
            <div className={fieldClass(cscOk)}>
              <label htmlFor="m-csc">{c.checkout.csc}</label>
              <span className="m-hint" id="m-csc-hint">
                {c.checkout.cscHint}
              </span>
              <InputShell
                icon={<LockKey size={19} weight="duotone" />}
                ok={cscOk}
              >
                <input
                  id="m-csc"
                  name="demo-card-csc"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={4}
                  aria-invalid={(showErrors && !cscOk) || undefined}
                  aria-describedby="m-csc-hint m-csc-error"
                  enterKeyHint="done"
                  value={form.csc}
                  onChange={(e) => {
                    setForm({ ...form, csc: digitsOf(e.target.value, 4) });
                    setShowErrors(false);
                  }}
                />
              </InputShell>
              <span className="m-error" id="m-csc-error" role="alert">
                {showErrors && !cscOk ? c.checkout.errorForm : ""}
              </span>
            </div>
          </div>
        </fieldset>
        )}

        {!order && (
        <button
          className="button m-cta aw-action"
          type="submit"
          aria-busy={paying || undefined}
          disabled={
            (!!liveTest && paying) || (publicCheckout && !availableToken)
          }
        >
          {paying ? (
            <span className="aw-action-spinner" aria-hidden="true" />
          ) : (
            <Icon name="lock" size={16} />
          )}
          {real
            ? paying
              ? c.whop.preparing
              : c.whop.continue
            : liveTest
              ? c.liveWelcome.confirm
              : c.checkout.pay + " " + usd(totals.dueToday)}
        </button>
        )}
        {welcomeError && (
          <p className="m-error" role="alert">
            {c.liveWelcome[welcomeError]}
          </p>
        )}
        {real && whopNotice && (
          <p className="m-error m-whop-notice" role="alert">
            {whopNotice === "recipientNotEnabled" || whopNotice === "rate"
              ? c.liveWelcome[whopNotice]
              : c.whop[whopNotice]}
          </p>
        )}
        <p className="m-secure">
          <Icon name="lock" size={14} />
          {real
            ? c.whop.secureNote
            : liveTest
              ? c.liveWelcome.secureNote
              : c.checkout.secureNote}
        </p>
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
        <span className="m-pearl-slot" aria-hidden="true">
          <LivePearl expression="thinking" />
        </span>
        <p className="m-step-eyebrow">{c.checkout.eyebrow}</p>
        <h2>{real ? c.whop.processingTitle : c.processing.title}</h2>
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
          {(real ? c.whop.processingSteps : c.processing.steps).map((label, i) => (
            <li key={label} className={stage > i ? "is-on" : ""}>
              <span className="m-dot">
                <Icon name="check" size={12} />
              </span>
              {label}
            </li>
          ))}
        </ol>
        {real && whopOutcome !== "waiting" ? (
          <div className="m-whop-outcome" role="status">
            <p>{c.whop[whopOutcome]}</p>
            <div className="m-done-actions">
              <a
                className="m-ghost"
                href={whatsappUrl(whatsappMessage)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {c.done.whatsapp}
                <Icon name="diagonal" size={15} />
              </a>
              <button className="m-ghost" type="button" onClick={() => navigate(ROUTES.home)}>
                {c.done.home}
              </button>
            </div>
          </div>
        ) : (
          <p className="m-demo-note">{real ? c.whop.processingNote : c.processing.note}</p>
        )}
      </div>
    </div>
  );

  const doneStep = (
    <div className="m-step" key="done">
      <div className="m-card m-done">
        <span className="m-pearl-slot m-pearl-done" aria-hidden="true">
          <CelebratingPearl />
          <span className="m-done-badge">
            <Icon name="check" size={16} />
          </span>
        </span>
        <p className="m-step-eyebrow">{c.done.eyebrow}</p>
        <h2 id="m-step-heading" tabIndex={-1}>
          {real
            ? c.whop.doneTitle
            : liveTest
              ? c.liveWelcome.receiptTitle
              : c.done.title}
        </h2>
        <p className="m-step-desc">
          {real
            ? c.whop.doneHint
            : liveTest
              ? c.liveWelcome.receiptHint
              : c.done.description}
        </p>
        <div className="m-ref">
          <span>
            {liveTest ? c.liveWelcome.supportReference : c.done.reference}
          </span>
          <strong>{orderRef}</strong>
        </div>
        {!liveTest && (
          <>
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
          {real && activationUrl && (
            <a className="button aw-action" href={activationUrl}>
              {c.whop.activate}
              <Icon name="arrow" size={17} />
            </a>
          )}
          <button
            className={real && activationUrl ? "m-ghost" : "button"}
            type="button"
            onClick={() => navigate(ROUTES.home)}
          >
            {c.done.home}
            <Icon name="arrow" size={17} />
          </button>
          {!liveTest && (
            <button className="m-ghost" type="button" onClick={goBack}>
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
        <p className="m-demo-note">
          {real
            ? c.whop.manageNote
            : liveTest
              ? c.processing.note
              : c.done.disclaimer}
        </p>
      </div>
    </div>
  );

  const bodyWidth =
    step === "processing" || step === "done"
      ? "m-layout is-centered"
      : "m-layout";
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
      <div className="m-aurora" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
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
            aria-label={`Vita by Antares, ${c.home.toLowerCase()}`}
          >
            <span className="brand-symbol">
              <BrandMark />
            </span>
            <span>
              Vita <b className="brand-ai">by Antares</b>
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
              aria-label={`${language.toUpperCase()}, ${c.language}`}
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

      <main id="main" className="container m-main">
        <div className="m-hero-wrap">
          <div className="m-hero">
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
          </div>
          <div className="m-hero-pearl" aria-hidden="true">
            <LivePearl expression="hello" followPointer greetOnMount />
          </div>
        </div>
        {stepper}
        <div className={bodyWidth}>
          {body}
          {step !== "processing" && summaryCard}
        </div>

        {step === "plan" && (
          <div className="m-mobile-bar" data-visible={barVisible || undefined}>
            <p className="m-mobile-bar-total">
              <strong>{usd(totals.dueToday)}</strong>
              <small>
                {plan === "annual" ? c.summary.dueAnnual : c.summary.dueMonthly}
              </small>
            </p>
            <button
              className="button m-cta aw-action"
              type="button"
              onClick={goCheckout}
            >
              <Icon name="cart" size={18} />
              {liveTest && !real ? c.liveWelcome.continue : c.summary.continue}
            </button>
          </div>
        )}

        <section className="m-legal">
          <h3>{c.legalTitle}</h3>
          <p>{c.legal}</p>
        </section>
      </main>

      <footer className="m-foot">
        <div className="container m-foot-inner">
          <span>
            © {new Date().getFullYear()} Vita by Antares.{" "}
            {language === "en"
              ? "All rights reserved."
              : "Todos los derechos reservados."}
          </span>
          <a href={privacyUrl(language)}>
            {language === "en" ? "Privacy policy" : "Política de privacidad"}
          </a>
          <a href={whatsappUrl()} target="_blank" rel="noopener noreferrer">
            WhatsApp · +1 (954) 682-2141
          </a>
        </div>
      </footer>
    </div>
  );
}
