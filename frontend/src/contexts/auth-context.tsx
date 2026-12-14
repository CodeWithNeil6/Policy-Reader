"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  getCurrentSession,
  loginUser,
  logoutUser,
  registerUser,
  updateUserProfile,
} from "@/lib/api";
import { isBackendConfigured } from "@/lib/api/config";
import { DEMO_USER } from "@/lib/demo-data";
import { getSupabaseClient } from "@/lib/supabase";
import type { AuthSession, UserProfile } from "@/types/policy-reader";

interface AuthContextValue {
  session: AuthSession | null;
  user: UserProfile | null;
  isLoading: boolean;
  isDemoMode: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (
    fullName: string,
    email: string,
    password: string
  ) => Promise<{ requiresEmailConfirmation: boolean }>;
  logout: () => Promise<void>;
  enterDemoSession: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<UserProfile>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const isDemoMode = !isBackendConfigured();

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const existing = await getCurrentSession();
        if (active && existing) {
          setSession(existing);
          applyTheme(existing.user.themePreference);
        } else if (active && isDemoMode) {
          // Check if user explicitly logged out in demo mode
          const explicitlyLoggedOut =
            typeof window !== "undefined" &&
            window.sessionStorage.getItem("pr_demo_logged_out") === "1";
          if (!explicitlyLoggedOut) {
            const demoSession = await loginUser({
              email: DEMO_USER.email,
              password: "demo-session",
            });
            if (active) {
              setSession(demoSession);
              applyTheme(demoSession.user.themePreference);
            }
          }
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    init();

    const supabase = !isDemoMode ? getSupabaseClient() : null;
    const subscription = supabase
      ? supabase.auth.onAuthStateChange((event, nextSession) => {
          if (!active) return;
          if (event === "SIGNED_OUT" || !nextSession) {
            setSession(null);
          } else if (event === "TOKEN_REFRESHED" || event === "SIGNED_IN") {
            setSession((prev) =>
              prev
                ? {
                    ...prev,
                    accessToken: nextSession.access_token,
                    expiresAt: new Date((nextSession.expires_at ?? 0) * 1000).toISOString(),
                  }
                : prev
            );
          }
        }).data.subscription
      : null;

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [isDemoMode]);

  const applyTheme = (theme: "light" | "dark") => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("dark", theme === "dark");
  };

  const login = useCallback(async (email: string, password: string) => {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("pr_demo_logged_out");
    }
    const next = await loginUser({ email, password });
    setSession(next);
    applyTheme(next.user.themePreference);
  }, []);

  const register = useCallback(async (fullName: string, email: string, password: string) => {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("pr_demo_logged_out");
    }
    const result = await registerUser({ fullName, email, password });
    if (result.session) {
      setSession(result.session);
      applyTheme(result.session.user.themePreference);
    }
    return { requiresEmailConfirmation: result.requiresEmailConfirmation };
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("pr_demo_logged_out", "1");
    }
    setSession(null);
  }, []);

  const enterDemoSession = useCallback(async () => {
    if (typeof window !== "undefined") {
      window.sessionStorage.removeItem("pr_demo_logged_out");
    }
    const demoSession = await loginUser({ email: DEMO_USER.email, password: "demo-session" });
    setSession(demoSession);
    applyTheme(demoSession.user.themePreference);
  }, []);

  const updateProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      const updated = await updateUserProfile(updates, session?.accessToken);
      setSession((prev) => (prev ? { ...prev, user: updated } : null));
      if (updates.themePreference) {
        applyTheme(updates.themePreference);
      }
      return updated;
    },
    [session?.accessToken]
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isLoading,
        isDemoMode,
        login,
        register,
        logout,
        enterDemoSession,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }
  return ctx;
}
