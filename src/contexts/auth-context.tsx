"use client";

import {
  createContext, useContext, useEffect, useState, useRef, ReactNode,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { User } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

type UserProfile = Database["public"]["Tables"]["users"]["Row"];

interface AuthState {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  initialized: boolean;
}

interface AuthContextType extends AuthState {
  isAuthenticated: boolean;
  isAdmin: boolean;
  signIn: (email: string, password: string) => Promise<any>;
  signInWithGoogle: () => Promise<void>;
  signUp: (email: string, password: string, userData: {
    full_name: string; phone: string; role: "admin" | "staff";
  }) => Promise<any>;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(() => {
    if (typeof window === 'undefined') {
      return { user: null, profile: null, loading: true, initialized: false };
    }
    try {
      const cachedProfile = sessionStorage.getItem('auth_profile');
      const cachedUser = sessionStorage.getItem('auth_user');
      if (cachedProfile && cachedUser) {
        return { user: JSON.parse(cachedUser), profile: JSON.parse(cachedProfile), loading: true, initialized: false };
      }
    } catch (e) {}
    return { user: null, profile: null, loading: true, initialized: false };
  });

  const supabase = createClient();
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const mountedRef = useRef(false);
  const refreshingRef = useRef(false);
  const initializingRef = useRef(false);
  const hasInitializedRef = useRef(false);

  useEffect(() => { pathnameRef.current = pathname; }, [pathname]);

  const refreshSession = async () => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    try {
      if (state.user && state.profile) return;
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        const { data: profile } = await supabase.from("users").select("*").eq("id", session.user.id).single();
        setState(prev => ({ ...prev, user: session.user, profile: profile || null, loading: false }));
      } else {
        setState(prev => ({ ...prev, user: null, profile: null, loading: false }));
      }
    } catch (error) {
      setState(prev => ({ ...prev, loading: false }));
    } finally { refreshingRef.current = false; }
  };

  useEffect(() => {
    mountedRef.current = true;

    const initializeAuth = async () => {
      if (initializingRef.current || hasInitializedRef.current) return;
      initializingRef.current = true;
      try {
        let session = null;
        try {
          const result = await supabase.auth.getSession();
          session = result.data.session;
        } catch (err) { console.warn("[Auth] Session fetch failed:", err); }

        if (session?.user) {
          const { data: profile } = await supabase.from("users").select("*").eq("id", session.user.id).single();
          if (mountedRef.current) {
            if (profile) {
              try {
                sessionStorage.setItem('auth_profile', JSON.stringify(profile));
                sessionStorage.setItem('auth_user', JSON.stringify(session.user));
              } catch (e) {}
            }
            setState({ user: session.user, profile: profile || null, loading: false, initialized: true });
          }
        } else {
          if (mountedRef.current) {
            try { sessionStorage.removeItem('auth_profile'); sessionStorage.removeItem('auth_user'); } catch (e) {}
            setState({ user: null, profile: null, loading: false, initialized: true });
          }
        }
      } catch (error) {
        if (mountedRef.current) setState({ user: null, profile: null, loading: false, initialized: true });
      } finally {
        initializingRef.current = false;
        hasInitializedRef.current = true;
      }
    };

    initializeAuth();

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mountedRef.current) return;
      if (event === 'SIGNED_OUT') {
        try { sessionStorage.removeItem('auth_profile'); sessionStorage.removeItem('auth_user'); } catch (e) {}
        setState({ user: null, profile: null, loading: false, initialized: true });
        if (pathnameRef.current !== "/login") window.location.href = "/login";
        return;
      }
      if (session?.user) {
        setState(prev => ({ ...prev, user: session.user, loading: false, initialized: true }));
        const { data: profile } = await supabase.from("users").select("*").eq("id", session.user.id).single();
        if (mountedRef.current && profile) {
          try {
            sessionStorage.setItem('auth_profile', JSON.stringify(profile));
            sessionStorage.setItem('auth_user', JSON.stringify(session.user));
          } catch (e) {}
          setState(prev => ({ ...prev, profile }));
        }
      }
    });

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        try { supabase.auth.startAutoRefresh(); } catch(e) {}
      } else {
        try { supabase.auth.stopAutoRefresh(); } catch(e) {}
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      mountedRef.current = false;
      hasInitializedRef.current = false;
      subscription.unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  };

  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    });
    if (error) throw error;
  };

  const signUp = async (email: string, password: string, userData: { full_name: string; phone: string; role: "admin" | "staff" }) => {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { data: userData } });
    if (error) throw error;
    return data;
  };

  const signOut = async () => {
    try {
      try { sessionStorage.removeItem('auth_profile'); sessionStorage.removeItem('auth_user'); } catch (e) {}
      setState({ user: null, profile: null, loading: false, initialized: true });
      await supabase.auth.signOut();
    } catch (error) {
      setState({ user: null, profile: null, loading: false, initialized: true });
      window.location.href = "/login";
    }
  };

  return (
    <AuthContext.Provider value={{
      ...state,
      isAuthenticated: !!state.user,
      isAdmin: state.profile?.role === "admin",
      signIn, signInWithGoogle, signUp, signOut, refreshSession,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}
