import { useEffect } from "react";

/** Origen canónico de la web pública (apex; `www` es un alias). */
export const SITE_ORIGIN = "https://vita.agenticwellness.ai";

export interface PageMeta {
  title: string;
  description: string;
  /** Ruta canónica de la página, p. ej. "/" o "/membresia". */
  path: string;
}

function setMeta(selector: string, value: string) {
  document.querySelector(selector)?.setAttribute("content", value);
}

/**
 * Metadatos por ruta e idioma: título, descripción, canonical, `og:*` y `twitter:*`.
 * Cada página es dueña de los suyos; el canonical siempre apunta al apex, también
 * cuando la visita llega por `www`.
 */
export function usePageMeta({ title, description, path }: PageMeta) {
  useEffect(() => {
    const url = `${SITE_ORIGIN}${path}`;
    document.title = title;
    setMeta('meta[name="description"]', description);
    setMeta('meta[property="og:title"]', title);
    setMeta('meta[property="og:description"]', description);
    setMeta('meta[property="og:url"]', url);
    setMeta('meta[name="twitter:title"]', title);
    setMeta('meta[name="twitter:description"]', description);
    document.querySelector('link[rel="canonical"]')?.setAttribute("href", url);
  }, [title, description, path]);
}
