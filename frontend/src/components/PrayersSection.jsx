import { useEffect, useState } from "react";
import { Check, Clock } from "lucide-react";
import SectionShell from "./SectionShell.jsx";
import { pop } from "../utils/motion.js";
import { useI18n } from "../i18n/I18nContext.jsx";
import { fetchPrayers, savePrayerDay } from "../services/prayersService.js";

const PRAYERS = ["fajr", "dhuhr", "asr", "maghrib", "isha"];
const CELL_STYLE = {
  on_time: "bg-done",
  late: "bg-amber-200",
  none: "bg-unset/60 hover:bg-unset",
};

function SunnahInput({ value, onCommit }) {
  const [text, setText] = useState(value ?? "");
  useEffect(() => setText(value ?? ""), [value]); // stays in sync if a save is reverted

  const commit = () => {
    const trimmed = String(text).trim();
    const n = trimmed === "" ? null : Number.parseInt(trimmed, 10);
    if (n !== null && (Number.isNaN(n) || n < 0 || n > 200)) {
      setText(value ?? "");
      return;
    }
    if (n !== (value ?? null)) onCommit(n);
  };

  return (
    <input
      type="number"
      min="0"
      max="200"
      step="1"
      className="w-16 bg-transparent text-center outline-none focus:bg-white/50"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

export default function PrayersSection({ year, month, days }) {
  const { t } = useI18n();
  const [rows, setRows] = useState({}); // date -> { fajr, ..., isha, sunnah }
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError(null);
    fetchPrayers(year, month)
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
    setRows((r) => ({ ...r, [date]: next }));
    const body = Object.fromEntries([...PRAYERS, "sunnah"].map((k) => [k, next[k] ?? null]));
    try {
      await savePrayerDay(date, body);
      setActionError(null);
    } catch (e) {
      setRows((r) => ({ ...r, [date]: prev }));
      setActionError(e.message);
    }
  };

  // not recorded -> on time -> late -> not recorded
  const cycle = (date, prayer) => {
    const cur = rows[date]?.[prayer] ?? null;
    update(date, { [prayer]: cur === null ? "on_time" : cur === "on_time" ? "late" : null });
  };

  // Statistics use recorded data only.
  const counts = PRAYERS.map((p) =>
    days.reduce(
      (a, d) => {
        const s = rows[d.date]?.[p];
        if (s === "on_time") a.onTime += 1;
        else if (s === "late") a.late += 1;
        return a;
      },
      { onTime: 0, late: 0 }
    )
  );
  const totalOnTime = counts.reduce((a, c) => a + c.onTime, 0);
  const totalLate = counts.reduce((a, c) => a + c.late, 0);
  const totalSunnah = days.reduce((a, d) => a + (rows[d.date]?.sunnah ?? 0), 0);
  const rate = totalOnTime + totalLate === 0 ? "—" : `${Math.round((totalOnTime / (totalOnTime + totalLate)) * 100)}%`;

  return (
    <SectionShell id="prayers" title={t("prayers")} loading={loading} error={error}>
      <div className="overflow-x-auto">
        <table className="notebook-table table-fixed min-w-[34rem]">
          <thead>
            <tr>
              <th className="w-14">{t("day")}</th>
              {PRAYERS.map((p) => (
                <th key={p}>{t(p)}</th>
              ))}
              <th>{t("sunnah")}</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <td>{day.label}</td>
                {PRAYERS.map((p) => {
                  const s = rows[day.date]?.[p] ?? null;
                  return (
                    <td key={p} className="p-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          pop(e.currentTarget);
                          cycle(day.date, p);
                        }}
                        className={`w-full h-10 sm:h-7 flex items-center justify-center ${CELL_STYLE[s ?? "none"]}`}
                      >
                        {s === "on_time" && <Check size={14} />}
                        {s === "late" && <Clock size={14} />}
                      </button>
                    </td>
                  );
                })}
                <td className="p-0">
                  <SunnahInput
                    value={rows[day.date]?.sunnah ?? null}
                    onCommit={(n) => update(day.date, { sunnah: n })}
                  />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="font-semibold">
            <tr>
              <td>{t("onTime")}</td>
              {counts.map((c, i) => (
                <td key={PRAYERS[i]}>{c.onTime}</td>
              ))}
              <td>{totalSunnah}</td>
            </tr>
            <tr>
              <td>{t("late")}</td>
              {counts.map((c, i) => (
                <td key={PRAYERS[i]}>{c.late}</td>
              ))}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>

      <ul className="mt-3 text-sm space-y-1">
        <li>{t("totalOnTime")}: <strong>{totalOnTime}</strong></li>
        <li>{t("totalLate")}: <strong>{totalLate}</strong></li>
        <li>{t("totalSunnah")}: <strong>{totalSunnah}</strong></li>
        <li>{t("onTimeRate")}: <strong>{rate}</strong></li>
      </ul>
      <p className="mt-2 text-xs opacity-60">
        <Check size={12} className="inline" /> {t("onTime")} · <Clock size={12} className="inline" /> {t("late")} · {t("notRecorded")}
      </p>
      {actionError && <p className="mt-2 text-sm text-red-700">{actionError}</p>}
    </SectionShell>
  );
}

