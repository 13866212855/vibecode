'use client';

import React, { useEffect } from 'react';
import { RefreshCw } from 'lucide-react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isChunkError =
    error?.name === 'ChunkLoadError' ||
    (typeof error?.message === 'string' &&
      (error.message.includes('ChunkLoadError') || error.message.includes('Loading chunk')));

  useEffect(() => {
    if (!isChunkError) return;
    try {
      const key = `vibe_chunk_reload_${window.location.pathname}`;
      const raw = sessionStorage.getItem(key);
      let state = { count: 0, ts: 0 };
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            state = { count: Number(parsed.count) || 0, ts: Number(parsed.ts) || 0 };
          }
        } catch {
          state = { count: 0, ts: Number(raw) || 0 };
        }
      }
      const now = Date.now();
      if (now - state.ts > 30000) {
        state = { count: 0, ts: now };
      }
      if (state.count < 2 && now - state.ts > 2500) {
        sessionStorage.setItem(key, JSON.stringify({ count: state.count + 1, ts: now }));
        window.location.reload();
      }
    } catch {
      // ignore storage errors
    }
  }, [isChunkError]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          {isChunkError ? '页面资源正在更新加载' : '页面加载遇到异常'}
        </h2>
        <p className="text-xs text-slate-500 leading-relaxed">
          {isChunkError
            ? '服务刚完成启动或更新，请点击下方按钮重新加载页面资源。'
            : '请刷新页面或重试恢复界面。'}
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center space-x-1.5 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>刷新页面</span>
          </button>
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-xl border border-slate-300 px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition cursor-pointer"
          >
            重试
          </button>
        </div>
      </div>
    </main>
  );
}
