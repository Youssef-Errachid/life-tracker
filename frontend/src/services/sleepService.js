import { request } from "./api.js";

export const fetchSleep = (year, month) => request(`/sleep?year=${year}&month=${month}`);

// record: { bedtime: "HH:MM" | null, wake_time: "HH:MM" | null, sufficient: true | false | null }
export const saveSleep = (date, record) =>
  request(`/sleep/${date}`, { method: "PUT", body: record });

