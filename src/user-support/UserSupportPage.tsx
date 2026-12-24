import {
  ArrowRight,
  BellRinging,
  BookOpenText,
  EnvelopeSimple,
  ForkKnife,
  Heartbeat,
  WarningCircle,
  WhatsappLogo,
  X,
} from "@phosphor-icons/react";
import { BrandMark } from "../components/BrandMark";
import { Icon } from "../components/Icon";
import { contact, whatsappUrl } from "../config/contact";
import { usePreferences } from "../i18n/usePreferences";
import { ROUTES, privacyUrl } from "../router";
import { usePageMeta } from "../seo/usePageMeta";
import { userSupportContent } from "./content";
import type { UserSupportContent } from "./content";
import "../styles/account.css";
import "../styles/user-support.css";

const mailto = `mailto:${contact.supportEmail}`;

/**
 * Página pública de atención al usuario.
 *
 * Es la URL que se declara en el perfil de WhatsApp Business: explica el uso
 * asistencial, el opt-in/opt-out y la privacidad. No vende ni promociona
 * suplementos y deja explícito que no sustituye una urgencia.
 */
export function UserSupportPage() {
  const { language } = usePreferences();
  const c = userSupportContent[language];

  usePageMeta({
    title: c.metaTitle,
    description: c.metaDescription,
    path: ROUTES.userSupport,
  });

  return (
    <div className="account-page support-page">
      <SupportHeader c={c} />
      <main>
        <Hero c={c} />
        <div className="container support-body">
          <aside className="support-urgent" aria-labelledby="urgent-title">
            <WarningCircle size={28} weight="fill" aria-hidden />
            <div>
              <h2 id="urgent-title">{c.urgentTitle}</h2>
              <p>{c.urgent}</p>
            </div>
          </aside>
          <Uses c={c} />
          <OptOut c={c} />
          <Commitments c={c} />
          <footer className="support-footer">
            <p>{c.legal}</p>
            <a className="support-link" href={privacyUrl(language)}>
              {c.privacyPolicy}
            </a>
            <a className="support-link" href={ROUTES.home}>
              {c.back}
            </a>
          </footer>
        </div>
      </main>
    </div>
  );
}

function SupportHeader({ c }: { c: UserSupportContent }) {
  const { language, theme, toggleLanguage, toggleTheme } = usePreferences();
  return (
    <header className="account-header">
      <div className="container account-header-inner">
        <a className="account-brand" href={ROUTES.home} aria-label={c.home}>
          <span className="brand-symbol">
            <BrandMark />
          </span>
          <span>
            Agentic Wellness <b className="brand-ai">AI</b>
          </span>
        </a>
        <div className="account-controls">
          <button
            className="language-control"
            onClick={toggleLanguage}
            type="button"
            aria-label={c.switchLanguage}
          >
            <Icon name="globe" size={17} />
            <span>{language.toUpperCase()}</span>
          </button>
          <button
            className="icon-button theme-control"
            onClick={toggleTheme}
            type="button"
            aria-label={theme === "light" ? c.darkTheme : c.lightTheme}
          >
            <Icon name={theme === "light" ? "moon" : "sun"} size={19} />
          </button>
        </div>
      </div>
    </header>
  );
}

function Hero({ c }: { c: UserSupportContent }) {
  return (
    <section className="support-hero">
      <div className="container support-hero-inner">
        <div>
          <h1>{c.title}</h1>
          <p className="support-intro">{c.intro}</p>
          <a
            className="aw-action support-cta"
            href={whatsappUrl(c.whatsappMessage)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsappLogo size={22} weight="fill" aria-hidden />
            {c.whatsapp}
          </a>
          <dl className="support-contacts">
            <div>
              <dt>{c.numberLabel}</dt>
              <dd>{contact.displayNumber}</dd>
            </div>
            <div>
              <dt>{c.emailLabel}</dt>
              <dd>
                <a href={mailto}>{contact.supportEmail}</a>
              </dd>
            </div>
          </dl>
        </div>
        <img
          className="support-pearl"
          src="/media/vita-v2-640.webp"
          srcSet="/media/vita-v2-480.webp 480w, /media/vita-v2-640.webp 640w"
          sizes="(min-width: 860px) 380px, 150px"
          width={640}
          height={640}
          alt=""
        />
      </div>
    </section>
  );
}

function Uses({ c }: { c: UserSupportContent }) {
  const uses = [
    { tone: "violet", Glyph: Heartbeat, text: c.uses.checkIn },
    { tone: "teal", Glyph: ForkKnife, text: c.uses.habits },
    { tone: "indigo", Glyph: BookOpenText, text: c.uses.education },
    { tone: "rose", Glyph: BellRinging, text: c.uses.notices },
  ];
  return (
    <section aria-labelledby="uses-title">
      <h2 id="uses-title">{c.uses.title}</h2>
      <p className="support-lead">{c.uses.body}</p>
      <ul className="support-uses">
        {uses.map(({ tone, Glyph, text }) => (
          <li key={tone} data-tone={tone}>
            <span className="support-glyph">
              <Glyph size={24} weight="duotone" aria-hidden />
            </span>
            {text}
          </li>
        ))}
      </ul>
    </section>
  );
}

function OptOut({ c }: { c: UserSupportContent }) {
  const replies = [
    { spanish: "SALIR", english: "STOP", result: c.optOut.stop },
    { spanish: "INICIAR", english: "START", result: c.optOut.start },
  ];
  return (
    <section className="support-optout" aria-labelledby="optout-title">
      <div>
        <h2 id="optout-title">{c.optOut.title}</h2>
        <p>{c.optOut.body}</p>
        <p className="support-optout-mail">
          <EnvelopeSimple size={20} weight="bold" aria-hidden />
          <span>
            {c.optOut.emailBefore} <a href={mailto}>{contact.supportEmail}</a>{" "}
            {c.optOut.emailAfter}
          </span>
        </p>
      </div>
      <ul className="support-replies">
        {replies.map(({ spanish, english, result }) => (
          <li key={spanish}>
            <p className="support-bubble">
              <kbd lang="es">{spanish}</kbd> <span>{c.optOut.or}</span>{" "}
              <kbd lang="en">{english}</kbd>
            </p>
            <p className="support-result">
              <ArrowRight size={18} weight="bold" aria-hidden />
              {result}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Commitments({ c }: { c: UserSupportContent }) {
  return (
    <div className="support-commitments">
      <section aria-labelledby="never-title">
        <h2 id="never-title">{c.never.title}</h2>
        <ul className="support-never">
          {c.never.items.map((item) => (
            <li key={item}>
              <X size={18} weight="bold" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      </section>
      <div className="support-terms">
        <section aria-labelledby="audience-title">
          <h2 id="audience-title">{c.audience.title}</h2>
          <p>{c.audience.body}</p>
        </section>
        <section aria-labelledby="privacy-title">
          <h2 id="privacy-title">{c.privacy.title}</h2>
          <p>{c.privacy.body}</p>
          <a className="support-link" href={ROUTES.deleteAccount}>
            {c.privacy.link}
          </a>
        </section>
      </div>
    </div>
  );
}
