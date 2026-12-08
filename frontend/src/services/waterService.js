import { request } from "./api.js";

export const fetchWater = (year, month) => request(`/water?year=${year}&month=${month}`);

// liters: number | null (null = not recorded)
export const saveWater = (date, liters) =>
  request(`/water/${date}`, { method: "PUT", body: { liters } });

