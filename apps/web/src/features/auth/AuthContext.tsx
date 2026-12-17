'use client';

import type { AuthSessionResponse, AuthUserDTO, LoginInput, RegisterInput } from '@edusphere/shared';
import { useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  apiFetch,
  refreshAccessTokenSingleFlight,
  setAccessToken,
  setSessionExpiredHandler,
} from '@/lib/api-client';

interface AuthContextValue {
  user: AuthUserDTO | null;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<AuthUserDTO>;
  register: (input: RegisterInput) => Promise<AuthUserDTO>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<AuthUserDTO | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<AuthUserDTO | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    setSessionExpiredHandler(() => {
      setUser(null);
      setAccessToken(null);
      router.push('/login?reason=session_expired');
    });
    return () => setSessionExpiredHandler(null);
  }, [router]);

  const refreshSession = useCallback(async (): Promise<AuthUserDTO | null> => {
    const session = await refreshAccessTokenSingleFlight();
    if (!session) {
      setUser(null);
      return null;
    }
    setUser(session.user);
    return session.user;
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const session = await refreshAccessTokenSingleFlight();
      if (active) {
        setUser(session?.user ?? null);
        setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (input: LoginInput): Promise<AuthUserDTO> => {
    const session = await apiFetch<AuthSessionResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuthRefresh: true,
    });
    setAccessToken(session.accessToken);
    setUser(session.user);
    return session.user;
  }, []);

  const register = useCallback(async (input: RegisterInput): Promise<AuthUserDTO> => {
    const session = await apiFetch<AuthSessionResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input),
      skipAuthRefresh: true,
    });
    setAccessToken(session.accessToken);
    setUser(session.user);
    return session.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiFetch<{ ok: boolean }>('/auth/logout', {
        method: 'POST',
        skipAuthRefresh: true,
      });
    } finally {
      setAccessToken(null);
      setUser(null);
      router.push('/login');
    }
  }, [router]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, isLoading, login, register, logout, refreshSession }),
    [user, isLoading, login, register, logout, refreshSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
