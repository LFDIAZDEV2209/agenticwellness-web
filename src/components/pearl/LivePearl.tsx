import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { Ref } from "react";
import type { PearlEngine, PearlReaders } from "./pearl-engine";
import type { VitaPearlExpression } from "./pearl-model";
import type { PearlLayout } from "./pearl-render";
import { usePreferences } from "../../i18n/usePreferences";
import { useReducedMotion } from "../../hooks/useReducedMotion";

export type { VitaPearlExpression } from "./pearl-model";

export interface LivePearlHandle {
  greet(): void;
  celebrate(): void;
}

/** Póster estático: respaldo inmediato sin Canvas 2D y mientras el lienzo arranca. */
export const PEARL_POSTER = "/media/vita-pearl-v1-640.webp";
/** Debe coincidir con data-hero-srcset/sizes de index.html (preload de la home). */
const PEARL_POSTER_SRCSET =
  "/media/vita-pearl-v1-480.webp 480w, /media/vita-pearl-v1-640.webp 640w";
const PEARL_POSTER_SIZES = "(min-width: 901px) 600px, 86vw";

const LAYOUT: PearlLayout = { radius: 0.3, centerY: 0.5, faceScale: 1.1 };

/** Límite de la mirada en unidades del modelo (≈ el rango que usa «pensando»). */
const GAZE_LIMIT = 0.45;

function canvas2dAvailable(): boolean {
  try {
    return Boolean(document.createElement("canvas").getContext("2d"));
  } catch {
    return false;
  }
}

/**
 * Perla Viva de Vita en la web: el mismo motor Canvas 2D de la app (masa
 * nacarada que respira, se aplasta y asoma un rostro). Decorativa: el
 * contenedor aporta el nombre accesible cuando hace falta.
 *
 * - `followPointer`: la mirada sigue al puntero de toda la ventana.
 * - `interactive`: aplastamiento al presionar; el botón contenedor dispara `celebrate`.
 * - Movimiento reducido: el motor pinta un cuadro quieto por cambio.
 */
/**
 * Equipos modestos (táctiles, ≤ 4 núcleos o ahorro de datos): 30 fps y menos
 * densidad de píxeles. A la vista la diferencia es mínima; el coste de CPU,
 * la mitad.
 */
const LOW_POWER =
  typeof window !== "undefined" &&
  (window.matchMedia("(pointer: coarse)").matches ||
    (navigator.hardwareConcurrency ?? 8) <= 4 ||
    (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection?.saveData === true);

/** Resuelve tras el evento load y un hueco ocioso del hilo principal. */
function afterLoadIdle(): Promise<void> {
  return new Promise((resolve) => {
    const idle = () =>
      "requestIdleCallback" in window
        ? window.requestIdleCallback(() => resolve(), { timeout: 2000 })
        : globalThis.setTimeout(resolve, 300);
    if (document.readyState === "complete") idle();
    else window.addEventListener("load", idle, { once: true });
  });
}

export function LivePearl({
  expression,
  followPointer = false,
  interactive = false,
  greetOnMount = false,
  className,
  ref,
}: {
  expression: VitaPearlExpression;
  followPointer?: boolean;
  interactive?: boolean;
  greetOnMount?: boolean;
  className?: string;
  ref?: Ref<LivePearlHandle>;
}) {
  const { theme } = usePreferences();
  const reduced = useReducedMotion();
  const [mode, setMode] = useState<"probe" | "canvas" | "live" | "fallback">(
    "probe",
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engine = useRef<PearlEngine | null>(null);
  const gaze = useRef<{ x: number; y: number } | undefined>(undefined);
  const latest = useRef({ expression, reduced, theme, greetOnMount });
  latest.current = { expression, reduced, theme, greetOnMount };
  const readers = useRef<PearlReaders>({ gaze: () => gaze.current });

  useEffect(() => {
    setMode(canvas2dAvailable() ? "canvas" : "fallback");
  }, []);

  const showCanvas = mode === "canvas" || mode === "live";

  useEffect(() => {
    if (!showCanvas) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    // El motor viaja en un chunk aparte: el póster cubre el primer pintado.
    let cancelled = false;
    let instance: PearlEngine | undefined;
    // El motor arranca cuando la página ya cargó y el hilo principal está
    // libre: el primer pintado y la interacción inicial no compiten con él.
    afterLoadIdle()
      .then(() => import("./pearl-engine"))
      .then(
        ({ createPearlEngine }) => {
          if (cancelled) return;
          const initial = latest.current;
          try {
            instance = createPearlEngine({
              canvas,
              layout: LAYOUT,
              fps: LOW_POWER ? 30 : 60,
              maxDpr: LOW_POWER ? 1.5 : 2,
              expression: initial.expression,
              reduced: initial.reduced,
              tone: initial.theme,
              paused: false,
              ambient: initial.expression === "rest",
              readers: () => readers.current,
              onFailure: () => {
                engine.current = null;
                setMode("fallback");
              },
            });
          } catch (error) {
            // Sin contexto 2D utilizable: el póster estático es el respaldo previsto.
            console.warn("Perla Viva: se usa el póster estático.", error);
            setMode("fallback");
            return;
          }
          engine.current = instance;
          if (initial.greetOnMount) instance.greet();
          setMode((current) => (current === "canvas" ? "live" : current));
        },
        (error: unknown) => {
          console.warn("Perla Viva: no se pudo cargar el motor.", error);
          if (!cancelled) setMode("fallback");
        },
      );
    return () => {
      cancelled = true;
      if (!instance) return;
      instance.destroy();
      if (engine.current === instance) engine.current = null;
    };
  }, [showCanvas]);

  useEffect(() => {
    engine.current?.update({ expression, reduced, tone: theme });
  }, [expression, reduced, theme, mode]);

  // Mirada: posición del puntero relativa al centro de la Perla, acotada.
  useEffect(() => {
    if (!followPointer || reduced) {
      gaze.current = undefined;
      return;
    }
    const onMove = (event: PointerEvent) => {
      const el = canvasRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const dx =
        (event.clientX - (rect.left + rect.width / 2)) /
        (window.innerWidth / 2);
      const dy =
        (event.clientY - (rect.top + rect.height / 2)) /
        (window.innerHeight / 2);
      const clampUnit = (v: number) => Math.max(-1, Math.min(1, v));
      gaze.current = {
        x: clampUnit(dx) * GAZE_LIMIT,
        y: clampUnit(dy) * GAZE_LIMIT * 0.8,
      };
    };
    const onLeave = () => {
      gaze.current = undefined;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };
  }, [followPointer, reduced]);

  useImperativeHandle(
    ref,
    () => ({
      greet: () => engine.current?.greet(),
      celebrate: () => engine.current?.celebrate(),
    }),
    [],
  );

  return (
    <span
      className={`pearl${className ? ` ${className}` : ""}`}
      data-pearl={mode}
      data-expression={expression}
      data-interactive={interactive || undefined}
      aria-hidden="true"
      onPointerDown={interactive ? () => engine.current?.press() : undefined}
      onPointerUp={
        interactive ? () => engine.current?.release(true) : undefined
      }
      onPointerCancel={
        interactive ? () => engine.current?.release(false) : undefined
      }
    >
      {mode !== "live" && (
        <img
          className="pearl-poster"
          src={PEARL_POSTER}
          srcSet={PEARL_POSTER_SRCSET}
          sizes={PEARL_POSTER_SIZES}
          alt=""
          width={640}
          height={640}
          decoding="async"
        />
      )}
      {showCanvas && <canvas ref={canvasRef} className="pearl-canvas" />}
    </span>
  );
}
