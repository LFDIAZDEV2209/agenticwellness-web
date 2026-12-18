import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { usePreferences } from "../i18n/usePreferences";
import { useReducedMotion } from "../hooks/useReducedMotion";
import { ROUTES } from "../router";
import { usePageMeta } from "../seo/usePageMeta";
import { AgentSection, Marquee } from "./AgentSection";
import { AppShowcase } from "./AppShowcase";
import { Faq, FinalCta, Footer } from "./Closing";
import { landingContent } from "./content";
import { Header } from "./Header";
import { Hero } from "./Hero";
import { Platform } from "./Platform";
import { useSmoothScroll } from "./shared";
import { HowItWorks, Wearables } from "./Wearables";
import "../styles/landing.css";

/**
 * Landing Agentic Wellness AI (rediseño 2026-12, «Nácar vivo»): la Perla Viva
 * de Vita es el hilo conductor; cada sección tiene una composición distinta y
 * el movimiento acompaña la lectura (cámara del hero, capítulo fijado de la
 * app, foto que se abre, trazo que se dibuja). Todo cae a estático con
 * `prefers-reduced-motion`.
 */
export function LandingPage() {
  const { language, theme, toggleLanguage, toggleTheme } = usePreferences();
  const reduced = useReducedMotion();
  const c = landingContent[language];

  usePageMeta({
    title: c.metaTitle,
    description: c.metaDescription,
    path: ROUTES.home,
  });
  useSmoothScroll(!reduced);

  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <div className="aw">
          <a className="aw-skip" href="#contenido">
            {c.skip}
          </a>
          <span className="aw-grain" aria-hidden="true" />
          <Header
            c={c}
            theme={theme}
            onToggleTheme={toggleTheme}
            onToggleLanguage={toggleLanguage}
          />
          <main id="contenido" tabIndex={-1}>
            <Hero c={c} />
            <Marquee items={c.marquee} />
            <AgentSection c={c} />
            <Platform c={c} />
            <AppShowcase c={c} />
            <Wearables c={c} />
            <HowItWorks c={c} />
            <Faq c={c} />
            <FinalCta c={c} />
          </main>
          <Footer c={c} />
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}
