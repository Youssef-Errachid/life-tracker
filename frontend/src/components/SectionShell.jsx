import { useLayoutEffect, useRef } from "react";
import { useI18n } from "../i18n/I18nContext.jsx";
import { SECTION_ICONS } from "../utils/sections.js";
import { gsap, reducedMotion, reveal } from "../utils/motion.js";

// Shared wrapper for every monthly section: title + loading/error states,
// and a short entrance animation once the content has loaded.
export default function SectionShell({ id, title, loading, error, children }) {
  const { t } = useI18n();
  const body = useRef(null);
  const Icon = SECTION_ICONS[id];
  const ready = !loading && !error;

  useLayoutEffect(() => {
    if (!ready || !body.current || reducedMotion()) return;
    const ctx = gsap.context(() => {
      const blocks = Array.from(body.current.children).filter((c) => !c.querySelector("tbody"));
      reveal(blocks, { stagger: 0.07 });
      // Table rows ripple in; a whole month (31 rows) takes about half a second.
      const rows = body.current.querySelectorAll("tbody tr");
      if (rows.length) {
        gsap.from(rows, { opacity: 0, y: 8, duration: 0.35, stagger: { amount: 0.45 }, ease: "power1.out", clearProps: "opacity,transform" });
      }
    }, body);
    return () => ctx.revert();
  }, [ready]);

  return (
    <section id={id} className="mt-8 scroll-mt-4">
      <h2 className="text-lg font-semibold mb-2 flex items-center gap-2">
        {Icon && <Icon size={20} className="opacity-70" aria-hidden="true" />}
        {title}
      </h2>
      {loading ? (
        <p className="text-sm opacity-70">{t("loading")}</p>
      ) : error ? (
        <p className="text-sm text-red-700">{error}</p>
      ) : (
        <div ref={body}>{children}</div>
      )}
    </section>
  );
}
