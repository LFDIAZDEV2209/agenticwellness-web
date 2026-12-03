import { useLayoutEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { BrandMark } from "../components/BrandMark";
import { Icon } from "../components/Icon";
import { usePreferences } from "../i18n/usePreferences";
import { ROUTES } from "../router";
import { usePageMeta } from "../seo/usePageMeta";
import type { ResetLink, ResetLinkArrival } from "./resetLink";
import "../styles/account.css";

const copy = {
  es: {
    title: "Restablecer contraseña",
    description: "Crea una nueva contraseña para tu cuenta de Agentic Wellness.",
    done: "Contraseña actualizada",
    doneHint: "Abre la app e inicia sesión con tu nueva contraseña.",
    password: "Nueva contraseña",
    confirmation: "Confirmar contraseña",
    passwordPlaceholder: "8 caracteres o más",
    confirmationPlaceholder: "Repite la nueva contraseña",
    hint: "Usa al menos 8 caracteres, con una mayúscula, una minúscula, un número y un símbolo.",
    submit: "Guardar contraseña",
    submitting: "Guardando…",
    home: "Agentic Wellness AI, inicio",
    language: "Cambiar idioma a inglés",
    errors: {
      invalid: "El enlace no es válido, ya se usó o venció.",
      mismatch: "Las contraseñas no coinciden.",
      policy: "La contraseña no cumple los requisitos.",
      rate: "Demasiados intentos. Espera unos minutos y vuelve a intentarlo.",
      unavailable: "La recuperación no está disponible en este momento. Intenta más tarde.",
      network: "No pudimos guardar la contraseña. Intenta de nuevo.",
    },
    expiredHint: "Abre la app y solicita un nuevo enlace de recuperación. Cada enlace funciona una sola vez durante 60 minutos.",
  },
  en: {
    title: "Reset your password",
    description: "Create a new password for your Agentic Wellness account.",
    done: "Password updated",
    doneHint: "Open the app and sign in with your new password.",
    password: "New password",
    confirmation: "Confirm password",
    passwordPlaceholder: "8 characters or more",
    confirmationPlaceholder: "Re-enter the new password",
    hint: "Use at least 8 characters, including an uppercase letter, a lowercase letter, a number, and a symbol.",
    submit: "Save password",
    submitting: "Saving…",
    home: "Agentic Wellness AI, home",
    language: "Switch language to Spanish",
    errors: {
      invalid: "This link is invalid, was already used, or has expired.",
      mismatch: "The passwords do not match.",
      policy: "The password does not meet the requirements.",
      rate: "Too many attempts. Wait a few minutes and try again.",
      unavailable: "Password recovery is unavailable right now. Try again later.",
      network: "We couldn’t save your password. Try again.",
    },
    expiredHint: "Open the app and request a new recovery link. Each link works once, for 60 minutes.",
  },
} as const;

const CONFIRM_PATH = "/api/auth/account/password-reset/confirm";
// Vacío en producción: misma web y mismo origen que la página.
const gateway = (import.meta.env.VITE_GATEWAY_BASE_URL ?? "").replace(/\/+$/, "");

type FormError = Exclude<keyof (typeof copy)["es"]["errors"], "invalid">;

async function responseCode(response: Response): Promise<string | undefined> {
  try {
    const data = (await response.json()) as { code?: unknown };
    return typeof data?.code === "string" ? data.code : undefined;
  } catch {
    return undefined;
  }
}

export function ResetPasswordPage({
  arrival,
  onDiscard,
}: {
  arrival: ResetLinkArrival;
  /** Borra también la copia que conserva el router. */
  onDiscard: () => void;
}) {
  const { language, theme, toggleLanguage, toggleTheme } = usePreferences();
  const c = copy[language];
  const languageApplied = useRef(false);
  // El token solo vive en memoria y se descarta al terminar o al ser rechazado.
  const [link, setLink] = useState<ResetLink | null>(arrival.link);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<FormError | null>(null);

  usePageMeta({
    title: done ? c.done : c.title,
    description: c.description,
    path: language === "en" ? ROUTES.resetPasswordEn : ROUTES.resetPassword,
  });

  useLayoutEffect(() => {
    if (languageApplied.current) return;
    languageApplied.current = true;
    if (arrival.language && arrival.language !== language) toggleLanguage();
  }, [arrival.language, language, toggleLanguage]);

  const discard = () => {
    onDiscard();
    setLink(null);
    setPassword("");
    setConfirmation("");
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!link || busy) return;
    if (password !== confirmation) {
      setError("mismatch");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`${gateway}${CONFIRM_PATH}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ ...link, newPassword: password }),
      });
      if (response.status === 204) {
        discard();
        setDone(true);
        return;
      }
      const code = await responseCode(response);
      if (response.status === 400 && code === "invalid_reset_link") {
        discard();
        return;
      }
      if (response.status === 400 && code === "password_policy") setError("policy");
      else if (response.status === 429) setError("rate");
      else if (response.status === 503) setError("unavailable");
      else setError("network");
    } catch {
      setError("network");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="account-page">
      <meta name="robots" content="noindex" />
      <meta name="referrer" content="no-referrer" />
      <header className="account-header">
        <div className="container account-header-inner">
          <a className="account-brand" href={ROUTES.home} aria-label={c.home}>
            <span className="brand-symbol"><BrandMark /></span>
            <span>Agentic Wellness <b className="brand-ai">AI</b></span>
          </a>
          <div className="account-controls">
            <button className="language-control" type="button" onClick={toggleLanguage} aria-label={c.language}>
              <Icon name="globe" size={17} />
              <span>{language.toUpperCase()}</span>
            </button>
            <button className="icon-button theme-control" type="button" onClick={toggleTheme} aria-label={
              language === "es" ? theme === "light" ? "Tema oscuro" : "Tema claro"
                : theme === "light" ? "Dark theme" : "Light theme"
            }>
              <Icon name={theme === "light" ? "moon" : "sun"} size={18} />
            </button>
          </div>
        </div>
      </header>
      <main className="container account-main">
        <h1>{done ? c.done : c.title}</h1>
        <section className="account-card">
          {done ? (
            <p role="status">{c.doneHint}</p>
          ) : link ? (
            <form onSubmit={submit} aria-busy={busy}>
              <p id="reset-password-hint">{c.hint}</p>
              <label>
                {c.password}
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder={c.passwordPlaceholder}
                  minLength={8}
                  maxLength={128}
                  required
                  aria-describedby="reset-password-hint"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
              </label>
              <label>
                {c.confirmation}
                <input
                  type="password"
                  autoComplete="new-password"
                  placeholder={c.confirmationPlaceholder}
                  minLength={8}
                  maxLength={128}
                  required
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                />
              </label>
              {error && <p className="account-error" role="alert">{c.errors[error]}</p>}
              <div className="account-actions">
                <button className="button aw-action" type="submit" disabled={busy}>
                  {busy ? c.submitting : c.submit}
                </button>
              </div>
            </form>
          ) : (
            <>
              <p className="account-error" role="alert">{c.errors.invalid}</p>
              <p>{c.expiredHint}</p>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
