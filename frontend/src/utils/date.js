// Single date convention across the app: ISO "YYYY-MM-DD".
const pad = (n) => String(n).padStart(2, "0");

export const toIsoDate = (year, month, day) => `${year}-${pad(month)}-${pad(day)}`;

// month is 1-12. Day 0 of the next month = last day of this month (handles leap years).
export const daysInMonth = (year, month) => new Date(year, month, 0).getDate();

export const getMonthDays = (year, month) =>
  Array.from({ length: daysInMonth(year, month) }, (_, i) => ({
    day: i + 1,
    label: pad(i + 1),
    date: toIsoDate(year, month, i + 1),
  }));

export const shiftMonth = (year, month, delta) => {
  const d = new Date(year, month - 1 + delta, 1);
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
};

export const monthName = (year, month, lang) =>
  new Intl.DateTimeFormat(lang === "ar" ? "ar" : "en", { month: "long" }).format(
    new Date(year, month - 1, 1)
  );


export const monthShortName = (month, lang) =>
  new Intl.DateTimeFormat(lang === "ar" ? "ar" : "en", { month: "short" }).format(
    new Date(2000, month - 1, 1)
  );

// The user's local calendar date as ISO (not UTC, which can be a day off near midnight).
export const todayIso = (now = new Date()) => toIsoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
