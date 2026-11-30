import { StrictMode, Suspense, lazy } from "react";
import { createRoot } from "react-dom/client";
import { LandingPage } from "./landing/LandingPage";
import { PreferencesProvider } from "./i18n/Preferences";
import { paidActivationDemoConfigured, paidWelcomeNativeEnabled } from "./membership/paidActivationDemo";
import { isPaidWelcomePath, ROUTES, usePathname } from "./router";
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

function Router() {
  const pathname = usePathname();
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
  if (pathname === ROUTES.membership) {
    return (
      <Suspense fallback={null}>
        <MembershipPage />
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PreferencesProvider>
      <Router />
    </PreferencesProvider>
  </StrictMode>,
);
