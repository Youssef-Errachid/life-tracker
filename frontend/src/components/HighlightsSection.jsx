import { useEffect, useState } from "react";
import SectionShell from "./SectionShell.jsx";
import SaveStatus from "./SaveStatus.jsx";
import { useAutosave } from "../hooks/useAutosave.js";
import { useI18n } from "../i18n/I18nContext.jsx";
import { fetchReview, saveReview } from "../services/monthlyReviewsService.js";

// field name (API) -> translation key (label)
const FIELDS = [
  ["important_events", "hlEvents"],
  ["best_moment", "hlBest"],
  ["biggest_achievement", "hlAchievement"],
  ["learned", "hlLearned"],
  ["improvements", "hlImprove"],
];

const sameText = (a, b) => FIELDS.every(([f]) => a[f] === b[f]);

// The whole review is saved as one record, so one autosave covers all five fields.
function HighlightsForm({ year, month, initial }) {
  const { t } = useI18n();
  const { value, setValue, status, flush } = useAutosave(initial, (v) => saveReview(year, month, v), {
    isEqual: sameText,
  });

  return (
    <div className="space-y-4">
      <div className="h-4 flex justify-end">
        <SaveStatus status={status} />
      </div>
      {FIELDS.map(([field, labelKey]) => (
        <div key={field}>
          <label className="block text-sm font-semibold mb-1" htmlFor={`hl-${field}`}>
            {t(labelKey)}
          </label>
          <textarea
            id={`hl-${field}`}
            className="w-full min-h-[8rem] resize-y border border-line bg-white/40 px-2 py-1 text-sm outline-none focus:bg-white/70"
            value={value[field]}
            onChange={(e) => setValue({ ...value, [field]: e.target.value })}
            onBlur={flush}
          />
        </div>
      ))}
    </div>
  );
}

export default function HighlightsSection({ year, month }) {
  const { t } = useI18n();
  const [initial, setInitial] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError(null);
    fetchReview(year, month)
      .then((review) => !ignore && setInitial(Object.fromEntries(FIELDS.map(([f]) => [f, review[f] ?? ""]))))
      .catch((e) => !ignore && setError(e.message || t("error")))
      .finally(() => !ignore && setLoading(false));
    return () => {
      ignore = true;
    };
  }, [year, month]);

  return (
    <SectionShell id="highlights" title={t("highlights")} loading={loading} error={error}>
      {initial && <HighlightsForm year={year} month={month} initial={initial} />}
    </SectionShell>
  );
}
