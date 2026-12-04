'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useSession } from '@/components/session-provider';

interface Status {
  mode: string;
  platformBaseUrl: string;
  platformWebUrl: string;
  ssoEnabled: boolean;
  studentDirectLogin: string;
  breaker: { open: boolean; failures: number; openedAt: number };
  members: { bound: number; local: number; total: number };
  classes: number;
}

interface PlatformClass {
  id: number;
  name: string;
  grade: string;
  gradeLevel: string;
  local?: boolean;
}

interface Member {
  id: string;
  name: string;
  role: string;
  platform_username: string | null;
  platform_role: string | null;
  class_id: string | null;
  disabled: number;
}

export default function PlatformAdminPanel() {
  const { config } = useSession();
  const [status, setStatus] = useState<Status | null>(null);
  const [classes, setClasses] = useState<PlatformClass[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [claimMember, setClaimMember] = useState('');
  const [claimAuthor, setClaimAuthor] = useState('');
  const [claimSecret, setClaimSecret] = useState('');
  const [newUser, setNewUser] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<'student' | 'teacher'>('student');
  const [newPassword, setNewPassword] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, c, m] = await Promise.all([
        fetch('/api/admin/platform/status', { cache: 'no-store' }),
        fetch('/api/admin/platform/classes', { cache: 'no-store' }),
        fetch('/api/admin/platform/members', { cache: 'no-store' }),
      ]);
      if (s.ok) setStatus((await s.json()).status);
      if (c.ok) setClasses((await c.json()).platformClasses || []);
      if (m.ok) setMembers((await m.json()).members || []);
    } catch {
      setMessage('读取平台对接状态失败，请检查服务是否运行');
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    Promise.all([
      fetch('/api/admin/platform/status', { cache: 'no-store' }),
      fetch('/api/admin/platform/classes', { cache: 'no-store' }),
      fetch('/api/admin/platform/members', { cache: 'no-store' }),
    ])
      .then(async ([s, c, m]) => {
        if (ignore) return;
        if (s.ok) setStatus((await s.json()).status);
        if (c.ok) setClasses((await c.json()).platformClasses || []);
        if (m.ok) setMembers((await m.json()).members || []);
      })
      .catch(() => {
        if (!ignore) setMessage('读取平台对接状态失败，请检查服务是否运行');
      });
    return () => {
      ignore = true;
    };
  }, []);

  const post = async (url: string, body?: unknown, method = 'POST') => {
    setBusy(true);
    setMessage('');
    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || '操作失败');
      setMessage(data.message || `操作成功${typeof data.claimed === 'number' ? `，认领 ${data.claimed} 个作品` : ''}`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '操作失败');
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 outline-none focus:border-emerald-500';
  const buttonClass =
    'rounded-xl bg-slate-800 hover:bg-slate-700 px-4 py-2 text-xs font-medium text-slate-200 border border-slate-700 disabled:opacity-50';

  return (
    <div className="space-y-6">
      <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-white">平台对接状态</h3>
            <p className="mt-1 text-xs text-slate-400">账号由个性化学习平台统一管理，本页仅用于维护本地镜像。</p>
          </div>
          <div className="flex gap-2">
            <button className={buttonClass} disabled={busy} onClick={() => post('/api/admin/platform/check')}>
              检测连接
            </button>
            <button className={buttonClass} disabled={busy} onClick={load}>
              刷新
            </button>
          </div>
        </div>
        {status ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
              <p className="text-slate-500">模式</p>
              <p className="mt-1 font-medium text-slate-200">{status.mode === 'platform' ? '平台验证' : '本地'}</p>
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
              <p className="text-slate-500">单点入口</p>
              <p className="mt-1 font-medium text-slate-200">{status.ssoEnabled ? '已启用' : '未启用'}</p>
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
              <p className="text-slate-500">成员镜像</p>
              <p className="mt-1 font-medium text-slate-200">
                {status.members.bound} 平台 / {status.members.local} 本地
              </p>
            </div>
            <div className="rounded-xl bg-slate-950 border border-slate-800 p-3">
              <p className="text-slate-500">班级镜像</p>
              <p className="mt-1 font-medium text-slate-200">{status.classes} 个</p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500">正在读取状态...</p>
        )}
        {status && (
          <p className="text-[11px] text-slate-500 break-all">
            平台地址：{status.platformBaseUrl}　熔断：{status.breaker.open ? '已打开' : '正常'}　学生直登：
            {status.studentDirectLogin}
          </p>
        )}
      </div>

      {message && <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/20 rounded-xl p-3">{message}</p>}

      <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-white">班级预置</h3>
            <p className="mt-1 text-xs text-slate-400">上线前先预置平台班级，避免首次登录自动生成镜像后难以对齐。</p>
          </div>
          <button
            className={buttonClass}
            disabled={busy || selected.length === 0}
            onClick={() => post('/api/admin/platform/classes', { ids: selected })}
          >
            预置选中班级（{selected.length}）
          </button>
        </div>
        <div className="max-h-64 overflow-y-auto space-y-2">
          {classes.map((c) => (
            <label key={c.id} className="flex items-center gap-3 rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={selected.includes(c.id)}
                onChange={(e) =>
                  setSelected((prev) => (e.target.checked ? [...prev, c.id] : prev.filter((id) => id !== c.id)))
                }
              />
              <span className="flex-1">{c.name}</span>
              <span className="text-slate-500">平台编号 {c.id}</span>
            </label>
          ))}
          {classes.length === 0 && <p className="text-xs text-slate-500">未读取到平台班级，请先检测连接。</p>}
        </div>
      </div>

      <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-xl">
        <h3 className="text-base font-semibold text-white">匿名作品归属合并</h3>
        <p className="text-xs text-slate-400">把旧设备上的作品绑定到已绑定平台账号的成员。跨设备需要旧设备的署名与密钥。</p>
        <div className="grid md:grid-cols-4 gap-3">
          <select value={claimMember} onChange={(e) => setClaimMember(e.target.value)} className={inputClass}>
            <option value="">选择成员</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}（{m.id}）
              </option>
            ))}
          </select>
          <input className={inputClass} placeholder="旧作者署名标识" value={claimAuthor} onChange={(e) => setClaimAuthor(e.target.value)} />
          <input className={inputClass} placeholder="旧密钥（可选）" value={claimSecret} onChange={(e) => setClaimSecret(e.target.value)} />
          <button
            className={buttonClass}
            disabled={busy || !claimMember || !claimAuthor}
            onClick={() =>
              post('/api/admin/platform/claim', {
                memberId: claimMember,
                authorId: claimAuthor,
                ownerSecret: claimSecret,
              })
            }
          >
            合并作品
          </button>
        </div>
      </div>

      {config?.mode === 'local' && (
        <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 space-y-4 shadow-xl">
          <h3 className="text-base font-semibold text-white">本地成员（仅 local 模式）</h3>
          <div className="grid md:grid-cols-5 gap-3">
            <input className={inputClass} placeholder="账号" value={newUser} onChange={(e) => setNewUser(e.target.value)} />
            <input className={inputClass} placeholder="姓名" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <select
              className={inputClass}
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as 'student' | 'teacher')}
            >
              <option value="student">学生</option>
              <option value="teacher">教师</option>
            </select>
            <input
              className={inputClass}
              type="password"
              placeholder="至少 6 位密码"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <button
              className={buttonClass}
              disabled={busy || !newUser || newPassword.length < 6}
              onClick={() =>
                post(
                  '/api/admin/platform/claim',
                  { username: newUser.trim(), name: newName.trim(), role: newRole, password: newPassword },
                  'PUT'
                )
              }
            >
              创建成员
            </button>
          </div>
        </div>
      )}

      <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 shadow-xl">
        <h3 className="text-base font-semibold text-white">成员镜像</h3>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-xs text-slate-300">
            <thead>
              <tr className="text-slate-500 border-b border-slate-800">
                <th className="text-left py-2">成员</th>
                <th className="text-left py-2">角色</th>
                <th className="text-left py-2">平台账号</th>
                <th className="text-left py-2">班级</th>
                <th className="text-left py-2">状态</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <tr key={m.id} className="border-b border-slate-800/60">
                  <td className="py-2">{m.name}</td>
                  <td className="py-2">{m.role}</td>
                  <td className="py-2">{m.platform_username || '本地账号'}</td>
                  <td className="py-2">{m.class_id || '未分班'}</td>
                  <td className="py-2">{m.disabled ? '禁用' : '正常'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
