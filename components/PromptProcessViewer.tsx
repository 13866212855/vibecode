'use client';

import React, { useState } from 'react';
import {
  History,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  Columns2,
  Image as ImageIcon,
  Sparkles,
  MessageSquareText,
  ZoomIn,
  X,
  Wand2,
} from 'lucide-react';
import type { ProjectPromptStep } from '@/lib/prompt-history';

interface PromptProcessViewerProps {
  projectId: string;
  projectTitle: string;
  promptHistory?: ProjectPromptStep[];
  theme?: 'dark' | 'light';
  onUsePrompt?: (prompt: string) => void;
}

export default function PromptProcessViewer({
  projectId,
  projectTitle,
  promptHistory = [],
  theme = 'dark',
  onUsePrompt,
}: PromptProcessViewerProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [viewMode, setViewMode] = useState<'focus' | 'compare'>('focus');
  const [copiedStep, setCopiedStep] = useState<number | null>(null);
  const [zoomedImage, setZoomedImage] = useState<{ src: string; label: string; prompt: string } | null>(null);

  const isDark = theme === 'dark';

  const safeIndex =
    promptHistory.length > 0 ? Math.min(Math.max(0, selectedIndex), promptHistory.length - 1) : 0;
  const activeStep = promptHistory[safeIndex];

  const getScreenshotUrl = (step?: ProjectPromptStep): string | null => {
    if (!step?.screenshotFile) return null;
    return `/api/projects/${encodeURIComponent(projectId)}/screenshots/${encodeURIComponent(step.screenshotFile)}`;
  };

  const handleCopyPrompt = (stepNum: number, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedStep(stepNum);
    setTimeout(() => setCopiedStep(null), 1800);
  };

  const formatTime = (ts?: number) => {
    if (!ts) return '';
    try {
      return new Date(ts).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  if (!promptHistory || promptHistory.length === 0) {
    return (
      <div
        className={`h-full flex flex-col items-center justify-center p-8 text-center space-y-3 ${
          isDark ? 'bg-slate-950 text-slate-400' : 'bg-slate-50 text-slate-600'
        }`}
      >
        <div
          className={`w-14 h-14 rounded-2xl border flex items-center justify-center ${
            isDark ? 'bg-slate-900 border-slate-800 text-slate-500' : 'bg-white border-slate-200 text-slate-400'
          }`}
        >
          <History className="w-6 h-6" />
        </div>
        <div className="space-y-1 max-w-md">
          <h4 className={`text-sm font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
            该作品未保存 AI 提示词过程记录
          </h4>
          <p className="text-xs leading-relaxed opacity-80">
            可能是早期作品或在上传时关闭了“保存提示词过程与每步界面截图”。现在默认已为所有新创作的作品自动记录完整提示词与每步界面效果。
          </p>
        </div>
      </div>
    );
  }

  const screenshotCount = promptHistory.filter((s) => Boolean(s.screenshotFile)).length;

  return (
    <div
      className={`h-full flex flex-col overflow-hidden ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      {/* Top Learning Summary Bar */}
      <div
        className={`px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0 ${
          isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center space-x-2 text-xs">
          <History className="w-4 h-4 text-sky-400 shrink-0" />
          <span className="font-bold">提示词演进与界面复盘</span>
          <span className="text-[11px] px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-400 border border-sky-500/30 font-mono">
            共 {promptHistory.length} 步提示词 · {screenshotCount} 张截图
          </span>
        </div>

        <div
          className={`inline-flex p-0.5 rounded-lg border text-[11px] ${
            isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-100 border-slate-200'
          }`}
        >
          <button
            type="button"
            onClick={() => setViewMode('focus')}
            className={`px-2.5 py-1 rounded-md font-medium flex items-center space-x-1 transition ${
              viewMode === 'focus'
                ? 'bg-emerald-600 text-white shadow-xs'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>单步精览</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('compare')}
            className={`px-2.5 py-1 rounded-md font-medium flex items-center space-x-1 transition ${
              viewMode === 'compare'
                ? 'bg-emerald-600 text-white shadow-xs'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>全部对比</span>
          </button>
        </div>
      </div>

      {viewMode === 'compare' ? (
        <div className="flex-1 overflow-y-auto p-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {promptHistory.map((item) => {
              const imgUrl = getScreenshotUrl(item);
              const stepNum = item.step;
              return (
                <div
                  key={`compare-${stepNum}`}
                  className={`rounded-2xl border overflow-hidden flex flex-col ${
                    isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                  }`}
                >
                  <div className="px-3.5 py-2 border-b border-slate-800/60 flex items-center justify-between text-xs">
                    <span className="font-bold text-emerald-400 font-mono">第 {stepNum} 步</span>
                    <div className="flex items-center space-x-2 text-[11px] opacity-65">
                      {item.codeLength ? <span>{(item.codeLength / 1024).toFixed(1)} KB</span> : null}
                      {item.createdAt ? <span>{formatTime(item.createdAt)}</span> : null}
                    </div>
                  </div>

                  <div className="aspect-video bg-slate-950 relative flex items-center justify-center overflow-hidden border-b border-slate-800/60 group">
                    {imgUrl ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imgUrl}
                          alt={`${projectTitle} 第 ${stepNum} 步界面截图`}
                          onClick={() =>
                            setZoomedImage({
                              src: imgUrl,
                              label: `第 ${stepNum} 步界面截图`,
                              prompt: item.prompt,
                            })
                          }
                          className="w-full h-full object-contain cursor-zoom-in transition group-hover:scale-[1.01]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setZoomedImage({
                              src: imgUrl,
                              label: `第 ${stepNum} 步界面截图`,
                              prompt: item.prompt,
                            })
                          }
                          className="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-black/70 text-white text-[10px] flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition"
                        >
                          <ZoomIn className="w-3 h-3" />
                          <span>放大</span>
                        </button>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-1.5 text-xs text-slate-500">
                        <ImageIcon className="w-6 h-6 opacity-40" />
                        <span>此步骤暂无界面截图</span>
                      </div>
                    )}
                  </div>

                  <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-sky-400 flex items-center justify-between">
                        <span>学生输入提示词</span>
                        <button
                          type="button"
                          onClick={() => handleCopyPrompt(stepNum, item.prompt)}
                          className="inline-flex items-center space-x-1 text-[10px] opacity-80 hover:opacity-100"
                        >
                          {copiedStep === stepNum ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-400" />
                              <span className="text-emerald-400">已复制</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>复制</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p
                        className={`text-xs leading-relaxed p-2.5 rounded-xl border whitespace-pre-wrap break-words ${
                          isDark ? 'bg-slate-950 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
                        }`}
                      >
                        {item.prompt}
                      </p>
                      {item.assistantNote && (
                        <p className="text-[11px] opacity-75 leading-relaxed pt-1">
                          <span className="text-emerald-400 font-medium">AI 生成说明：</span>
                          {item.assistantNote}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Step Sidebar */}
          <div
            className={`w-full md:w-72 border-b md:border-b-0 md:border-r overflow-x-auto md:overflow-y-auto p-3 flex md:flex-col gap-2 shrink-0 ${
              isDark ? 'bg-slate-900/40 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            {promptHistory.map((item, idx) => {
              const isSelected = idx === safeIndex;
              const imgUrl = getScreenshotUrl(item);
              return (
                <button
                  key={`step-${item.step}-${idx}`}
                  type="button"
                  onClick={() => setSelectedIndex(idx)}
                  className={`w-56 md:w-full shrink-0 text-left p-2.5 rounded-xl border transition flex items-start space-x-2.5 ${
                    isSelected
                      ? isDark
                        ? 'bg-emerald-500/10 border-emerald-500/60 text-white shadow-sm'
                        : 'bg-emerald-50 border-emerald-500 text-slate-900 shadow-xs'
                      : isDark
                      ? 'bg-slate-950/70 border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                  }`}
                >
                  <div className="w-16 h-11 rounded-lg bg-slate-950 border border-slate-800 overflow-hidden shrink-0 flex items-center justify-center">
                    {imgUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={imgUrl} alt={`第${item.step}步`} className="w-full h-full object-cover" />
                    ) : (
                      <ImageIcon className="w-4 h-4 text-slate-600" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className={`font-mono font-bold ${isSelected ? 'text-emerald-400' : ''}`}>
                        第 {item.step} 步
                      </span>
                      {item.createdAt ? (
                        <span className="text-[10px] opacity-60">{formatTime(item.createdAt)}</span>
                      ) : null}
                    </div>
                    <p className="text-[11px] line-clamp-2 leading-snug opacity-90">{item.prompt}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Focused Step Detail Stage */}
          {activeStep && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Step Nav Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center space-x-2">
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-mono font-bold">
                    第 {activeStep.step} 步 / 共 {promptHistory.length} 步
                  </span>
                  {activeStep.codeLength ? (
                    <span className="text-[11px] opacity-65 font-mono">
                      生成代码 {(activeStep.codeLength / 1024).toFixed(1)} KB
                    </span>
                  ) : null}
                </div>

                <div className="flex items-center space-x-1.5">
                  <button
                    type="button"
                    disabled={safeIndex === 0}
                    onClick={() => setSelectedIndex((i) => Math.max(0, i - 1))}
                    className={`px-2.5 py-1 rounded-lg border text-xs flex items-center space-x-1 transition disabled:opacity-40 ${
                      isDark
                        ? 'bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-200'
                        : 'bg-white border-slate-300 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>上一步</span>
                  </button>
                  <button
                    type="button"
                    disabled={safeIndex >= promptHistory.length - 1}
                    onClick={() => setSelectedIndex((i) => Math.min(promptHistory.length - 1, i + 1))}
                    className={`px-2.5 py-1 rounded-lg border text-xs flex items-center space-x-1 transition disabled:opacity-40 ${
                      isDark
                        ? 'bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-200'
                        : 'bg-white border-slate-300 hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <span>下一步</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Student Prompt Box */}
              <div
                className={`p-4 rounded-2xl border space-y-2.5 ${
                  isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center space-x-1.5 text-xs font-bold text-sky-400">
                    <MessageSquareText className="w-4 h-4" />
                    <span>本步输入提示词 (Prompt)</span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      onClick={() => handleCopyPrompt(activeStep.step, activeStep.prompt)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium flex items-center space-x-1 transition ${
                        isDark
                          ? 'bg-slate-950 border-slate-800 hover:bg-slate-800 text-slate-300'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100 text-slate-700'
                      }`}
                    >
                      {copiedStep === activeStep.step ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span className="text-emerald-400">已复制提示词</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>复制提示词</span>
                        </>
                      )}
                    </button>
                    {onUsePrompt && (
                      <button
                        type="button"
                        onClick={() => onUsePrompt(activeStep.prompt)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/30 text-emerald-300 text-[11px] font-medium flex items-center space-x-1 transition"
                      >
                        <Wand2 className="w-3 h-3" />
                        <span>用此提示词创作</span>
                      </button>
                    )}
                  </div>
                </div>

                <p
                  className={`text-xs sm:text-sm leading-relaxed whitespace-pre-wrap break-words p-3 rounded-xl border ${
                    isDark ? 'bg-slate-950 border-slate-800/80 text-slate-100' : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                >
                  {activeStep.prompt}
                </p>

                {activeStep.assistantNote && (
                  <div
                    className={`text-xs p-2.5 rounded-xl border flex items-start space-x-2 ${
                      isDark
                        ? 'bg-emerald-950/20 border-emerald-500/20 text-emerald-200/90'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{activeStep.assistantNote}</span>
                  </div>
                )}
              </div>

              {/* Step Screenshot Stage */}
              <div
                className={`rounded-2xl border overflow-hidden ${
                  isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
                }`}
              >
                <div className="px-4 py-2.5 border-b border-slate-800/60 flex items-center justify-between text-xs">
                  <span className="font-semibold flex items-center space-x-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                    <span>第 {activeStep.step} 步生成界面截图</span>
                  </span>
                  {getScreenshotUrl(activeStep) && (
                    <button
                      type="button"
                      onClick={() => {
                        const src = getScreenshotUrl(activeStep);
                        if (src) {
                          setZoomedImage({
                            src,
                            label: `第 ${activeStep.step} 步界面截图`,
                            prompt: activeStep.prompt,
                          });
                        }
                      }}
                      className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center space-x-1"
                    >
                      <ZoomIn className="w-3.5 h-3.5" />
                      <span>查看大图</span>
                    </button>
                  )}
                </div>

                <div className="bg-slate-950 flex items-center justify-center min-h-[260px] max-h-[440px] overflow-hidden p-3">
                  {getScreenshotUrl(activeStep) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={getScreenshotUrl(activeStep) || ''}
                      alt={`${projectTitle} 第 ${activeStep.step} 步界面截图`}
                      onClick={() => {
                        const src = getScreenshotUrl(activeStep);
                        if (src) {
                          setZoomedImage({
                            src,
                            label: `第 ${activeStep.step} 步界面截图`,
                            prompt: activeStep.prompt,
                          });
                        }
                      }}
                      className="max-h-[410px] w-auto rounded-lg border border-slate-800 shadow-lg cursor-zoom-in object-contain"
                    />
                  ) : (
                    <div className="py-12 flex flex-col items-center space-y-2 text-slate-500 text-xs">
                      <ImageIcon className="w-8 h-8 opacity-40" />
                      <span>该步骤未记录界面截图（上方提示词已完整保留）</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Screenshot Zoom Lightbox */}
      {zoomedImage && (
        <div
          className="fixed inset-0 z-[70] bg-black/90 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setZoomedImage(null)}
        >
          <div
            className="max-w-5xl w-full max-h-[92vh] bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between text-xs text-slate-200">
              <div className="flex items-center space-x-2 truncate pr-4">
                <span className="font-bold text-emerald-400 shrink-0">{zoomedImage.label}</span>
                <span className="opacity-70 truncate">{zoomedImage.prompt}</span>
              </div>
              <button
                type="button"
                onClick={() => setZoomedImage(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 bg-black flex items-center justify-center p-4 overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomedImage.src}
                alt={zoomedImage.label}
                className="max-w-full max-h-[78vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
