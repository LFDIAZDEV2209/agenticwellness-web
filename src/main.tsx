import { StrictMode, Suspense, lazy, useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { isPaidWelcomePath } from "./account/paidWelcomePaths";
import { takeResetLink } from "./account/resetLink";
import type { ResetLinkArrival } from "./account/resetLink";
import { LandingPage } from "./landing/LandingPage";
import { PreferencesProvider } from "./i18n/Preferences";
import { ROUTES, isMembershipPath, isResetPasswordPath, replaceLegacyPath, usePathname } from "./router";
import type { CheckoutTokenArrival } from "./membership/MembershipPage";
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
const ResetPasswordPage = lazy(() =>
  import("./account/ResetPasswordPage").then((m) => ({
    default: m.ResetPasswordPage,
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
// Atención al usuario (canal de WhatsApp): URL declarada en el perfil de
// WhatsApp Business y en el footer.
const UserSupportPage = lazy(() =>
  import("./user-support/UserSupportPage").then((m) => ({
    default: m.UserSupportPage,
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

// Enlace de verificación del checkout público: el token opaco sale de la URL
// antes de montar la página y solo se conserva en memoria.
function takeCheckoutToken(): CheckoutTokenArrival | undefined {
  const { pathname, search, hash } = window.location;
  if (!isMembershipPath(pathname.replace(/\/+$/, "")) || !hash.startsWith("#checkoutToken=")) return;
  window.history.replaceState(window.history.state, "", pathname + search);
  return { value: /^#checkoutToken=([A-Za-z0-9._~-]{16,1024})$/.exec(hash)?.[1] ?? null };
}

function Router({
  initialCheckoutTest,
  initialCheckoutToken,
  initialResetLink,
}: {
  initialCheckoutTest?: string;
  initialCheckoutToken?: CheckoutTokenArrival;
  initialResetLink?: ResetLinkArrival;
}) {
  const pathname = usePathname();
  const [checkoutTest, setCheckoutTest] = useState(initialCheckoutTest);
  const [checkoutToken, setCheckoutToken] = useState(initialCheckoutToken);
  // Cada enlace nuevo vuelve a montar la página con su propio estado.
  const [resetLink, setResetLink] = useState(() => ({
    arrival: initialResetLink ?? { link: null, language: null },
    id: 0,
  }));
  // El token del enlace no sobrevive a su uso ni a la salida de la ruta.
  const dropResetLink = useCallback(() => {
    setResetLink((current) => current.arrival.link
      ? { ...current, arrival: { ...current.arrival, link: null } }
      : current);
  }, []);
  useEffect(() => {
    if (pathname !== ROUTES.membership) setCheckoutTest(undefined);
    if (!isMembershipPath(pathname)) setCheckoutToken(undefined);
    if (!isResetPasswordPath(pathname)) dropResetLink();
  }, [pathname, dropResetLink]);
  useEffect(() => {
    // Pegar el enlace en una pestaña que ya está en membresía no recarga la web.
    const syncFragment = () => {
      const arrival = takeCheckoutToken();
      if (arrival) setCheckoutToken(arrival);
      const proof = takeCheckoutTest();
      if (proof !== undefined) setCheckoutTest(proof ?? undefined);
      // Un enlace pegado en una pestaña abierta en la ruta llega por hashchange.
      const reset = window.location.hash ? takeResetLink() : undefined;
      if (reset) setResetLink(({ id }) => ({ arrival: reset, id: id + 1 }));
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
  if (isResetPasswordPath(pathname)) {
    return (
      <Suspense fallback={null}>
        <ResetPasswordPage key={resetLink.id} arrival={resetLink.arrival} onDiscard={dropResetLink} />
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
        <MembershipPage
          key={checkoutTest ? "test" : "demo"}
          checkoutTest={checkoutTest}
          checkoutToken={checkoutToken}
        />
      </Suspense>
    );
  }
  if (pathname === ROUTES.userSupport) {
    return (
      <Suspense fallback={null}>
        <UserSupportPage />
      </Suspense>
    );
  }
  return <LandingPage />;
}

// Antes de montar nada: el enlace de recuperación sale de la URL al instante.
const initialResetLink = takeResetLink();
replaceLegacyPath();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PreferencesProvider>
      <Router
        initialCheckoutToken={takeCheckoutToken()}
        initialCheckoutTest={takeCheckoutTest() ?? undefined}
        initialResetLink={initialResetLink}
      />
    </PreferencesProvider>
  </StrictMode>,
);
