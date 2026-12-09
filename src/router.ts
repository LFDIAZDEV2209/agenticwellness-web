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
  patientChannel: "/atencion-al-paciente",
} as const;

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
