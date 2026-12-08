import { useEffect, useState } from "react";
import SectionShell from "./SectionShell.jsx";
import { useI18n } from "../i18n/I18nContext.jsx";
import { fetchWater, saveWater } from "../services/waterService.js";

const MAX_LITERS = 20;

// 2 -> "2.0", 1.25 -> "1.25"
const formatLiters = (v) => (Number.isInteger(v) ? v.toFixed(1) : String(Number(v.toFixed(2))));

function LitersInput({ value, onCommit }) {
  const [text, setText] = useState(value ?? "");
  useEffect(() => setText(value ?? ""), [value]); // stays in sync if a save is reverted

  const commit = () => {
    const trimmed = String(text).trim();
    const n = trimmed === "" ? null : Math.round(Number.parseFloat(trimmed) * 100) / 100;
    if (n !== null && (Number.isNaN(n) || n < 0 || n > MAX_LITERS)) {
      setText(value ?? "");
      return;
    }
    if (n !== (value ?? null)) onCommit(n);
  };

  return (
    <input
      type="number"
      min="0"
      max={MAX_LITERS}
      step="0.1"
      dir="ltr"
      className="w-24 bg-transparent text-center outline-none focus:bg-white/50"
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
    />
  );
}

export default function WaterSection({ year, month, days }) {
  const { t } = useI18n();
  const [liters, setLiters] = useState({}); // date -> number
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError(null);
    fetchWater(year, month)
      .then((list) => !ignore && setLiters(Object.fromEntries(list.map((r) => [r.date, r.liters]))))
      .catch((e) => !ignore && setError(e.message || t("error")))
      .finally(() => !ignore && setLoading(false));
    return () => {
      ignore = true;
    };
  }, [year, month]);

  const update = async (date, value) => {
    const prev = liters[date];
    const apply = (v) =>
      setLiters((l) => {
        const copy = { ...l };
        if (v === undefined || v === null) delete copy[date];
        else copy[date] = v;
        return copy;
      });
    apply(value);
    try {
      await saveWater(date, value);
      setActionError(null);
    } catch (e) {
      apply(prev);
      setActionError(e.message);
    }
  };

  // Only days with a recorded amount count: a missing day is not "0 L".
  const recorded = days.map((d) => liters[d.date]).filter((v) => v !== undefined);
  const total = recorded.reduce((a, v) => a + v, 0);
  const average = recorded.length === 0 ? null : total / recorded.length;

  return (
    <SectionShell id="water" title={t("water")} loading={loading} error={error}>
      <table className="notebook-table max-w-md">
        <thead>
          <tr>
            <th className="w-14">{t("day")}</th>
            <th>{t("waterConsumption")}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <td>{day.label}</td>
              <td className="p-0">
                <LitersInput value={liters[day.date]} onCommit={(v) => update(day.date, v)} />
                <span className="text-xs opacity-60">{t("litersUnit")}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="mt-3 text-sm space-y-1">
        <li>
          {t("totalWater")}: <strong>{formatLiters(total)} {t("litersUnit")}</strong>
        </li>
        <li>
          {t("avgWater")}: <strong>{average === null ? "—" : `${formatLiters(average)} ${t("litersUnit")}`}</strong>
        </li>
      </ul>
      {actionError && <p className="mt-2 text-sm text-red-700">{actionError}</p>}
    </SectionShell>
  );
}

