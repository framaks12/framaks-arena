"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";

export interface ClientUser {
  id: string;
  member_code: string;
  qr_token: string;
  full_name: string;
  nickname: string | null;
  email: string;
  phone: string;
  role: "member" | "pool_attendant" | "super_admin" | "tournament_manager" | "accountant" | "branch_manager";
  status: string;
  branch_id: string | null;
  bio: string | null;
  created_at: string;
  membership: {
    id: string | null;
    package_id: "gold" | "silver" | "bronze" | "free";
    package_name: string;
    booking_priority: number;
    status: string;
    credits_allocated: number;
    credits_remaining: number;
    starts_at: string | null;
    expires_at: string | null;
  };
  loyalty: {
    balance: number;
    total_earned: number;
    total_redeemed: number;
    free_games_available: number;
  };
}

interface AuthContextValue {
  user: ClientUser | null;
  qrDataUrl: string | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  qrDataUrl: null,
  loading: true,
  refresh: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ClientUser | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUser(data.user || null);
        setQrDataUrl(data.qrDataUrl || null);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setQrDataUrl(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, qrDataUrl, loading, refresh, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
