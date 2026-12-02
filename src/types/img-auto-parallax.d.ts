import type { DetailedHTMLProps, HTMLAttributes } from "react";

/*
 * Tipado del WebComponent `<img-auto-parallax>` que registra
 * `img-auto-parallax/define`. Declaramos los atributos que usa la web; los
 * estándar de `<img>` (src, srcset, sizes, alt, width, height, loading…) se
 * reenvían al `<img>` interno y se aceptan igual que en un `<img>` normal.
 */
declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "img-auto-parallax": DetailedHTMLProps<
        HTMLAttributes<HTMLElement>,
        HTMLElement
      > & {
        src?: string;
        srcSet?: string;
        sizes?: string;
        alt?: string;
        width?: number;
        height?: number;
        loading?: "eager" | "lazy";
        decoding?: "async" | "sync" | "auto";
        fetchPriority?: "high" | "low" | "auto";
        /** Mapa de profundidad precompilado (PNG en gris, claro = cerca). */
        "src-depth"?: string;
        strength?: number;
        "focus-depth"?: number;
        "focus-blur"?: number;
        "focus-blur-on"?: "always" | "hover";
        trigger?: string;
        "trigger-target"?: string;
        idle?: "none" | "sway";
        smoothing?: number;
        disabled?: boolean;
      };
    }
  }
}
