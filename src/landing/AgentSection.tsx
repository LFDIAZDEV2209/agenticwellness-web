import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
  ArrowCounterClockwise,
  Microphone,
  PaperPlaneRight,
  Plus,
} from "@phosphor-icons/react";
import { AnimatePresence, m } from "motion/react";
import { LivePearl } from "../components/pearl/LivePearl";
import type {
  LivePearlHandle,
  VitaPearlExpression,
} from "../components/pearl/LivePearl";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { EASE_OUT, KineticTitle, Reveal } from "./shared";
import type { Content } from "./shared";

/** Banda de dominios: el único marquee de la página. Pausa al pasar el puntero. */
export function Marquee({ items }: { items: string[] }) {
  const row = (hidden: boolean) => (
    <ul className="aw-marquee-row" aria-hidden={hidden || undefined}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
  return (
    <div className="aw-marquee">
      <div className="aw-marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}

// 0: vacío, 1: mensaje del usuario, 2: escribiendo, 3: respuesta, 4: sugerencias, 5: aceptado.
const EXPRESSION: VitaPearlExpression[] = [
  "hello",
  "listening",
  "thinking",
  "speaking",
  "hello",
  "hello",
];
const STATE_KEY = [
  "idle",
  "listening",
  "thinking",
  "speaking",
  "idle",
  "delight",
] as const;

/**
 * Agente: conversación de ejemplo que se reproduce al entrar en pantalla. La
 * Perla grande refleja cada fase (escucha, piensa, responde) igual que en la app.
 */
export function AgentSection({ c }: { c: Content }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);
  const pearl = useRef<LivePearlHandle>(null);
  const [stage, setStage] = useState(0);
  const [run, setRun] = useState(0);
  const visibleStage = reduced && stage < 4 ? 4 : stage;

  useEffect(() => {
    if (reduced) return;
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setRun((r) => (r === 0 ? 1 : r));
          observer.disconnect();
        }
      },
      { threshold: 0.45 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [reduced]);

  useEffect(() => {
    if (run === 0 || reduced) return;
    setStage(0);
    const timers = [
      window.setTimeout(() => setStage(1), 300),
      window.setTimeout(() => setStage(2), 1300),
      window.setTimeout(() => setStage(3), 3000),
      window.setTimeout(() => setStage(4), 3800),
    ];
    return () => timers.forEach(window.clearTimeout);
  }, [run, reduced]);

  const accept = () => {
    setStage(5);
    pearl.current?.celebrate();
  };
  const label = c.agent.states[STATE_KEY[visibleStage]];

  return (
    <section
      className="aw-section aw-agent"
      id="agente"
      aria-labelledby="agent-title"
    >
      <div className="aw-agent-stage">
        <div className="aw-agent-pearl">
          <LivePearl
            ref={pearl}
            expression={EXPRESSION[visibleStage]}
            followPointer={visibleStage === 0 || visibleStage === 4}
          />
        </div>
        <p className="aw-agent-state" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <m.span
              key={label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
            >
              {label}
            </m.span>
          </AnimatePresence>
        </p>
      </div>

      <div className="aw-agent-copy">
        <KineticTitle id="agent-title" className="aw-h2" text={c.agent.title} />
        <Reveal delay={0.15}>
          <p className="aw-lead">{c.agent.lead}</p>
        </Reveal>

        <Reveal delay={0.25}>
          <div className="aw-chat" ref={ref}>
            <div className="aw-chat-log" aria-live="polite">
              <p
                className="aw-msg aw-msg-user"
                data-pending={visibleStage < 1 || undefined}
              >
                {c.agent.user}
              </p>
              {visibleStage === 2 && (
                <p
                  className="aw-msg aw-msg-agent aw-typing"
                  role="status"
                  aria-label={c.agent.typing}
                >
                  <span />
                  <span />
                  <span />
                </p>
              )}
              <p
                className="aw-msg aw-msg-agent"
                data-pending={visibleStage < 3 || undefined}
              >
                {c.agent.reply}
              </p>
              <ul
                className="aw-chips"
                aria-label={c.agent.suggestions}
                data-pending={visibleStage < 4 || undefined}
              >
                {c.agent.chips.map((chip, i) => (
                  <li key={chip} style={{ "--i": i } as CSSProperties}>
                    {i === 0 ? (
                      <button
                        type="button"
                        className="aw-chip"
                        onClick={accept}
                        aria-pressed={visibleStage === 5}
                        disabled={visibleStage < 4}
                      >
                        {chip}
                      </button>
                    ) : (
                      <span className="aw-chip">{chip}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div className="aw-chat-input" aria-hidden="true">
              <span className="aw-chat-plus">
                <Plus size={18} weight="bold" />
              </span>
              <span className="aw-chat-field">{c.agent.input}</span>
              <Microphone size={20} weight="fill" className="aw-chat-mic" />
              <span className="aw-chat-send">
                <PaperPlaneRight size={16} weight="fill" />
              </span>
            </div>
          </div>
        </Reveal>
        {!reduced && (
          <button
            type="button"
            className="aw-replay"
            onClick={() => setRun((r) => r + 1)}
            disabled={visibleStage < 4}
          >
            <ArrowCounterClockwise size={16} weight="bold" aria-hidden />
            {c.agent.replay}
          </button>
        )}
      </div>
    </section>
  );
}
