import { useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, Download, Languages, LogOut } from "lucide-react";
import { useI18n } from "../i18n/I18nContext.jsx";
import { useAuth } from "../auth/AuthContext.jsx";
import { downloadExport } from "../services/exportService.js";
import { monthName } from "../utils/date.js";
import { gsap, reducedMotion } from "../utils/motion.js";

export default function MonthHeader({ year, month, onPrev, onNext }) {
  const { t, lang, dir, toggleLang } = useI18n();
  // Chevrons point the way "previous" lies in the current reading direction.
  const PrevIcon = dir === "rtl" ? ChevronRight : ChevronLeft;
  const NextIcon = dir === "rtl" ? ChevronLeft : ChevronRight;
  const { user, logout } = useAuth();
  const exportData = () => downloadExport().catch((e) => window.alert(`${t("exportFailed")}: ${e.message}`));
  const title = useRef(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (title.current && !reducedMotion()) {
      gsap.fromTo(title.current, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.35, ease: "power2.out", clearProps: "transform,opacity" });
    }
  }, [year, month]);
  const btn = "p-2 rounded border border-line hover:bg-unset/60";

  return (
    <header className="flex flex-wrap items-center justify-between gap-2 py-3">
      <div className="flex items-center gap-2 sm:gap-3">
        <button className={btn} onClick={onPrev} aria-label={t("previousMonth")}>
          <PrevIcon size={18} />
        </button>
        <h1 ref={title} className="text-xl sm:text-2xl font-semibold min-w-[8.5rem] sm:min-w-[11rem] text-center">
          {monthName(year, month, lang)} {year}
        </h1>
        <button className={btn} onClick={onNext} aria-label={t("nextMonth")}>
          <NextIcon size={18} />
        </button>
      </div>
      <div className="flex items-center gap-2">
        <span className="hidden sm:inline text-sm opacity-70" dir="ltr">
          {user?.email}
          {user?.role === "admin" && <span className="ms-1 text-xs">({t("admin")})</span>}
        </span>
        <button className={`${btn} flex items-center gap-2 text-sm`} onClick={toggleLang}>
          <Languages size={16} /> {t("language")}
        </button>
        <button className={btn} onClick={exportData} aria-label={t("exportData")} title={t("exportData")}>
          <Download size={16} />
        </button>
        <button className={`${btn} flex items-center gap-2 text-sm`} onClick={logout}>
          <LogOut size={16} /> <span className="hidden sm:inline">{t("logout")}</span>
        </button>
      </div>
    </header>
  );
}

