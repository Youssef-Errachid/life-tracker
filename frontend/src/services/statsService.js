import { request } from "./api.js";

// today: the user's LOCAL date (YYYY-MM-DD), so streaks follow their own midnight.
export const fetchYearStats = (year, today) => request(`/stats/year?year=${year}&today=${today}`);
