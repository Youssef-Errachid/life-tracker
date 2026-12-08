import { useEffect, useState } from "react";
import { Check, X } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import SectionShell from "./SectionShell.jsx";
import { pop } from "../utils/motion.js";
import { useI18n } from "../i18n/I18nContext.jsx";
import { fetchSleep, saveSleep } from "../services/sleepService.js";
import { computeDuration, formatHM, formatHours } from "../utils/sleep.js";

function TimeInput({ value, onCommit }) {
  const [text, setText] = useState(value ?? "");
  useEffect(() => setText(value ?? ""), [value]); // stays in sync if a save is reverted

  return (
    <input
      type="time"
      dir="ltr"
      className="bg-transparent text-center outline-none focus:bg-white/50"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== (value ?? "") && onCommit(text || null)}
    />
  );
}

export default function SleepSection({ year, month, days }) {
  const { t } = useI18n();
  const [rows, setRows] = useState({}); // date -> { bedtime, wake_time, sufficient, duration_minutes }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError(null);
    fetchSleep(year, month)
      .then((list) => !ignore && setRows(Object.fromEntries(list.map(({ date, ...rest }) => [date, rest]))))
      .catch((e) => !ignore && setError(e.message || t("error")))
      .finally(() => !ignore && setLoading(false));
    return () => {
      ignore = true;
    };
  }, [year, month]);

  const update = async (date, patch) => {
    const prev = rows[date] ?? {};
    const next = { ...prev, ...patch };
    next.duration_minutes = computeDuration(next.bedtime, next.wake_time);
    setRows((r) => ({ ...r, [date]: next }));
    try {
      await saveSleep(date, {
        bedtime: next.bedtime ?? null,
        wake_time: next.wake_time ?? null,
        sufficient: next.sufficient ?? null,
      });
      setActionError(null);
    } catch (e) {
      setRows((r) => ({ ...r, [date]: prev }));
      setActionError(e.message);
    }
  };

  // not marked -> sufficient -> insufficient -> not marked
  const cycleSufficient = (date) => {
    const cur = rows[date]?.sufficient ?? null;
    update(date, { sufficient: cur === null ? true : cur === true ? false : null });
  };

  // Chart data comes straight from the table state, so it updates on every change.
  const chartData = days.map((d) => {
    const minutes = rows[d.date]?.duration_minutes ?? null;
    return { day: d.day, minutes, hours: minutes == null ? null : minutes / 60 };
  });

  return (
    <SectionShell id="sleep" title={t("sleep")} loading={loading} error={error}>
      <div className="overflow-x-auto">
        <table className="notebook-table">
          <thead>
            <tr>
              <th className="w-14">{t("day")}</th>
              <th>{t("bedtime")}</th>
              <th>{t("wakeUp")}</th>
              <th>{t("duration")}</th>
              <th>{t("sufficientQ")}</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => {
              const row = rows[day.date] ?? {};
              const s = row.sufficient ?? null;
              return (
                <tr key={day.date}>
                  <td>{day.label}</td>
                  <td className="p-0">
                    <TimeInput value={row.bedtime} onCommit={(v) => update(day.date, { bedtime: v })} />
                  </td>
                  <td className="p-0">
                    <TimeInput value={row.wake_time} onCommit={(v) => update(day.date, { wake_time: v })} />
                  </td>
                  <td>{formatHours(row.duration_minutes)}</td>
                  <td className="p-0">
                    <button
                      type="button"
                      onClick={(e) => {
                        pop(e.currentTarget);
                        cycleSufficient(day.date);
                      }}
                      className={`w-full h-10 sm:h-7 flex items-center justify-center ${
                        s === true ? "bg-done" : "bg-unset/60 hover:bg-unset"
                      }`}
                    >
                      {s === true && <Check size={14} />}
                      {s === false && <X size={14} className="text-red-700" />}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 h-64" dir="ltr">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData} margin={{ top: 8, right: 16, bottom: 16, left: 0 }}>
            <CartesianGrid stroke="#d9d2bd" strokeDasharray="3 3" />
            <XAxis dataKey="day" tick={{ fontSize: 12 }} label={{ value: t("day"), position: "insideBottom", offset: -8, fontSize: 12 }} />
            <YAxis
              domain={[0, (max) => (Number.isFinite(max) ? Math.max(10, Math.ceil(max)) : 10)]}
              tick={{ fontSize: 12 }}
              label={{ value: t("hoursAxis"), angle: -90, position: "insideLeft", fontSize: 12 }}
            />
            <Tooltip
              labelFormatter={(d) => `${t("day")} ${String(d).padStart(2, "0")}`}
              formatter={(_, __, item) => [
                `${formatHM(item.payload.minutes)} (${formatHours(item.payload.minutes)})`,
                t("duration"),
              ]}
            />
            <Line
              type="linear"
              dataKey="hours"
              stroke="#5b7c99"
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls
              isAnimationActive={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      {actionError && <p className="mt-2 text-sm text-red-700">{actionError}</p>}
    </SectionShell>
  );
}

