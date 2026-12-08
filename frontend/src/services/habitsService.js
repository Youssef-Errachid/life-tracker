import { request } from "./api.js";

export const fetchHabits = (includeArchived = false) =>
  request(includeArchived ? "/habits?include_archived=true" : "/habits");
export const createHabit = (name) => request("/habits", { method: "POST", body: { name } });
export const renameHabit = (id, name) => request(`/habits/${id}`, { method: "PATCH", body: { name } });
export const archiveHabit = (id, archived) =>
  request(`/habits/${id}/archive`, { method: "PATCH", body: { archived } });
// ids: every active habit, in the order they should appear
export const reorderHabits = (ids) => request("/habits/order", { method: "PUT", body: { ids } });
export const deleteHabit = (id) => request(`/habits/${id}`, { method: "DELETE" });

export const fetchHabitRecords = (year, month) =>
  request(`/habit-records?year=${year}&month=${month}`);

// status: "done" | "missed" | null (null = not recorded)
export const setHabitRecord = (habit_id, date, status) =>
  request("/habit-records", { method: "PUT", body: { habit_id, date, status } });

