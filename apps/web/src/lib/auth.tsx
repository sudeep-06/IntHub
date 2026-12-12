import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { api, setUnauthorizedHandler, type Role, type User } from '@/lib/api';
import { clearServerCache } from '@/lib/offline-cache';

interface AuthValue {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signInDemo: () => Promise<void>;
  signOut: () => Promise<void>;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['me'],
    queryFn: api.me,
    staleTime: 60_000,
    retry: false,
  });

  // Expired session (401 on a protected request): drop auth state and the
  // optional offline cache immediately; RequireAuth then redirects to sign-in.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      queryClient.clear();
      queryClient.setQueryData(['me'], { user: null });
      void clearServerCache();
    });
    return () => setUnauthorizedHandler(null);
  }, [queryClient]);

  const setUser = useCallback(
    (user: User) => {
      queryClient.setQueryData(['me'], { user });
    },
    [queryClient],
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      const result = await api.login(email, password);
      queryClient.setQueryData(['me'], { user: result.user });
      await queryClient.invalidateQueries();
    },
    [queryClient],
  );

  const signUp = useCallback(
    async (name: string, email: string, password: string) => {
      const result = await api.register(name, email, password);
      queryClient.setQueryData(['me'], { user: result.user });
      await queryClient.invalidateQueries();
    },
    [queryClient],
  );

  const signInDemo = useCallback(async () => {
    const result = await api.demo();
    queryClient.setQueryData(['me'], { user: result.user });
    await queryClient.invalidateQueries();
  }, [queryClient]);

  const signOut = useCallback(async () => {
    await api.logout();
    await clearServerCache();
    queryClient.setQueryData(['me'], { user: null });
    queryClient.clear();
  }, [queryClient]);

  const value = useMemo<AuthValue>(
    () => ({ user: data?.user ?? null, loading: isLoading, signIn, signUp, signInDemo, signOut, setUser }),
    [data, isLoading, signIn, signUp, signInDemo, signOut, setUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}

/** UX-level role gate only — the server always re-checks authorization. */
export function RequireRole({ roles }: { roles: Role[] }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center bg-canvas text-sm text-body" role="status">
        Loading your workspace…
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  if (!roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  return <Outlet />;
}

export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center bg-canvas text-sm text-body" role="status">
        Loading your workspace…
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  return <Outlet />;
}
