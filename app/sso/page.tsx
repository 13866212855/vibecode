'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from '@/components/session-provider';

export default function SsoPage() {
  const router = useRouter();
  const { refresh } = useSession();
  const started = useRef(false);
  const [message, setMessage] = useState('正在验证平台登录状态...');

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = params.get('t') || '';
    window.history.replaceState(null, '', window.location.pathname + window.location.search);

    if (!token) {
      Promise.resolve().then(() => {
        setMessage('未收到平台登录凭证，请先登录个性化学习平台。');
      });
      return;
    }

    fetch('/api/auth/sso', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) throw new Error(data.detail || '平台登录已失效');
        await refresh();
        router.replace('/');
      })
      .catch((error: Error) => {
        setMessage(`${error.message}，请回到个性化学习平台重新登录。`);
      });
  }, [refresh, router]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center">
        <p className="text-sm text-slate-700">{message}</p>
        {!message.includes('正在验证') && (
          <a href="/login" className="mt-6 inline-block text-sm text-emerald-700 hover:underline">
            返回登录页
          </a>
        )}
      </div>
    </main>
  );
}
