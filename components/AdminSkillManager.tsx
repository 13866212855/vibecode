'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Upload,
  FileArchive,
  Download,
  Search,
  Eye,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
  RefreshCw,
  Power,
  FileText,
  Layers,
} from 'lucide-react';
import type {
  AgentSkillDetail,
  AgentSkillSummary,
  ParsedSkillDraft,
} from '@/lib/skills-types';

export default function AdminSkillManager() {
  const [skills, setSkills] = useState<AgentSkillSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // Upload & preview draft state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsingPreview, setIsParsingPreview] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [draft, setDraft] = useState<ParsedSkillDraft | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftCategory, setDraftCategory] = useState('');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftEnabled, setDraftEnabled] = useState(true);
  const [overwriteId, setOverwriteId] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Detail modal & inline delete state
  const [inspectSkill, setInspectSkill] = useState<AgentSkillDetail | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busySkillId, setBusySkillId] = useState<string | null>(null);

  const fetchSkills = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/skills', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.detail || '获取技能列表失败');
      } else {
        setSkills(Array.isArray(data.skills) ? data.skills : []);
      }
    } catch {
      setError('网络异常，无法加载技能包列表');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchSkills();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchSkills]);

  const handleSelectZipFile = async (file: File | null) => {
    if (!file) return;
    setNotice(null);
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setNotice({ type: 'err', text: '仅支持上传 .zip 格式的技能压缩包' });
      return;
    }
    setSelectedFile(file);
    setIsParsingPreview(true);
    setDraft(null);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('mode', 'preview');
      const res = await fetch('/api/admin/skills', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.preview) {
        setNotice({ type: 'err', text: data?.detail || '解析技能压缩包失败' });
        setSelectedFile(null);
      } else {
        const preview: ParsedSkillDraft = data.preview;
        setDraft(preview);
        setDraftName(preview.name);
        setDraftCategory(preview.category);
        setDraftDescription(preview.description);
        setDraftEnabled(true);
        // Auto-match existing skill with identical slug for easy update
        const matched = skills.find((s) => s.slug === preview.slug);
        setOverwriteId(matched ? matched.id : '');
      }
    } catch {
      setNotice({ type: 'err', text: '上传解析请求失败，请检查网络连接' });
      setSelectedFile(null);
    } finally {
      setIsParsingPreview(false);
    }
  };

  const resetDraft = () => {
    setSelectedFile(null);
    setDraft(null);
    setDraftName('');
    setDraftCategory('');
    setDraftDescription('');
    setOverwriteId('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePublishSkill = async () => {
    if (!selectedFile || !draft) return;
    setIsPublishing(true);
    setNotice(null);
    try {
      const fd = new FormData();
      fd.append('file', selectedFile);
      fd.append('mode', 'publish');
      fd.append('name', draftName.trim() || draft.name);
      fd.append('category', draftCategory.trim() || draft.category);
      fd.append('description', draftDescription.trim() || draft.description);
      fd.append('enabled', draftEnabled ? 'true' : 'false');
      if (overwriteId) fd.append('overwriteId', overwriteId);

      const res = await fetch('/api/admin/skills', {
        method: 'POST',
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.skill) {
        setNotice({ type: 'err', text: data?.detail || '发布技能包失败' });
      } else {
        setNotice({
          type: 'ok',
          text: overwriteId
            ? `已更新技能包「${data.skill.name}」，全班学生端即时同步生效。`
            : `已发布新技能包「${data.skill.name}」，全班同学现在可在首页自由组合调用。`,
        });
        resetDraft();
        await fetchSkills();
      }
    } catch {
      setNotice({ type: 'err', text: '网络异常，发布失败' });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleToggleEnabled = async (skill: AgentSkillSummary) => {
    setBusySkillId(skill.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/skills/${encodeURIComponent(skill.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !skill.enabled }),
      });
      const data = await res.json();
      if (res.ok && data.skill) {
        setSkills((prev) => prev.map((s) => (s.id === skill.id ? data.skill : s)));
        setNotice({
          type: 'ok',
          text: `技能「${skill.name}」已${data.skill.enabled ? '启用并向全班开放' : '停用'}。`,
        });
      } else {
        setNotice({ type: 'err', text: data?.detail || '状态更新失败' });
      }
    } catch {
      setNotice({ type: 'err', text: '请求异常，状态更新失败' });
    } finally {
      setBusySkillId(null);
    }
  };

  const handleDeleteSkill = async (id: string) => {
    setBusySkillId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/skills/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (res.ok) {
        setSkills((prev) => prev.filter((s) => s.id !== id));
        setConfirmDeleteId(null);
        setNotice({ type: 'ok', text: '技能包已从共享库移除。' });
      } else {
        setNotice({ type: 'err', text: data?.detail || '删除失败' });
      }
    } catch {
      setNotice({ type: 'err', text: '网络异常，删除失败' });
    } finally {
      setBusySkillId(null);
    }
  };

  const handleInspectSkill = async (id: string) => {
    setInspectLoading(true);
    try {
      const res = await fetch(`/api/skills/${encodeURIComponent(id)}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.skill) {
        setInspectSkill(data.skill);
      } else {
        setNotice({ type: 'err', text: data?.detail || '读取技能详情失败' });
      }
    } catch {
      setNotice({ type: 'err', text: '网络异常，无法读取技能详情' });
    } finally {
      setInspectLoading(false);
    }
  };

  const filteredSkills = skills.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q) ||
      s.slug.toLowerCase().includes(q)
    );
  });

  const enabledCount = skills.filter((s) => s.enabled).length;

  return (
    <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-800">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-white flex items-center space-x-2.5">
            <Layers className="w-5 h-5 text-emerald-400" />
            <span>共享技能压缩包管理</span>
          </h3>
          <p className="text-xs text-slate-400 mt-1">
            仅教师与管理员可上传维护技能压缩包；启用后全班学生可在工作台多选组合调用，快速复用规范与创意模板。
          </p>
        </div>
        <div className="flex items-center space-x-2.5 shrink-0">
          <a
            href="/api/skills/template"
            download="vibe-skill-template.zip"
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-xl border border-slate-700 transition whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-emerald-400" />
            <span>下载标准技能包模板 (.zip)</span>
          </a>
          <button
            type="button"
            onClick={fetchSkills}
            disabled={loading}
            className="inline-flex items-center space-x-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-medium rounded-xl border border-slate-700 transition whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>刷新</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {notice && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            notice.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <div className="flex items-center space-x-2">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          const dropped = e.dataTransfer.files?.[0] || null;
          handleSelectZipFile(dropped);
        }}
        className={`rounded-2xl border border-dashed p-6 transition ${
          isDragging
            ? 'border-emerald-400 bg-emerald-500/10'
            : 'border-slate-700 bg-slate-950/60 hover:border-slate-600'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".zip"
          className="hidden"
          onChange={(e) => handleSelectZipFile(e.target.files?.[0] || null)}
        />
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-start space-x-3.5">
            <div className="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
              {isParsingPreview ? (
                <Loader2 className="w-5 h-5 text-emerald-400 animate-spin" />
              ) : (
                <FileArchive className="w-5 h-5 text-emerald-400" />
              )}
            </div>
            <div className="space-y-1">
              <div className="text-sm font-semibold text-white">
                上传个性化技能压缩包 (.zip)
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                兼容标准 <code className="font-mono text-slate-300">SKILL.md</code>（支持 YAML 头部元数据）及{' '}
                <code className="font-mono text-slate-300">references/</code> 参考文档，也支持普通 Markdown/TXT 压缩包（上限 5MB）。
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isParsingPreview}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center space-x-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition shrink-0 whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>{isParsingPreview ? '正在解析压缩包...' : '选择 .zip 技能包'}</span>
          </button>
        </div>

        {/* Parsed Draft Review Form */}
        {draft && (
          <div className="mt-6 pt-6 border-t border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-emerald-400">
                解析成功 · 请核对技能信息后确认发布
              </div>
              <button
                type="button"
                onClick={resetDraft}
                className="text-xs text-slate-400 hover:text-white transition"
              >
                取消本次上传
              </button>
            </div>

            {draft.warnings.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300 space-y-1">
                {draft.warnings.map((w, idx) => (
                  <div key={idx}>• {w}</div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">技能名称</label>
                <input
                  type="text"
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={60}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">所属分类</label>
                <input
                  type="text"
                  value={draftCategory}
                  onChange={(e) => setDraftCategory(e.target.value)}
                  maxLength={24}
                  placeholder="如：物理模拟 / 游戏视觉 / 教学模板"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">发布方式</label>
                <select
                  value={overwriteId}
                  onChange={(e) => setOverwriteId(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
                >
                  <option value="">作为全新技能包发布</option>
                  {skills.map((s) => (
                    <option key={s.id} value={s.id}>
                      覆盖更新已有技能：{s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-300">一句话简介（展示在学生端技能选择器）</label>
              <input
                type="text"
                value={draftDescription}
                onChange={(e) => setDraftDescription(e.target.value)}
                maxLength={220}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-300">
                  核心指令预览（{draft.instructions.length} 字符）
                </div>
                <pre className="h-36 overflow-y-auto bg-slate-950 border border-slate-800 rounded-xl p-3 text-[11px] font-mono text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {draft.instructions}
                </pre>
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-300">
                  提取到的安全文档（{draft.files.length} 个）
                </div>
                <div className="h-36 overflow-y-auto bg-slate-950 border border-slate-800 rounded-xl p-3 text-[11px] font-mono text-slate-400 space-y-1">
                  {draft.files.map((f) => (
                    <div key={f.path} className="flex items-center justify-between gap-2">
                      <span className="truncate text-slate-300">{f.path}</span>
                      <span className="tabular-nums shrink-0">{(f.size / 1024).toFixed(1)} KB</span>
                    </div>
                  ))}
                  {draft.skippedFiles.length > 0 && (
                    <div className="pt-2 border-t border-slate-800 text-amber-400">
                      已忽略非文本文档：{draft.skippedFiles.join(', ')}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="inline-flex items-center space-x-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftEnabled}
                  onChange={(e) => setDraftEnabled(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
                />
                <span>发布后立即向全班学生开放使用</span>
              </label>

              <button
                type="button"
                onClick={handlePublishSkill}
                disabled={isPublishing}
                className="inline-flex items-center space-x-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition cursor-pointer"
              >
                {isPublishing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>{overwriteId ? '确认覆盖更新技能包' : '确认发布到全班技能库'}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Catalog Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="text-xs text-slate-400 tabular-nums">
          共 {skills.length} 个技能包 · 已向全班开放 {enabledCount} 个
        </div>
        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索技能名称、分类或简介..."
            className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      {/* Skill List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-20 rounded-2xl bg-slate-950/60 border border-slate-800/80 animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="p-6 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 text-center">
          {error}
        </div>
      ) : filteredSkills.length === 0 ? (
        <div className="p-10 rounded-2xl bg-slate-950/50 border border-slate-800 text-center space-y-2">
          <FileText className="w-7 h-7 text-slate-600 mx-auto" />
          <div className="text-sm font-medium text-slate-300">
            {searchQuery ? '未找到匹配的技能包' : '暂无已发布的技能压缩包'}
          </div>
          <p className="text-xs text-slate-500">
            可下载右上角标准模板编写后上传，或拖入现有 <code className="font-mono">.zip</code> 技能包。
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-800 border border-slate-800 rounded-2xl bg-slate-950/60 overflow-hidden">
          {filteredSkills.map((skill) => {
            const isBusy = busySkillId === skill.id;
            const isConfirmingDelete = confirmDeleteId === skill.id;
            return (
              <div
                key={skill.id}
                className="p-4 sm:px-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-900/50 transition"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-sm font-semibold text-white truncate">
                      {skill.name}
                    </span>
                    <span
                      className={`text-xs font-medium ${
                        skill.enabled ? 'text-emerald-400' : 'text-slate-500'
                      }`}
                    >
                      {skill.enabled ? '● 全班已启用' : '○ 已停用'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 line-clamp-2">{skill.description}</p>
                  <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                    <span>{skill.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{skill.fileCount} 个文件</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{skill.instructionLength} 字符指令</span>
                    <span aria-hidden="true">·</span>
                    <span>发布者: {skill.createdBy}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => handleInspectSkill(skill.id)}
                    disabled={inspectLoading}
                    className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs text-slate-200 transition whitespace-nowrap cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-slate-400" />
                    <span>查看指令</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleToggleEnabled(skill)}
                    disabled={isBusy}
                    className={`inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg border text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                      skill.enabled
                        ? 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/30 text-amber-300'
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30 text-emerald-300'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{skill.enabled ? '停用' : '启用'}</span>
                  </button>

                  {isConfirmingDelete ? (
                    <div className="inline-flex items-center space-x-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteSkill(skill.id)}
                        disabled={isBusy}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition whitespace-nowrap cursor-pointer"
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs transition whitespace-nowrap cursor-pointer"
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(skill.id)}
                      className="inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-rose-500/15 border border-slate-700 hover:border-rose-500/30 text-xs text-slate-300 hover:text-rose-300 transition whitespace-nowrap cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>删除</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Inspect Skill Modal */}
      {inspectSkill && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-white">{inspectSkill.name}</h4>
                <div className="text-xs text-slate-400 mt-0.5">
                  {inspectSkill.category} · {inspectSkill.fileCount} 个文件 · {inspectSkill.slug}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectSkill(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div className="text-slate-300 leading-relaxed">{inspectSkill.description}</div>
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-200">主技能指令正文</div>
                <pre className="bg-slate-950 border border-slate-800 rounded-xl p-4 font-mono text-[11px] text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {inspectSkill.instructions}
                </pre>
              </div>
              {inspectSkill.references.length > 0 && (
                <div className="space-y-2">
                  <div className="font-semibold text-slate-200">附带参考文档</div>
                  {inspectSkill.references.map((ref) => (
                    <div key={ref.path} className="space-y-1">
                      <div className="font-mono text-[11px] text-emerald-400">{ref.path}</div>
                      <pre className="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-[11px] text-slate-400 whitespace-pre-wrap">
                        {ref.content}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
