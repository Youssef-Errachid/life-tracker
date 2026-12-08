import { request } from "./api.js";

export const fetchMe = () => request("/auth/me");
export const login = (email, password) =>
  request("/auth/login", { method: "POST", body: { email, password } });
export const register = (email, password) =>
  request("/auth/register", { method: "POST", body: { email, password } });
export const logout = () => request("/auth/logout", { method: "POST" });
