import { useEffect, useRef } from "react";
import { useI18n } from "../i18n/I18nContext.jsx";
import { SECTION_ICONS } from "../utils/sections.js";
import { gsap, reducedMotion } from "../utils/motion.js";

// One tab per section. Each tab is a plain link to #section, so the browser
// back button and bookmarks work without a router library.
export default function SectionNav({ sections, active }) {
  const { t } = useI18n();
  const activeLink = useRef(null);

  // Keep the active tab in view on narrow screens and give its icon a small pop.
  useEffect(() => {
    const el = activeLink.current;
    if (!el) return;
    el.scrollIntoView({ inline: "center", block: "nearest", behavior: reducedMotion() ? "auto" : "smooth" });
    const icon = el.querySelector("svg");
    if (icon && !reducedMotion()) {
      gsap.fromTo(icon, { scale: 0.5, rotate: -25 }, { scale: 1, rotate: 0, duration: 0.5, ease: "back.out(2.5)", clearProps: "transform" });
    }
  }, [active]);

  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-line" aria-label="Sections">
      {sections.map((key) => {
        const Icon = SECTION_ICONS[key];
        const isActive = key === active;
        return (
          <a
            key={key}
            ref={isActive ? activeLink : null}
            href={`#${key}`}
            aria-current={isActive ? "page" : undefined}
            className={`whitespace-nowrap px-3 py-2 text-sm border-b-2 -mb-px flex items-center gap-1.5 transition-opacity ${
              isActive ? "border-ink font-semibold" : "border-transparent opacity-70 hover:opacity-100"
            }`}
          >
            {Icon && <Icon size={15} aria-hidden="true" />}
            {t(key)}
          </a>
        );
      })}
    </nav>
  );
}
