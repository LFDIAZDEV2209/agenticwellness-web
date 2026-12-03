import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { FormEvent, ReactNode } from "react";
import { usePreferences } from "../i18n/usePreferences";
import { ROUTES, navigate } from "../router";
import { usePageMeta } from "../seo/usePageMeta";
import { whatsappUrl } from "../config/contact";
import { Icon } from "../components/Icon";
import { BrandMark } from "../components/BrandMark";
import { CHECKOUT_URL, PLANS, selectionReference, totalsOf, usd } from "./data";
import type { PlanId } from "./data";
import { membershipContent } from "./content";
import { requestLivePaidWelcome } from "./livePaidWelcome";
import type { LiveCheckoutAttempt, LiveCheckoutResult } from "./livePaidWelcome";
import { readCheckoutStatus, recoverCheckoutAccess, startCheckoutVerification } from "./publicCheckout";
import "../styles/membership.css";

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

/** Token opaco del enlace de verificación; `null` si el fragmento no era válido. */
export type CheckoutTokenArrival = { value: string | null };

/** Estado de la verificación de correo del checkout público. */
type Verify =
  | { kind: "request"; invalid?: boolean }
  | { kind: "sent" }
  | { kind: "checking" }
  | { kind: "checkError" }
  | { kind: "eligible" | "active_membership" | "activation_pending"; email: string };

type VerifyNotice = "rate" | "sendError" | "recoverSent" | "recoverError" | "changed" | "confirmChanged";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REQUEST_TIMEOUT_MS = 15_000;

const STEP_ORDER: Step[] = ["plan", "checkout", "processing", "done"];
const PROCESS_STAGE_MS = 900;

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

export function MembershipPage({
  checkoutTest,
  checkoutToken,
}: {
  checkoutTest?: string;
  checkoutToken?: CheckoutTokenArrival;
}) {
  const { language, theme, toggleLanguage, toggleTheme } = usePreferences();
  const c = membershipContent[language];
  const publicDemo = import.meta.env.VITE_PUBLIC_DEMO_WELCOME === "true";
  // En el build público la clave privada nunca se usa ni se envía: la
  // verificación de correo tiene prioridad aunque llegue una clave vieja.
  const proof = publicDemo ? undefined : checkoutTest;
  const liveTest = !CHECKOUT_URL && (Boolean(proof) || publicDemo);
  // El checkout público exige verificar el correo antes del pago simulado.
  // La prueba privada con cabecera (solo sin el flag público) no verifica.
  const publicVerify = !CHECKOUT_URL && publicDemo;

  const [plan, setPlan] = useState<PlanId>("annual");
  const [step, setStep] = useState<Step>("plan");
  const [stage, setStage] = useState(0);
  const [orderRef, setOrderRef] = useState("");
  const [form, setForm] = useState<CardForm>(EMPTY_FORM);
  const [showErrors, setShowErrors] = useState(false);
  const [welcomeError, setWelcomeError] = useState<Exclude<Extract<LiveCheckoutResult, string>, "invalidVerification">>();
  const liveAttempt = useRef<LiveCheckoutAttempt | null>(null);
  const liveRequest = useRef<AbortController | null>(null);
  const [verify, setVerify] = useState<Verify>({ kind: "request" });
  const [verifyNotice, setVerifyNotice] = useState<VerifyNotice>();
  const [verifyEmail, setVerifyEmail] = useState("");
  const [verifyShowError, setVerifyShowError] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const verificationToken = useRef<string | null>(null);
  const verifyRequest = useRef<AbortController | null>(null);
  const planChosen = useRef(false);

  const timers = useRef<number[]>([]);
  const firstRun = useRef(true);
  // Estado de carga del botón "Pagar": evita la doble activación y se anuncia con aria-busy.
  const [paying, setPaying] = useState(false);
  const payingRef = useRef(false);
  // Barra fija móvil: visible solo mientras el CTA del resumen está fuera de pantalla.
  const summaryCtaRef = useRef<HTMLButtonElement>(null);
  const [barVisible, setBarVisible] = useState(false);

  const totals = totalsOf({ plan });
  const dueToday = useCountUp(totals.dueToday);

  usePageMeta({ title: c.metaTitle, description: c.metaDescription, path: ROUTES.membership });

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
    const observer = new IntersectionObserver(([entry]) => setBarVisible(!entry.isIntersecting));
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
      verifyRequest.current?.abort();
      verifyRequest.current = null;
    },
    [],
  );

  // Los cambios de estado dentro del paso de pago también mueven el foco al título.
  const verifyKind = verify.kind;
  const verifyFocus = useRef(verifyKind);
  useEffect(() => {
    if (verifyFocus.current === verifyKind) return;
    verifyFocus.current = verifyKind;
    if (step === "checkout") document.getElementById("m-step-heading")?.focus({ preventScroll: true });
  }, [verifyKind, step]);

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
    planChosen.current = true;
    setStep("checkout");
  };

  /** Una sola solicitud de verificación en curso; las respuestas viejas se ignoran. */
  const beginVerifyRequest = () => {
    verifyRequest.current?.abort();
    const controller = new AbortController();
    verifyRequest.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    return {
      signal: controller.signal,
      done: () => {
        window.clearTimeout(timeout);
        if (verifyRequest.current !== controller) return false;
        verifyRequest.current = null;
        return true;
      },
    };
  };

  const checkVerification = async () => {
    const token = verificationToken.current;
    if (!token) {
      setVerify({ kind: "request", invalid: true });
      return;
    }
    setVerify({ kind: "checking" });
    setStep("checkout");
    const request = beginVerifyRequest();
    const result = await readCheckoutStatus(token, request.signal);
    if (!request.done() || verificationToken.current !== token) return;
    if (result === "invalid") {
      verificationToken.current = null;
      setVerify({ kind: "request", invalid: true });
      return;
    }
    if (result === "error") {
      setVerify({ kind: "checkError" });
      return;
    }
    setVerify({ kind: result.status, email: result.email });
    if (result.status === "eligible") {
      setForm((current) => ({ ...current, email: result.email }));
      setShowErrors(false);
      // Sin un plan elegido en esta pestaña se vuelve a elegir; si existe, se conserva.
      if (!planChosen.current) setStep("plan");
    }
  };

  // Llegada del enlace del correo (al cargar o con la pestaña ya abierta).
  useEffect(() => {
    if (!checkoutToken || !publicVerify) return;
    liveRequest.current?.abort();
    liveRequest.current = null;
    payingRef.current = false;
    setPaying(false);
    setWelcomeError(undefined);
    setVerifyNotice(undefined);
    verificationToken.current = checkoutToken.value;
    if (checkoutToken.value === null) {
      setVerify({ kind: "request", invalid: true });
      setStep("checkout");
      return;
    }
    void checkVerification();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkoutToken, publicVerify]);

  const verifyEmailOk = EMAIL_PATTERN.test(verifyEmail.trim());

  const onRequestVerification = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (verifyBusy) return;
    if (!verifyEmailOk) {
      setVerifyShowError(true);
      document.getElementById("m-verify-email")?.focus();
      return;
    }
    setVerifyBusy(true);
    setVerifyNotice(undefined);
    const request = beginVerifyRequest();
    const result = await startCheckoutVerification(verifyEmail.trim(), language, request.signal);
    if (!request.done()) return;
    setVerifyBusy(false);
    if (result === "sent") setVerify({ kind: "sent" });
    else setVerifyNotice(result === "rate" ? "rate" : "sendError");
  };

  const onRecover = async () => {
    const token = verificationToken.current;
    if (verifyBusy || !token) return;
    setVerifyBusy(true);
    setVerifyNotice(undefined);
    const request = beginVerifyRequest();
    const result = await recoverCheckoutAccess(token, request.signal);
    if (!request.done()) return;
    setVerifyBusy(false);
    if (result === "changed") {
      setVerifyNotice("changed");
      void checkVerification();
      return;
    }
    setVerifyNotice(result === "sent" ? "recoverSent" : result === "rate" ? "rate" : "recoverError");
  };

  const requestNewLink = () => {
    verifyRequest.current?.abort();
    verifyRequest.current = null;
    verificationToken.current = null;
    setVerifyBusy(false);
    setVerifyNotice(undefined);
    setVerifyShowError(false);
    setVerify({ kind: "request" });
  };
  const goBack = () => {
    if (liveTest && payingRef.current) return;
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
  const formOk = nameOk && emailOk && cardOk && expOk && cscOk;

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
    const attempt: LiveCheckoutAttempt = previous?.email === email && previous.memberName === memberName && previous.plan === plan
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
    const result = await requestLivePaidWelcome(attempt, proof, controller.signal, token);
    window.clearTimeout(timeout);
    if (liveRequest.current !== controller) return;
    liveRequest.current = null;
    payingRef.current = false;
    setPaying(false);
    if (result === "changed") {
      // La membresía cambió: nada de recibo, se vuelve a consultar el estado.
      liveAttempt.current = null;
      setVerifyNotice("confirmChanged");
      void checkVerification();
      return;
    }
    if (result === "invalidVerification") {
      // El enlace venció o se usó: se descarta el intento y se pide uno nuevo.
      liveAttempt.current = null;
      verifyRequest.current?.abort();
      verifyRequest.current = null;
      verificationToken.current = null;
      setVerifyBusy(false);
      setVerifyNotice(undefined);
      setVerifyShowError(false);
      setVerify({ kind: "request", invalid: true });
      return;
    }
    if (typeof result === "string") {
      setWelcomeError(result);
      return;
    }
    liveAttempt.current = null;
    verificationToken.current = null;
    setVerify({ kind: "request" });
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
    if (publicVerify) {
      const token = verificationToken.current;
      if (verify.kind !== "eligible" || !token) return;
      void confirmLiveTest(undefined, token);
      return;
    }
    if (liveTest) {
      void confirmLiveTest(proof);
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
                <span>{liveTest && i === 1 ? c.liveWelcome.checkoutTitle : label}</span>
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
        <button
          ref={summaryCtaRef}
          className="button m-cta aw-action"
          type="button"
          onClick={goCheckout}
        >
          <Icon name="cart" size={18} />
          {liveTest ? c.liveWelcome.continue : c.summary.continue}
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
      {publicVerify && verify.kind === "eligible" && (
        <p className="m-verified-notice" role="status">
          <Icon name="check" size={15} />
          <span>
            {c.verify.planNotice} <b>{verify.email}</b>
          </span>
        </p>
      )}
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

  const checkoutStep = (
    <div className="m-step" key="checkout">
      <form className="m-card m-checkout" onSubmit={onPay} noValidate>
        <button type="button" className="m-back" onClick={goBack} disabled={!!liveTest && paying}>
          {c.checkout.back}
          <Icon name="chevron" size={16} />
        </button>
        <p className="m-step-eyebrow">
          <span className="m-progress-dot" aria-hidden="true" />
          {c.checkout.eyebrow}
        </p>
        <h2 id="m-step-heading" tabIndex={-1}>
          {liveTest ? c.liveWelcome.checkoutTitle : c.checkout.title}
        </h2>
        <p className="m-step-desc">{liveTest ? c.liveWelcome.description : c.checkout.description}</p>

        <fieldset className="m-fieldset" disabled={!!liveTest && paying}>
          <legend>{c.checkout.contactTitle}</legend>
          <div className={fieldClass(nameOk)}>
            <label htmlFor="m-name">{c.checkout.name}</label>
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
            <span className="m-error" id="m-name-error" role="alert">
              {showErrors && !nameOk ? c.checkout.errorForm : ""}
            </span>
          </div>
          <div className={fieldClass(emailOk)}>
            <label htmlFor="m-email">{publicVerify ? c.verify.verified : c.checkout.email}</label>
            {publicVerify && (
              <span className="m-hint" id="m-email-hint">
                {c.verify.verifiedHint}
              </span>
            )}
            <input
              id="m-email"
              name="email"
              type="email"
              autoComplete="email"
              readOnly={publicVerify}
              aria-invalid={(showErrors && !emailOk) || undefined}
              aria-describedby={publicVerify ? "m-email-hint m-email-error" : "m-email-error"}
              enterKeyHint="next"
              value={form.email}
              onChange={(e) => {
                if (publicVerify) return;
                setForm({ ...form, email: e.target.value });
                setShowErrors(false);
                setWelcomeError(undefined);
              }}
            />
            <span className="m-error" id="m-email-error" role="alert">
              {showErrors && !emailOk ? c.checkout.errorForm : ""}
            </span>
          </div>
        </fieldset>

        <fieldset className="m-fieldset is-card" disabled={!!liveTest && paying}>
          <legend>
            <Icon name="card" size={17} />
            {c.checkout.cardTitle}
          </legend>
          <div className={fieldClass(cardOk)}>
            <label htmlFor="m-card">{c.checkout.cardNumber}</label>
            <span className="m-hint" id="m-card-hint">
              {c.checkout.numberHint}
            </span>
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
            <span className="m-error" id="m-card-error" role="alert">
              {showErrors && !cardOk ? c.checkout.errorCard : ""}
            </span>
          </div>
          <div className="m-field">
            <label htmlFor="m-ccname">{c.checkout.cardName}</label>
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
          </div>
          <div className="m-field-row">
            <div className={fieldClass(expOk)}>
              <label htmlFor="m-exp">{c.checkout.expiry}</label>
              <span className="m-hint" id="m-exp-hint">
                {c.checkout.expiryHint}
              </span>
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
              <span className="m-error" id="m-exp-error" role="alert">
                {showErrors && !expOk ? c.checkout.errorForm : ""}
              </span>
            </div>
            <div className={fieldClass(cscOk)}>
              <label htmlFor="m-csc">{c.checkout.csc}</label>
              <span className="m-hint" id="m-csc-hint">
                {c.checkout.cscHint}
              </span>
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
              <span className="m-error" id="m-csc-error" role="alert">
                {showErrors && !cscOk ? c.checkout.errorForm : ""}
              </span>
            </div>
          </div>
        </fieldset>

        <button
          className="button m-cta aw-action"
          type="submit"
          aria-busy={paying || undefined}
          disabled={!!liveTest && paying}
        >
          {paying ? (
            <span className="aw-action-spinner" aria-hidden="true" />
          ) : (
            <Icon name="lock" size={16} />
          )}
          {liveTest ? c.liveWelcome.confirm : c.checkout.pay + " " + usd(totals.dueToday)}
        </button>
        {welcomeError && <p className="m-error" role="alert">{c.liveWelcome[welcomeError]}</p>}
        {publicVerify && (
          <button type="button" className="m-ghost m-verify-switch" onClick={requestNewLink} disabled={paying}>
            {c.verify.otherEmail}
          </button>
        )}
        <p className="m-secure">
          <Icon name="lock" size={14} />
          {liveTest ? c.liveWelcome.secureNote : c.checkout.secureNote}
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

  const noticeText: Record<VerifyNotice, string> = {
    rate: c.verify.rate,
    sendError: c.verify.sendError,
    recoverSent: c.verify.recoverSent,
    recoverError: c.verify.recoverError,
    changed: c.verify.changed,
    confirmChanged: c.liveWelcome.changed,
  };
  const noticeIsError = verifyNotice !== undefined && verifyNotice !== "recoverSent";
  // Siempre presente para que los lectores de pantalla anuncien los cambios.
  const noticeLine = (
    <>
      <p className="m-error" role="alert">
        {noticeIsError && verifyNotice ? noticeText[verifyNotice] : ""}
      </p>
      <p className="m-verify-ok" role="status">
        {verifyNotice === "recoverSent" ? noticeText.recoverSent : ""}
      </p>
    </>
  );
  const blocked = verify.kind === "active_membership" || verify.kind === "activation_pending";

  const verifyStep = (
    <div className="m-step" key="verify">
      <div className="m-card m-checkout m-verify" aria-busy={verify.kind === "checking" || verifyBusy || undefined}>
        <button type="button" className="m-back" onClick={goBack}>
          {c.checkout.back}
          <Icon name="chevron" size={16} />
        </button>
        <p className="m-step-eyebrow">
          <span className="m-progress-dot" aria-hidden="true" />
          {c.checkout.eyebrow}
        </p>
        {verify.kind === "checking" ? (
          <>
            <h2 id="m-step-heading" tabIndex={-1}>
              {c.verify.title}
            </h2>
            <p className="m-step-desc m-verify-checking" role="status">
              <span className="aw-action-spinner" aria-hidden="true" />
              {c.verify.checking}
            </p>
            {noticeLine}
          </>
        ) : verify.kind === "checkError" ? (
          <>
            <h2 id="m-step-heading" tabIndex={-1}>
              {c.verify.title}
            </h2>
            <p className="m-error" role="alert">
              {c.verify.checkError}
            </p>
            <div className="m-done-actions">
              <button className="button m-cta aw-action" type="button" onClick={() => void checkVerification()}>
                {c.verify.retry}
              </button>
              <button className="m-ghost" type="button" onClick={requestNewLink}>
                {c.verify.newLink}
              </button>
            </div>
          </>
        ) : verify.kind === "sent" ? (
          <>
            <h2 id="m-step-heading" tabIndex={-1}>
              {c.verify.sentTitle}
            </h2>
            <p className="m-step-desc" role="status">
              {c.verify.sent}
            </p>
            <div className="m-done-actions">
              <button className="m-ghost" type="button" onClick={requestNewLink}>
                {c.verify.otherEmail}
              </button>
            </div>
          </>
        ) : blocked ? (
          <>
            <h2 id="m-step-heading" tabIndex={-1}>
              {verify.kind === "active_membership" ? c.verify.activeTitle : c.verify.pendingTitle}
            </h2>
            <p className="m-step-desc">
              {verify.kind === "active_membership" ? c.verify.activeBody : c.verify.pendingBody}
            </p>
            <p className="m-verify-email">
              <Icon name="check" size={14} />
              <span>
                {c.verify.verified}: <b>{verify.email}</b>
              </span>
            </p>
            <button
              className="button m-cta aw-action"
              type="button"
              onClick={() => void onRecover()}
              disabled={verifyBusy}
              aria-busy={verifyBusy || undefined}
            >
              {verifyBusy ? <span className="aw-action-spinner" aria-hidden="true" /> : <Icon name="arrow" size={16} />}
              {verify.kind === "active_membership" ? c.verify.activeAction : c.verify.pendingAction}
            </button>
            {noticeLine}
            <button className="m-ghost m-verify-switch" type="button" onClick={requestNewLink}>
              {c.verify.otherEmail}
            </button>
          </>
        ) : (
          <form onSubmit={onRequestVerification} noValidate>
            <h2 id="m-step-heading" tabIndex={-1}>
              {c.verify.title}
            </h2>
            <p className="m-step-desc">{c.verify.description}</p>
            {verify.kind === "request" && verify.invalid && (
              <p className="m-error" role="alert">
                {c.verify.invalid}
              </p>
            )}
            <fieldset className="m-fieldset" disabled={verifyBusy}>
              <legend>{c.checkout.contactTitle}</legend>
              <div className={`m-field${verifyShowError && !verifyEmailOk ? " has-error" : ""}`}>
                <label htmlFor="m-verify-email">{c.verify.email}</label>
                <input
                  id="m-verify-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  aria-invalid={(verifyShowError && !verifyEmailOk) || undefined}
                  aria-describedby="m-verify-email-error"
                  enterKeyHint="send"
                  value={verifyEmail}
                  onChange={(e) => {
                    setVerifyEmail(e.target.value);
                    setVerifyShowError(false);
                    setVerifyNotice(undefined);
                  }}
                />
                <span className="m-error" id="m-verify-email-error" role="alert">
                  {verifyShowError && !verifyEmailOk ? c.verify.emailError : ""}
                </span>
              </div>
            </fieldset>
            <button
              className="button m-cta aw-action"
              type="submit"
              disabled={verifyBusy}
              aria-busy={verifyBusy || undefined}
            >
              {verifyBusy ? <span className="aw-action-spinner" aria-hidden="true" /> : <Icon name="arrow" size={16} />}
              {c.verify.send}
            </button>
            {noticeLine}
          </form>
        )}
      </div>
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
          {c.processing.steps.map((label, i) => (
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
        <span className="m-done-check" aria-hidden="true">
          <svg viewBox="0 0 64 64" fill="none" stroke="currentColor">
            <circle cx="32" cy="32" r="30" strokeWidth="3" />
            <path d="M20 33.5 28.5 42 45 24" strokeWidth="4" />
          </svg>
        </span>
        <p className="m-step-eyebrow">{c.done.eyebrow}</p>
        <h2 id="m-step-heading" tabIndex={-1}>
          {liveTest ? c.liveWelcome.receiptTitle : c.done.title}
        </h2>
        <p className="m-step-desc">{liveTest ? c.liveWelcome.receiptHint : c.done.description}</p>
        <div className="m-ref">
          <span>{liveTest ? c.liveWelcome.supportReference : c.done.reference}</span>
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
          <button
            className="button"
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
        <p className="m-demo-note">{liveTest ? c.processing.note : c.done.disclaimer}</p>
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
        ? publicVerify && verify.kind !== "eligible"
          ? verifyStep
          : checkoutStep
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
            aria-label={`Agentic Wellness AI, ${c.home.toLowerCase()}`}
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
        {stepper}
        <div className={bodyWidth}>
          {body}
          {step !== "processing" && summaryCard}
        </div>

        {step === "plan" && (
          <div className="m-mobile-bar" data-visible={barVisible || undefined}>
            <p className="m-mobile-bar-total">
              <strong>{usd(totals.dueToday)}</strong>
              <small>{plan === "annual" ? c.summary.dueAnnual : c.summary.dueMonthly}</small>
            </p>
            <button className="button m-cta aw-action" type="button" onClick={goCheckout}>
              <Icon name="cart" size={18} />
              {liveTest ? c.liveWelcome.continue : c.summary.continue}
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
