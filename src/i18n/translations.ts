/**
 * Textos globales mínimos del sitio (metadatos por idioma).
 * Cada página gestiona su propio contenido bilingüe en su módulo.
 */
export type Language = "es" | "en";

export const translations: Record<Language, { metaTitle: string; metaDescription: string }> = {
  es: {
    metaTitle: "Vita by Antares | Tu agente de bienestar con inteligencia artificial",
    metaDescription:
      "Vita by Antares: un agente de bienestar con IA que une nutrición, ejercicio y adherencia en un plan diario, en tu móvil y tu reloj.",
  },
  en: {
    metaTitle: "Vita by Antares | Your AI-powered wellness agent",
    metaDescription:
      "Vita by Antares: an AI wellness agent that brings nutrition, exercise and adherence together in a daily plan, on your phone and your watch.",
  },
};
