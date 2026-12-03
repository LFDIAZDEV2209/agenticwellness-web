import { StrictMode, Suspense, lazy, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { LandingPage } from "./landing/LandingPage";
import { PreferencesProvider } from "./i18n/Preferences";
import { paidActivationDemoConfigured, paidWelcomeNativeEnabled } from "./membership/paidActivationDemo";
import { PUBLIC_CHECKOUT } from "./membership/publicCheckout";
import type { CheckoutTokenArrival } from "./membership/MembershipPage";
import { isMembershipPath, isPaidWelcomePath, ROUTES, usePathname } from "./router";
import "./styles/index.css";
// Orden de hojas heredado: programs.css va después de index.css.
import "./styles/programs.css";

// Carga diferida: la página de cuenta y su CSS no entran en el grafo estático
// de la home, así que el orden de las hojas de estilo del sitio no cambia.
const DeleteAccountPage = lazy(() =>
  import("./account/DeleteAccountPage").then((m) => ({
    default: m.DeleteAccountPage,
  })),
);
const ResetPasswordPage = lazy(() =>
  import("./account/ResetPasswordPage").then((m) => ({
    default: m.ResetPasswordPage,
  })),
);
const ActivateMembershipPage = !paidWelcomeNativeEnabled && import.meta.env.DEV && paidActivationDemoConfigured
  ? lazy(() => import("./account/ActivateMembershipPage").then((m) => ({
      default: m.ActivateMembershipPage,
    })))
  : null;
const PaidWelcomeFallbackPage = paidWelcomeNativeEnabled
  ? lazy(() => import("./account/PaidWelcomeFallbackPage").then((m) => ({
      default: m.PaidWelcomeFallbackPage,
    })))
  : null;
// La membresía es un micro-frontend igual: chunk y CSS independientes.
const MembershipPage = lazy(() =>
  import("./membership/MembershipPage").then((m) => ({
    default: m.MembershipPage,
  })),
);
// Página pública del canal de WhatsApp para pacientes: URL declarada en el
// perfil de WhatsApp Business y en el footer.
const PatientChannelPage = lazy(() =>
  import("./patient-channel/PatientChannelPage").then((m) => ({
    default: m.PatientChannelPage,
  })),
);

// Enlace de verificación del checkout público: el token opaco sale de la URL
// antes de montar la página y solo se conserva en memoria.
function takeCheckoutToken(): CheckoutTokenArrival | undefined {
  const { pathname, search, hash } = window.location;
  if (!isMembershipPath(pathname) || !hash.startsWith("#checkoutToken=")) return;
  window.history.replaceState(window.history.state, "", pathname + search);
  return { value: /^#checkoutToken=([A-Za-z0-9._~-]{16,1024})$/.exec(hash)?.[1] ?? null };
}

// En el build público la verificación de correo siempre manda: un fragmento de
// clave privada (#checkout-test, enlace viejo, pestaña reutilizada o
// navegación SPA) se quita de la URL y se descarta sin llegar a ninguna página.
function discardPrivateCheckoutKey(): void {
  const { pathname, search, hash } = window.location;
  if (!PUBLIC_CHECKOUT || !isMembershipPath(pathname) || !hash.startsWith("#checkout-test=")) return;
  window.history.replaceState(window.history.state, "", pathname + search);
}

function Router({ initialCheckoutToken }: { initialCheckoutToken?: CheckoutTokenArrival }) {
  const pathname = usePathname();
  const [checkoutToken, setCheckoutToken] = useState(initialCheckoutToken);
  useEffect(() => {
    if (!isMembershipPath(pathname)) setCheckoutToken(undefined);
  }, [pathname]);
  useEffect(() => {
    // Pegar el enlace en una pestaña que ya está en membresía no recarga la web.
    const syncFragment = () => {
      discardPrivateCheckoutKey();
      const arrival = takeCheckoutToken();
      if (arrival) setCheckoutToken(arrival);
    };
    window.addEventListener("hashchange", syncFragment);
    window.addEventListener("popstate", syncFragment);
    return () => {
      window.removeEventListener("hashchange", syncFragment);
      window.removeEventListener("popstate", syncFragment);
    };
  }, []);
  if (isPaidWelcomePath(pathname)) {
    const WelcomePage = PaidWelcomeFallbackPage || ActivateMembershipPage;
    if (WelcomePage) {
      return <Suspense fallback={null}><WelcomePage /></Suspense>;
    }
  }
  if (pathname === ROUTES.resetPassword || pathname === ROUTES.resetPasswordEnglish) {
    return (
      <Suspense fallback={null}>
        <ResetPasswordPage />
      </Suspense>
    );
  }
  if (pathname === ROUTES.deleteAccount) {
    return (
      <Suspense fallback={null}>
        <DeleteAccountPage />
      </Suspense>
    );
  }
  if (isMembershipPath(pathname)) {
    return (
      <Suspense fallback={null}>
        <MembershipPage checkoutToken={checkoutToken} />
      </Suspense>
    );
  }
  if (pathname === ROUTES.patientChannel) {
    return (
      <Suspense fallback={null}>
        <PatientChannelPage />
      </Suspense>
    );
  }
  return <LandingPage />;
}

if (paidWelcomeNativeEnabled && isPaidWelcomePath(window.location.pathname)) {
  // El fallback no prepara ni consume la invitación en el navegador.
  if (window.location.hash || window.location.search) {
    window.history.replaceState(null, "", window.location.pathname);
  }
  const referrer = document.createElement("meta");
  referrer.name = "referrer";
  referrer.content = "no-referrer";
  document.head.append(referrer);
}

discardPrivateCheckoutKey();
const initialCheckoutToken = takeCheckoutToken();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PreferencesProvider>
      <Router initialCheckoutToken={initialCheckoutToken} />
    </PreferencesProvider>
  </StrictMode>,
);
