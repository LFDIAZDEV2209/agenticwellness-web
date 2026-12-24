import { useRef } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Plus,
  ShoppingCartSimple,
  WhatsappLogo,
} from "@phosphor-icons/react";
import { m, useInView } from "motion/react";
import { BrandMark } from "../components/BrandMark";
import { LivePearl } from "../components/pearl/LivePearl";
import { whatsappUrl } from "../config/contact";
import { usePreferences } from "../i18n/usePreferences";
import { ROUTES, privacyUrl } from "../router";
import { BRAND } from "./content";
import { KineticTitle, Reveal, spaLink } from "./shared";
import type { Content } from "./shared";

/** Preguntas: titular fijo a la izquierda, acordeón nativo (<details>) a la derecha. */
export function Faq({ c }: { c: Content }) {
  return (
    <section className="aw-section aw-faq" aria-labelledby="faq-title">
      <div className="aw-faq-head">
        <KineticTitle id="faq-title" className="aw-h2" text={c.faq.title} />
      </div>
      <div className="aw-faq-list">
        {c.faq.items.map((item, i) => (
          <Reveal key={item.q} delay={i * 0.06}>
            <details name="aw-faq">
              <summary>
                {item.q}
                <Plus
                  size={18}
                  weight="bold"
                  aria-hidden
                  className="aw-faq-icon"
                />
              </summary>
              <p>{item.a}</p>
            </details>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/** Llamada final: la Perla vuelve y celebra al entrar en pantalla. */
export function FinalCta({ c }: { c: Content }) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { amount: 0.5 });
  return (
    <section className="aw-cta" ref={ref} aria-labelledby="cta-title">
      <div className="aw-aurora aw-aurora-cta" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <m.div
        className="aw-cta-pearl"
        initial={{ opacity: 0, scale: 0.6, y: 40 }}
        whileInView={{ opacity: 1, scale: 1, y: 0 }}
        viewport={{ once: true, amount: 0.4 }}
        transition={{ duration: 1.1, ease: [0.16, 1, 0.3, 1] }}
      >
        <LivePearl
          expression={inView ? "hello" : "rest"}
          followPointer={inView}
        />
      </m.div>
      <div className="aw-cta-inner">
        <KineticTitle
          id="cta-title"
          className="aw-cta-title"
          text={c.cta.title}
        />
        <Reveal delay={0.15}>
          <p>{c.cta.lead}</p>
        </Reveal>
        <Reveal delay={0.25} className="aw-hero-ctas">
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
          <a
            className="aw-btn aw-btn-ghost"
            href={whatsappUrl(c.cta.whatsappMessage)}
            target="_blank"
            rel="noopener noreferrer"
          >
            <WhatsappLogo size={18} weight="fill" aria-hidden />
            {c.cta.whatsapp}
          </a>
        </Reveal>
      </div>
    </section>
  );
}

export function Footer({ c }: { c: Content }) {
  const { language } = usePreferences();
  return (
    <footer className="aw-footer">
      <div className="aw-footer-grid">
        <div>
          <a className="aw-logo" href="#top" aria-label="Agentic Wellness AI">
            <BrandMark className="aw-logo-mark" />
            <span>
              Agentic Wellness <b>AI</b>
            </span>
          </a>
          <p className="aw-footer-tag">{c.footer.tagline}</p>
        </div>
        <nav aria-label={c.footer.product}>
          <h3>{c.footer.product}</h3>
          <ul>
            {c.nav.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`}>{item.label}</a>
              </li>
            ))}
            <li>
              <a href={ROUTES.membership} onClick={spaLink(ROUTES.membership)}>
                {c.membership}
              </a>
            </li>
          </ul>
        </nav>
        <nav aria-label={c.footer.support}>
          <h3>{c.footer.support}</h3>
          <ul>
            <li>
              <a
                href={ROUTES.userSupport}
                onClick={spaLink(ROUTES.userSupport)}
              >
                {c.footer.userSupport}
              </a>
            </li>
            <li>
              <a href={privacyUrl(language)}>{c.footer.privacy}</a>
            </li>
            <li>
              <a
                href={ROUTES.deleteAccount}
                onClick={spaLink(ROUTES.deleteAccount)}
              >
                {c.footer.deleteAccount}
              </a>
            </li>
            <li>
              <a
                href={whatsappUrl(c.cta.whatsappMessage)}
                target="_blank"
                rel="noopener noreferrer"
              >
                WhatsApp <ArrowUpRight size={14} weight="bold" aria-hidden />
              </a>
            </li>
          </ul>
        </nav>
      </div>
      <p className="aw-disclaimer">{c.footer.disclaimer}</p>
      <p className="aw-copy">
        © {new Date().getFullYear()} {BRAND}. {c.footer.rights}{" "}
        {c.footer.photos}
      </p>
    </footer>
  );
}
