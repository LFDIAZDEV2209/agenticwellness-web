import { useEffect, useState } from "react";
import { PAID_WELCOME_PATHS } from "./account/paidWelcomePaths";

/** Rutas de la web. Sin dependencias: History API + `popstate`. */
export const ROUTES = {
  home: "/",
  deleteAccount: "/eliminar-cuenta",
  resetPassword: "/recuperar-cuenta",
  resetPasswordEnglish: "/recover-account",
  activateMembership: PAID_WELCOME_PATHS.es,
  activateMembershipEnglish: PAID_WELCOME_PATHS.en,
  membership: "/membresia",
  /** Alias en inglés del checkout público verificado. */
  membershipEn: "/membership",
  patientChannel: "/atencion-a-la-persona",
} as const;

function normalize(pathname: string): string {
  const clean = pathname.replace(/\/+$/, "");
  return clean === "" ? "/" : clean;
}

export function isMembershipPath(pathname: string): boolean {
  const path = normalize(pathname);
  return path === ROUTES.membership || path === ROUTES.membershipEn;
}

export function isPaidWelcomePath(pathname: string): boolean {
  const path = normalize(pathname);
  return path === ROUTES.activateMembership || path === ROUTES.activateMembershipEnglish;
}

const LEGACY_PATIENT_CHANNEL = "/atencion-al-paciente";

function readPathname(): string {
  const { pathname, search, hash } = window.location;
  const route = normalize(pathname);
  if (route !== LEGACY_PATIENT_CHANNEL) return route;

  window.history.replaceState(
    window.history.state,
    "",
    ROUTES.patientChannel + search + hash,
  );
  return ROUTES.patientChannel;
}

export function usePathname(): string {
  const [pathname, setPathname] = useState(readPathname);
  useEffect(() => {
    const sync = () => setPathname(readPathname());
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
