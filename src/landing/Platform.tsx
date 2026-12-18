import type { CSSProperties, PointerEvent, ReactNode } from "react";
import {
  Barbell,
  BowlFood,
  Check,
  Lightning,
  MoonStars,
  Pill,
  Target,
  UsersThree,
} from "@phosphor-icons/react";
import { m } from "motion/react";
import { ParallaxImage } from "../components/ParallaxImage";
import nutritionImg from "../assets/aw/nutrition-bowl.webp";
import nutritionImg640 from "../assets/aw/nutrition-bowl-640.webp";
import nutritionDepth from "../assets/aw/nutrition-bowl.depth.png";
import workoutImg from "../assets/aw/workout-home.webp";
import workoutImg640 from "../assets/aw/workout-home-640.webp";
import workoutDepth from "../assets/aw/workout-home.depth.png";
import sleepImg from "../assets/aw/sleep.webp";
import sleepImg640 from "../assets/aw/sleep-640.webp";
import sleepDepth from "../assets/aw/sleep.depth.png";
import communityImg from "../assets/aw/community.webp";
import communityImg640 from "../assets/aw/community-640.webp";
import communityDepth from "../assets/aw/community.depth.png";
import { EASE_OUT, KineticTitle, Reveal } from "./shared";
import type { Content } from "./shared";

const srcset = (small: string, smallW: number, large: string, largeW: number) =>
  `${small} ${smallW}w, ${large} ${largeW}w`;
const LG = "(min-width: 1200px) 620px, (min-width: 1024px) 50vw, 92vw";
const SM =
  "(min-width: 1200px) 300px, (min-width: 1024px) 24vw, (min-width: 768px) 46vw, 92vw";

/** Foco de luz que sigue al puntero dentro de la tesela (solo variables CSS, sin estado). */
function trackSpotlight(event: PointerEvent<HTMLElement>) {
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  el.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  el.style.setProperty("--my", `${event.clientY - rect.top}px`);
}

function Tile({
  area,
  hue,
  icon,
  title,
  text,
  index,
  children,
  photo = false,
}: {
  area: string;
  hue: string;
  icon: ReactNode;
  title: string;
  text: string;
  index: number;
  children?: ReactNode;
  photo?: boolean;
}) {
  return (
    <m.article
      className={`aw-tile aw-tile-${area}`}
      data-photo={photo || undefined}
      style={{ "--hue": hue } as CSSProperties}
      onPointerMove={trackSpotlight}
      initial={{ opacity: 0, y: 40, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ duration: 0.9, delay: (index % 3) * 0.08, ease: EASE_OUT }}
    >
      {children}
      <div className="aw-tile-body">
        <span className="aw-tile-icon">{icon}</span>
        <h3>{title}</h3>
        <p>{text}</p>
      </div>
    </m.article>
  );
}

/** Plataforma: bento de módulos. Cada color es un pigmento de la Perla. */
export function Platform({ c }: { c: Content }) {
  const it = c.platform.items;
  // 7 de 12 actividades: lectura ilustrativa de un día de ejemplo.
  const done = 7;
  const total = 12;
  const circumference = 2 * Math.PI * 52;
  return (
    <section
      className="aw-section aw-platform"
      id="plataforma"
      aria-labelledby="platform-title"
    >
      <header className="aw-section-head">
        <KineticTitle
          id="platform-title"
          className="aw-h2"
          text={c.platform.title}
        />
        <Reveal delay={0.1}>
          <p className="aw-lead">{c.platform.lead}</p>
        </Reveal>
      </header>

      <div className="aw-bento">
        <Tile
          area="nutrition"
          hue="168"
          index={0}
          photo
          icon={<BowlFood size={20} weight="duotone" />}
          title={it.nutrition.title}
          text={it.nutrition.text}
        >
          <ParallaxImage
            className="aw-tile-img"
            src={nutritionImg}
            srcSet={srcset(nutritionImg640, 640, nutritionImg, 1000)}
            sizes={LG}
            alt={it.nutrition.alt}
            width={1000}
            height={1000}
            loading="lazy"
            decoding="async"
            depthSrc={nutritionDepth}
            strength={0.03}
          />
        </Tile>

        <Tile
          area="adherence"
          hue="262"
          index={1}
          icon={<Target size={20} weight="duotone" />}
          title={it.adherence.title}
          text={it.adherence.text}
        >
          {/* Racha y anillo en flujo: el chip nunca se monta sobre el anillo. */}
          <div className="aw-adherence">
            <p className="aw-streak">
              <Lightning size={16} weight="fill" aria-hidden /> 12{" "}
              {it.adherence.streak}
            </p>
            <div
              className="aw-ring"
              role="img"
              aria-label={`${done} / ${total} ${it.adherence.ring}`}
            >
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <defs>
                  <linearGradient id="aw-ring-grad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="#8b7cf6" />
                    <stop offset="55%" stopColor="#5b8def" />
                    <stop offset="100%" stopColor="#2fc6a8" />
                  </linearGradient>
                </defs>
                <circle className="aw-ring-track" cx="60" cy="60" r="52" />
                <m.circle
                  className="aw-ring-value"
                  cx="60"
                  cy="60"
                  r="52"
                  strokeDasharray={circumference}
                  initial={{ strokeDashoffset: circumference }}
                  whileInView={{
                    strokeDashoffset: circumference * (1 - done / total),
                  }}
                  viewport={{ once: true, amount: 0.6 }}
                  transition={{ duration: 1.6, ease: EASE_OUT, delay: 0.2 }}
                />
              </svg>
              <span className="aw-ring-label">
                <strong>
                  {done}/{total}
                </strong>
                <small>{it.adherence.ring}</small>
              </span>
            </div>
          </div>
        </Tile>

        <Tile
          area="exercise"
          hue="205"
          index={2}
          photo
          icon={<Barbell size={20} weight="duotone" />}
          title={it.exercise.title}
          text={it.exercise.text}
        >
          <ParallaxImage
            className="aw-tile-img"
            src={workoutImg}
            srcSet={srcset(workoutImg640, 640, workoutImg, 1200)}
            sizes={LG}
            alt={it.exercise.alt}
            width={1200}
            height={800}
            loading="lazy"
            decoding="async"
            depthSrc={workoutDepth}
            strength={0.03}
          />
        </Tile>

        <Tile
          area="meds"
          hue="322"
          index={3}
          icon={<Pill size={20} weight="duotone" />}
          title={it.meds.title}
          text={it.meds.text}
        >
          <div className="aw-reminder" aria-hidden="true">
            <span className="aw-reminder-icon">
              <Pill size={18} weight="fill" />
            </span>
            <span>
              <strong>{it.meds.reminder}</strong>
              <small>{it.meds.time}</small>
            </span>
            <span className="aw-reminder-done">
              <Check size={14} weight="bold" /> {it.meds.done}
            </span>
          </div>
        </Tile>

        <Tile
          area="sleep"
          hue="250"
          index={4}
          photo
          icon={<MoonStars size={20} weight="duotone" />}
          title={it.sleep.title}
          text={it.sleep.text}
        >
          <ParallaxImage
            className="aw-tile-img"
            src={sleepImg}
            srcSet={srcset(sleepImg640, 640, sleepImg, 1000)}
            sizes={SM}
            alt={it.sleep.alt}
            width={1000}
            height={563}
            loading="lazy"
            decoding="async"
            depthSrc={sleepDepth}
            strength={0.03}
          />
        </Tile>

        <Tile
          area="community"
          hue="330"
          index={5}
          photo
          icon={<UsersThree size={20} weight="duotone" />}
          title={it.community.title}
          text={it.community.text}
        >
          <ParallaxImage
            className="aw-tile-img"
            src={communityImg}
            srcSet={srcset(communityImg640, 640, communityImg, 1000)}
            sizes={SM}
            alt={it.community.alt}
            width={1000}
            height={563}
            loading="lazy"
            decoding="async"
            depthSrc={communityDepth}
            strength={0.03}
          />
        </Tile>
      </div>
    </section>
  );
}
