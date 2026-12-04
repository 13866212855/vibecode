'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/components/session-provider';

export default function LoginPage() {
  const router = useRouter();
  const { config, user, loading, refresh } = useSession();
  const [mode, setMode] = useState<'platform' | 'local'>('platform');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (config && config.mode === 'local') setMode('local');
  }, [config]);

  useEffect(() => {
    if (!loading && user) router.replace(user.role === 'student' ? '/' : '/admin');
  }, [loading, user, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const endpoint = mode === 'local' ? '/api/auth/local-login' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.detail || '登录失败，请检查账号密码');
        return;
      }
      await refresh();
      router.replace(data.user?.role === 'student' ? '/' : '/admin');
    } catch {
      setError('登录服务连接异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const showPlatformLogin = config?.mode === 'platform' && config.studentDirectLogin !== 'deny';

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">氛围编程社团 · 登录</h1>
        <p className="mt-2 text-sm text-slate-500">使用个性化学习平台账号验证身份后进入本应用。</p>

        {config?.mode === 'platform' && config.ssoEnabled && (
          <div className="mt-6 space-y-3">
            <a
              href={config.ssoEntryUrl}
              className="block w-full rounded-xl bg-emerald-600 px-4 py-3 text-center text-sm font-medium text-white hover:bg-emerald-500"
            >
              从个性化学习平台进入
            </a>
            <p className="text-center text-xs text-slate-500">
              已在平台登录时无需重复输入密码；请先使用平台地址访问。
            </p>
          </div>
        )}

        {config?.mode === 'platform' && (
          <div className="mt-6 flex gap-2 rounded-xl bg-slate-100 p-1">
            {showPlatformLogin && (
              <button
                type="button"
                onClick={() => setMode('platform')}
                className={`flex-1 rounded-lg px-3 py-2 text-xs ${mode === 'platform' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
              >
                平台账号登录
              </button>
            )}
            <button
              type="button"
              onClick={() => setMode('local')}
              className={`flex-1 rounded-lg px-3 py-2 text-xs ${mode === 'local' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              超级管理员登录
            </button>
          </div>
        )}

        {config?.mode === 'platform' && mode === 'platform' && config.studentDirectLogin === 'warn' && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            注意：学生直接登录会顶掉平台网页端的登录会话，建议使用上方「从个性化学习平台进入」。
          </p>
        )}
        {config?.mode === 'platform' && mode === 'platform' && config.studentDirectLogin === 'deny' && (
          <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            学生账号已关闭本应用直接登录，请从个性化学习平台进入。教师账号不受影响。
          </p>
        )}

        {(mode === 'local' || showPlatformLogin) && (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {mode === 'local' ? '超级管理员账号' : '平台账号'}
              </label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                placeholder="请输入账号"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">密码</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-emerald-500"
                placeholder="请输入密码"
              />
            </div>
            {error && <p className="text-xs text-rose-600">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {busy ? '正在验证...' : '登录'}
            </button>
          </form>
        )}

        {config?.mode === 'platform' && !config.registrationEnabled && (
          <p className="mt-6 border-t border-slate-200 pt-4 text-center text-xs text-slate-500">
            账号由个性化学习平台统一管理。{' '}
            <a href={config.platformRegisterUrl} className="text-emerald-700 hover:underline">
              前往平台注册
            </a>
          </p>
        )}
      </div>
    </main>
  );
}
