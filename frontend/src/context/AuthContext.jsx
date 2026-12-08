import { useCallback, useMemo, useState } from "react";
import { AuthContext } from "./auth";

const STORAGE_KEY = "pulsework-session";

function getSavedSession() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    if (saved?.token && saved?.user) return saved;

    const token = localStorage.getItem("token");
    const user = JSON.parse(localStorage.getItem("user") || "null");
    if (token && user) {
      const session = { token, user };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      return session;
    }

    return null;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(getSavedSession);

  const signIn = useCallback((nextSession) => {
    const savedSession = {
      token: nextSession.token,
      user: nextSession.user
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(savedSession));
    localStorage.setItem("token", savedSession.token);
    localStorage.setItem("user", JSON.stringify(savedSession.user));
    setSession(savedSession);
  }, []);

  const signOut = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({ session, signIn, signOut }),
    [session, signIn, signOut]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

