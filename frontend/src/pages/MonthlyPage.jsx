import { Suspense, lazy, useEffect, useState } from "react";
import MonthHeader from "../components/MonthHeader.jsx";
import SectionNav from "../components/SectionNav.jsx";
import MemoriesSection from "../components/MemoriesSection.jsx";
import HighlightsSection from "../components/HighlightsSection.jsx";
import HabitsSection from "../components/HabitsSection.jsx";
import PrayersSection from "../components/PrayersSection.jsx";
import WaterSection from "../components/WaterSection.jsx";
import { useI18n } from "../i18n/I18nContext.jsx";
import { getMonthDays, shiftMonth } from "../utils/date.js";

// The two chart pages load on demand, so Recharts is not in the first download.
const SleepSection = lazy(() => import("../components/SleepSection.jsx"));
const OverviewSection = lazy(() => import("../components/OverviewSection.jsx"));

// One page per section, in the order of the spec. The key is also the URL hash.
const PAGES = {
  memories: MemoriesSection,
  highlights: HighlightsSection,
  habits: HabitsSection,
  prayers: PrayersSection,
  sleep: SleepSection,
  water: WaterSection,
  overview: OverviewSection,
};
const KEYS = Object.keys(PAGES);

const readHash = () => {
  const key = window.location.hash.slice(1);
  return KEYS.includes(key) ? key : KEYS[0];
};

export default function MonthlyPage() {
  const { t } = useI18n();
  const now = new Date();
  // The month lives here, above the pages, so it stays the same when you switch pages.
  const [{ year, month }, setMonth] = useState({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  });
  const [active, setActive] = useState(readHash);

  useEffect(() => {
    const onHashChange = () => setActive(readHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [active]);

  // Every page receives this same list, so all show exactly the same dates.
  const days = getMonthDays(year, month);
  const Page = PAGES[active];

  return (
    <div className="max-w-5xl mx-auto p-4 md:p-8">
      <div className="sticky top-0 z-20 bg-paper">
        <MonthHeader
          year={year}
          month={month}
          onPrev={() => setMonth(shiftMonth(year, month, -1))}
          onNext={() => setMonth(shiftMonth(year, month, 1))}
        />
        <SectionNav sections={KEYS} active={active} />
      </div>
      <Suspense fallback={<p className="mt-8 text-sm opacity-70">{t("loading")}</p>}>
        <Page key={`${active}-${year}-${month}`} year={year} month={month} days={days} />
      </Suspense>
    </div>
  );
}

