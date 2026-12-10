import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { api, type User } from '@/lib/api';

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
