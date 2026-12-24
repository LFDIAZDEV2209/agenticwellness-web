import { useEffect, useState } from "react";
import { RESET_PASSWORD_PATHS } from "./account/resetPasswordPaths";

/** Rutas de la web. Sin dependencias: History API + `popstate`. */
export const ROUTES = {
  home: "/",
  deleteAccount: "/eliminar-cuenta",
  /** Destino fijo del correo de recuperación (Auth `Email:PasswordResetUrl`). */
  resetPassword: RESET_PASSWORD_PATHS.es,
  resetPasswordEn: RESET_PASSWORD_PATHS.en,
  membership: "/membresia",
  /** Alias en inglés: los enlaces de verificación en inglés abren aquí. */
  membershipEn: "/membership",
  userSupport: "/atencion-al-usuario",
} as const;

/** Política de privacidad: página estática bilingüe (`public/privacy.html`). */
export function privacyUrl(language: "es" | "en"): string {
  return language === "en" ? "/privacy.html#en" : "/privacy.html";
}

/** URL anterior de atención al usuario: sigue declarada en enlaces ya publicados. */
const LEGACY_USER_SUPPORT_PATH = "/atencion-al-paciente";

/** Lleva la URL anterior a la vigente sin dejarla en el historial. */
export function replaceLegacyPath() {
  const { pathname, search, hash } = window.location;
  if (normalize(pathname) !== LEGACY_USER_SUPPORT_PATH) return;
  window.history.replaceState(window.history.state, "", ROUTES.userSupport + search + hash);
}

function normalize(pathname: string): string {
  const clean = pathname.replace(/\/+$/, "");
  return clean === "" ? "/" : clean;
}

export function isMembershipPath(path: string): boolean {
  return path === ROUTES.membership || path === ROUTES.membershipEn;
}

export function isResetPasswordPath(path: string): boolean {
  return path === ROUTES.resetPassword || path === ROUTES.resetPasswordEn;
}

export function usePathname(): string {
  const [pathname, setPathname] = useState(() =>
    normalize(window.location.pathname),
  );
  useEffect(() => {
    const sync = () => setPathname(normalize(window.location.pathname));
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  return pathname;
}

export function navigate(path: string) {
  window.history.pushState({}, "", path);
  window.dispatchEvent(new PopStateEvent("popstate"));
  window.scrollTo(0, 0);
}
