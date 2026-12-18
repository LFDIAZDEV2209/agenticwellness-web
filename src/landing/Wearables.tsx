import { useRef } from "react";
import type { CSSProperties } from "react";
import {
  ChatCircleDots,
  Heartbeat,
  Lightning,
  MoonStars,
  Sneaker,
  Target,
} from "@phosphor-icons/react";
import { m, useScroll, useTransform } from "motion/react";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { ParallaxImage } from "../components/ParallaxImage";
import watchImg from "../assets/aw/watch-rings.webp";
import watchImg640 from "../assets/aw/watch-rings-640.webp";
import watchDepth from "../assets/aw/watch-rings.depth.png";
import { EASE_OUT, KineticTitle, Reveal } from "./shared";
import type { Content } from "./shared";

const FACT_ICONS = [
  <Sneaker key="a" size={22} weight="duotone" aria-hidden />,
  <Heartbeat key="h" size={22} weight="duotone" aria-hidden />,
  <MoonStars key="s" size={22} weight="duotone" aria-hidden />,
];
const FACT_HUES = [205, 340, 262];

/**
 * Wearables: la foto se abre de ventana a pantalla completa al hacer scroll
 * (clip-path ligado al progreso) y el panel de datos sube sobre ella.
 */
export function Wearables({ c }: { c: Content }) {
  // Movimiento reducido: sin transformaciones ligadas al scroll.
  const still = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({
    target: section,
    offset: ["start end", "start start"],
  });
  const inset = useTransform(scrollYProgress, [0, 1], [12, 0]);
  const radius = useTransform(scrollYProgress, [0, 1], [40, 0]);
  const clipPath = useTransform(
    [inset, radius] as const,
    ([i, r]: number[]) => `inset(${i}% ${i}% 0% ${i}% round ${r}px)`,
  );
  const scale = useTransform(scrollYProgress, [0, 1], [1.18, 1]);

  return (
    <section
      className="aw-wear"
      id="wearables"
      ref={section}
      aria-labelledby="wear-title"
    >
      <m.figure
        className="aw-wear-photo"
        style={still ? undefined : { clipPath }}
      >
        <m.div className="aw-wear-zoom" style={still ? undefined : { scale }}>
          <ParallaxImage
            src={watchImg}
            srcSet={`${watchImg640} 640w, ${watchImg} 1200w`}
            sizes="100vw"
            alt={c.wearables.imageAlt}
            width={1200}
            height={800}
            loading="lazy"
            decoding="async"
            depthSrc={watchDepth}
            strength={0.03}
          />
        </m.div>
      </m.figure>
      <div className="aw-wear-panel">
        <KineticTitle
          id="wear-title"
          className="aw-h2"
          text={c.wearables.title}
        />
        <Reveal delay={0.1}>
          <p className="aw-lead">{c.wearables.lead}</p>
        </Reveal>
        <ul className="aw-facts">
          {c.wearables.facts.map((fact, i) => (
            <Reveal as="li" key={fact.title} delay={0.15 + i * 0.08}>
              <span
                className="aw-fact-icon"
                style={{ "--hue": FACT_HUES[i] } as CSSProperties}
              >
                {FACT_ICONS[i]}
              </span>
              <span>
                <strong>{fact.title}</strong>
                <small>{fact.text}</small>
              </span>
            </Reveal>
          ))}
        </ul>
        <p className="aw-note">{c.wearables.note}</p>
      </div>
    </section>
  );
}

const HOW_ICONS = [
  <ChatCircleDots key="c" size={26} weight="duotone" aria-hidden />,
  <Target key="t" size={26} weight="duotone" aria-hidden />,
  <Lightning key="l" size={26} weight="duotone" aria-hidden />,
];

/** Cómo funciona: un trazo une los tres pasos y se dibuja con el scroll. */
export function HowItWorks({ c }: { c: Content }) {
  // Movimiento reducido: sin transformaciones ligadas al scroll.
  const still = useReducedMotion();
  const track = useRef<HTMLOListElement>(null);
  const { scrollYProgress } = useScroll({
    target: track,
    offset: ["start 85%", "end 55%"],
  });
  const draw = useTransform(scrollYProgress, [0, 1], [0, 1]);
  return (
    <section className="aw-section aw-how" aria-labelledby="how-title">
      <KineticTitle id="how-title" className="aw-h2" text={c.how.title} />
      <ol className="aw-track" ref={track}>
        <svg
          className="aw-track-line"
          viewBox="0 0 1000 120"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <m.path
            d="M 20 60 C 220 -20, 380 140, 500 60 S 780 -20, 980 60"
            style={{ pathLength: still ? 1 : draw }}
          />
        </svg>
        {c.how.steps.map((step, i) => (
          <m.li
            key={step.title}
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: 0.8, delay: i * 0.12, ease: EASE_OUT }}
          >
            <span className="aw-track-node">{HOW_ICONS[i]}</span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
          </m.li>
        ))}
      </ol>
    </section>
  );
}
