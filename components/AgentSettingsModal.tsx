'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  X,
  Code2,
  Cpu,
  Sparkles,
  Layers,
  UserCheck,
  RotateCcw,
  Check,
  Loader2,
  AlertTriangle,
  Search,
  Eye,
  ExternalLink,
  Sun,
  Moon,
  Trash2,
  Lock,
  LogOut,
} from 'lucide-react';
import type { AgentSkillDetail, AgentSkillSummary } from '@/lib/skills-types';
import type {
  CanvasThemePref,
  CodeStylePref,
  CommentLevelPref,
  EnhanceStrengthPref,
  MentorTonePref,
  PreferredRuntimePref,
  UiDensityPref,
  UserAgentSettings,
} from '@/lib/user-settings';

export type SettingsSectionId = 'creation' | 'sandbox' | 'prompt' | 'skills' | 'account';

interface AgentSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSection?: SettingsSectionId;
  settings: UserAgentSettings;
  onUpdateSettings: (next: UserAgentSettings) => void;
  onResetSettings: () => void;
  onClearLocalDraft: () => void;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  skills: AgentSkillSummary[];
  skillsLoading: boolean;
  onApplyDefaultSkillsToCurrent: (skillIds: string[]) => void;
  user: { name?: string | null; username: string; role: string } | null;
  onLogout?: () => Promise<void> | void;
}

const SECTIONS: Array<{
  id: SettingsSectionId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'creation', label: '创作偏好', desc: '代码风格与技术栈', icon: Code2 },
  { id: 'sandbox', label: '沙箱与交互', desc: '音效、触控与预览', icon: Cpu },
  { id: 'prompt', label: '提示词与导师', desc: '增强强度与讲解语气', icon: Sparkles },
  { id: 'skills', label: '共享技能库', desc: '默认组合与指令浏览', icon: Layers },
  { id: 'account', label: '外观与账号', desc: '皮肤、改密与清理', icon: UserCheck },
];

export default function AgentSettingsModal({
  isOpen,
  onClose,
  initialSection = 'creation',
  settings,
  onUpdateSettings,
  onResetSettings,
  onClearLocalDraft,
  saveStatus,
  skills,
  skillsLoading,
  onApplyDefaultSkillsToCurrent,
  user,
  onLogout,
}: AgentSettingsModalProps) {
  const [section, setSection] = useState<SettingsSectionId>(initialSection);
  const [skillSearch, setSkillSearch] = useState('');
  const [inspectedSkill, setInspectedSkill] = useState<AgentSkillDetail | null>(null);
  const [inspectLoadingId, setInspectLoadingId] = useState<string | null>(null);

  // Change password local state
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Inline confirm states
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClearDraft, setConfirmClearDraft] = useState(false);

  if (!isOpen) return null;

  const isDark = settings.appearance.theme === 'dark';
  const isTeacherOrAdmin = user?.role === 'teacher' || user?.role === 'superadmin';

  const updateCreation = <K extends keyof UserAgentSettings['creation']>(
    key: K,
    val: UserAgentSettings['creation'][K]
  ) => {
    onUpdateSettings({
      ...settings,
      creation: { ...settings.creation, [key]: val },
    });
  };

  const updateSandbox = <K extends keyof UserAgentSettings['sandbox']>(
    key: K,
    val: UserAgentSettings['sandbox'][K]
  ) => {
    onUpdateSettings({
      ...settings,
      sandbox: { ...settings.sandbox, [key]: val },
    });
  };

  const updatePromptMode = <K extends keyof UserAgentSettings['promptMode']>(
    key: K,
    val: UserAgentSettings['promptMode'][K]
  ) => {
    onUpdateSettings({
      ...settings,
      promptMode: { ...settings.promptMode, [key]: val },
    });
  };

  const updateAppearance = <K extends keyof UserAgentSettings['appearance']>(
    key: K,
    val: UserAgentSettings['appearance'][K]
  ) => {
    onUpdateSettings({
      ...settings,
      appearance: { ...settings.appearance, [key]: val },
    });
  };

  const toggleDefaultSkill = (skillId: string) => {
    const exists = settings.skills.defaultSkillIds.includes(skillId);
    const nextIds = exists
      ? settings.skills.defaultSkillIds.filter((id) => id !== skillId)
      : [...settings.skills.defaultSkillIds, skillId];
    onUpdateSettings({
      ...settings,
      skills: { ...settings.skills, defaultSkillIds: nextIds },
    });
  };

  const handleInspectSkill = async (id: string) => {
    if (inspectedSkill?.id === id) {
      setInspectedSkill(null);
      return;
    }
    setInspectLoadingId(id);
    try {
      const res = await fetch(`/api/skills/${encodeURIComponent(id)}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok && data.skill) {
        setInspectedSkill(data.skill);
      }
    } finally {
      setInspectLoadingId(null);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwFeedback(null);
    if (!oldPassword || !newPassword) {
      setPwFeedback({ type: 'err', text: '请填写原密码与新密码' });
      return;
    }
    if (newPassword.length < 6) {
      setPwFeedback({ type: 'err', text: '新密码长度至少 6 位' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwFeedback({ type: 'err', text: '两次输入的新密码不一致' });
      return;
    }
    setPwLoading(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setPwFeedback({ type: 'ok', text: data.message || '密码修改成功' });
        setOldPassword('');
        setNewPassword('');
        setConfirmNewPassword('');
      } else {
        setPwFeedback({ type: 'err', text: data?.detail || '修改密码失败' });
      }
    } catch {
      setPwFeedback({ type: 'err', text: '网络请求异常，请重试' });
    } finally {
      setPwLoading(false);
    }
  };

  const filteredSkills = skills.filter((s) => {
    const q = skillSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.category.toLowerCase().includes(q)
    );
  });

  const surfaceBase = isDark
    ? 'bg-slate-950 text-slate-100 border-slate-800'
    : 'bg-white text-slate-900 border-slate-200';
  const railBg = isDark ? 'bg-slate-900/50 border-slate-800' : 'bg-slate-50 border-slate-200';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';
  const dividerClass = isDark ? 'border-slate-800' : 'border-slate-200';
  const inputClass = isDark
    ? 'bg-slate-900 border-slate-700 text-slate-100 placeholder-slate-500 focus:border-emerald-500'
    : 'bg-slate-50 border-slate-300 text-slate-900 placeholder-slate-400 focus:border-emerald-600 focus:bg-white';

  const renderChoiceGroup = <T extends string>(
    title: string,
    subtitle: string,
    value: T,
    options: Array<{ value: T; label: string; hint: string }>,
    onChange: (v: T) => void
  ) => (
    <div className={`py-5 border-b last:border-b-0 ${dividerClass} space-y-3`}>
      <div>
        <h4 className="text-sm font-semibold">{title}</h4>
        <p className={`text-xs mt-0.5 ${mutedText}`}>{subtitle}</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              className={`text-left px-3.5 py-2.5 rounded-xl border transition cursor-pointer ${
                active
                  ? isDark
                    ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200'
                    : 'bg-emerald-50 border-emerald-500 text-emerald-900'
                  : isDark
                  ? 'bg-slate-900/60 border-slate-800 hover:border-slate-700 text-slate-300'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300 text-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">{opt.label}</span>
                {active && <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />}
              </div>
              <div className={`text-[11px] mt-1 leading-snug ${mutedText}`}>{opt.hint}</div>
            </button>
          );
        })}
      </div>
    </div>
  );

  const renderToggleRow = (
    title: string,
    subtitle: string,
    checked: boolean,
    onToggle: (next: boolean) => void
  ) => (
    <div className={`py-4 border-b last:border-b-0 ${dividerClass} flex items-center justify-between gap-4`}>
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        <div className={`text-xs mt-0.5 leading-relaxed ${mutedText}`}>{subtitle}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onToggle(!checked)}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border transition-colors ${
          checked
            ? 'bg-emerald-600 border-emerald-500'
            : isDark
            ? 'bg-slate-800 border-slate-700'
            : 'bg-slate-200 border-slate-300'
        }`}
      >
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
            checked ? 'translate-x-5' : 'translate-x-0.5'
          } mt-0.25`}
        />
      </button>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="智能体设置"
    >
      <div
        className={`w-full max-w-4xl h-[88vh] max-h-[720px] rounded-2xl border shadow-2xl flex flex-col overflow-hidden ${surfaceBase}`}
      >
        {/* Top Header */}
        <div className={`px-5 py-3.5 border-b flex items-center justify-between shrink-0 ${dividerClass}`}>
          <div className="flex items-center space-x-3">
            <h3 className="text-base font-bold tracking-tight">智能体设置</h3>
            <span className={`text-xs ${mutedText} tabular-nums`}>
              {saveStatus === 'saving' && '正在同步保存...'}
              {saveStatus === 'saved' && '✓ 已保存至账号'}
              {saveStatus === 'error' && '保存受阻，已保留本地设定'}
              {saveStatus === 'idle' && (user ? `${user.name || user.username}` : '个人工作台偏好')}
            </span>
          </div>

          <div className="flex items-center space-x-2">
            {confirmReset ? (
              <div className="flex items-center space-x-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onResetSettings();
                    setConfirmReset(false);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-medium transition cursor-pointer"
                >
                  确认恢复默认
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className={`px-2.5 py-1 rounded-lg text-xs border ${dividerClass} cursor-pointer`}
                >
                  取消
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className={`inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs border transition cursor-pointer ${
                  isDark
                    ? 'border-slate-800 text-slate-400 hover:text-white hover:bg-slate-900'
                    : 'border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">恢复默认</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className={`p-1.5 rounded-lg transition cursor-pointer ${
                isDark ? 'text-slate-400 hover:text-white hover:bg-slate-900' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
              }`}
              aria-label="关闭设置"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Left Rail + Right Content */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Navigation Rail */}
          <nav
            className={`md:w-56 shrink-0 border-b md:border-b-0 md:border-r p-2.5 md:p-3 flex md:flex-col gap-1 overflow-x-auto no-scrollbar ${railBg}`}
          >
            {SECTIONS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center md:items-start space-x-2.5 px-3 py-2.5 rounded-xl text-left transition shrink-0 whitespace-nowrap md:whitespace-normal cursor-pointer ${
                    active
                      ? isDark
                        ? 'bg-slate-800 text-white'
                        : 'bg-white text-slate-900 shadow-xs border border-slate-200'
                      : isDark
                      ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 md:mt-0.5 ${
                      active ? 'text-emerald-500' : mutedText
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{item.label}</div>
                    <div className={`hidden md:block text-[11px] mt-0.5 ${mutedText}`}>{item.desc}</div>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Right Pane */}
          <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-4">
            {section === 'creation' && (
              <div>
                {renderChoiceGroup<CodeStylePref>(
                  '代码架构风格',
                  '影响 AI 生成前端工程时的结构组织与表现倾向',
                  settings.creation.codeStyle,
                  [
                    { value: 'compact', label: '精炼单文件优先', hint: '逻辑紧凑精简，加载速度快，不易出错' },
                    { value: 'modular', label: '工程模块化分层', hint: '状态、逻辑与渲染分离，导出 ZIP 更清晰' },
                    { value: 'experimental', label: '创意微交互探索', hint: '积极加入动画反馈与粒子效果细节' },
                  ],
                  (v) => updateCreation('codeStyle', v)
                )}

                {renderChoiceGroup<CommentLevelPref>(
                  '代码注释详略',
                  '控制生成代码中的中文注释密度，便于课堂阅读与复盘',
                  settings.creation.commentLevel,
                  [
                    { value: 'minimal', label: '极简无冗余', hint: '只保留代码本身，缩短生成等待时间' },
                    { value: 'standard', label: '关键逻辑注释', hint: '在核心算法与事件入口标明中文说明' },
                    { value: 'tutorial', label: '逐段教学详解', hint: '附带通俗易懂的高中编程教学级注释' },
                  ],
                  (v) => updateCreation('commentLevel', v)
                )}

                {renderChoiceGroup<PreferredRuntimePref>(
                  '默认技术栈偏好',
                  '当提示词未指定渲染方式时，优先推荐给智能体的图形/界面方案',
                  settings.creation.preferredRuntime,
                  [
                    { value: 'auto', label: '智能自动判断', hint: '根据题目类型自动匹配最佳技术栈' },
                    { value: 'canvas2d', label: 'Canvas 2D 动效', hint: '适合游戏、物理模拟与高性能粒子动画' },
                    { value: 'svg', label: 'SVG 矢量几何', hint: '适合清晰几何图形、图表与数学演示' },
                  ],
                  (v) => updateCreation('preferredRuntime', v)
                )}

                {renderChoiceGroup<CanvasThemePref>(
                  '默认画布视觉氛围',
                  '设定生成作品画布与界面的默认明暗背景基调',
                  settings.creation.canvasTheme,
                  [
                    { value: 'dark', label: '深邃极客暗夜', hint: '深色画布配高对比度亮色图形与文字' },
                    { value: 'light', label: '明亮实验室浅色', hint: '干净浅白画布，适合课堂投影演示' },
                    { value: 'follow_ui', label: '跟随工作台皮肤', hint: '与当前工作台深色/亮色皮肤保持一致' },
                  ],
                  (v) => updateCreation('canvasTheme', v)
                )}
              </div>
            )}

            {section === 'sandbox' && (
              <div>
                {renderToggleRow(
                  '默认启用沙箱合成音效',
                  '开启后，沙箱内调用 window.playSfx() 将自动播放清脆的点击、碰撞与胜利音效；关闭后默认静音创作。',
                  settings.sandbox.autoPlaySfx,
                  (v) => updateSandbox('autoPlaySfx', v)
                )}
                {renderToggleRow(
                  '移动端与触控增强适配',
                  '提示智能体优先放大交互按钮热区（>=40px），并同时响应指针拖拽与手机手指触控。',
                  settings.sandbox.enhancedTouch,
                  (v) => updateSandbox('enhancedTouch', v)
                )}
                {renderToggleRow(
                  '生成完成后自动切换至预览（小屏/窄窗）',
                  '当在移动端或窄屏使用单栏标签切换时，代码生成注入沙箱后自动切入实时预览画面。',
                  settings.sandbox.autoPreviewOnFinish,
                  (v) => updateSandbox('autoPreviewOnFinish', v)
                )}
                {renderToggleRow(
                  '每步提示词自动截取沙箱画面',
                  '默认开启，每次发送提示词并生成运行画面后自动留存缩略图，供上传作品时回顾学习历程。',
                  settings.sandbox.autoCaptureScreenshots,
                  (v) => updateSandbox('autoCaptureScreenshots', v)
                )}
              </div>
            )}

            {section === 'prompt' && (
              <div>
                {renderChoiceGroup<EnhanceStrengthPref>(
                  '提示词智能增强强度',
                  '决定服务端在将你的自然语言发送给大模型前，如何拆解与补全工程约束',
                  settings.promptMode.enhanceStrength,
                  [
                    { value: 'standard', label: '标准智能分解', hint: '自动补全碰撞防穿模、清屏与自启动约束' },
                    { value: 'minimal', label: '极简直出代码', hint: '仅保留基础 HTML 规范，减少引导词干预' },
                    { value: 'teaching', label: '教学引导讲解', hint: '生成代码后附带核心原理与知识点总结' },
                  ],
                  (v) => updatePromptMode('enhanceStrength', v)
                )}

                {renderChoiceGroup<MentorTonePref>(
                  '导师对话反馈风格',
                  '设置左侧“氛围导师”在代码生成前后的互动讲解方式',
                  settings.promptMode.mentorTone,
                  [
                    { value: 'concise', label: '简明操作提示', hint: '直接点明按键玩法与实现亮点' },
                    { value: 'explanatory', label: '原理解析讲解', hint: '用通俗中文梳理算法与物理逻辑' },
                    { value: 'socratic', label: '苏格拉底启发提问', hint: '每次完成后附带 1 个思考扩展题' },
                  ],
                  (v) => updatePromptMode('mentorTone', v)
                )}

                {renderToggleRow(
                  '沙箱报错时自动附带修复建议按钮',
                  '沙箱捕获到运行时异常后，在顶部显著展示“修复报错”与“保底重写”快捷恢复入口。',
                  settings.promptMode.autoFixHints,
                  (v) => updatePromptMode('autoFixHints', v)
                )}
                {renderToggleRow(
                  '自动修改错误（循环自愈至零报错）',
                  '启用后，只要本项目在加载或交互使用过程中出现异常报错，将自动触发 AI 修复并重新运行，循环执行直到不再报错才停下来。',
                  settings.promptMode.autoFixLoop,
                  (v) => updatePromptMode('autoFixLoop', v)
                )}
              </div>
            )}

            {section === 'skills' && (
              <div className="space-y-4 py-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-semibold">全班共享技能库</h4>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      技能压缩包由教师在后台统一上传维护；勾选可设为“新建项目默认激活的技能组合”。
                    </p>
                  </div>
                  {isTeacherOrAdmin && (
                    <Link
                      href="/admin?tab=skills"
                      onClick={onClose}
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition whitespace-nowrap shrink-0"
                    >
                      <span>前往后台管理技能包</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1">
                    <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${mutedText}`} />
                    <input
                      type="text"
                      value={skillSearch}
                      onChange={(e) => setSkillSearch(e.target.value)}
                      placeholder="搜索可用技能名称或分类..."
                      className={`w-full rounded-xl border pl-9 pr-3 py-2 text-xs focus:outline-none ${inputClass}`}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => onApplyDefaultSkillsToCurrent(settings.skills.defaultSkillIds)}
                    className={`px-3.5 py-2 rounded-xl border text-xs font-medium transition whitespace-nowrap cursor-pointer ${
                      isDark
                        ? 'border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300'
                        : 'border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    将默认组合 ({settings.skills.defaultSkillIds.length}) 应用到当前对话
                  </button>
                </div>

                {skillsLoading ? (
                  <div className="space-y-2.5">
                    {[1, 2, 3].map((i) => (
                      <div
                        key={i}
                        className={`h-16 rounded-xl border animate-pulse ${
                          isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                ) : filteredSkills.length === 0 ? (
                  <div className={`p-8 rounded-xl border text-center text-xs ${dividerClass} ${mutedText}`}>
                    {skillSearch
                      ? '没有匹配的技能项'
                      : '教师暂未在后台启用任何共享技能包，可在首页直接通过自然语言创作。'}
                  </div>
                ) : (
                  <div className={`divide-y border rounded-xl overflow-hidden ${dividerClass}`}>
                    {filteredSkills.map((skill) => {
                      const isDefault = settings.skills.defaultSkillIds.includes(skill.id);
                      const isExpanded = inspectedSkill?.id === skill.id;
                      return (
                        <div key={skill.id} className="p-3.5 space-y-2.5">
                          <div className="flex items-start justify-between gap-3">
                            <label className="flex items-start space-x-3 cursor-pointer flex-1 min-w-0">
                              <input
                                type="checkbox"
                                checked={isDefault}
                                onChange={() => toggleDefaultSkill(skill.id)}
                                className="mt-1 rounded border-slate-500 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                              />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold flex items-center gap-2">
                                  <span className="truncate">{skill.name}</span>
                                  {isDefault && (
                                    <span className="text-[11px] font-normal text-emerald-500">
                                      · 已设为默认
                                    </span>
                                  )}
                                </div>
                                <p className={`text-xs mt-0.5 leading-relaxed ${mutedText}`}>
                                  {skill.description}
                                </p>
                                <div className={`text-[11px] mt-1 tabular-nums ${mutedText}`}>
                                  {skill.category} · {skill.fileCount} 个文件 · {skill.instructionLength} 字符
                                </div>
                              </div>
                            </label>

                            <button
                              type="button"
                              onClick={() => handleInspectSkill(skill.id)}
                              className={`inline-flex items-center space-x-1 px-2.5 py-1 rounded-lg border text-[11px] transition shrink-0 cursor-pointer ${
                                isDark
                                  ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-300'
                                  : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                              }`}
                            >
                              {inspectLoadingId === skill.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Eye className="w-3 h-3" />
                              )}
                              <span>{isExpanded ? '收起' : '详情'}</span>
                            </button>
                          </div>

                          {isExpanded && inspectedSkill && (
                            <div
                              className={`p-3 rounded-xl border text-[11px] font-mono whitespace-pre-wrap max-h-48 overflow-y-auto ${
                                isDark
                                  ? 'bg-slate-900 border-slate-800 text-slate-300'
                                  : 'bg-slate-50 border-slate-200 text-slate-700'
                              }`}
                            >
                              {inspectedSkill.instructions}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {section === 'account' && (
              <div>
                {/* Appearance */}
                <div className={`py-4 border-b ${dividerClass} space-y-3`}>
                  <div>
                    <h4 className="text-sm font-semibold">界面主题皮肤</h4>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>选择工作台的深色极客模式或明朗浅色模式</p>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => updateAppearance('theme', 'dark')}
                      className={`flex items-center space-x-2.5 px-3.5 py-2.5 rounded-xl border transition cursor-pointer ${
                        isDark
                          ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Moon className="w-4 h-4 text-indigo-400" />
                      <span className="text-xs font-semibold">深色极客模式</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateAppearance('theme', 'light')}
                      className={`flex items-center space-x-2.5 px-3.5 py-2.5 rounded-xl border transition cursor-pointer ${
                        !isDark
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                          : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <Sun className="w-4 h-4 text-amber-500" />
                      <span className="text-xs font-semibold">浅色明朗模式</span>
                    </button>
                  </div>
                </div>

                {renderChoiceGroup<UiDensityPref>(
                  '对话区排版密度',
                  '调整左侧对话气泡与输入框的字号及间距',
                  settings.appearance.uiDensity,
                  [
                    { value: 'compact', label: '紧凑', hint: '同屏展示更多轮次对话' },
                    { value: 'normal', label: '标准', hint: '均衡的默认阅读节奏' },
                    { value: 'comfortable', label: '舒适', hint: '字号与行距更大，投影演示清晰' },
                  ],
                  (v) => updateAppearance('uiDensity', v)
                )}

                {/* Account & Password */}
                <div className={`py-5 border-b ${dividerClass} space-y-4`}>
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold">当前账号与密码安全</h4>
                      <p className={`text-xs mt-0.5 ${mutedText}`}>
                        {user
                          ? `已登录：${user.name || user.username}（账号 ${user.username} · ${
                              user.role === 'superadmin'
                                ? '超级管理员'
                                : user.role === 'teacher'
                                ? '授课教师'
                                : '社团成员'
                            }）`
                          : '当前尚未登录个人账号'}
                      </p>
                    </div>
                    {user && onLogout && (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          void onLogout();
                        }}
                        className={`inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition shrink-0 cursor-pointer ${
                          isDark
                            ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border-rose-500/30'
                            : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300'
                        }`}
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>退出登录</span>
                      </button>
                    )}
                  </div>

                  {user && (
                    <form onSubmit={handleChangePassword} className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="password"
                          value={oldPassword}
                          onChange={(e) => setOldPassword(e.target.value)}
                          placeholder="输入当前原密码"
                          autoComplete="current-password"
                          className={`rounded-xl border px-3 py-2 text-xs focus:outline-none ${inputClass}`}
                        />
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="新密码（至少 6 位）"
                          autoComplete="new-password"
                          className={`rounded-xl border px-3 py-2 text-xs focus:outline-none ${inputClass}`}
                        />
                        <input
                          type="password"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                          placeholder="再次确认新密码"
                          autoComplete="new-password"
                          className={`rounded-xl border px-3 py-2 text-xs focus:outline-none ${inputClass}`}
                        />
                      </div>

                      {pwFeedback && (
                        <div
                          className={`text-xs flex items-center space-x-1.5 ${
                            pwFeedback.type === 'ok' ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {pwFeedback.type === 'ok' ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{pwFeedback.text}</span>
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={pwLoading}
                        className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        {pwLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                        <span>更新登录密码</span>
                      </button>
                    </form>
                  )}
                </div>

                {/* Local workspace cleanup */}
                <div className="py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-semibold">清理当前未保存草稿</h4>
                    <p className={`text-xs mt-0.5 ${mutedText}`}>
                      清空左侧未上传的对话草稿、当前沙箱画面与步骤截图缓存（不会删除已上传到服务器的作品）。
                    </p>
                  </div>
                  {confirmClearDraft ? (
                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onClearLocalDraft();
                          setConfirmClearDraft(false);
                          onClose();
                        }}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        确认清空草稿
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearDraft(false)}
                        className={`px-3 py-2 rounded-xl border text-xs ${dividerClass} cursor-pointer`}
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearDraft(true)}
                      className={`inline-flex items-center space-x-1.5 px-3.5 py-2 rounded-xl border text-xs font-medium transition shrink-0 cursor-pointer ${
                        isDark
                          ? 'border-slate-800 bg-slate-900 hover:bg-rose-500/15 hover:border-rose-500/40 text-slate-300 hover:text-rose-300'
                          : 'border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-300 text-slate-700 hover:text-rose-700'
                      }`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>清空本地草稿</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
