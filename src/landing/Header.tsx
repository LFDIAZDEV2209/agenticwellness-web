import { useEffect, useRef, useState } from "react";
import {
  List,
  Moon,
  ShoppingCartSimple,
  Sun,
  Translate,
  X,
} from "@phosphor-icons/react";
import { BrandMark } from "../components/BrandMark";
import { ROUTES } from "../router";
import { BRAND } from "./content";
import { spaLink } from "./shared";
import type { Content } from "./shared";

/**
 * Cabecera flotante tipo cápsula. Gana fondo y sombra al dejar el hero
 * (sentinela con IntersectionObserver, sin escuchar el scroll).
 */
export function Header({
  c,
  theme,
  onToggleTheme,
  onToggleLanguage,
}: {
  c: Content;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const sentinel = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) =>
      event.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) =>
      setScrolled(!entry.isIntersecting),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <span ref={sentinel} className="aw-sentinel" aria-hidden="true" />
      <header
        className="aw-header"
        data-open={open || undefined}
        data-scrolled={scrolled || undefined}
      >
        <nav className="aw-nav" aria-label={BRAND}>
          <a className="aw-logo" href="#top" aria-label={`${BRAND}, inicio`}>
            <BrandMark className="aw-logo-mark" />
            <span>
              Agentic Wellness <b>AI</b>
            </span>
          </a>
          <ul className="aw-nav-links" id="aw-menu">
            {c.nav.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`} onClick={() => setOpen(false)}>
                  {item.label}
                </a>
              </li>
            ))}
            <li>
              <a href={ROUTES.membership} onClick={spaLink(ROUTES.membership)}>
                {c.membership}
              </a>
            </li>
          </ul>
          <div className="aw-nav-actions">
            <button
              type="button"
              className="aw-icon-btn"
              onClick={onToggleLanguage}
              aria-label={c.toggleLanguage}
              title={c.toggleLanguage}
            >
              <Translate size={18} weight="bold" aria-hidden />
            </button>
            <button
              type="button"
              className="aw-icon-btn"
              onClick={onToggleTheme}
              aria-label={c.toggleTheme[theme]}
              title={c.toggleTheme[theme]}
            >
              {theme === "dark" ? (
                <Sun size={18} weight="bold" aria-hidden />
              ) : (
                <Moon size={18} weight="bold" aria-hidden />
              )}
            </button>
            <a
              className="aw-btn aw-btn-sm aw-nav-cta aw-action"
              href={ROUTES.membership}
              onClick={spaLink(ROUTES.membership)}
            >
              <ShoppingCartSimple size={16} weight="bold" aria-hidden />
              {c.join}
            </a>
            <button
              type="button"
              className="aw-icon-btn aw-menu-btn"
              aria-expanded={open}
              aria-controls="aw-menu"
              aria-label={open ? c.menu.close : c.menu.open}
              onClick={() => setOpen(!open)}
            >
              {open ? (
                <X size={20} weight="bold" aria-hidden />
              ) : (
                <List size={20} weight="bold" aria-hidden />
              )}
            </button>
          </div>
        </nav>
      </header>
    </>
  );
}
