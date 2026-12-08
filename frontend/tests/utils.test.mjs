import test from "node:test";
import assert from "node:assert/strict";
import { daysInMonth, getMonthDays, shiftMonth, toIsoDate } from "../src/utils/date.js";
import { computeDuration, formatHM, formatHours } from "../src/utils/sleep.js";

test("months have 28, 29, 30 or 31 days, leap years included", () => {
  assert.equal(daysInMonth(2026, 2), 28);
  assert.equal(daysInMonth(2028, 2), 29);
  assert.equal(daysInMonth(2000, 2), 29);
  assert.equal(daysInMonth(2100, 2), 28); // century year, not a leap year
  assert.equal(daysInMonth(2026, 4), 30);
  assert.equal(daysInMonth(2026, 12), 31);
});

test("every section gets the same ISO dates", () => {
  const days = getMonthDays(2028, 2);
  assert.equal(days.length, 29);
  assert.equal(days[0].date, "2028-02-01");
  assert.equal(days[28].date, "2028-02-29");
  assert.equal(days[8].label, "09");
  assert.equal(toIsoDate(2026, 3, 7), "2026-03-07");
});

test("month navigation wraps across years", () => {
  assert.deepEqual(shiftMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(shiftMonth(2026, 1, -1), { year: 2025, month: 12 });
});

test("sleep duration handles crossing midnight", () => {
  assert.equal(computeDuration("23:00", "07:00"), 480);
  assert.equal(computeDuration("00:30", "07:00"), 390);
  assert.equal(computeDuration("23:50", "00:10"), 20);
  assert.equal(computeDuration(null, "07:00"), null);
  assert.equal(computeDuration("23:00", ""), null);
});

test("sleep duration formatting", () => {
  assert.equal(formatHours(480), "8h");
  assert.equal(formatHours(390), "6.5h");
  assert.equal(formatHours(null), "");
  assert.equal(formatHM(440), "7h 20m");
});


test("todayIso uses the local calendar date", async () => {
  const { todayIso, monthShortName } = await import("../src/utils/date.js");
  assert.equal(todayIso(new Date(2026, 11, 8, 23, 59)), "2026-12-08");
  assert.equal(monthShortName(12, "en"), "Dec");
});
