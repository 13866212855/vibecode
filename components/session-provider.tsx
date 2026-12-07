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
  superadminNeedsSetup?: boolean;
  superadminUsername?: string;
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
      const [cfgRes, sessRes] = await Promise.all([
        fetch('/api/auth/config', { cache: 'no-store' }),
        fetch('/api/auth/session', { cache: 'no-store' }),
      ]);
      if (cfgRes.ok) {
        const cfgData = await cfgRes.json().catch(() => null);
        if (cfgData) setConfig(cfgData as AuthConfig);
      }
      if (sessRes.ok) {
        const sessData = await sessRes.json();
        setUser((sessData.user as SessionUser) || null);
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
    Promise.all([
      fetch('/api/auth/config', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/auth/session', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
    ])
      .then(([cfgData, sessData]) => {
        if (ignore) return;
        if (cfgData) setConfig(cfgData as AuthConfig);
        setUser((sessData?.user as SessionUser) || null);
      })
      .catch(() => {
        if (!ignore) setUser(null);
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    const handleChunkError = (message: string | undefined, name: string | undefined) => {
      const isChunkError =
        name === 'ChunkLoadError' ||
        (typeof message === 'string' &&
          (message.includes('ChunkLoadError') || message.includes('Loading chunk')));
      if (!isChunkError) return;
      try {
        const key = `vibe_chunk_reload_${window.location.pathname}`;
        const last = Number(sessionStorage.getItem(key) || '0');
        if (Date.now() - last > 15000) {
          sessionStorage.setItem(key, String(Date.now()));
          window.location.reload();
        }
      } catch {
        window.location.reload();
      }
    };

    const onError = (event: ErrorEvent) => {
      handleChunkError(event.message, event.error?.name);
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      const reason = event.reason as { message?: string; name?: string } | undefined;
      handleChunkError(reason?.message, reason?.name);
    };

    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onRejection);
    return () => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onRejection);
    };
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
    }).catch(() => undefined);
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
