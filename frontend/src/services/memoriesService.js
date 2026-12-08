import { request } from "./api.js";

export const fetchMemories = (year, month) =>
  request(`/memories?year=${year}&month=${month}`);

export const saveMemory = (date, text) =>
  request(`/memories/${date}`, { method: "PUT", body: { text } });

