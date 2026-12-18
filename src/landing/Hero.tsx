import { useRef } from "react";
import {
  ArrowRight,
  Drop,
  Footprints,
  MoonStars,
  ShoppingCartSimple,
} from "@phosphor-icons/react";
import { m, useScroll, useSpring, useTransform } from "motion/react";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { LivePearl } from "../components/pearl/LivePearl";
import type { LivePearlHandle } from "../components/pearl/LivePearl";
import { ROUTES } from "../router";
import { EASE_OUT, KineticTitle, spaLink } from "./shared";
import type { Content } from "./shared";

const SIGNAL_ICONS = [
  <Drop key="w" size={18} weight="fill" aria-hidden />,
  <MoonStars key="s" size={18} weight="fill" aria-hidden />,
  <Footprints key="p" size={18} weight="fill" aria-hidden />,
];

/**
 * Hero: titular cinético a la izquierda y la Perla Viva como objeto 3D a la
 * derecha. Al hacer scroll la «cámara» se aleja: la Perla se encoge y sube,
 * las lecturas se dispersan a velocidades distintas (paralaje por capas).
 */
export function Hero({ c }: { c: Content }) {
  // Movimiento reducido: sin transformaciones ligadas al scroll.
  const still = useReducedMotion();
  const section = useRef<HTMLElement>(null);
  const pearl = useRef<LivePearlHandle>(null);
  const { scrollYProgress } = useScroll({
    target: section,
    offset: ["start start", "end start"],
  });
  const progress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 24,
    mass: 0.4,
  });
  const pearlScale = useTransform(progress, [0, 1], [1, 0.62]);
  const pearlY = useTransform(progress, [0, 1], ["0%", "-18%"]);
  const copyY = useTransform(progress, [0, 1], ["0%", "28%"]);
  const copyOpacity = useTransform(progress, [0, 0.7], [1, 0]);
  const drift = [
    useTransform(progress, [0, 1], ["0%", "-140%"]),
    useTransform(progress, [0, 1], ["0%", "-60%"]),
    useTransform(progress, [0, 1], ["0%", "-220%"]),
  ];
  const auroraRotate = useTransform(progress, [0, 1], [0, 40]);

  return (
    <section
      className="aw-hero"
      id="top"
      ref={section}
      aria-labelledby="hero-title"
    >
      <m.div
        className="aw-aurora"
        style={still ? undefined : { rotate: auroraRotate }}
        aria-hidden="true"
      >
        <span />
        <span />
        <span />
      </m.div>

      <div className="aw-hero-layout">
        <m.div
          className="aw-hero-copy"
          style={still ? undefined : { y: copyY, opacity: copyOpacity }}
        >
          <m.p
            className="aw-eyebrow"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE_OUT }}
          >
            {c.hero.eyebrow}
          </m.p>
          <KineticTitle
            as="h1"
            id="hero-title"
            className="aw-hero-title"
            text={c.hero.title.join(" ")}
            accentFrom={c.hero.title.slice(0, 2).join(" ").split(" ").length}
            immediate
            delay={0.1}
          />
          <m.p
            className="aw-hero-lead"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.45, ease: EASE_OUT }}
          >
            {c.hero.lead}
          </m.p>
          <m.div
            className="aw-hero-ctas"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.1, ease: EASE_OUT }}
          >
            <a
              className="aw-btn aw-action"
              href={ROUTES.membership}
              onClick={spaLink(ROUTES.membership)}
            >
              <ShoppingCartSimple size={18} weight="bold" aria-hidden />
              {c.join}
              <ArrowRight
                size={18}
                weight="bold"
                aria-hidden
                className="aw-btn-arrow"
              />
            </a>
            <a className="aw-btn aw-btn-ghost" href="#app">
              {c.seeApp}
            </a>
          </m.div>
        </m.div>

        <m.div
          className="aw-hero-stage"
          style={still ? undefined : { scale: pearlScale, y: pearlY }}
        >
          <m.button
            type="button"
            className="aw-hero-pearl"
            aria-label={c.hero.pearlLabel}
            onClick={() => pearl.current?.celebrate()}
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.2, delay: 0.15, ease: EASE_OUT }}
          >
            <LivePearl
              ref={pearl}
              expression="hello"
              followPointer
              interactive
              greetOnMount
            />
          </m.button>
          <ul className="aw-signals" aria-describedby="aw-signals-note">
            {c.hero.signals.map((signal, i) => (
              <m.li
                key={signal.label}
                className="aw-signal"
                data-i={i}
                style={still ? undefined : { y: drift[i] }}
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{
                  duration: 0.9,
                  delay: 0.9 + i * 0.15,
                  ease: EASE_OUT,
                }}
              >
                <span className="aw-signal-icon">{SIGNAL_ICONS[i]}</span>
                <span>
                  <small>{signal.label}</small>
                  <strong>{signal.value}</strong>
                </span>
              </m.li>
            ))}
          </ul>
          <p className="aw-signals-note" id="aw-signals-note">
            {c.hero.signalsNote}
          </p>
        </m.div>
      </div>
    </section>
  );
}
