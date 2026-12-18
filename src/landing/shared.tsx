import { Fragment, useEffect } from "react";
import type { MouseEvent, ReactNode } from "react";
import type Lenis from "lenis";
import { m } from "motion/react";
import { navigate } from "../router";
import type { landingContent } from "./content";

export type Content = (typeof landingContent)["es"];

/** Curva de salida común (rápida al inicio, asentada al final). */
export const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/** Navegación interna sin recarga para rutas de la SPA. */
export function spaLink(path: string) {
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0)
      return;
    event.preventDefault();
    navigate(path);
  };
}

/**
 * Entrada al hacer scroll: sube y aparece una vez. Con movimiento reducido,
 * MotionConfig (reducedMotion="user") deja solo la opacidad.
 */
export function Reveal({
  children,
  delay = 0,
  y = 28,
  className,
  as = "div",
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
  as?: "div" | "li" | "header";
}) {
  const Tag = m[as];
  return (
    <Tag
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.8, delay, ease: EASE_OUT }}
    >
      {children}
    </Tag>
  );
}

/**
 * Titular cinético: cada palabra sube desde una máscara. El texto completo
 * queda en el DOM como una sola cadena para lectores de pantalla.
 */
export function KineticTitle({
  text,
  className,
  id,
  as = "h2",
  delay = 0,
  immediate = false,
  accentFrom,
}: {
  text: string;
  className?: string;
  id?: string;
  as?: "h1" | "h2";
  delay?: number;
  /** En el hero anima al montar, sin esperar a entrar en pantalla. */
  immediate?: boolean;
  /** Índice de la primera palabra en color de acento (hasta el final). */
  accentFrom?: number;
}) {
  const Tag = m[as];
  const words = text.split(" ");
  // El disparo vive en el titular: las palabras, recortadas por su máscara,
  // nunca serían «visibles» para el IntersectionObserver.
  const trigger = immediate
    ? { animate: "show" }
    : { whileInView: "show", viewport: { once: true, amount: 0.5 } };
  return (
    <Tag className={className} id={id} initial="hidden" {...trigger}>
      <span className="aw-sr">{text}</span>
      {words.map((word, i) => (
        <Fragment key={`${word}-${i}`}>
          <span className="kt-mask" aria-hidden="true">
            <m.span
              className={
                accentFrom !== undefined && i >= accentFrom
                  ? "kt-word kt-accent"
                  : "kt-word"
              }
              variants={{
                hidden: { y: "105%", opacity: 0 },
                show: {
                  y: "0%",
                  opacity: 1,
                  transition: {
                    duration: 0.9,
                    delay: delay + i * 0.07,
                    ease: EASE_OUT,
                  },
                },
              }}
            >
              {word}
            </m.span>
          </span>{" "}
        </Fragment>
      ))}
    </Tag>
  );
}

/**
 * Desplazamiento suave (Lenis) solo en la landing y sin movimiento reducido.
 * Las anclas internas las resuelve Lenis para respetar la cabecera fija.
 */
export function useSmoothScroll(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let lenis: Lenis | undefined;
    // Carga diferida: el scroll nativo funciona mientras llega el chunk.
    import("lenis").then(
      ({ default: LenisCtor }) => {
        if (cancelled) return;
        lenis = new LenisCtor({
          duration: 1.1,
          anchors: { offset: -88 },
          autoRaf: true,
        });
      },
      (error: unknown) => {
        console.warn(
          "Lenis no disponible; se mantiene el scroll nativo.",
          error,
        );
      },
    );
    return () => {
      cancelled = true;
      lenis?.destroy();
    };
  }, [enabled]);
}
