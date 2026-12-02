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
 * 4. Al mejorar, se sirve una única URL (la variante que toca para el tamaño
 *    real × DPR, tope 2). El runtime sube a la GPU `naturalWidth`, que con
 *    `srcset` viene corregido por densidad; sin `srcset` sube el bitmap real y
 *    la imagen no pierde nitidez.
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

type Candidate = { url: string; width: number };

/** `"/a.webp 640w, /b.webp 1000w"` → candidatos con su ancho real. */
function parseCandidates(srcSet?: string): Candidate[] {
  if (!srcSet) return [];
  const candidates: Candidate[] = [];
  for (const part of srcSet.split(",")) {
    const [url, descriptor] = part.trim().split(/\s+/);
    const width = descriptor?.endsWith("w")
      ? Number(descriptor.slice(0, -1))
      : NaN;
    if (url && Number.isFinite(width) && width > 0) {
      candidates.push({ url, width });
    }
  }
  return candidates.sort((a, b) => a.width - b.width);
}

/**
 * Variante para el elemento mejorado: la menor que cubra el ancho de caja por
 * el DPR efectivo (el runtime limita el canvas a 2×). Así se sube a la GPU el
 * bitmap completo en vez del ancho intrínseco corregido por densidad.
 */
function pickSource(
  src: string | undefined,
  srcSet: string | undefined,
  boxWidth: number,
): string | undefined {
  const candidates = parseCandidates(srcSet);
  if (!candidates.length) return src;
  const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 2);
  const needed = Math.max(1, boxWidth) * dpr;
  const match = candidates.find((candidate) => candidate.width >= needed);
  return (match ?? candidates[candidates.length - 1]).url;
}

type ParallaxElement = HTMLElement & {
  state?: string;
  setPointer?: (x: number | null, y?: number) => void;
};

/**
 * Fuerza un dibujado con el canvas ya dimensionado (DPR final). El runtime crea
 * la superficie y puede auto-redimensionarla después del primer frame; sin un
 * redibujado, ese frame queda estirado (se ve borroso/zoom) hasta que el
 * usuario mueve el puntero. `setPointer` dibuja con cualquier trigger y se
 * libera en el frame siguiente.
 */
function nudgeRedraw(element: ParallaxElement) {
  let second = 0;
  let third = 0;
  const first = requestAnimationFrame(() => {
    second = requestAnimationFrame(() => {
      // Reutiliza el puntero suavizado actual: dibuja sin saltar de posición.
      const style = getComputedStyle(element);
      const x =
        Number.parseFloat(style.getPropertyValue("--img-auto-parallax-x")) || 0;
      const y =
        Number.parseFloat(style.getPropertyValue("--img-auto-parallax-y")) || 0;
      element.setPointer?.(x, y);
      third = requestAnimationFrame(() => element.setPointer?.(null));
    });
  });
  return () => {
    cancelAnimationFrame(first);
    cancelAnimationFrame(second);
    cancelAnimationFrame(third);
  };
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
  src,
  srcSet,
  sizes,
  ...rest
}: ParallaxImageProps) {
  const [source, setSource] = useState<string | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const elementRef = useRef<ParallaxElement>(null);

  useEffect(() => {
    if (source) return;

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
          if (cancelled) return;
          const box = imgRef.current;
          setSource(
            pickSource(
              src,
              srcSet,
              box?.offsetWidth || box?.naturalWidth || 0,
            ) ?? "",
          );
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
  }, [source, src, srcSet, waitForLoad]);

  // Un frame correcto en cuanto el runtime está listo, sin esperar al puntero.
  useEffect(() => {
    if (!source) return;
    const element = elementRef.current;
    if (!element) return;
    let stop = () => {};
    const onReady = () => {
      stop = nudgeRedraw(element);
    };
    if (element.state === "ready") {
      onReady();
    } else {
      element.addEventListener("parallax-ready", onReady, { once: true });
    }
    return () => {
      element.removeEventListener("parallax-ready", onReady);
      stop();
    };
  }, [source]);

  if (!source) {
    return (
      <img
        ref={imgRef}
        className={className}
        src={src}
        srcSet={srcSet}
        sizes={sizes}
        {...rest}
      />
    );
  }

  return (
    // React 19 reenvía los atributos en kebab-case tal cual al WebComponent.
    <img-auto-parallax
      {...(rest as React.JSX.IntrinsicElements["img-auto-parallax"])}
      ref={elementRef}
      src={source}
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
