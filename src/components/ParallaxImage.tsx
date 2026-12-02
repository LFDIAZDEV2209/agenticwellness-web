import { useEffect, useRef, useState } from "react";
import type { ImgHTMLAttributes } from "react";

/*
 * Imagen con paralaje de profundidad (`img-auto-parallax`, WebGPU).
 *
 * Estrategia de mejora progresiva:
 * 1. Se pinta siempre un `<img>` normal, con los mismos atributos y dimensiones
 *    que antes. El hero conserva así su LCP y no hay CLS.
 * 2. Solo en equipos con puntero fino (hover), WebGPU, sin movimiento reducido
 *    y sin ahorro de datos, se importa el WebComponent y se sustituye el `<img>`
 *    por él cuando la imagen ya está cargada y el hilo está libre.
 * 3. El mapa de profundidad es un PNG precompilado (`src-depth`): no se
 *    descarga el modelo de 19 MB ni se ejecuta inferencia en el visitante.
 *
 * Si cualquier condición falla, el resultado es exactamente el `<img>` actual.
 */

/** El registro del WebComponent se hace una sola vez para toda la página.
 *  El runtime (build CDN de `img-auto-parallax`) vive en `public/parallax/` y
 *  se carga con un <script type="module"> para que Vite no lo procese: solo se
 *  descarga si se activa el efecto y no arrastra el modelo ONNX ni ONNX
 *  Runtime al bundle de la web. */
let definitionPromise: Promise<unknown> | null = null;

const RUNTIME_URL = "/parallax/define.mjs";

function ensureDefined() {
  if (definitionPromise) return definitionPromise;
  definitionPromise = new Promise<unknown>((resolve, reject) => {
    const script = document.createElement("script");
    script.type = "module";
    script.src = RUNTIME_URL;
    script.dataset.parallaxRuntime = "";
    script.addEventListener("load", () => {
      customElements.whenDefined("img-auto-parallax").then(resolve, reject);
    });
    script.addEventListener("error", () =>
      reject(new Error("parallax runtime")),
    );
    document.head.append(script);
  }).catch((error) => {
    // Permite reintentar en un montaje posterior; mientras tanto queda el <img>.
    definitionPromise = null;
    throw error;
  });
  return definitionPromise;
}

type ParallaxImageProps = Omit<
  ImgHTMLAttributes<HTMLImageElement>,
  "srcSet"
> & {
  /** PNG de profundidad precompilado (claro = cerca). */
  depthSrc: string;
  /** Desplazamiento máximo como fracción de la altura (0–0.3). */
  strength?: number;
  /** Fuentes de movimiento: `hover`, `gyro`, `scroll`, `manual` o combinación. */
  trigger?: string;
  /** Elemento observado por `hover`/`scroll` (`self` o un selector). */
  triggerTarget?: string;
  focusBlur?: number;
  focusBlurOn?: "always" | "hover";
  srcSet?: string;
  /** Espera a que la imagen termine de cargar para no competir con el LCP. */
  waitForLoad?: boolean;
};

export function ParallaxImage({
  depthSrc,
  strength,
  trigger = "hover",
  triggerTarget,
  focusBlur,
  focusBlurOn,
  waitForLoad = true,
  className,
  ...rest
}: ParallaxImageProps) {
  const [enhanced, setEnhanced] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (enhanced) return;

    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;

    // Sin WebGPU no hay efecto: no descargamos siquiera el componente.
    if (
      motion.matches ||
      !finePointer.matches ||
      saveData ||
      !("gpu" in navigator)
    ) {
      return;
    }

    let cancelled = false;
    let idleId: number | undefined;
    let timeoutId: number | undefined;

    const activate = () => {
      if (cancelled) return;
      ensureDefined()
        .then(() => {
          if (!cancelled) setEnhanced(true);
        })
        .catch(() => {
          // Fallo de red o de registro: se queda el <img> normal.
        });
    };

    // Aprovechar el tiempo muerto para no competir con la carga inicial.
    const schedule = () => {
      if (cancelled) return;
      if (typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(activate, { timeout: 2000 });
      } else {
        timeoutId = window.setTimeout(activate, 400);
      }
    };

    const img = imgRef.current;
    if (waitForLoad && img && !img.complete) {
      img.addEventListener("load", schedule, { once: true });
      return () => {
        cancelled = true;
        img.removeEventListener("load", schedule);
      };
    }

    schedule();
    return () => {
      cancelled = true;
      if (idleId !== undefined) window.cancelIdleCallback?.(idleId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [enhanced, waitForLoad]);

  if (!enhanced) {
    return <img ref={imgRef} className={className} {...rest} />;
  }

  return (
    // React 19 reenvía los atributos en kebab-case tal cual al WebComponent.
    <img-auto-parallax
      {...(rest as React.JSX.IntrinsicElements["img-auto-parallax"])}
      className={className}
      src-depth={depthSrc}
      strength={strength}
      trigger={trigger}
      trigger-target={triggerTarget}
      focus-blur={focusBlur}
      focus-blur-on={focusBlurOn}
    />
  );
}
