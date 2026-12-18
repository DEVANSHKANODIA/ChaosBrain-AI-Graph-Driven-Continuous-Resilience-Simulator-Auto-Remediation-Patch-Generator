import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api/client";

export type AuthUser = {
  id: number;
  full_name: string;
  email: string;
  avatar_url?: string | null;
  email_verified: boolean;
  is_active: boolean;
  created_at: string;
  last_login_at?: string | null;
  providers: string[];
  oauth_providers: string[];
  preferences: Record<string, unknown>;
};

type AuthStatus = "loading" | "guest" | "authenticated" | "error";
type AuthContextValue = {
  user: AuthUser | null;
  status: AuthStatus;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");

  const refresh = useCallback(async () => {
    setStatus((current) => current === "authenticated" ? "authenticated" : "loading");
    try {
      const response = await api.get<AuthUser>("/api/auth/me");
      setUser(response.data);
      setStatus("authenticated");
    } catch (error: unknown) {
      setUser(null);
      const responseStatus = typeof error === "object" && error !== null && "response" in error
        ? (error as { response?: { status?: number } }).response?.status
        : undefined;
      setStatus(responseStatus === 401 ? "guest" : "error");
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const logout = useCallback(async () => {
    try { await api.post("/api/auth/logout"); } finally {
      setUser(null);
      setStatus("guest");
    }
  }, []);

  const value = useMemo(() => ({ user, status, refresh, logout }), [user, status, refresh, logout]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
