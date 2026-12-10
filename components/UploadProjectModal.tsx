'use client';

import React, { useState } from 'react';
import {
  X,
  CloudUpload,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Gamepad2,
  Wrench,
  Palette,
  Music,
  Globe,
  Lock,
  Camera,
  History,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react';
import { getAuthorCredentials } from '@/lib/author-client';
import { useSession } from '@/components/session-provider';
import type { PromptStepCapture } from '@/lib/prompt-history';

interface UploadProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  code?: string;
  currentCode?: string;
  defaultTitle?: string;
  theme: 'dark' | 'light';
  promptSteps?: PromptStepCapture[];
  sourceProjectId?: string | null;
  isCapturingScreenshots?: boolean;
  onRecaptureLatestScreenshot?: () => Promise<void> | void;
  onUploaded?: (project: any) => void;
  onSuccess?: (project: any) => void;
}

export default function UploadProjectModal({
  isOpen,
  onClose,
  code,
  currentCode,
  defaultTitle = '',
  theme,
  promptSteps = [],
  sourceProjectId = null,
  isCapturingScreenshots = false,
  onRecaptureLatestScreenshot,
  onUploaded,
  onSuccess,
}: UploadProjectModalProps) {
  const finalCode = code || currentCode || '';
  const { user } = useSession();
  const [authorName, setAuthorName] = useState(() => {
    const sessionName = (user?.name || user?.username || '').trim();
    if (sessionName) return sessionName;
    if (typeof window !== 'undefined') {
      return localStorage.getItem('vibe_author_name') || '';
    }
    return '';
  });

  const [authorCreds] = useState(() => getAuthorCredentials());
  const authorId = authorCreds.authorId;
  const ownerSecret = authorCreds.ownerSecret;
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<'game' | 'tool' | 'art' | 'music' | 'other'>('game');
  const [isPublic, setIsPublic] = useState(true);
  const [savePromptHistory, setSavePromptHistory] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successProj, setSuccessProj] = useState<any>(null);

  const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
  if (isOpen !== prevIsOpen) {
    setPrevIsOpen(isOpen);
    if (isOpen) {
      setSuccessProj(null);
      setErrorMsg('');
      setIsPublic(true);
      setSavePromptHistory(true);
      const sessionName = (user?.name || user?.username || '').trim();
      if (sessionName) setAuthorName(sessionName);
      if (defaultTitle) {
        setTitle(defaultTitle);
      } else {
        // Auto-detect title from code
        const titleMatch = finalCode.match(/<title>([^<]+)<\/title>/i);
        if (titleMatch && titleMatch[1]) {
          setTitle(titleMatch[1].trim());
        } else {
          setTitle('我的氛围编程作品');
        }
      }

      // Auto-detect category
      if (finalCode.includes('AudioContext') || finalCode.includes('oscillator') || finalCode.includes('琴') || finalCode.includes('音')) {
        setCategory('music');
      } else if (finalCode.includes('game') || finalCode.includes('score') || finalCode.includes('得分') || finalCode.includes('气球') || finalCode.includes('战机') || finalCode.includes('弹球')) {
        setCategory('game');
      } else if (finalCode.includes('draw') || finalCode.includes('画') || finalCode.includes('canvas') || finalCode.includes('hsl')) {
        setCategory('art');
      } else {
        setCategory('game');
      }
    }
  }

  if (!isOpen) return null;

  const lineCount = finalCode ? finalCode.split('\n').length : 0;
  const kbSize = (new Blob([finalCode]).size / 1024).toFixed(1);
  const capturedShotCount = promptSteps.filter(
    (s) => Boolean(s.screenshotDataUrl || s.previewUrl || s.existingScreenshotUrl)
  ).length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('请填写作品名称');
      return;
    }
    if (!authorName.trim()) {
      setErrorMsg('请填写作者署名（姓名或班级，方便同学交流）');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem('vibe_author_name', authorName.trim());
      }

      const serializedPromptHistory =
        savePromptHistory && promptSteps.length > 0
          ? promptSteps.map((s) => ({
              step: s.step,
              prompt: s.prompt,
              assistantNote: s.assistantNote || '',
              screenshotDataUrl: s.screenshotDataUrl || undefined,
              existingScreenshotFile: s.existingScreenshotFile || undefined,
              createdAt: s.createdAt,
              codeLength: s.codeLength,
            }))
          : undefined;

      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          author: authorName.trim(),
          authorId: authorId || 'anonymous',
          ownerSecret,
          isPublic,
          code: finalCode,
          category: category,
          tags: [
            category === 'game' ? '小游戏' : category === 'art' ? '视觉艺术' : category === 'music' ? '互动乐器' : '实用工具',
            '单文件HTML',
          ],
          ...(serializedPromptHistory ? { promptHistory: serializedPromptHistory } : {}),
          ...(sourceProjectId ? { sourceProjectId } : {}),
        }),
      });

      const data = await res.json();
      if (data.success && data.project) {
        setSuccessProj(data.project);
        onUploaded?.(data.project);
        onSuccess?.(data.project);
      } else {
        setErrorMsg(data.error || '上传失败，请重试');
      }
    } catch (err: any) {
      setErrorMsg(err?.message || '网络连接异常');
    } finally {
      setIsSubmitting(false);
    }
  };

  const isDark = theme === 'dark';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div
        className={`w-full max-w-xl max-h-[92vh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col transition-all ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Header */}
        <div
          className={`px-5 py-4 border-b flex items-center justify-between shrink-0 ${
            isDark ? 'bg-slate-950/80 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center space-x-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500">
              <CloudUpload className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold flex items-center space-x-1.5">
                <span>上传作品到社团服务器</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded font-mono border ${
                    isPublic
                      ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20'
                      : 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                  }`}
                >
                  {isPublic ? '公开共享' : '仅自己可见'}
                </span>
              </h3>
              <p className="text-[11px] opacity-70">
                {isPublic
                  ? '上传后将收录进作品共享广场，同学和老师均可在线浏览试玩与下载'
                  : '上传至服务器私有保存，仅自己（在“我的作品”中）和带班老师可见，其他同学不可查看或下载'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-1.5 rounded-lg transition ${
              isDark ? 'text-slate-400 hover:text-white hover:bg-slate-800' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'
            }`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        {successProj ? (
          <div className="p-6 text-center space-y-4 overflow-y-auto">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h4 className="text-base font-bold text-emerald-500">🎉 作品上传成功！</h4>
              <p className="text-xs opacity-80">
                {successProj.isPublic !== false
                  ? `《${successProj.title}》已公开保存至服务器，所有人现在均可在【作品广场】中观看、试玩和下载！`
                  : `《${successProj.title}》已设为私有保存至服务器，其他同学无法观看或下载，您可随时在【我的作品】中载入或更改共享权限！`}
              </p>
            </div>

            <div
              className={`p-3 rounded-xl border text-xs text-left font-mono space-y-1 ${
                isDark ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
            >
              <div>作品编号: <span className="text-emerald-500">{successProj.id}</span></div>
              <div>作者署名: <span className="font-semibold">{successProj.author}</span></div>
              <div>
                共享权限:{' '}
                <span className={successProj.isPublic !== false ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                  {successProj.isPublic !== false ? '🌐 公开共享（所有人可看可下载）' : '🔒 私有保存（仅自己与带班老师可见）'}
                </span>
              </div>
              {Array.isArray(successProj.promptHistory) && successProj.promptHistory.length > 0 && (
                <div>
                  创作过程:{' '}
                  <span className="text-sky-400 font-semibold">
                    📝 已保存 {successProj.promptHistory.length} 步提示词 · 📸{' '}
                    {successProj.promptHistory.filter((s: any) => Boolean(s?.screenshotFile)).length} 张界面截图
                  </span>
                </div>
              )}
              <div>分类标签: <span>{successProj.category}</span> · {lineCount} 行代码</div>
            </div>

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl shadow transition"
              >
                好的，继续创作
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
            {errorMsg && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-500 flex items-center space-x-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">
                  作品名称 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="例如：欢乐戳气球、霓虹画板"
                  maxLength={50}
                  required
                  className={`w-full px-3 py-2 text-xs rounded-xl border transition outline-none ${
                    isDark
                      ? 'bg-slate-950 border-slate-800 focus:border-emerald-500 text-white'
                      : 'bg-slate-50 border-slate-300 focus:border-emerald-600 text-slate-900'
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  作者署名 <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  placeholder={user?.name ? '已自动填写登录姓名，可修改' : '例如：高二(1)班 张同学'}
                  maxLength={30}
                  required
                  className={`w-full px-3 py-2 text-xs rounded-xl border transition outline-none ${
                    isDark
                      ? 'bg-slate-950 border-slate-800 focus:border-emerald-500 text-white'
                      : 'bg-slate-50 border-slate-300 focus:border-emerald-600 text-slate-900'
                  }`}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5">作品分类</label>
              <div className="grid grid-cols-4 gap-2">
                {[
                  { id: 'game', label: '游戏互动', icon: Gamepad2 },
                  { id: 'art', label: '视觉艺术', icon: Palette },
                  { id: 'music', label: '声音音乐', icon: Music },
                  { id: 'tool', label: '实用工具', icon: Wrench },
                ].map((item) => {
                  const Icon = item.icon;
                  const isSelected = category === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCategory(item.id as any)}
                      className={`py-2 px-2 rounded-xl text-xs font-medium border flex flex-col items-center gap-1 transition ${
                        isSelected
                          ? 'bg-emerald-500/10 border-emerald-500 text-emerald-500 font-bold shadow-sm'
                          : isDark
                          ? 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">
                玩法亮点与说明 <span className="text-[10px] opacity-60 font-normal">(选填)</span>
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="介绍一下这个作品的玩法技巧或设计巧思..."
                rows={2}
                maxLength={300}
                className={`w-full px-3 py-2 text-xs rounded-xl border transition outline-none resize-none ${
                  isDark
                    ? 'bg-slate-950 border-slate-800 focus:border-emerald-500 text-white'
                    : 'bg-slate-50 border-slate-300 focus:border-emerald-600 text-slate-900'
                }`}
              />
            </div>

            {/* Sharing Visibility Permission Selector */}
            <div>
              <label className="block text-xs font-semibold mb-1.5">共享权限设置</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsPublic(true)}
                  className={`p-3 rounded-xl border text-left transition flex items-start space-x-2.5 cursor-pointer ${
                    isPublic
                      ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400 shadow-sm'
                      : isDark
                      ? 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <Globe className={`w-4 h-4 mt-0.5 shrink-0 ${isPublic ? 'text-emerald-400' : 'opacity-60'}`} />
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold flex items-center space-x-1.5">
                      <span>公开共享</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-400 font-medium">
                        默认
                      </span>
                    </div>
                    <p className="text-[11px] opacity-75 leading-snug">
                      允许其他同学观看、试玩与下载源码
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsPublic(false)}
                  className={`p-3 rounded-xl border text-left transition flex items-start space-x-2.5 cursor-pointer ${
                    !isPublic
                      ? 'bg-amber-500/10 border-amber-500 text-amber-400 shadow-sm'
                      : isDark
                      ? 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <Lock className={`w-4 h-4 mt-0.5 shrink-0 ${!isPublic ? 'text-amber-400' : 'opacity-60'}`} />
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold">私有（不允许其他人看到）</div>
                    <p className="text-[11px] opacity-75 leading-snug">
                      仅自己与带班老师可见，其他人不可看/不可下载
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Prompt History & Step Screenshots Saving (Default ON) */}
            <div
              className={`p-3.5 rounded-xl border space-y-2.5 transition ${
                savePromptHistory
                  ? isDark
                    ? 'bg-sky-950/20 border-sky-500/30'
                    : 'bg-sky-50/80 border-sky-200'
                  : isDark
                  ? 'bg-slate-950/60 border-slate-800'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <label className="flex items-start space-x-2.5 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={savePromptHistory}
                    onChange={(e) => setSavePromptHistory(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded border-slate-600 text-emerald-500 focus:ring-emerald-500 accent-emerald-500 cursor-pointer"
                  />
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold flex items-center flex-wrap gap-1.5">
                      <History className="w-3.5 h-3.5 text-sky-400" />
                      <span>保存完整提示词过程与每步界面截图</span>
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-400 font-medium">
                        默认开启
                      </span>
                    </div>
                    <p className="text-[11px] opacity-75 leading-snug">
                      {promptSteps.length > 0
                        ? `已自动记录 ${promptSteps.length} 步提示词 · ${capturedShotCount} 张界面截图，后期可随时查看每一步提示词及对应界面效果，帮助复盘学习`
                        : '当前暂无 AI 对话迭代步骤（通过左侧 AI 对话生成后将自动记录提示词与界面截图）'}
                    </p>
                  </div>
                </label>

                {savePromptHistory && promptSteps.length > 0 && onRecaptureLatestScreenshot && (
                  <button
                    type="button"
                    disabled={isCapturingScreenshots}
                    onClick={() => onRecaptureLatestScreenshot()}
                    className={`shrink-0 px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center space-x-1 transition ${
                      isDark
                        ? 'bg-slate-900 border-slate-700 hover:bg-slate-800 text-sky-300'
                        : 'bg-white border-slate-300 hover:bg-slate-100 text-sky-700'
                    } disabled:opacity-50`}
                    title="如果刚才在沙箱里进行了操作，点击可按当前最新画面重新截取最后一步"
                  >
                    {isCapturingScreenshots ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Camera className="w-3 h-3" />
                    )}
                    <span>重截当前画面</span>
                  </button>
                )}
              </div>

              {savePromptHistory && promptSteps.length > 0 && (
                <div className="flex items-stretch gap-2 overflow-x-auto pb-1 pt-0.5">
                  {promptSteps.map((step) => {
                    const thumbSrc = step.previewUrl || step.existingScreenshotUrl || '';
                    return (
                      <div
                        key={step.id}
                        className={`w-36 shrink-0 rounded-lg border overflow-hidden flex flex-col ${
                          isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="h-20 bg-slate-950 relative flex items-center justify-center overflow-hidden border-b border-slate-800/70">
                          {thumbSrc ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumbSrc}
                              alt={`第 ${step.step} 步界面截图`}
                              className="w-full h-full object-cover"
                            />
                          ) : isCapturingScreenshots ? (
                            <div className="flex flex-col items-center gap-1 text-[10px] text-slate-400">
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                              <span>截图中...</span>
                            </div>
                          ) : (
                            <div className="flex flex-col items-center gap-1 text-[10px] text-slate-500">
                              <ImageIcon className="w-4 h-4 opacity-50" />
                              <span>暂无截图</span>
                            </div>
                          )}
                          <span className="absolute top-1 left-1 px-1.5 py-0.2 rounded bg-black/70 text-[10px] font-mono font-bold text-emerald-300">
                            第{step.step}步
                          </span>
                        </div>
                        <div className="p-1.5 text-[10px] leading-snug line-clamp-2 opacity-85" title={step.prompt}>
                          {step.prompt}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Code summary badge */}
            <div
              className={`p-2.5 rounded-xl border text-[11px] flex items-center justify-between ${
                isDark ? 'bg-slate-950/60 border-slate-800 text-slate-400' : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <div className="flex items-center space-x-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>代码规格: 模块化工程代码</span>
              </div>
              <div className="font-mono space-x-2">
                <span>{lineCount} 行</span>
                <span>·</span>
                <span>{kbSize} KB</span>
              </div>
            </div>

            {/* Footer buttons */}
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className={`px-4 py-2 text-xs font-medium rounded-xl border transition ${
                  isDark ? 'border-slate-800 hover:bg-slate-800 text-slate-300' : 'border-slate-300 hover:bg-slate-100 text-slate-700'
                }`}
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isSubmitting || isCapturingScreenshots}
                className="px-5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl shadow transition flex items-center space-x-1.5"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span>
                  {isCapturingScreenshots
                    ? '正在补截过程截图...'
                    : isSubmitting
                    ? '上传发布中...'
                    : '确认发布作品'}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

