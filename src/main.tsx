import { StrictMode, Suspense, lazy, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { isPaidWelcomePath } from "./account/paidWelcomePaths";
import { LandingPage } from "./landing/LandingPage";
import { PreferencesProvider } from "./i18n/Preferences";
import { ROUTES, usePathname } from "./router";
import "./styles/index.css";
// Orden de hojas heredado: programs.css va después de index.css.
import "./styles/programs.css";
// Primario de acción y estados del CTA compartidos (landing y membresía).
import "./styles/brand.css";

// Carga diferida: la página de cuenta y su CSS no entran en el grafo estático
// de la home, así que el orden de las hojas de estilo del sitio no cambia.
const DeleteAccountPage = lazy(() =>
  import("./account/DeleteAccountPage").then((m) => ({
    default: m.DeleteAccountPage,
  })),
);
// La membresía es un micro-frontend igual: chunk y CSS independientes.
const MembershipPage = lazy(() =>
  import("./membership/MembershipPage").then((m) => ({
    default: m.MembershipPage,
  })),
);
const PaidWelcomeFallbackPage = lazy(() =>
  import("./account/PaidWelcomeFallbackPage").then((m) => ({
    default: m.PaidWelcomeFallbackPage,
  })),
);
// Página pública del canal de WhatsApp para pacientes: URL declarada en el
// perfil de WhatsApp Business y en el footer.
const PatientChannelPage = lazy(() =>
  import("./patient-channel/PatientChannelPage").then((m) => ({
    default: m.PatientChannelPage,
  })),
);

// El fragmento no viaja al servidor. Quítalo antes de montar cualquier página
// o seguir un enlace. El respaldo web no lee las credenciales del correo.
function takeCheckoutTest(): string | null | undefined {
  const { pathname, search, hash } = window.location;
  const route = pathname.replace(/\/+$/, "");
  const isCheckoutTest = route === ROUTES.membership && hash.startsWith("#checkout-test=");
  if (!isCheckoutTest && !(hash && isPaidWelcomePath(route))) return;
  window.history.replaceState(window.history.state, "", pathname + search);
  if (isCheckoutTest) {
    // Base64url canónico sin relleno para exactamente 32 bytes.
    return /^#checkout-test=([A-Za-z0-9_-]{42}[AEIMQUYcgkosw048])$/.exec(hash)?.[1] ?? null;
  }
}

function Router({ initialCheckoutTest }: { initialCheckoutTest?: string }) {
  const pathname = usePathname();
  const [checkoutTest, setCheckoutTest] = useState(initialCheckoutTest);
  useEffect(() => {
    if (pathname !== ROUTES.membership) setCheckoutTest(undefined);
  }, [pathname]);
  useEffect(() => {
    // Pegar el enlace en una pestaña que ya está en membresía no recarga la web.
    const syncFragment = () => {
      const proof = takeCheckoutTest();
      if (proof !== undefined) setCheckoutTest(proof ?? undefined);
    };
    window.addEventListener("hashchange", syncFragment);
    window.addEventListener("popstate", syncFragment);
    return () => {
      window.removeEventListener("hashchange", syncFragment);
      window.removeEventListener("popstate", syncFragment);
    };
  }, []);
  if (isPaidWelcomePath(pathname)) {
    return (
      <Suspense fallback={null}>
        <PaidWelcomeFallbackPage />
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
        <MembershipPage key={checkoutTest ? "test" : "demo"} checkoutTest={checkoutTest} />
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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PreferencesProvider>
      <Router initialCheckoutTest={takeCheckoutTest() ?? undefined} />
    </PreferencesProvider>
  </StrictMode>,
);
