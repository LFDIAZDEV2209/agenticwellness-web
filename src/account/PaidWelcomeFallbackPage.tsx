import { useEffect, useLayoutEffect, useRef } from "react";
import { BrandMark } from "../components/BrandMark";
import { Icon } from "../components/Icon";
import { usePreferences } from "../i18n/usePreferences";
import { ROUTES } from "../router";
import { usePageMeta } from "../seo/usePageMeta";
import { PAID_WELCOME_PATHS } from "./paidWelcomePaths";
import "../styles/account.css";

const copy = {
  es: {
    title: "Abre la app en tu teléfono",
    reopen: "Después de instalarla, vuelve a abrir el enlace del correo en tu teléfono para continuar.",
    retryInMail: "Si ya instalaste la app, vuelve a tocar el enlace desde tu app de correo.",
    unavailable: "Por ahora la app no está disponible en la tienda.",
    language: "Cambiar idioma a inglés",
    label: { ios: "Descargar en App Store", android: "Descargar en Google Play" },
    soon: { ios: "App Store · Próximamente", android: "Google Play · Próximamente" },
  },
  en: {
    title: "Open the app on your phone",
    reopen: "After installing the app, open the link in your email again on your phone to continue.",
    retryInMail: "Already installed the app? Tap the link again from your email app.",
    unavailable: "The app isn't available in the store yet.",
    language: "Switch language to Spanish",
    label: { ios: "Download on the App Store", android: "Get it on Google Play" },
    soon: { ios: "App Store · Coming soon", android: "Google Play · Coming soon" },
  },
} as const;

type Platform = "ios" | "android";

const androidPackage = import.meta.env.VITE_PAID_WELCOME_ANDROID_PACKAGE?.trim();

function devicePlatform(): Platform | null {
  const { userAgent, maxTouchPoints } = navigator;
  if (/iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1)) {
    return "ios";
  }
  return /Android/i.test(userAgent) ? "android" : null;
}

function listing(platform: Platform, configured: string | undefined): string | undefined {
  if (!configured || !URL.canParse(configured)) return;
  const url = new URL(configured);
  if (url.protocol !== "https:" || url.username || url.password || url.port) return;
  if (platform === "ios") {
    if (url.hostname !== "apps.apple.com" || !/^\/(?:[a-z]{2}\/)?app\/(?:[^/]+\/)?id\d+\/?$/i.test(url.pathname)) return;
    return url.origin + url.pathname;
  }
  if (androidPackage && /^[a-zA-Z]\w*(?:\.[a-zA-Z]\w*)+$/.test(androidPackage) &&
      url.hostname === "play.google.com" && url.pathname === "/store/apps/details" &&
      url.searchParams.getAll("id").length === 1 && url.searchParams.get("id") === androidPackage) {
    return url.origin + url.pathname + "?id=" + encodeURIComponent(androidPackage);
  }
}

const stores = {
  ios: listing("ios", import.meta.env.VITE_IOS_APP_STORE_URL),
  android: listing("android", import.meta.env.VITE_ANDROID_PLAY_STORE_URL),
};

export function PaidWelcomeFallbackPage() {
  const { language, theme, toggleLanguage, toggleTheme } = usePreferences();
  const c = copy[language];
  const platform = devicePlatform();
  const options: Platform[] = platform ? [platform] : ["ios", "android"];
  const destination = platform ? stores[platform] : undefined;
  const isEnglishPath = window.location.pathname.replace(/\/+$/, "") === PAID_WELCOME_PATHS.en;
  const routedLanguage = useRef(false);
  const forwarded = useRef(false);

  useLayoutEffect(() => {
    if (routedLanguage.current) return;
    routedLanguage.current = true;
    if ((isEnglishPath ? "en" : "es") !== language) toggleLanguage();
  }, [isEnglishPath, language, toggleLanguage]);

  usePageMeta({ title: c.title, description: c.reopen, path: isEnglishPath ? PAID_WELCOME_PATHS.en : PAID_WELCOME_PATHS.es });

  useEffect(() => {
    // Si el SO verificó y abrió la app, nunca se carga esta página. Si el
    // navegador bloquea el envío a la tienda, queda disponible el enlace.
    if (!destination || forwarded.current) return;
    forwarded.current = true;
    window.location.replace(destination);
  }, [destination]);

  return (
    <div className="account-page">
      <meta name="robots" content="noindex" />
      <meta name="referrer" content="no-referrer" />
      <header className="account-header">
        <div className="container account-header-inner">
          <a className="account-brand" href={ROUTES.home}>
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
        <h1>{c.title}</h1>
        <section className="account-card">
          {!options.some(option => stores[option]) && <p>{c.unavailable}</p>}
          <div className="account-actions">
            {options.map(option => stores[option] ? (
              <a key={option} className="button aw-action" href={stores[option]} referrerPolicy="no-referrer" rel="noreferrer">
                {c.label[option]} <Icon name="diagonal" size={16} />
              </a>
            ) : (
              <span className="account-store-soon" key={option}>{c.soon[option]}</span>
            ))}
          </div>
          <p>{c.reopen}</p>
          <p className="account-hint">{c.retryInMail}</p>
        </section>
      </main>
    </div>
  );
}
