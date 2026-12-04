import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";

/**
 * Presencia del agente: la orbe Aurora con ojos que parpadean.
 *
 * Misma composición que el ERP y la app (cuerpo + capas de ojos) para que la
 * identidad sea idéntica en web, ERP y móvil. La imagen base es el respaldo
 * inmediato; las capas llegan después y habilitan mirada y parpadeo.
 */

export type AgentState = "idle" | "listening" | "thinking" | "speaking";
type AgentSize = 24 | 40 | 64 | 120 | 184 | "hero";

const assets = "/brand/perla-iris";
const layers = [
  "body",
  "eyes-open",
  "eyes-half",
  "eyes-closed",
  "eyes-gaze",
] as const;
const reducedMotion = "(prefers-reduced-motion: reduce)";

export function AgentPresence({
  size,
  state = "idle",
  label,
}: {
  size: AgentSize;
  state?: AgentState;
  label?: string;
}) {
  const root = useRef<HTMLSpanElement>(null);
  const loaded = useRef(new Set<string>());
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  // Parpadeo humano: pausas irregulares y un cierre breve.
  useEffect(() => {
    const orb = root.current;
    if (!orb || !ready || failed) return;
    if (matchMedia(reducedMotion).matches) return;
    let next = 0;
    let close = 0;
    const blink = () => {
      next = window.setTimeout(
        () => {
          orb.setAttribute("data-blink", "");
          close = window.setTimeout(() => {
            orb.removeAttribute("data-blink");
            blink();
          }, 150);
        },
        2600 + Math.random() * 1400,
      );
    };
    blink();
    return () => {
      clearTimeout(next);
      clearTimeout(close);
      orb.removeAttribute("data-blink");
    };
  }, [ready, failed]);

  const showLayers = !failed;

  return (
    <span
      ref={root}
      className="aw-presence"
      data-size={size}
      data-state={state}
      style={
        size === "hero"
          ? undefined
          : ({ "--presence-size": `${size}px` } as CSSProperties)
      }
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <span className="aw-presence-inner" aria-hidden="true">
        <img
          className="aw-presence-base"
          src={`${assets}/hero-800.webp`}
          alt=""
          width={800}
          height={800}
          loading="lazy"
          decoding="async"
          data-hidden={(ready && showLayers) || undefined}
        />
        {showLayers && (
          <span className="aw-presence-layers" data-ready={ready || undefined}>
            {layers.map((name) => (
              <img
                key={name}
                data-layer={name}
                src={`${assets}/expressions/${name}.webp`}
                alt=""
                width={512}
                height={512}
                loading="lazy"
                decoding="async"
                onLoad={() => {
                  loaded.current.add(name);
                  if (loaded.current.size === layers.length) setReady(true);
                }}
                onError={() => setFailed(true)}
              />
            ))}
          </span>
        )}
      </span>
    </span>
  );
}
