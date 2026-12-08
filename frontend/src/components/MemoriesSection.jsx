import { useEffect, useState } from "react";
import SectionShell from "./SectionShell.jsx";
import SaveStatus from "./SaveStatus.jsx";
import { useAutosave } from "../hooks/useAutosave.js";
import { useI18n } from "../i18n/I18nContext.jsx";
import { fetchMemories, saveMemory } from "../services/memoriesService.js";

function MemoryRow({ day, initialText }) {
  const { value, setValue, status, flush } = useAutosave(initialText, (text) => saveMemory(day.date, text));

  return (
    <tr>
      <td className="w-16 align-top">
        <div>{day.label}</div>
        <div className="h-4 flex justify-center">
          <SaveStatus status={status} />
        </div>
      </td>
      <td className="!text-start">
        <textarea
          className="w-full bg-transparent resize-y outline-none focus:bg-white/50 px-1"
          rows={2}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onBlur={flush}
        />
      </td>
    </tr>
  );
}

export default function MemoriesSection({ year, month, days }) {
  const { t } = useI18n();
  const [memories, setMemories] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let ignore = false; // drop stale responses if the month changes quickly
    setLoading(true);
    setError(null);
    fetchMemories(year, month)
      .then((list) => !ignore && setMemories(Object.fromEntries(list.map((m) => [m.date, m.text]))))
      .catch((e) => !ignore && setError(e.message || t("error")))
      .finally(() => !ignore && setLoading(false));
    return () => {
      ignore = true;
    };
  }, [year, month]);

  return (
    <SectionShell id="memories" title={t("memories")} loading={loading} error={error}>
      <table className="notebook-table">
        <thead>
          <tr>
            <th>{t("day")}</th>
            <th>{t("memoriesColumn")}</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <MemoryRow key={day.date} day={day} initialText={memories[day.date] ?? ""} />
          ))}
        </tbody>
      </table>
    </SectionShell>
  );
}

