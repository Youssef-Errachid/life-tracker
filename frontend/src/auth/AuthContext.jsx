import { createContext, useCallback, useContext, useEffect, useState } from "react";
import * as authService from "../services/authService.js";

const AuthContext = createContext(null);

// user: undefined = still checking the session, null = logged out, object = logged in
export function AuthProvider({ children }) {
  const [user, setUser] = useState(undefined);

  useEffect(() => {
    let ignore = false;
    authService
      .fetchMe()
      .then((u) => !ignore && setUser(u))
      .catch(() => !ignore && setUser(null));
    // api.js fires this when any request comes back 401 (session expired or revoked).
    const onExpired = () => setUser(null);
    window.addEventListener("auth:expired", onExpired);
    return () => {
      ignore = true;
      window.removeEventListener("auth:expired", onExpired);
    };
  }, []);

  const login = useCallback(async (email, password) => setUser(await authService.login(email, password)), []);
  const register = useCallback(async (email, password) => setUser(await authService.register(email, password)), []);
  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      setUser(null);
    }
  }, []);

  return <AuthContext.Provider value={{ user, login, register, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
