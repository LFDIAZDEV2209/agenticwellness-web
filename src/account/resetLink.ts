import { ROUTES, isResetPasswordPath } from "../router";

/** Credenciales del enlace de recuperación. Solo viven en memoria. */
export interface ResetLink {
  userId: string;
  token: string;
}

export interface ResetLinkArrival {
  /** `null` si el fragmento no trae un enlace con forma válida. */
  link: ResetLink | null;
  /** Idioma pedido por el enlace o por la ruta inglesa; `null` respeta la preferencia. */
  language: "es" | "en" | null;
}

const USER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Auth envía el token de Identity codificado en Base64url.
const TOKEN = /^[A-Za-z0-9_-]{16,4096}$/;

/**
 * Auth envía `/recuperar-cuenta#userId=…&token=…&lang=…`. El fragmento no
 * viaja al servidor. Se retira de la barra y del historial antes de montar
 * React y la página lo recibe por props. La consulta también se descarta,
 * aunque esta ruta no lea credenciales de ella.
 */
export function takeResetLink(): ResetLinkArrival | undefined {
  const { pathname, search, hash } = window.location;
  const route = pathname.replace(/\/+$/, "");
  if (!isResetPasswordPath(route)) return;
  if (hash || search) window.history.replaceState(window.history.state, "", pathname);
  const params = new URLSearchParams(hash.slice(1));
  const userId = params.get("userId");
  const token = params.get("token");
  const lang = params.get("lang");
  return {
    link: userId && token && USER_ID.test(userId) && TOKEN.test(token) ? { userId, token } : null,
    language: lang === "es" || lang === "en" ? lang : route === ROUTES.resetPasswordEn ? "en" : null,
  };
}
