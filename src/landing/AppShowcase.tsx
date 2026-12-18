import { useRef, useState } from "react";
import type { CSSProperties } from "react";
import {
  m,
  useMotionValueEvent,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import type { MotionValue } from "motion/react";
import homeImg from "../assets/aw/app-v2-home-900.webp";
import homeImg450 from "../assets/aw/app-v2-home-450.webp";
import nutritionImg from "../assets/aw/app-v2-nutrition-900.webp";
import nutritionImg450 from "../assets/aw/app-v2-nutrition-450.webp";
import protocolImg from "../assets/aw/app-v2-protocol-900.webp";
import protocolImg450 from "../assets/aw/app-v2-protocol-450.webp";
import { KineticTitle, Reveal } from "./shared";
import type { Content } from "./shared";

/** Capturas reales de la app (rama dev, datos de prueba locales). */
const SCREENS = [
  { src: homeImg, srcSet: `${homeImg450} 450w, ${homeImg} 900w`, hue: 262 },
  {
    src: nutritionImg,
    srcSet: `${nutritionImg450} 450w, ${nutritionImg} 900w`,
    hue: 168,
  },
  {
    src: protocolImg,
    srcSet: `${protocolImg450} 450w, ${protocolImg} 900w`,
    hue: 322,
  },
];
const PHONE_SIZES = "(min-width: 1024px) 320px, 270px";

function PhoneScreen({
  index,
  progress,
  alt,
  current,
}: {
  index: number;
  progress: MotionValue<number>;
  alt: string;
  /** Solo la pantalla activa se expone al lector de pantalla. */
  current: boolean;
}) {
  // Cada pantalla ocupa un tercio del recorrido: entra desde abajo y sale hacia
  // arriba. Fundido secuencial (sale una y entra la otra) para no mezclar textos.
  const start = index / 3;
  const end = (index + 1) / 3;
  const fade = 0.045;
  const opacity = useTransform(
    progress,
    index === 0
      ? [end - fade, end]
      : index === 2
        ? [start, start + fade]
        : [start, start + fade, end - fade, end],
    index === 0 ? [1, 0] : index === 2 ? [0, 1] : [0, 1, 1, 0],
  );
  const y = useTransform(
    progress,
    index === 0
      ? [end - fade, end]
      : index === 2
        ? [start, start + fade]
        : [start, start + fade, end - fade, end],
    index === 0
      ? ["0%", "-6%"]
      : index === 2
        ? ["6%", "0%"]
        : ["6%", "0%", "0%", "-6%"],
  );
  const screen = SCREENS[index];
  return (
    <m.img
      className="aw-phone-screen"
      src={screen.src}
      srcSet={screen.srcSet}
      sizes={PHONE_SIZES}
      alt={alt}
      aria-hidden={current ? undefined : true}
      width={900}
      height={1948}
      loading="lazy"
      decoding="async"
      style={{ opacity, y }}
    />
  );
}

function StaticPhone({ index, alt }: { index: number; alt: string }) {
  const screen = SCREENS[index];
  return (
    <div className="aw-phone" style={{ "--hue": screen.hue } as CSSProperties}>
      <span className="aw-phone-island" aria-hidden="true" />
      <img
        className="aw-phone-screen"
        src={screen.src}
        srcSet={screen.srcSet}
        sizes={PHONE_SIZES}
        alt={alt}
        width={900}
        height={1948}
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}

/**
 * La app: capítulo fijado. En escritorio el teléfono queda en el centro de la
 * escena y gira en 3D mientras el scroll recorre las tres pantallas; el halo
 * cambia al pigmento de cada módulo. En móvil cada paso trae su pantalla.
 */
export function AppShowcase({ c }: { c: Content }) {
  const chapter = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({
    target: chapter,
    offset: ["start start", "end end"],
  });
  const progress = useSpring(scrollYProgress, {
    stiffness: 140,
    damping: 28,
    mass: 0.3,
  });
  const rotateY = useTransform(progress, [0, 0.5, 1], [-16, 4, 14]);
  const rotateX = useTransform(progress, [0, 1], [8, -4]);
  const phoneY = useTransform(progress, [0, 1], ["4%", "-4%"]);
  const rail = useTransform(progress, [0, 1], [0, 1]);

  useMotionValueEvent(scrollYProgress, "change", (value) => {
    const next = Math.min(2, Math.floor(value * 3));
    setActive((current) => (current === next ? current : next));
  });

  return (
    <section className="aw-app" id="app" aria-labelledby="app-title">
      <div className="aw-app-head">
        <KineticTitle id="app-title" className="aw-h2" text={c.app.title} />
      </div>

      {/* Escritorio: escena fijada durante tres pantallas de scroll. */}
      <div
        className="aw-app-chapter"
        ref={chapter}
        style={{ "--hue": SCREENS[active].hue } as CSSProperties}
      >
        <div className="aw-app-sticky">
          <div className="aw-app-copy">
            <ol className="aw-app-steps">
              {c.app.steps.map((step, i) => (
                <li
                  key={step.title}
                  data-active={active === i || undefined}
                  aria-current={active === i ? "step" : undefined}
                >
                  <span className="aw-app-step-index" aria-hidden="true">
                    {i + 1}
                  </span>
                  <span>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </span>
                </li>
              ))}
            </ol>
            <p className="aw-app-note">{c.app.sampleNote}</p>
            <div className="aw-app-rail" aria-hidden="true">
              <m.span style={{ scaleY: rail }} />
            </div>
          </div>
          <div className="aw-app-scene">
            <span className="aw-app-halo" aria-hidden="true" />
            <m.div
              className="aw-phone aw-phone-3d"
              style={{ rotateY, rotateX, y: phoneY }}
            >
              <span className="aw-phone-island" aria-hidden="true" />
              {c.app.steps.map((step, i) => (
                <PhoneScreen
                  key={step.title}
                  index={i}
                  progress={progress}
                  alt={step.alt}
                  current={active === i}
                />
              ))}
            </m.div>
          </div>
        </div>
      </div>

      {/* Móvil y tableta: pasos apilados, cada uno con su pantalla. */}
      <ol className="aw-app-list">
        {c.app.steps.map((step, i) => (
          <Reveal as="li" key={step.title}>
            <span className="aw-app-step-index" aria-hidden="true">
              {i + 1}
            </span>
            <h3>{step.title}</h3>
            <p>{step.text}</p>
            <StaticPhone index={i} alt={step.alt} />
          </Reveal>
        ))}
      </ol>
      <p className="aw-app-note aw-app-note-list">{c.app.sampleNote}</p>
    </section>
  );
}
