// Rutas HTTPS de bienvenida. El SO puede abrirlas en la app una vez asociadas.
export const PAID_WELCOME_PATHS = {
  es: "/activar-membresia",
  en: "/activate-membership",
} as const;

export function isPaidWelcomePath(path: string): boolean {
  return path === PAID_WELCOME_PATHS.es || path === PAID_WELCOME_PATHS.en;
}
