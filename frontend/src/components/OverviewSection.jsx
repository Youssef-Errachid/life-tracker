import { useEffect, useRef, useState } from "react";
import { Flame } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import SectionShell from "./SectionShell.jsx";
import { useI18n } from "../i18n/I18nContext.jsx";
import { fetchYearStats } from "../services/statsService.js";
import { monthShortName, todayIso } from "../utils/date.js";
import { gsap, reducedMotion } from "../utils/motion.js";

const pct = (done, total) => (total === 0 ? "—" : `${Math.round((done / total) * 100)}%`);

// One square per day of the year (Jan 1 at the top-left, weeks run left to right).
// The more habits done that day, the greener the square.
function Heatmap({ year, counts, habitCount }) {
  const offset = new Date(year, 0, 1).getDay(); // empty squares before Jan 1 so weekdays line up
  const dayCount = new Date(year, 2, 0).getDate() === 29 ? 366 : 365;
  const cells = [
    ...Array.from({ length: offset }, (_, i) => ({ key: `pad-${i}` })),
    ...Array.from({ length: dayCount }, (_, i) => {
      const d = new Date(year, 0, i + 1);
      const date = todayIso(d);
      return { key: date, date, count: counts[date] ?? 0 };
    }),
  ];
  // Phones show ~25 weeks at once: start scrolled to today (or the end of a past year).
  const box = useRef(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const now = new Date();
    const dayIndex = now.getFullYear() === year ? Math.floor((now - new Date(year, 0, 1)) / 864e5) : 365;
    const x = Math.floor((offset + dayIndex) / 7) * 15;
    el.scrollLeft = Math.max(0, x - el.clientWidth / 2);
    if (reducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from(el.querySelectorAll("[data-cell]"), {
        opacity: 0, scale: 0.4, duration: 0.3, ease: "power2.out",
        stagger: { amount: 0.8, from: "start" }, clearProps: "opacity,transform",
      });
    }, el);
    return () => ctx.revert();
  }, [year, offset]);
  return (
    <div ref={box} className="overflow-x-auto pb-2" dir="ltr">
      <div className="grid grid-flow-col gap-[3px]" style={{ gridTemplateRows: "repeat(7, 12px)", gridAutoColumns: "12px" }}>
        {cells.map((c) =>
          c.date ? (
            <div
              key={c.key}
              data-cell
              title={`${c.date}: ${c.count}`}
              className="rounded-sm bg-unset/60"
              style={c.count ? { backgroundColor: `rgba(95, 170, 95, ${Math.min(1, 0.25 + (0.75 * c.count) / Math.max(habitCount, 1))})` } : undefined}
            />
          ) : (
            <div key={c.key} />
          )
        )}
      </div>
    </div>
  );
}

function MonthlyBars({ title, data, unit, color, max }) {
  return (
    <div>
      <h3 className="text-sm font-semibold mb-1">{title}</h3>
      <div className="h-44" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: -16 }}>
            <CartesianGrid stroke="#d9d2bd" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} domain={[0, max ?? "auto"]} />
            <Tooltip formatter={(v) => [`${v}${unit}`, title]} />
            <Bar dataKey="value" fill={color} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function OverviewSection({ year }) {
  const { t, lang } = useI18n();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError(null);
    fetchYearStats(year, todayIso())
      .then((s) => !ignore && setStats(s))
      .catch((e) => !ignore && setError(e.message || t("error")))
      .finally(() => !ignore && setLoading(false));
    return () => {
      ignore = true;
    };
  }, [year]);

  const series = (fn) =>
    stats.months.map((m) => ({ name: monthShortName(m.month, lang), value: fn(m) }));

  return (
    <SectionShell id="overview" title={`${t("overview")} ${year}`} loading={loading} error={error}>
      {stats && (
        <div className="space-y-8">
          <div>
            <h3 className="text-sm font-semibold mb-2">{t("yearHeatmap")}</h3>
            <Heatmap year={year} counts={stats.heatmap} habitCount={stats.habits.length} />
          </div>

          <div className="overflow-x-auto">
            <table className="notebook-table">
              <thead>
                <tr>
                  <th>{t("habit")}</th>
                  <th>{t("completion")}</th>
                  <th>{t("currentStreak")}</th>
                  <th>{t("bestStreak")}</th>
                </tr>
              </thead>
              <tbody>
                {stats.habits.map((h) => (
                  <tr key={h.id}>
                    <td>{h.name}</td>
                    <td>
                      {pct(h.done, h.total)}
                      <span className="text-xs opacity-60"> ({h.done}/{h.total})</span>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1">
                        {h.current_streak > 0 && <Flame size={14} className="text-orange-600" />}
                        {h.current_streak} {t("daysUnit")}
                      </span>
                    </td>
                    <td>{h.best_streak} {t("daysUnit")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            <MonthlyBars
              title={t("chartPrayers")}
              unit="%"
              color="#9fcf9f"
              max={100}
              data={series((m) => {
                const total = m.prayers_on_time + m.prayers_late;
                return total === 0 ? null : Math.round((m.prayers_on_time / total) * 100);
              })}
            />
            <MonthlyBars title={t("chartWater")} unit=" L" color="#5b7c99" data={series((m) => m.water_avg)} />
            <MonthlyBars
              title={t("chartSleep")}
              unit=" h"
              color="#b8a2d6"
              data={series((m) => (m.sleep_avg_minutes == null ? null : Number((m.sleep_avg_minutes / 60).toFixed(1))))}
            />
          </div>
        </div>
      )}
    </SectionShell>
  );
}
