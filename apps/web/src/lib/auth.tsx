import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { type Role, type User } from '@/lib/api';
import { clearServerCache } from '@/lib/offline-cache';
import { supabase } from '@/lib/supabase';

interface AuthValue {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<boolean>;
  signInDemo: () => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: User) => void;
  sendPasswordReset: (email: string) => Promise<void>;
}

const AuthContext = createContext<AuthValue | null>(null);

function toAppUser(authUser: { id: string; email?: string; created_at?: string; email_confirmed_at?: string | null; user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> }): User {
  const metadata = authUser.user_metadata ?? {};
  const appMetadata = authUser.app_metadata ?? {};
  const roleValue = appMetadata.role;
  const role: Role = roleValue === 'admin' || roleValue === 'recruiter' ? roleValue : 'candidate';
  const name = typeof metadata.full_name === 'string'
    ? metadata.full_name
    : typeof metadata.name === 'string'
      ? metadata.name
      : authUser.email?.split('@')[0] ?? 'Candidate';

  return {
    id: authUser.id,
    email: authUser.email ?? '',
    name,
    role,
    headline: '',
    location: '',
    github: '',
    linkedin: '',
    website: '',
    emailVerified: Boolean(authUser.email_confirmed_at),
    matchThreshold: 70,
    roleTypes: [],
    workModes: [],
    alertsEnabled: true,
    createdAt: authUser.created_at ?? new Date().toISOString(),
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUserState] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    void supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;
      const nextUser = error || !data.user ? null : toAppUser(data.user);
      setUserState(nextUser);
      queryClient.setQueryData(['me'], { user: nextUser });
    }).catch(() => {
      if (active) {
        setUserState(null);
        queryClient.setQueryData(['me'], { user: null });
      }
    }).finally(() => {
      if (active) setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ? toAppUser(session.user) : null;
      setUserState(nextUser);
      queryClient.setQueryData(['me'], { user: nextUser });
      if (!nextUser) void clearServerCache();
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  const setUser = useCallback((nextUser: User) => {
    setUserState(nextUser);
    queryClient.setQueryData(['me'], { user: nextUser });
  }, [queryClient]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) throw error;
    if (!data.user) throw new Error('Supabase did not return a user session.');
    setUser(toAppUser(data.user));
    await queryClient.invalidateQueries();
  }, [queryClient, setUser]);

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: { full_name: name.trim() },
        emailRedirectTo: window.location.origin + '/verify-email',
      },
    });
    if (error) throw error;
    if (!data.session) return false;
    if (data.user) setUser(toAppUser(data.user));
    await queryClient.invalidateQueries();
    return true;
  }, [queryClient, setUser]);

  const signInDemo = useCallback(async () => {
    throw new Error('Demo login is not configured for Supabase Auth. Use your own account.');
  }, []);

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    await clearServerCache();
    setUserState(null);
    queryClient.setQueryData(['me'], { user: null });
    queryClient.clear();
  }, [queryClient]);

  const sendPasswordReset = useCallback(async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: window.location.origin + '/reset-password',
    });
    if (error) throw error;
  }, []);

  const value = useMemo<AuthValue>(() => ({
    user, loading, signIn, signUp, signInDemo, signOut, setUser, sendPasswordReset,
  }), [user, loading, signIn, signUp, signInDemo, signOut, setUser, sendPasswordReset]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

export function RequireRole({ roles }: { roles: Role[] }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="grid min-h-dvh place-items-center bg-canvas text-sm text-body" role="status">Loading your workspace…</div>;
  if (!user) return <Navigate to="/" replace state={{ from: location.pathname + location.search }} />;
  if (!roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}

export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="grid min-h-dvh place-items-center bg-canvas text-sm text-body" role="status">Loading your workspace…</div>;
  if (!user) return <Navigate to="/" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}
