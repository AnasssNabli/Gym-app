import { createContext, useContext, useState, useEffect, type ReactNode } from "react";
import { apiRequest } from "./queryClient";

interface UserData {
  id: string;
  username: string;
  role: string;
  permissions: string[];
  displayName?: string;
  clubId?: string | null;
}

interface AuthContextType {
  user: UserData | null;
  activeClubId: string | null;
  setActiveClubId: (id: string | null) => void;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  isLoading: boolean;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserData | null>(null);
  const [activeClubId, setActiveClubId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem("gym_token");
    const savedUser = localStorage.getItem("gym_user");
    const savedClub = localStorage.getItem("gym_active_club");
    if (token && savedUser) {
      const parsed = JSON.parse(savedUser);
      setUser(parsed);
      if (parsed.clubId) {
        setActiveClubId(parsed.clubId);
        localStorage.setItem("gym_active_club", parsed.clubId);
      } else if (savedClub) {
        setActiveClubId(savedClub);
      }
    }
    setIsLoading(false);
  }, []);

  const login = async (username: string, password: string) => {
    const res = await apiRequest("POST", "/api/auth/login", { username, password });
    const data = await res.json();
    localStorage.setItem("gym_token", data.token);
    localStorage.setItem("gym_user", JSON.stringify(data.user));
    setUser(data.user);
    if (data.user.clubId) {
      setActiveClubId(data.user.clubId);
      localStorage.setItem("gym_active_club", data.user.clubId);
    } else if (data.user.role === "admin") {
      try {
        const clubsRes = await fetch("/api/clubs", {
          headers: { Authorization: `Bearer ${data.token}` },
        });
        if (clubsRes.ok) {
          const clubs = await clubsRes.json();
          if (clubs.length > 0) {
            setActiveClubId(clubs[0].id);
            localStorage.setItem("gym_active_club", clubs[0].id);
          }
        }
      } catch {}
    }
  };

  const logout = () => {
    localStorage.removeItem("gym_token");
    localStorage.removeItem("gym_user");
    localStorage.removeItem("gym_active_club");
    setUser(null);
    setActiveClubId(null);
  };

  const handleSetActiveClubId = (id: string | null) => {
    setActiveClubId(id);
    if (id) localStorage.setItem("gym_active_club", id);
    else localStorage.removeItem("gym_active_club");
  };

  const hasPermission = (permission: string) => {
    if (!user) return false;
    if (user.role === "admin") return true;
    return (user.permissions || []).includes(permission);
  };

  return (
    <AuthContext.Provider value={{ user, activeClubId, setActiveClubId: handleSetActiveClubId, login, logout, isLoading, hasPermission }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

export function getAuthHeaders(): Record<string, string> {
  const token = localStorage.getItem("gym_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function authFetch(url: string, options: RequestInit = {}) {
  const headers = { ...getAuthHeaders(), ...options.headers } as Record<string, string>;
  if (options.body && typeof options.body === "string") {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(url, { ...options, headers, credentials: "include" });
  if (res.status === 401) {
    localStorage.removeItem("gym_token");
    localStorage.removeItem("gym_user");
    localStorage.removeItem("gym_active_club");
    window.location.href = "/";
    throw new Error("Session expired");
  }
  if (!res.ok) {
    const text = (await res.text()) || res.statusText;
    throw new Error(`${res.status}: ${text}`);
  }
  return res;
}
