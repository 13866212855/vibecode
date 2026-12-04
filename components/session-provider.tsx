'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

export interface SessionUser {
  id: string;
  username: string;
  name?: string;
  role: 'student' | 'teacher' | 'superadmin';
  pid?: number | null;
  classIds: string[];
}

export interface AuthConfig {
  mode: 'local' | 'platform';
  platformName: string;
  platformWebUrl: string;
  platformRegisterUrl: string;
  ssoEnabled: boolean;
  ssoEntryUrl: string;
  studentDirectLogin: 'warn' | 'deny' | 'allow';
  registrationEnabled: boolean;
  memberManagement: boolean;
}

interface SessionContextValue {
  config: AuthConfig | null;
  user: SessionUser | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/session', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setUser((data.user as SessionUser) || null);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    fetch('/api/auth/config', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!ignore && data) setConfig(data as AuthConfig);
      })
      .catch(() => undefined);
    refresh();
    return () => {
      ignore = true;
    };
  }, [refresh]);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ config, user, loading, refresh, logout }),
    [config, user, loading, refresh, logout]
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession 必须在 SessionProvider 内使用');
  return ctx;
}
