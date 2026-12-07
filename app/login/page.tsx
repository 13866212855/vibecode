'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Loader2, LogIn } from 'lucide-react';
import { useSession } from '@/components/session-provider';

export default function LoginPage() {
  const router = useRouter();
  const { config, user, loading, refresh } = useSession();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && user) {
      router.replace(user.role === 'superadmin' ? '/admin' : '/');
    }
  }, [loading, user, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError('请输入账号和密码');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: trimmedUser,
          password,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setError(data.detail || '登录失败，请检查账号密码');
        return;
      }
      await refresh();
      router.replace(data.user?.role === 'superadmin' ? '/admin' : '/');
    } catch {
      setError('登录服务连接异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const isPlatform = config?.mode === 'platform';
  const showDirectForm = !isPlatform || config?.studentDirectLogin !== 'deny';

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 className="text-xl font-semibold text-slate-900">氛围编程社团 · 登录</h1>
        <p className="mt-2 text-sm text-slate-500">
          {isPlatform
            ? '使用个性化学习平台账号验证身份后进入创作工作台。'
            : '请输入学生或教师账号密码登录进入工作台。'}
        </p>

        {isPlatform && config.ssoEnabled && (
          <div className="mt-6 space-y-3">
            <a
              href={config.ssoEntryUrl}
              className="block w-full rounded-xl bg-emerald-600 px-4 py-3 text-center text-sm font-medium text-white hover:bg-emerald-500 transition"
            >
              从个性化学习平台进入
            </a>
            <p className="text-center text-xs text-slate-500">
              已在平台登录时无需重复输入密码；请先使用平台地址访问。
            </p>
          </div>
        )}

        {isPlatform && config.studentDirectLogin === 'warn' && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            注意：学生直接登录会顶掉平台网页端的登录会话，建议使用上方「从个性化学习平台进入」。
          </p>
        )}

        {isPlatform && config.studentDirectLogin === 'deny' && (
          <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            学生账号已关闭本应用直接登录，请点击上方按钮从个性化学习平台进入。
          </p>
        )}

        {showDirectForm && (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                {isPlatform ? '平台账号' : '账号'}
              </label>
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500"
                placeholder={isPlatform ? '请输入平台账号' : '请输入学生或教师账号'}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">密码</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="current-password"
                  className="w-full rounded-xl border border-slate-300 px-3 pr-10 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500"
                  placeholder="请输入密码"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  aria-label={showPassword ? '隐藏密码' : '显示密码'}
                  className="absolute inset-y-0 right-0 flex items-center pr-3 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || loading}
              className="w-full inline-flex items-center justify-center space-x-2 rounded-xl bg-slate-900 px-4 py-3 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50 transition cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
              <span>{busy ? '正在验证...' : '登录'}</span>
            </button>
          </form>
        )}

        {isPlatform && !config.registrationEnabled && (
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
