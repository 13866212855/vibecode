'use client';

import React, { useState, useRef, useMemo } from 'react';
import {
  X,
  Play,
  RotateCcw,
  Download,
  Copy,
  Check,
  Columns,
  Maximize2,
  Minimize2,
  FileCode,
  Package,
  AlertCircle,
  Eye,
  RefreshCw,
  CheckCircle2,
  WrapText,
  Smartphone,
  Monitor,
} from 'lucide-react';
import {
  ProjectFiles,
  assembleProjectToBundle,
  decomposeHtmlToProject,
  validateJavaScriptSyntax,
} from '@/lib/project-bundler';

interface SourceCodeEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentHtml: string;
  projectFiles: ProjectFiles;
  onApplyCode: (newHtml: string, updatedFiles: ProjectFiles) => void;
  onExportZip: (files: ProjectFiles) => Promise<void>;
  onExportHtml: (html: string) => void;
  isExportingZip: boolean;
  injectSandboxProbe: (html: string) => string;
  isDark: boolean;
  projectName?: string;
}

type ViewMode = 'code' | 'split' | 'preview';

interface FileTabItem {
  key: string;
  label: string;
  desc: string;
  icon: string;
  color: string;
}

const FILE_TABS: FileTabItem[] = [
  { key: 'index.html', label: 'index.html', desc: '页面结构', icon: '📄', color: 'text-orange-400' },
  { key: 'style.css', label: 'style.css', desc: '样式动效', icon: '🎨', color: 'text-blue-400' },
  { key: 'game.js', label: 'game.js', desc: '核心逻辑', icon: '⚡', color: 'text-yellow-400' },
  { key: 'README.md', label: 'README.md', desc: '项目文档', icon: '📝', color: 'text-emerald-400' },
  { key: 'preview.html', label: 'preview.html', desc: '完整单文件', icon: '📦', color: 'text-purple-400' },
];

function SourceCodeEditorContent({
  onClose,
  currentHtml,
  projectFiles,
  onApplyCode,
  onExportZip,
  onExportHtml,
  isExportingZip,
  injectSandboxProbe,
}: SourceCodeEditorModalProps) {
  // Compute initial files upon mounting
  const initialFilesData = useMemo(() => {
    const files: ProjectFiles = {
      'index.html': projectFiles['index.html'] || '',
      'style.css': projectFiles['style.css'] || '',
      'game.js': projectFiles['game.js'] || '',
      'README.md': projectFiles['README.md'] || '',
      'preview.html': currentHtml || '',
    };

    if (!files['index.html'] && currentHtml) {
      try {
        const decomposed = decomposeHtmlToProject(currentHtml);
        files['index.html'] = decomposed['index.html'] || '';
        files['style.css'] = decomposed['style.css'] || '';
        files['game.js'] = decomposed['game.js'] || '';
        files['README.md'] = decomposed['README.md'] || '';
      } catch (e) {
        console.error(e);
      }
    }
    return files;
  }, [projectFiles, currentHtml]);

  // Local editable files state
  const [editorFiles, setEditorFiles] = useState<ProjectFiles>(initialFilesData);
  const [initialFiles, setInitialFiles] = useState<ProjectFiles>(initialFilesData);

  const [activeFileTab, setActiveFileTab] = useState<string>(() => {
    return initialFilesData['game.js'] && initialFilesData['game.js'].trim()
      ? 'game.js'
      : 'index.html';
  });

  const [dirtyFiles, setDirtyFiles] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<ViewMode>('code');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [wordWrap, setWordWrap] = useState(false);
  const [copiedFile, setCopiedFile] = useState(false);
  const [compileStatus, setCompileStatus] = useState<{
    type: 'success' | 'error' | 'idle' | 'compiling';
    message: string;
  }>({ type: 'idle', message: '' });

  // Preview device mode in split view
  const [previewDevice, setPreviewDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewKey, setPreviewKey] = useState<number>(1);

  // References
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const lineNumbersRef = useRef<HTMLDivElement>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);

  // Synchronize scrolling between line numbers and textarea
  const handleScroll = () => {
    if (textareaRef.current && lineNumbersRef.current) {
      lineNumbersRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  // Current active file code
  const currentCode = editorFiles[activeFileTab] || '';
  const lines = useMemo(() => {
    return currentCode ? currentCode.split('\n') : [''];
  }, [currentCode]);

  // Code modification handler
  const handleCodeChange = (newVal: string) => {
    setEditorFiles((prev) => ({
      ...prev,
      [activeFileTab]: newVal,
    }));

    setDirtyFiles((prev) => {
      const updated = new Set(prev);
      if (newVal !== initialFiles[activeFileTab]) {
        updated.add(activeFileTab);
      } else {
        updated.delete(activeFileTab);
      }
      return updated;
    });

    if (compileStatus.type === 'error') {
      setCompileStatus({ type: 'idle', message: '' });
    }
  };

  // Keyboard enhancements in textarea (Tab indent, Auto-indent on Enter, Ctrl+S to save)
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Ctrl+S or Cmd+S -> Compile & Run
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      handleCompileAndRun();
      return;
    }

    // Ctrl+Enter or Cmd+Enter -> Compile & Run
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleCompileAndRun();
      return;
    }

    const textarea = textareaRef.current;
    if (!textarea) return;

    // Handle Tab key for 2-space indentation
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;
      const value = textarea.value;

      if (e.shiftKey) {
        // Shift+Tab: dedent 2 spaces if possible
        const beforeCursor = value.substring(0, start);
        const lastNewline = beforeCursor.lastIndexOf('\n');
        const lineStart = lastNewline === -1 ? 0 : lastNewline + 1;
        const currentLine = value.substring(lineStart, start);

        if (currentLine.startsWith('  ')) {
          const newValue = value.substring(0, lineStart) + value.substring(lineStart + 2);
          handleCodeChange(newValue);
          setTimeout(() => {
            textarea.selectionStart = Math.max(lineStart, start - 2);
            textarea.selectionEnd = Math.max(lineStart, end - 2);
          }, 0);
        }
      } else {
        // Regular Tab: insert 2 spaces
        const newValue = value.substring(0, start) + '  ' + value.substring(end);
        handleCodeChange(newValue);
        setTimeout(() => {
          textarea.selectionStart = textarea.selectionEnd = start + 2;
        }, 0);
      }
      return;
    }

    // Auto-indent on Enter
    if (e.key === 'Enter') {
      const start = textarea.selectionStart;
      const value = textarea.value;
      const beforeCursor = value.substring(0, start);
      const lastNewline = beforeCursor.lastIndexOf('\n');
      const currentLine = value.substring(lastNewline === -1 ? 0 : lastNewline + 1);

      // Match leading whitespace
      const match = currentLine.match(/^(\s+)/);
      if (match) {
        e.preventDefault();
        const indent = match[1];
        // If line ends with opening brace, add extra indent
        const extraIndent = currentLine.trim().endsWith('{') ? '  ' : '';
        const insertion = '\n' + indent + extraIndent;
        const newValue = value.substring(0, start) + insertion + value.substring(start);
        handleCodeChange(newValue);
        setTimeout(() => {
          textarea.selectionStart = textarea.selectionEnd = start + insertion.length;
        }, 0);
      }
    }
  };

  // Compile and execute the modified code
  const handleCompileAndRun = () => {
    setCompileStatus({ type: 'compiling', message: '正在重新编译打包中...' });

    try {
      let bundledHtml = '';
      const updatedFiles: ProjectFiles = { ...editorFiles };

      if (activeFileTab === 'preview.html') {
        // User edited the complete bundle directly
        bundledHtml = editorFiles['preview.html'] || '';
        if (!bundledHtml.trim()) {
          setCompileStatus({ type: 'error', message: '编译失败：HTML 内容不能为空' });
          return;
        }
        // Sync decomposition back to subfiles
        try {
          const decomposed = decomposeHtmlToProject(bundledHtml);
          updatedFiles['index.html'] = decomposed['index.html'] || '';
          updatedFiles['style.css'] = decomposed['style.css'] || '';
          updatedFiles['game.js'] = decomposed['game.js'] || '';
          updatedFiles['README.md'] = decomposed['README.md'] || updatedFiles['README.md'];
        } catch (decErr) {
          console.warn('Decomposition warning:', decErr);
        }
      } else {
        // User edited one or more multi-files (index.html, style.css, game.js, etc.)
        // 1. JS Syntax Check for game.js to catch bugs early
        const jsCode = editorFiles['game.js'] || '';
        const jsValidation = validateJavaScriptSyntax(jsCode);
        if (!jsValidation.valid) {
          setCompileStatus({
            type: 'error',
            message: `JS 语法错误: ${jsValidation.error} ${
              jsValidation.lineno ? `(约第 ${jsValidation.lineno} 行)` : ''
            }`,
          });
          return;
        }

        // 2. Assemble bundle
        bundledHtml = assembleProjectToBundle(updatedFiles);
        updatedFiles['preview.html'] = bundledHtml;
      }

      // 3. Update editor states
      setEditorFiles(updatedFiles);
      setInitialFiles(JSON.parse(JSON.stringify(updatedFiles)));
      setDirtyFiles(new Set());

      // 4. Dispatch to parent app so the background sandbox and exports update immediately
      onApplyCode(bundledHtml, updatedFiles);

      // 5. Update local preview iframe if present
      if (previewIframeRef.current) {
        const probed = injectSandboxProbe(bundledHtml);
        previewIframeRef.current.srcdoc = probed;
      }

      setCompileStatus({
        type: 'success',
        message: '编译成功！代码已生效并重新运行',
      });

      // Clear success message after 3 seconds
      setTimeout(() => {
        setCompileStatus((prev) => (prev.type === 'success' ? { type: 'idle', message: '' } : prev));
      }, 3000);
    } catch (err: unknown) {
      console.error('Compilation error:', err);
      const errMsg = err instanceof Error ? err.message : '未知编译错误';
      setCompileStatus({
        type: 'error',
        message: `编译异常: ${errMsg}`,
      });
    }
  };

  // Revert all edits back to initial AI version
  const handleRevert = () => {
    if (dirtyFiles.size > 0) {
      if (!confirm('确定放弃所有未保存修改并还原到初始版本吗？')) {
        return;
      }
    }
    setEditorFiles(JSON.parse(JSON.stringify(initialFiles)));
    setDirtyFiles(new Set());
    setCompileStatus({ type: 'idle', message: '' });
  };

  // Copy code of the current active tab
  const handleCopyCurrent = () => {
    if (!currentCode) return;
    navigator.clipboard.writeText(currentCode);
    setCopiedFile(true);
    setTimeout(() => setCopiedFile(false), 2000);
  };

  // Re-run / Reload current preview
  const handleReloadPreview = () => {
    if (previewIframeRef.current) {
      const bundledHtml = editorFiles['preview.html'] || assembleProjectToBundle(editorFiles);
      const probed = injectSandboxProbe(bundledHtml);
      previewIframeRef.current.srcdoc = '';
      setTimeout(() => {
        if (previewIframeRef.current) {
          previewIframeRef.current.srcdoc = probed;
        }
      }, 50);
    }
  };

  const currentBundleHtml = editorFiles['preview.html'] || assembleProjectToBundle(editorFiles);
  const probedPreviewHtml = injectSandboxProbe(currentBundleHtml);

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 animate-in fade-in duration-150">
      <div
        className={`bg-slate-950 border border-slate-800 rounded-2xl flex flex-col shadow-2xl overflow-hidden transition-all duration-200 ${
          isFullscreen
            ? 'w-full h-full rounded-none border-none'
            : 'w-full max-w-6xl h-[92vh]'
        }`}
      >
        {/* ===================== Modal Header ===================== */}
        <div className="h-14 bg-slate-900/90 border-b border-slate-800 px-4 sm:px-6 flex items-center justify-between shrink-0 select-none">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center">
              <Package className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-sm font-bold text-white">多文件工程源码与在线编译</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  可在线编辑·重新运行
                </span>
                {dirtyFiles.size > 0 && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse">
                    ● {dirtyFiles.size} 个文件已修改
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                支持编辑 HTML / CSS / JS，保存后自动打包并在沙箱中重新运行代码
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* View Mode Toggle */}
            <div className="hidden md:flex items-center bg-slate-950 border border-slate-800 rounded-lg p-0.5 text-xs">
              <button
                onClick={() => setViewMode('code')}
                className={`px-2.5 py-1 rounded-md transition flex items-center space-x-1 ${
                  viewMode === 'code'
                    ? 'bg-slate-800 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="纯代码编辑模式"
              >
                <FileCode className="w-3.5 h-3.5" />
                <span>代码</span>
              </button>
              <button
                onClick={() => setViewMode('split')}
                className={`px-2.5 py-1 rounded-md transition flex items-center space-x-1 ${
                  viewMode === 'split'
                    ? 'bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="左侧编辑代码，右侧实时分屏预览"
              >
                <Columns className="w-3.5 h-3.5 text-emerald-400" />
                <span>分屏预览</span>
              </button>
              <button
                onClick={() => setViewMode('preview')}
                className={`px-2.5 py-1 rounded-md transition flex items-center space-x-1 ${
                  viewMode === 'preview'
                    ? 'bg-slate-800 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
                title="纯运行效果预览"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>效果</span>
              </button>
            </div>

            {/* Compile & Run Button */}
            <button
              onClick={handleCompileAndRun}
              className="px-3.5 py-1.5 text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white rounded-lg transition shadow-md shadow-emerald-950/40 flex items-center space-x-1.5 active:scale-95 cursor-pointer"
              title="编译保存并重新运行 (快捷键: Ctrl+S 或 Ctrl+Enter)"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>编译并运行</span>
              <span className="hidden xl:inline text-[10px] opacity-80 font-mono font-normal">
                (Ctrl+S)
              </span>
            </button>

            {/* Revert Button */}
            <button
              onClick={handleRevert}
              disabled={dirtyFiles.size === 0}
              className="p-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800 disabled:opacity-30 rounded-lg transition cursor-pointer"
              title="放弃本次编辑，还原到初始版本"
            >
              <RotateCcw className="w-4 h-4" />
            </button>

            {/* Copy Button */}
            <button
              onClick={handleCopyCurrent}
              className="hidden sm:inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition cursor-pointer"
              title="复制当前文件的源代码"
            >
              {copiedFile ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">已复制</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>复制代码</span>
                </>
              )}
            </button>

            {/* Export ZIP Button */}
            <button
              onClick={() => onExportZip(editorFiles)}
              disabled={isExportingZip}
              className="hidden lg:inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition cursor-pointer"
              title="一键打包下载包含当前编辑修改的 ZIP 压缩包"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>导出 ZIP</span>
            </button>

            {/* Fullscreen Toggle */}
            <button
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
              title={isFullscreen ? '还原窗口' : '全屏展开'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Close Button */}
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition cursor-pointer"
              title="关闭窗口"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ===================== File Explorer Tab Bar ===================== */}
        <div className="bg-slate-900 border-b border-slate-800 px-3 flex items-center justify-between shrink-0 overflow-x-auto select-none">
          <div className="flex items-center space-x-1 py-1.5">
            {FILE_TABS.map((file) => {
              const isActive = activeFileTab === file.key;
              const content = editorFiles[file.key] || '';
              const fileLines = content ? content.split('\n').length : 0;
              const isDirty = dirtyFiles.has(file.key);

              return (
                <button
                  key={file.key}
                  onClick={() => setActiveFileTab(file.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono transition flex items-center space-x-2 shrink-0 border relative cursor-pointer ${
                    isActive
                      ? 'bg-slate-950 text-white border-slate-700 shadow-sm font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border-transparent'
                  }`}
                >
                  <span className="text-xs">{file.icon}</span>
                  <span className={isActive ? file.color : ''}>{file.label}</span>
                  {isDirty && (
                    <span className="w-2 h-2 rounded-full bg-amber-400 inline-block animate-pulse" title="已修改未保存" />
                  )}
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-800/80 text-slate-400 font-mono">
                    {fileLines}行
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center space-x-3 text-[11px] text-slate-400 px-2 shrink-0">
            {/* Word wrap toggle */}
            <button
              onClick={() => setWordWrap(!wordWrap)}
              className={`p-1 rounded flex items-center space-x-1 transition cursor-pointer ${
                wordWrap ? 'text-emerald-400 bg-emerald-500/10' : 'text-slate-400 hover:text-slate-200'
              }`}
              title="切换自动换行"
            >
              <WrapText className="w-3.5 h-3.5" />
              <span className="text-[10px]">换行</span>
            </button>

            <span className="hidden sm:inline">•</span>

            <span className="hidden md:inline font-mono">
              📁 vibe-project/<code className="text-emerald-400">{activeFileTab}</code>
            </span>

            <span>•</span>

            <span>
              大小:{' '}
              <strong className="text-slate-200 font-mono">
                {(new Blob([currentCode]).size / 1024).toFixed(1)} KB
              </strong>
            </span>
          </div>
        </div>

        {/* ===================== Compilation Status Notification ===================== */}
        {compileStatus.type !== 'idle' && (
          <div
            className={`px-4 py-2 border-b flex items-center justify-between text-xs shrink-0 transition-all ${
              compileStatus.type === 'success'
                ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                : compileStatus.type === 'error'
                ? 'bg-rose-950/80 border-rose-500/50 text-rose-200'
                : 'bg-blue-950/60 border-blue-500/40 text-blue-200'
            }`}
          >
            <div className="flex items-center space-x-2">
              {compileStatus.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : compileStatus.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
              ) : (
                <RefreshCw className="w-4 h-4 text-blue-400 animate-spin shrink-0" />
              )}
              <span className="font-medium">{compileStatus.message}</span>
            </div>
            {compileStatus.type === 'error' && (
              <button
                onClick={() => setCompileStatus({ type: 'idle', message: '' })}
                className="text-xs hover:text-white underline ml-2 cursor-pointer"
              >
                关闭
              </button>
            )}
          </div>
        )}

        {/* ===================== Main Content Body ===================== */}
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row relative">
          {/* Left/Main: Code Editor (shown in 'code' or 'split' view) */}
          {(viewMode === 'code' || viewMode === 'split') && (
            <div
              className={`flex flex-col bg-slate-950 overflow-hidden ${
                viewMode === 'split' ? 'w-full md:w-1/2 border-r border-slate-800' : 'w-full'
              }`}
            >
              {/* Code Editor Header Helper */}
              <div className="h-7 bg-slate-950 px-4 border-b border-slate-900 flex items-center justify-between text-[11px] text-slate-500 select-none">
                <span className="flex items-center space-x-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                  <span>可直接修改下方代码，编辑后点击【编译并运行】或快捷键 Ctrl+S / ⌘S</span>
                </span>
                <span className="font-mono text-[10px]">
                  行: {lines.length} | 字符: {currentCode.length}
                </span>
              </div>

              {/* Code Textarea with Synchronized Line Numbers */}
              <div className="flex-1 flex overflow-hidden font-mono text-xs sm:text-[13px] relative bg-slate-950">
                {/* Line Numbers Column */}
                <div
                  ref={lineNumbersRef}
                  className="w-12 bg-slate-950/80 border-r border-slate-800/80 py-4 px-2 text-right text-slate-600 select-none shrink-0 font-mono text-[11px] leading-relaxed overflow-hidden"
                >
                  {lines.map((_, i) => (
                    <div key={i} className="h-5 flex items-center justify-end">
                      {i + 1}
                    </div>
                  ))}
                </div>

                {/* Editable Code Textarea */}
                <textarea
                  ref={textareaRef}
                  value={currentCode}
                  onChange={(e) => handleCodeChange(e.target.value)}
                  onKeyDown={handleKeyDown}
                  onScroll={handleScroll}
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  autoCorrect="off"
                  className={`flex-1 p-4 bg-transparent text-slate-100 font-mono text-xs sm:text-[13px] leading-relaxed resize-none outline-none selection:bg-emerald-600/30 caret-emerald-400 ${
                    wordWrap ? 'whitespace-pre-wrap break-words' : 'whitespace-pre overflow-x-auto'
                  }`}
                  placeholder="// 请在此输入或编辑代码..."
                />
              </div>
            </div>
          )}

          {/* Right: Live Sandbox Preview (shown in 'split' or 'preview' view) */}
          {(viewMode === 'split' || viewMode === 'preview') && (
            <div
              className={`flex flex-col bg-slate-900/60 overflow-hidden ${
                viewMode === 'split' ? 'w-full md:w-1/2' : 'w-full'
              }`}
            >
              {/* Preview Bar */}
              <div className="h-9 bg-slate-900 border-b border-slate-800 px-3 flex items-center justify-between shrink-0 select-none">
                <div className="flex items-center space-x-2 text-xs">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  <span className="font-semibold text-white">沙箱实时运行效果</span>
                  <span className="text-[10px] text-slate-400 hidden sm:inline">
                    (修改代码后按 Ctrl+S 即可重新打包运行)
                  </span>
                </div>

                <div className="flex items-center space-x-1.5">
                  {/* Device toggle */}
                  <div className="flex items-center bg-slate-950 border border-slate-800 rounded p-0.5 text-xs">
                    <button
                      onClick={() => setPreviewDevice('desktop')}
                      className={`p-1 rounded cursor-pointer ${
                        previewDevice === 'desktop' ? 'bg-slate-800 text-white' : 'text-slate-400'
                      }`}
                      title="桌面全宽视图"
                    >
                      <Monitor className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => setPreviewDevice('mobile')}
                      className={`p-1 rounded cursor-pointer ${
                        previewDevice === 'mobile' ? 'bg-slate-800 text-white' : 'text-slate-400'
                      }`}
                      title="移动端仿真视图"
                    >
                      <Smartphone className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Reload Preview button */}
                  <button
                    onClick={handleReloadPreview}
                    className="p-1 text-slate-400 hover:text-white hover:bg-slate-800 rounded transition cursor-pointer"
                    title="重新加载当前沙箱"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Iframe Container */}
              <div className="flex-1 bg-slate-950 flex items-center justify-center overflow-hidden p-2">
                <div
                  className={`w-full h-full bg-slate-950 rounded-xl overflow-hidden shadow-xl border border-slate-800 transition-all ${
                    previewDevice === 'mobile' ? 'max-w-[375px] max-h-[667px]' : 'max-w-full'
                  }`}
                >
                  <iframe
                    ref={previewIframeRef}
                    key={previewKey}
                    srcDoc={probedPreviewHtml}
                    title="Vibe Code Live Preview"
                    sandbox="allow-scripts allow-modals allow-same-origin"
                    className="w-full h-full border-none bg-[#090d16]"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ===================== Modal Footer ===================== */}
        <div className="h-11 bg-slate-900/90 border-t border-slate-800 px-4 flex items-center justify-between text-[11px] text-slate-400 shrink-0 select-none">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block"></span>
            <span>在线编译引擎：已就绪</span>
            <span className="hidden sm:inline text-slate-600">|</span>
            <span className="hidden sm:inline text-slate-400">
              按 <kbd className="px-1 py-0.5 bg-slate-800 text-slate-200 rounded border border-slate-700 font-mono">Ctrl+S</kbd> 随时重新编译并生效
            </span>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={() => onExportHtml(currentBundleHtml)}
              className="hover:text-emerald-400 transition cursor-pointer"
              title="下载当前编辑的单文件 HTML"
            >
              导出为单文件 HTML
            </button>
            <span>•</span>
            <button
              onClick={() => onExportZip(editorFiles)}
              className="text-emerald-400 font-semibold hover:underline transition cursor-pointer"
              title="下载完整多文件工程 ZIP 包"
            >
              下载完整 ZIP 包
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SourceCodeEditorModal(props: SourceCodeEditorModalProps) {
  if (!props.isOpen) return null;
  return <SourceCodeEditorContent {...props} />;
}
