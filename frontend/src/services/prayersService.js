import { request } from "./api.js";

export const fetchPrayers = (year, month) => request(`/prayers?year=${year}&month=${month}`);

// day: { fajr, dhuhr, asr, maghrib, isha: "on_time" | "late" | null, sunnah: number | null }
export const savePrayerDay = (date, day) =>
  request(`/prayers/${date}`, { method: "PUT", body: day });

