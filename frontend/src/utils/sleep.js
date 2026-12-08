const toMinutes = (time) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

// Same rule as the backend: the modulo handles sleep that crosses midnight.
export const computeDuration = (bedtime, wakeTime) =>
  bedtime && wakeTime ? (toMinutes(wakeTime) - toMinutes(bedtime) + 1440) % 1440 : null;

// 390 -> "6.5h"
export const formatHours = (minutes) =>
  minutes == null ? "" : `${Number((minutes / 60).toFixed(2))}h`;

// 440 -> "7h 20m"
export const formatHM = (minutes) => `${Math.floor(minutes / 60)}h ${minutes % 60}m`;

