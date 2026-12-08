import { useEffect, useState } from "react";
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Check, Pencil, Plus, Settings2, Trash2, X } from "lucide-react";
import SectionShell from "./SectionShell.jsx";
import { pop } from "../utils/motion.js";
import { useI18n } from "../i18n/I18nContext.jsx";
import {
  archiveHabit,
  createHabit,
  deleteHabit,
  fetchHabitRecords,
  fetchHabits,
  renameHabit,
  reorderHabits,
  setHabitRecord,
} from "../services/habitsService.js";

const percent = (done, total) => (total === 0 ? "—" : `${Math.round((done / total) * 100)}%`);
const CELL_STYLE = {
  done: "bg-done",
  missed: "bg-missed",
  none: "bg-unset/60 hover:bg-unset",
};

function HabitHeader({ habit, onRename, onDelete }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(habit.name);

  const commit = async () => {
    setEditing(false);
    const value = name.trim();
    if (!value || value === habit.name) {
      setName(habit.name);
      return;
    }
    const ok = await onRename(habit.id, value);
    if (!ok) setName(habit.name);
  };

  return (
    <th className="min-w-[7rem]">
      {editing ? (
        <input
          autoFocus
          className="w-full bg-white/60 border border-line px-1 text-center"
          value={name}
          maxLength={50}
          onChange={(e) => setName(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              setName(habit.name);
              setEditing(false);
            }
          }}
        />
      ) : (
        <div className="flex items-center justify-center gap-1">
          <span>{habit.name}</span>
          <button type="button" aria-label={t("rename")} onClick={() => setEditing(true)}>
            <Pencil size={12} />
          </button>
          <button type="button" aria-label={t("delete")} onClick={() => onDelete(habit)}>
            <Trash2 size={12} />
          </button>
        </div>
      )}
    </th>
  );
}

export default function HabitsSection({ year, month, days }) {
  const { t } = useI18n();
  const [habits, setHabits] = useState([]);
  const [archived, setArchived] = useState([]);
  const [managing, setManaging] = useState(false);
  const [records, setRecords] = useState({}); // "habitId|date" -> "done" | "missed"
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [actionError, setActionError] = useState(null);
  const [newName, setNewName] = useState("");

  useEffect(() => {
    let ignore = false;
    setLoading(true);
    setError(null);
    Promise.all([fetchHabits(true), fetchHabitRecords(year, month)])
      .then(([hs, recs]) => {
        if (ignore) return;
        setHabits(hs.filter((h) => !h.archived));
        setArchived(hs.filter((h) => h.archived));
        setRecords(Object.fromEntries(recs.map((r) => [`${r.habit_id}|${r.date}`, r.status])));
      })
      .catch((e) => !ignore && setError(e.message || t("error")))
      .finally(() => !ignore && setLoading(false));
    return () => {
      ignore = true;
    };
  }, [year, month]);

  const writeRecord = (key, status) =>
    setRecords((r) => {
      const copy = { ...r };
      if (status === undefined) delete copy[key];
      else copy[key] = status;
      return copy;
    });

  // not recorded -> done -> missed -> not recorded
  const toggle = async (habitId, date) => {
    const key = `${habitId}|${date}`;
    const prev = records[key];
    const next = prev === undefined ? "done" : prev === "done" ? "missed" : undefined;
    writeRecord(key, next);
    try {
      await setHabitRecord(habitId, date, next ?? null);
      setActionError(null);
    } catch (e) {
      writeRecord(key, prev);
      setActionError(e.message);
    }
  };

  const add = async (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    try {
      const habit = await createHabit(name);
      setHabits((hs) => [...hs, habit]);
      setNewName("");
      setActionError(null);
    } catch (err) {
      setActionError(err.message);
    }
  };

  const rename = async (id, name) => {
    try {
      await renameHabit(id, name);
      setHabits((hs) => hs.map((h) => (h.id === id ? { ...h, name } : h)));
      setActionError(null);
      return true;
    } catch (err) {
      setActionError(err.message);
      return false;
    }
  };

  const remove = async (habit) => {
    if (!window.confirm(t("confirmDeleteHabit"))) return;
    try {
      await deleteHabit(habit.id);
      setHabits((hs) => hs.filter((h) => h.id !== habit.id));
      setArchived((hs) => hs.filter((h) => h.id !== habit.id));
      setRecords((r) => Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith(`${habit.id}|`))));
      setActionError(null);
    } catch (err) {
      setActionError(err.message);
    }
  };

  // Move a habit one place up (-1) or down (+1); the server keeps the new order.
  const move = async (index, delta) => {
    const target = index + delta;
    if (target < 0 || target >= habits.length) return;
    const before = habits;
    const next = [...habits];
    [next[index], next[target]] = [next[target], next[index]];
    setHabits(next);
    try {
      await reorderHabits(next.map((h) => h.id));
      setActionError(null);
    } catch (err) {
      setHabits(before);
      setActionError(err.message);
    }
  };

  // Archiving hides a habit from the grid but keeps all its records; restoring puts it back at the end.
  const setArchivedState = async (habit, value) => {
    try {
      await archiveHabit(habit.id, value);
      if (value) {
        setHabits((hs) => hs.filter((h) => h.id !== habit.id));
        setArchived((hs) => [...hs, { ...habit, archived: true }]);
      } else {
        setArchived((hs) => hs.filter((h) => h.id !== habit.id));
        setHabits((hs) => [...hs, { ...habit, archived: false }]);
      }
      setActionError(null);
    } catch (err) {
      setActionError(err.message);
    }
  };

  // Statistics use only recorded days: unrecorded days are never counted as failures.
  const stats = habits.map((h) => {
    let done = 0;
    let total = 0;
    for (const d of days) {
      const s = records[`${h.id}|${d.date}`];
      if (s) {
        total += 1;
        if (s === "done") done += 1;
      }
    }
    return { done, total };
  });
  const overall = stats.reduce(
    (a, s) => ({ done: a.done + s.done, total: a.total + s.total }),
    { done: 0, total: 0 }
  );

  return (
    <SectionShell id="habits" title={t("habits")} loading={loading} error={error}>
      <div className="overflow-x-auto">
        <table className="notebook-table">
          <thead>
            <tr>
              <th className="w-14">{t("day")}</th>
              {habits.map((h) => (
                <HabitHeader key={h.id} habit={h} onRename={rename} onDelete={remove} />
              ))}
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <td>{day.label}</td>
                {habits.map((h) => {
                  const s = records[`${h.id}|${day.date}`];
                  return (
                    <td key={h.id} className="p-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          pop(e.currentTarget);
                          toggle(h.id, day.date);
                        }}
                        className={`w-full h-10 sm:h-7 flex items-center justify-center ${CELL_STYLE[s ?? "none"]}`}
                      >
                        {s === "done" && <Check size={14} />}
                        {s === "missed" && <X size={14} />}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-semibold">
              <td>{t("completion")}</td>
              {stats.map((s, i) => (
                <td key={habits[i].id}>
                  {percent(s.done, s.total)}
                  <div className="text-xs font-normal opacity-60">
                    {s.done}/{s.total}
                  </div>
                </td>
              ))}
            </tr>
          </tfoot>
        </table>
      </div>

      <p className="mt-3 text-sm">
        {t("overall")}: <strong>{percent(overall.done, overall.total)}</strong>
        <span className="opacity-60"> ({overall.done}/{overall.total})</span>
      </p>

      <form onSubmit={add} className="mt-3 flex gap-2">
        <input
          className="border border-line bg-white/60 px-2 py-1 text-sm"
          placeholder={t("habitName")}
          value={newName}
          maxLength={50}
          onChange={(e) => setNewName(e.target.value)}
        />
        <button type="submit" className="flex items-center gap-1 border border-line px-2 py-1 text-sm hover:bg-unset/60">
          <Plus size={14} /> {t("addHabit")}
        </button>
      </form>
      {actionError && <p className="mt-2 text-sm text-red-700">{actionError}</p>}

      <button
        type="button"
        onClick={() => setManaging((m) => !m)}
        aria-expanded={managing}
        className="mt-4 flex items-center gap-1 text-sm underline-offset-2 hover:underline"
      >
        <Settings2 size={14} /> {t("manageHabits")}
      </button>

      {managing && (
        <div className="mt-2 border border-line bg-white/50 p-3 max-w-md">
          <ul className="space-y-1">
            {habits.map((h, i) => {
              const icon = "p-2 border border-line hover:bg-unset/60 disabled:opacity-30";
              return (
                <li key={h.id} className="flex items-center gap-1">
                  <span className="flex-1 truncate">{h.name}</span>
                  <button type="button" className={icon} disabled={i === 0} onClick={() => move(i, -1)} aria-label={t("moveUp")}>
                    <ArrowUp size={14} />
                  </button>
                  <button type="button" className={icon} disabled={i === habits.length - 1} onClick={() => move(i, 1)} aria-label={t("moveDown")}>
                    <ArrowDown size={14} />
                  </button>
                  <button type="button" className={icon} onClick={() => setArchivedState(h, true)} aria-label={t("archive")} title={t("archive")}>
                    <Archive size={14} />
                  </button>
                </li>
              );
            })}
            {habits.length === 0 && <li className="text-sm opacity-60">{t("noActiveHabits")}</li>}
          </ul>

          {archived.length > 0 && (
            <>
              <h3 className="mt-4 mb-1 text-sm font-semibold">{t("archivedHabits")}</h3>
              <p className="mb-2 text-xs opacity-70">{t("archivedHint")}</p>
              <ul className="space-y-1">
                {archived.map((h) => (
                  <li key={h.id} className="flex items-center gap-1 opacity-80">
                    <span className="flex-1 truncate">{h.name}</span>
                    <button type="button" className="p-2 border border-line hover:bg-unset/60" onClick={() => setArchivedState(h, false)} aria-label={t("restore")} title={t("restore")}>
                      <ArchiveRestore size={14} />
                    </button>
                    <button type="button" className="p-2 border border-line hover:bg-unset/60" onClick={() => remove(h)} aria-label={t("delete")} title={t("delete")}>
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </SectionShell>
  );
}

