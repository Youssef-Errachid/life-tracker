import { request } from "./api.js";

export const fetchReview = (year, month) => request(`/monthly-reviews/${year}/${month}`);

export const saveReview = (year, month, review) =>
  request(`/monthly-reviews/${year}/${month}`, { method: "PUT", body: review });

