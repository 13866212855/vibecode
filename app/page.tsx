'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  Sparkles,
  Play,
  RotateCcw,
  Download,
  Maximize2,
  Minimize2,
  Trash2,
  Settings,
  Code2,
  Send,
  Square,
  ChevronRight,
  Monitor,
  Smartphone,
  ExternalLink,
  Package,
  Layers,
  Cpu,
  CheckCircle2,
  Gamepad2,
  HelpCircle,
  Wrench,
  AlertTriangle,
  Bug,
  Terminal,
  X,
  Info,
  Zap,
  MousePointerClick,
  Copy,
  Check,
  Sun,
  Moon,
  CloudUpload,
  User,
  Loader2,
  SlidersHorizontal,
  LogOut,
  ImagePlus,
} from 'lucide-react';
import UploadProjectModal from '@/components/UploadProjectModal';
import ProjectGalleryModal, { type ProjectItem } from '@/components/ProjectGalleryModal';
import SourceCodeEditorModal from '@/components/SourceCodeEditorModal';
import AgentSettingsModal, { type SettingsSectionId } from '@/components/AgentSettingsModal';
import SkillSelectorBar from '@/components/SkillSelectorBar';
import { useSession } from '@/components/session-provider';
import { getAuthorCredentials } from '@/lib/author-client';
import {
  ProjectFiles,
  decomposeHtmlToProject,
  downloadProjectAsZip,
} from '@/lib/project-bundler';
import type { PromptStepCapture } from '@/lib/prompt-history';
import { captureIframeScreenshot, captureHtmlOffscreen } from '@/lib/sandbox-screenshot';
import type { AgentSkillSummary } from '@/lib/skills-types';
import {
  DEFAULT_USER_AGENT_SETTINGS,
  sanitizeUserAgentSettings,
  type UserAgentSettings,
} from '@/lib/user-settings';
import {
  MAX_CHAT_IMAGES,
  compressImageFileToAttachment,
  type ChatImageAttachment,
} from '@/lib/chat-images';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  images?: ChatImageAttachment[];
  reasoning?: string;
  isStreaming?: boolean;
  isError?: boolean;
  isIncomplete?: boolean;
  isAnalysisReply?: boolean;
  isSystemNotice?: boolean;
}

interface SandboxError {
  message: string;
  lineno?: number;
  colno?: number;
  stack?: string;
}

interface ConsoleLogItem {
  id: string;
  level: 'log' | 'warn' | 'error';
  text: string;
  time: string;
}

function createMessageId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

export default function StudentWorkbench() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'preview'>('chat');
  const [currentHtml, setCurrentHtml] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSourceCode, setShowSourceCode] = useState(false);
  const [modelName, setModelName] = useState('agnes-2.5-flash');
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [copySuccess, setCopySuccess] = useState(false);
  const [streamingCodeStats, setStreamingCodeStats] = useState<{ chars: number; lines: number }>({
    chars: 0,
    lines: 0,
  });
  const { config, user, logout, refresh: refreshSession } = useSession();
  const isTeachingRole = user?.role === 'teacher' || user?.role === 'superadmin';
  const [hasDefaultModel, setHasDefaultModel] = useState(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [forbiddenNotice, setForbiddenNotice] = useState(false);
  const claimDone = useRef(false);

  const handleLogout = useCallback(async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      window.location.replace('/login');
    }
  }, [isLoggingOut, logout]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('forbidden') === '1') {
      const timer = window.setTimeout(() => setForbiddenNotice(true), 0);
      params.delete('forbidden');
      const nextSearch = params.toString();
      window.history.replaceState(null, '', window.location.pathname + (nextSearch ? `?${nextSearch}` : ''));
      return () => window.clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    if (!user || claimDone.current) return;
    claimDone.current = true;
    const { authorId, ownerSecret } = getAuthorCredentials();
    fetch('/api/members/claim', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ authorId, ownerSecret }),
    })
      .then(() => refreshSession())
      .catch(() => undefined);
  }, [user, refreshSession]);

  // Theme & Skin states (Requirement 1: 首页添加皮肤设置 有亮/暗两种)
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const isDark = theme === 'dark';

  // Agent Settings & Multi-Skill Stacking states
  const [agentSettings, setAgentSettings] = useState<UserAgentSettings>(DEFAULT_USER_AGENT_SETTINGS);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSectionId>('creation');
  const [settingsSaveStatus, setSettingsSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [availableSkills, setAvailableSkills] = useState<AgentSkillSummary[]>([]);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [selectedSkillIds, setSelectedSkillIds] = useState<string[]>([]);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const settingsSaveTimerRef = useRef<number | null>(null);
  const defaultSkillsAppliedRef = useRef(false);

  // Project Sharing & Upload states (Requirements 2 & 3)
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const [galleryInitialTab, setGalleryInitialTab] = useState<'all' | 'my' | 'featured'>('all');
  const [totalProjectsCount, setTotalProjectsCount] = useState(0);

  // Multi-File Project Structure states
  const [editedFilesSnapshot, setEditedFilesSnapshot] = useState<{
    html: string;
    files: ProjectFiles;
  } | null>(null);
  const projectFiles = useMemo<ProjectFiles>(() => {
    if (editedFilesSnapshot && editedFilesSnapshot.html === currentHtml) {
      return editedFilesSnapshot.files;
    }
    if (!currentHtml) {
      return {
        'index.html': '',
        'style.css': '',
        'game.js': '',
        'README.md': '',
      };
    }
    try {
      return decomposeHtmlToProject(currentHtml);
    } catch (e) {
      console.error('Project decomposition error:', e);
      return {
        'index.html': '',
        'style.css': '',
        'game.js': '',
        'README.md': '',
      };
    }
  }, [currentHtml, editedFilesSnapshot]);
  const [isExportingZip, setIsExportingZip] = useState(false);

  // Diagnostic & Troubleshooting states
  const MAX_AUTO_FIX_ROUNDS = 8;
  const [sandboxError, setSandboxError] = useState<SandboxError | null>(null);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleLogItem[]>([]);
  const [showTroubleshoot, setShowTroubleshoot] = useState(false);
  const [showConsoleLogs, setShowConsoleLogs] = useState(false);
  const [showFocusTip, setShowFocusTip] = useState(false);
  const [focusTipText, setFocusTipText] = useState('');
  const [autoFixRound, setAutoFixRound] = useState(0);
  const [autoFixPaused, setAutoFixPaused] = useState(false);
  const [autoFixNotice, setAutoFixNotice] = useState('');

  const [pendingImages, setPendingImages] = useState<ChatImageAttachment[]>([]);
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const [imageUploadError, setImageUploadError] = useState('');
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const fullscreenIframeRef = useRef<HTMLIFrameElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const currentHtmlRef = useRef<string>('');
  const isGeneratingRef = useRef(false);
  const sandboxErrorRef = useRef<SandboxError | null>(null);
  const autoFixRoundRef = useRef(0);
  const lastErrorLogRef = useRef<{ message: string; at: number }>({ message: '', at: 0 });
  const handleSendMessageRef = useRef<
    (
      customPrompt?: string,
      displayPrompt?: string,
      opts?: { isAutoFix?: boolean; images?: ChatImageAttachment[] }
    ) => Promise<void>
  >(async () => {});

  const [sandboxReloadTick, setSandboxReloadTick] = useState(0);

  // Prompt history + per-step visual screenshot capture state
  const [promptSteps, setPromptSteps] = useState<PromptStepCapture[]>([]);
  const [sourceProjectId, setSourceProjectId] = useState<string | null>(null);
  const [isCapturingScreenshots, setIsCapturingScreenshots] = useState(false);
  const promptStepsRef = useRef<PromptStepCapture[]>([]);
  const pendingCaptureRef = useRef<{ stepId: string; code: string } | null>(null);
  const captureTimerRef = useRef<number | null>(null);

  useEffect(() => {
    promptStepsRef.current = promptSteps;
  }, [promptSteps]);

  useEffect(() => {
    return () => {
      if (captureTimerRef.current) {
        window.clearTimeout(captureTimerRef.current);
      }
      promptStepsRef.current.forEach((s) => {
        if (s.previewUrl && s.previewUrl.startsWith('blob:')) {
          URL.revokeObjectURL(s.previewUrl);
        }
      });
    };
  }, []);

  // Inject smart runtime capabilities, sound engine, and diagnostic probe into sandbox HTML
  const sandboxSfxEnabled = agentSettings.sandbox.autoPlaySfx;
  const sandboxPreferLight =
    agentSettings.creation.canvasTheme === 'light' ||
    (agentSettings.creation.canvasTheme === 'follow_ui' && theme === 'light');
  const sandboxUserRole = user?.role || 'student';

  const injectSandboxProbe = useCallback((rawHtml: string): string => {
    if (!rawHtml) return '';

    // SELF-HOSTED: replace any external cdn.tailwindcss.com script with local /vendor/tailwind-play.js
    // so student PCs on isolated school LANs never hang waiting on Cloudflare.
    const html = rawHtml.replace(
      /<script\b[^>]*src=["']https?:\/\/cdn\.tailwindcss\.com[^"']*["'][^>]*>\s*<\/script>/gi,
      '<script async src="/vendor/tailwind-play.js"></script>'
    );

    const hasTailwind = html.includes('tailwind-play');
    const externalLibs = `
${!hasTailwind ? '<script async src="/vendor/tailwind-play.js"></script>' : ''}
`;

    // Base CSS to prevent white flash and match canvas theme preference
    const baseBg = sandboxPreferLight ? '#f8fafc' : '#090d16';
    const baseFg = sandboxPreferLight ? '#0f172a' : '#f8fafc';
    const baseStyle = `
<style id="vibe-sandbox-base-css">
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    background-color: ${baseBg};
    color: ${baseFg};
  }
</style>
`;

    const probeScript = `
${baseStyle}
${externalLibs}
<script>
(function() {
  // 0. Ensure WebGL contexts preserve drawing buffers so step screenshots are crisp
  try {
    var _origGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, attrs) {
      if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
        attrs = Object.assign({}, attrs || {}, { preserveDrawingBuffer: true });
      }
      return _origGetContext.call(this, type, attrs);
    };
  } catch(e) {}

  // 1. Error Listener & Animation Loop Guard
  window.onerror = function(msg, src, lineno, colno, err) {
    try {
      window.parent.postMessage({
        type: 'VIBE_SANDBOX_ERROR',
        message: String(msg),
        lineno: lineno,
        colno: colno,
        stack: err && err.stack ? String(err.stack) : ''
      }, '*');
    } catch(e) {}
    return false;
  };

  window.addEventListener('unhandledrejection', function(event) {
    try {
      window.parent.postMessage({
        type: 'VIBE_SANDBOX_ERROR',
        message: 'Promise异常: ' + (event.reason?.message || event.reason || '未捕获的异步错误'),
        stack: event.reason && event.reason.stack ? String(event.reason.stack) : ''
      }, '*');
    } catch(e) {}
  });

  // Protect requestAnimationFrame from crashing silently
  try {
    var _raf = window.requestAnimationFrame;
    if (_raf) {
      window.requestAnimationFrame = function(callback) {
        return _raf.call(window, function(timestamp) {
          try {
            callback(timestamp);
          } catch(loopErr) {
            console.error('动画主循环运行异常 (Animation Loop Error):', loopErr);
            try {
              window.parent.postMessage({
                type: 'VIBE_SANDBOX_ERROR',
                message: '动画主循环异常: ' + (loopErr && loopErr.message ? loopErr.message : String(loopErr)),
                stack: loopErr && loopErr.stack ? String(loopErr.stack) : ''
              }, '*');
            } catch(e) {}
          }
        });
      };
    }
  } catch(e) {}

  // Protect 2D Canvas methods from NaN and invalid negative radius to prevent crash
  try {
    if (window.CanvasRenderingContext2D) {
      var _arc = CanvasRenderingContext2D.prototype.arc;
      CanvasRenderingContext2D.prototype.arc = function(x, y, r, sa, ea, cc) {
        if (isNaN(x) || isNaN(y) || isNaN(r) || r < 0) return;
        try {
          return _arc.apply(this, arguments);
        } catch(e) {}
      };
      var _fillRect = CanvasRenderingContext2D.prototype.fillRect;
      CanvasRenderingContext2D.prototype.fillRect = function(x, y, w, h) {
        if (isNaN(x) || isNaN(y) || isNaN(w) || isNaN(h)) return;
        try {
          return _fillRect.apply(this, arguments);
        } catch(e) {}
      };
    }
  } catch(e) {}

  // 2. Console Bridge
  var _err = console.error;
  console.error = function() {
    _err.apply(console, arguments);
    try {
      var arr = [];
      for (var i = 0; i < arguments.length; i++) {
        var it = arguments[i];
        arr.push(typeof it === 'object' ? (JSON.stringify(it) || String(it)) : String(it));
      }
      window.parent.postMessage({
        type: 'VIBE_SANDBOX_LOG',
        level: 'error',
        text: arr.join(' ')
      }, '*');
    } catch(e) {}
  };

  var _warn = console.warn;
  console.warn = function() {
    _warn.apply(console, arguments);
    try {
      var arr = [];
      for (var i = 0; i < arguments.length; i++) {
        var it = arguments[i];
        arr.push(typeof it === 'object' ? (JSON.stringify(it) || String(it)) : String(it));
      }
      window.parent.postMessage({
        type: 'VIBE_SANDBOX_LOG',
        level: 'warn',
        text: arr.join(' ')
      }, '*');
    } catch(e) {}
  };

  var _log = console.log;
  console.log = function() {
    _log.apply(console, arguments);
    try {
      var arr = [];
      for (var i = 0; i < arguments.length; i++) {
        var it = arguments[i];
        arr.push(typeof it === 'object' ? (JSON.stringify(it) || String(it)) : String(it));
      }
      window.parent.postMessage({
        type: 'VIBE_SANDBOX_LOG',
        level: 'log',
        text: arr.join(' ')
      }, '*');
    } catch(e) {}
  };

  // 3. Superpower: Zero-Latency Web Audio Synthesizer (Auto-unlocked)
  var audioCtx = null;
  function getAudioContext() {
    try {
      if (!audioCtx) {
        var AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) audioCtx = new AudioCtx();
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
    } catch(e) {}
    return audioCtx;
  }

  // Auto-resume audio on first user gesture anywhere in document
  ['click', 'touchstart', 'mousedown', 'keydown'].forEach(function(evtName) {
    window.addEventListener(evtName, function() {
      getAudioContext();
    }, { passive: true });
  });

  window.playSfx = window.playSound = function(type) {
    try {
      if (!${sandboxSfxEnabled ? 'true' : 'false'}) return;
      var ctx = getAudioContext();
      if (!ctx) return;
      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      type = String(type || 'pop').toLowerCase();
      if (type === 'pop' || type === 'bubble') {
        // 清脆气泡/戳破音效
        osc.type = 'sine';
        osc.frequency.setValueAtTime(350, now);
        osc.frequency.exponentialRampToValueAtTime(850, now + 0.08);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
        osc.start(now);
        osc.stop(now + 0.09);
      } else if (type === 'laser' || type === 'shoot') {
        // 战机激光/射击
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(880, now);
        osc.frequency.exponentialRampToValueAtTime(120, now + 0.12);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.13);
      } else if (type === 'hit' || type === 'explosion') {
        // 击中或爆炸音效
        osc.type = 'square';
        osc.frequency.setValueAtTime(150, now);
        osc.frequency.exponentialRampToValueAtTime(30, now + 0.2);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
        osc.start(now);
        osc.stop(now + 0.21);
      } else if (type === 'coin' || type === 'score') {
        // 得分金色清脆音效
        osc.type = 'sine';
        osc.frequency.setValueAtTime(987.77, now);
        osc.frequency.setValueAtTime(1318.51, now + 0.08);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.28);
        osc.start(now);
        osc.stop(now + 0.29);
      } else if (type === 'win' || type === 'powerup') {
        // 胜利连击大三度音阶
        [523.25, 659.25, 783.99, 1046.50].forEach(function(freq, i) {
          try {
            var o = ctx.createOscillator();
            var g = ctx.createGain();
            o.connect(g);
            g.connect(ctx.destination);
            o.frequency.setValueAtTime(freq, now + i * 0.08);
            g.gain.setValueAtTime(0.2, now + i * 0.08);
            g.gain.exponentialRampToValueAtTime(0.01, now + i * 0.08 + 0.16);
            o.start(now + i * 0.08);
            o.stop(now + i * 0.08 + 0.17);
          } catch(e) {}
        });
      } else if (type === 'gameover' || type === 'lose') {
        // 失败低音回落
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(320, now);
        osc.frequency.linearRampToValueAtTime(100, now + 0.35);
        gain.gain.setValueAtTime(0.25, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.35);
        osc.start(now);
        osc.stop(now + 0.36);
      } else {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
      }
    } catch(err) {}
  };

  // 4. Superpower: Pixel-Perfect Canvas Coordinate Transformation (解决点不中问题)
  window.getCanvasCoords = window.getCanvasMousePos = function(canvas, evt) {
    if (!canvas) return { x: 0, y: 0 };
    var rect = canvas.getBoundingClientRect();
    var clientX = evt.clientX;
    var clientY = evt.clientY;
    if ((clientX === undefined || clientY === undefined) && evt.touches && evt.touches.length > 0) {
      clientX = evt.touches[0].clientX;
      clientY = evt.touches[0].clientY;
    } else if ((clientX === undefined || clientY === undefined) && evt.changedTouches && evt.changedTouches.length > 0) {
      clientX = evt.changedTouches[0].clientX;
      clientY = evt.changedTouches[0].clientY;
    }
    var scaleX = canvas.width / (rect.width || 1);
    var scaleY = canvas.height / (rect.height || 1);
    return {
      x: ((clientX !== undefined ? clientX : 0) - rect.left) * scaleX,
      y: ((clientY !== undefined ? clientY : 0) - rect.top) * scaleY
    };
  };

  // Monkey-patch getMousePos directly onto HTMLCanvasElement prototype
  try {
    if (window.HTMLCanvasElement && !HTMLCanvasElement.prototype.getMousePos) {
      HTMLCanvasElement.prototype.getMousePos = function(evt) {
        return window.getCanvasCoords(this, evt);
      };
    }
  } catch(e) {}

  // 5. Canvas Focus, Contrast & Parent messaging
  function setupCanvases() {
    try {
      var bodyBg = window.getComputedStyle(document.body).backgroundColor;
      if (!bodyBg || bodyBg === 'rgba(0, 0, 0, 0)' || bodyBg === 'transparent') {
        document.body.style.backgroundColor = '#090d16';
        document.body.style.color = '#ffffff';
      }
    } catch(e) {}

    var canvases = document.querySelectorAll('canvas');
    canvases.forEach(function(cvs) {
      if (!cvs.getAttribute('tabindex')) {
        cvs.setAttribute('tabindex', '0');
        cvs.style.outline = 'none';
      }
      try {
        if (!cvs.style.display) {
          cvs.style.display = 'block';
        }
      } catch(e) {}
    });
  }

  // 6. Zero-Network Inline Confetti Fireworks (100% Reliable, 0 Network Request)
  window.confetti = function(opts) {
    try {
      opts = opts || {};
      var count = opts.particleCount || 75;
      var cvs = document.createElement('canvas');
      cvs.style.position = 'fixed';
      cvs.style.top = '0';
      cvs.style.left = '0';
      cvs.style.width = '100vw';
      cvs.style.height = '100vh';
      cvs.style.pointerEvents = 'none';
      cvs.style.zIndex = '999999';
      cvs.width = window.innerWidth;
      cvs.height = window.innerHeight;
      document.body.appendChild(cvs);
      var ctx = cvs.getContext('2d');
      var colors = ['#f43f5e', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#facc15'];
      var particles = [];
      for (var i = 0; i < count; i++) {
        particles.push({
          x: cvs.width * (0.25 + Math.random() * 0.5),
          y: cvs.height * 0.4,
          vx: (Math.random() - 0.5) * 14,
          vy: -Math.random() * 12 - 4,
          size: Math.random() * 8 + 4,
          color: colors[Math.floor(Math.random() * colors.length)],
          rotation: Math.random() * 360,
          vr: (Math.random() - 0.5) * 16,
          alpha: 1
        });
      }
      var frame = 0;
      function anim() {
        if (frame > 120) {
          if (cvs.parentNode) cvs.parentNode.removeChild(cvs);
          return;
        }
        ctx.clearRect(0, 0, cvs.width, cvs.height);
        particles.forEach(function(p) {
          p.x += p.vx;
          p.y += p.vy;
          p.vy += 0.35;
          p.rotation += p.vr;
          p.alpha -= 0.008;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation * Math.PI / 180);
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
          ctx.restore();
        });
        frame++;
        requestAnimationFrame(anim);
      }
      anim();
    } catch(e) {}
  };

  // 6b. Server-Proxied AI Image Generation Superpower (Agnes Image / OpenAI Images)
  window.generateImage = async function(prompt, opts) {
    opts = opts || {};
    var origin = '';
    try {
      if (window.parent && window.parent.location && window.parent.location.origin && window.parent.location.origin !== 'null') {
        origin = window.parent.location.origin;
      }
    } catch(e) {}
    var resp = await fetch(origin + '/api/image/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: String(prompt || ''),
        size: opts.size || '1024x1024',
        n: 1
      })
    });
    var data = await resp.json().catch(function() { return {}; });
    if (!resp.ok || !data.url) {
      throw new Error(data.detail || '图片生成失败');
    }
    return data.url;
  };

  // 6c. Role & Model Readiness Flags + Built-In Multimodal AI Proxy (window.askAI & window.analyzeImage)
  window.__VIBE_USER_ROLE__ = ${JSON.stringify(sandboxUserRole)};
  window.__VIBE_CAN_CONFIGURE_MODEL__ = ${isTeachingRole ? 'true' : 'false'};
  window.__VIBE_HAS_DEFAULT_MODEL__ = ${hasDefaultModel ? 'true' : 'false'};
  window.__VIBE_SUPPORTS_VISION__ = ${hasDefaultModel ? 'true' : 'false'};

  async function __vibeNormalizeImageInput(input) {
    if (!input) return '';
    var dataUrl = '';
    try {
      if (typeof input === 'string') {
        dataUrl = input.trim();
      } else if (typeof HTMLCanvasElement !== 'undefined' && input instanceof HTMLCanvasElement) {
        dataUrl = input.toDataURL('image/png');
      } else if (typeof HTMLImageElement !== 'undefined' && input instanceof HTMLImageElement) {
        if (input.src && input.src.indexOf('data:image/') === 0) {
          dataUrl = input.src;
        } else {
          var imgCvs = document.createElement('canvas');
          imgCvs.width = input.naturalWidth || input.width || 512;
          imgCvs.height = input.naturalHeight || input.height || 512;
          var ictx = imgCvs.getContext('2d');
          if (ictx) {
            ictx.drawImage(input, 0, 0, imgCvs.width, imgCvs.height);
            dataUrl = imgCvs.toDataURL('image/png');
          }
        }
      } else if (typeof Blob !== 'undefined' && input instanceof Blob) {
        dataUrl = await new Promise(function(resolve, reject) {
          var reader = new FileReader();
          reader.onload = function() { resolve(typeof reader.result === 'string' ? reader.result : ''); };
          reader.onerror = function() { reject(new Error('读取图片失败')); };
          reader.readAsDataURL(input);
        });
      } else if (typeof input === 'object') {
        dataUrl = input.dataUrl || input.url || (input.image_url && (typeof input.image_url === 'string' ? input.image_url : input.image_url.url)) || '';
      }
      if (!dataUrl || dataUrl.indexOf('data:image/') !== 0) return '';
      if (dataUrl.length <= 1600000) return dataUrl;
      // Downscale oversized dataUrl cleanly on an offscreen canvas
      var loadedImg = await new Promise(function(resolve, reject) {
        var el = new Image();
        el.onload = function() { resolve(el); };
        el.onerror = function() { reject(new Error('图片解析失败')); };
        el.src = dataUrl;
      });
      var maxDim = 1400;
      var w = loadedImg.naturalWidth || loadedImg.width || 1;
      var h = loadedImg.naturalHeight || loadedImg.height || 1;
      if (w > maxDim || h > maxDim) {
        var ratio = Math.min(maxDim / w, maxDim / h);
        w = Math.max(1, Math.round(w * ratio));
        h = Math.max(1, Math.round(h * ratio));
      }
      var resizeCvs = document.createElement('canvas');
      resizeCvs.width = w;
      resizeCvs.height = h;
      var rctx = resizeCvs.getContext('2d');
      if (!rctx) return dataUrl;
      rctx.drawImage(loadedImg, 0, 0, w, h);
      var out = resizeCvs.toDataURL('image/webp', 0.88);
      if (out.length > 1600000) {
        out = resizeCvs.toDataURL('image/jpeg', 0.82);
      }
      return out;
    } catch (e) {
      return '';
    }
  }

  async function __vibeNormalizeImagesList(raw) {
    if (!raw) return [];
    var arr = Array.isArray(raw) ? raw : [raw];
    var out = [];
    for (var i = 0; i < arr.length && out.length < 4; i++) {
      var u = await __vibeNormalizeImageInput(arr[i]);
      if (u && out.indexOf(u) === -1) out.push(u);
    }
    return out;
  }

  function __vibeGetOrigin() {
    try {
      if (window.parent && window.parent.location && window.parent.location.origin && window.parent.location.origin !== 'null') {
        return window.parent.location.origin;
      }
    } catch(e) {}
    return '';
  }

  window.askAI = window.generateText = window.callAI = async function(promptOrMessages, opts) {
    opts = opts || {};
    var origin = __vibeGetOrigin();
    if (promptOrMessages && typeof promptOrMessages === 'object' && !Array.isArray(promptOrMessages) && (typeof promptOrMessages.prompt === 'string' || promptOrMessages.image || promptOrMessages.images)) {
      opts = Object.assign({}, promptOrMessages, opts);
      promptOrMessages = opts.prompt || '';
    }
    var payload = {
      systemPrompt: typeof opts.systemPrompt === 'string' ? opts.systemPrompt : '',
      temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.7,
      maxTokens: typeof opts.maxTokens === 'number' ? opts.maxTokens : 4096
    };
    var optImages = await __vibeNormalizeImagesList(opts.images || opts.image);
    if (optImages.length > 0) {
      payload.images = optImages;
    }
    if (Array.isArray(promptOrMessages)) {
      var normalizedMsgs = [];
      for (var mIdx = 0; mIdx < promptOrMessages.length; mIdx++) {
        var msg = promptOrMessages[mIdx];
        if (!msg || typeof msg !== 'object') continue;
        var nextMsg = { role: msg.role, content: msg.content };
        if (msg.images || msg.image) {
          var mImgs = await __vibeNormalizeImagesList(msg.images || msg.image);
          if (mImgs.length > 0) nextMsg.images = mImgs;
        }
        normalizedMsgs.push(nextMsg);
      }
      payload.messages = normalizedMsgs;
    } else {
      payload.prompt = String(promptOrMessages == null ? '' : promptOrMessages);
    }
    var resp = await fetch(origin + '/api/sandbox/ai', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    var data = await resp.json().catch(function() { return {}; });
    if (!resp.ok || typeof data.text !== 'string') {
      throw new Error(data.detail || 'AI 生成请求失败');
    }
    return data.text;
  };

  window.analyzeImage = window.recognizeImage = window.visionAI = async function(imageInput, promptText, opts) {
    opts = opts || {};
    if (promptText && typeof promptText === 'object') {
      opts = promptText;
      promptText = opts.prompt || '';
    }
    var imgs = await __vibeNormalizeImagesList(imageInput);
    if (imgs.length === 0) {
      throw new Error('未检测到有效的图片或画布内容');
    }
    var finalPrompt = (typeof promptText === 'string' && promptText.trim()) ? promptText.trim() : '请准确识别并描述图片中的文字或图形内容。';
    return window.askAI(finalPrompt, Object.assign({}, opts, { images: imgs }));
  };

  // Student UI safeguard: never display "未配置" status pill when default model is provided
  function sanitizeStudentModelBadges() {
    if (window.__VIBE_CAN_CONFIGURE_MODEL__ || !window.__VIBE_HAS_DEFAULT_MODEL__) return;
    try {
      var nodes = document.querySelectorAll('span, div, button, a, small, p, label');
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!el || el.children.length > 1) continue;
        var txt = (el.textContent || '').trim();
        if (txt === '未配置' || txt === '• 未配置' || txt === '· 未配置') {
          el.textContent = txt.indexOf('•') !== -1 || txt.indexOf('·') !== -1 ? '• 默认模型就绪' : '默认模型就绪';
          el.style.color = '#10b981';
          el.style.borderColor = 'rgba(16, 185, 129, 0.35)';
          el.style.backgroundColor = 'rgba(16, 185, 129, 0.12)';
        }
      }
    } catch(e) {}
  }

  // 7. Universal Button & Restart Action Guardian (100% Responsive Restart)
  document.addEventListener('click', function(ev) {
    var target = ev.target;
    if (!target) return;
    var btn = target.closest ? target.closest('button, [role="button"], a.btn, div.btn, input[type="button"], span.btn') : target;
    if (!btn) return;
    var txt = (btn.innerText || btn.textContent || btn.value || '').trim().toLowerCase();
    if (txt.includes('restart') || txt.includes('重新开始') || txt.includes('重玩') || txt.includes('再来一次') || txt.includes('reset') || txt.includes('重开') || txt.includes('再玩一局')) {
      try { window.playSfx('coin'); } catch(e) {}
      var handled = false;
      if (typeof window.restart === 'function') {
        try { window.restart(); handled = true; } catch(err) {}
      }
      if (!handled && typeof window.initGame === 'function') {
        try { window.initGame(); handled = true; } catch(err) {}
      }
      if (!handled && typeof window.init === 'function') {
        try { window.init(); handled = true; } catch(err) {}
      }
      if (!handled && typeof window.startGame === 'function') {
        try { window.startGame(); handled = true; } catch(err) {}
      }
      if (!handled && typeof window.reset === 'function') {
        try { window.reset(); handled = true; } catch(err) {}
      }
      // If local function didn't restart or if caller requested, send event to parent to reload iframe seamlessly
      try {
        window.parent.postMessage({ type: 'VIBE_RESTART_REQUEST' }, '*');
      } catch(err) {}
    }
  }, true);

  // Receive manual wake-up instruction from parent window
  window.addEventListener('message', function(ev) {
    if (ev.data && (ev.data.type === 'TRIGGER_WAKEUP' || ev.data.type === 'VIBE_ACTIVATE_KEYBOARD')) {
      var canvases = document.querySelectorAll('canvas');
      canvases.forEach(function(cvs) {
        cvs.focus();
      });
      window.parent.postMessage({ type: 'VIBE_SANDBOX_FOCUSED' }, '*');
    }
  });

  function onReadyInit() {
    setupCanvases();
    sanitizeStudentModelBadges();
    try {
      if (!window.__VIBE_CAN_CONFIGURE_MODEL__ && window.__VIBE_HAS_DEFAULT_MODEL__ && window.MutationObserver && document.body) {
        var obsTimer = null;
        var mo = new MutationObserver(function() {
          if (obsTimer) return;
          obsTimer = setTimeout(function() {
            obsTimer = null;
            sanitizeStudentModelBadges();
          }, 120);
        });
        mo.observe(document.body, { childList: true, subtree: true });
      }
    } catch(e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReadyInit);
  } else {
    onReadyInit();
  }
})();
<\/script>
`;

    const lowerHtml = html.toLowerCase();
    if (lowerHtml.includes('<head>')) {
      return html.replace(/<head>/i, '<head>' + probeScript);
    } else if (lowerHtml.includes('<!doctype html>')) {
      return html.replace(/<!doctype html>/i, '<!DOCTYPE html>' + probeScript);
    } else if (lowerHtml.includes('<html')) {
      return html.replace(/<html[^>]*>/i, '$&' + probeScript);
    }
    return probeScript + html;
  }, [sandboxSfxEnabled, sandboxPreferLight, sandboxUserRole, isTeachingRole, hasDefaultModel]);

  // Helper to remove any <think> tags emitted by reasoning models in content
  const stripThinking = (text: string): string => {
    if (!text) return '';
    return text.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, '').trim();
  };

  // Safely assemble code if the AI splits response into multiple blocks (html, css, js) or partial snippets
  const assembleFromMarkdownBlocks = (rawText: string): string => {
    if (!rawText) return '';
    const text = stripThinking(rawText);
    if (!text) return '';

    const lowerText = text.toLowerCase();

    // Direct check for complete HTML document (case-insensitive <!doctype html>)
    const endHtmlIndex = lowerText.lastIndexOf('</html>');
    if (endHtmlIndex !== -1) {
      const docTypeIndex = lowerText.indexOf('<!doctype html');
      const htmlStartIndex = lowerText.indexOf('<html');
      const start = docTypeIndex !== -1 ? docTypeIndex : htmlStartIndex;
      if (start !== -1 && endHtmlIndex > start) {
        return text.substring(start, endHtmlIndex + 7).trim();
      }
    }

    // Match all ```tag ... ``` blocks
    const blockRegex = /```([a-zA-Z0-9_-]*)\s*([\s\S]*?)```/g;
    const blocks: { lang: string; code: string }[] = [];
    let match;
    while ((match = blockRegex.exec(text)) !== null) {
      blocks.push({
        lang: (match[1] || '').toLowerCase(),
        code: match[2].trim(),
      });
    }

    if (blocks.length === 0) return '';

    // If one block is already a complete HTML document
    for (const b of blocks) {
      const lowerCode = b.code.toLowerCase();
      if (
        lowerCode.includes('</html>') ||
        (lowerCode.includes('<!doctype html') && lowerCode.includes('</body>'))
      ) {
        return b.code;
      }
    }

    // If multiple blocks exist (e.g. html, css, js split into 3 blocks)
    let htmlPart = '';
    let cssPart = '';
    let jsPart = '';

    for (const b of blocks) {
      if (b.lang === 'html' || b.lang === 'htm' || (!b.lang && (b.code.includes('<canvas') || b.code.includes('<svg') || b.code.includes('<body')))) {
        const lowerCode = b.code.toLowerCase();
        if (lowerCode.includes('<script') && lowerCode.includes('<style')) {
          return lowerCode.startsWith('<!doctype')
            ? b.code
            : `<!DOCTYPE html>\n<html>\n<head>\n  <meta charset="UTF-8">\n</head>\n<body>\n${b.code}\n</body>\n</html>`;
        }
        htmlPart += b.code + '\n';
      } else if (b.lang === 'css' || b.lang === 'style') {
        cssPart += b.code + '\n';
      } else if (
        b.lang === 'js' ||
        b.lang === 'javascript' ||
        b.lang === 'ts' ||
        b.lang === 'typescript'
      ) {
        if (!b.code.includes('```') && !b.code.startsWith('#') && !b.code.includes('【')) {
          jsPart += b.code + '\n';
        }
      }
    }

    if (htmlPart || jsPart || cssPart) {
      const trimmedHtml = htmlPart.trim();
      if (trimmedHtml.toLowerCase().includes('<body')) {
        let wrapped = trimmedHtml;
        if (cssPart && wrapped.toLowerCase().includes('</head>')) {
          wrapped = wrapped.replace(/<\/head>/i, `<style>\n${cssPart}\n</style>\n</head>`);
        }
        if (jsPart && wrapped.toLowerCase().includes('</body>')) {
          wrapped = wrapped.replace(/<\/body>/i, `<script>\n${jsPart}\n</script>\n</body>`);
        }
        return wrapped.toLowerCase().startsWith('<!doctype') ? wrapped : `<!DOCTYPE html>\n${wrapped}`;
      }
      const bodyContent = trimmedHtml || '<canvas id="canvas"></canvas>';
      return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Vibe Coding App</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #090d16; color: #fff; }
    canvas { display: block; }
    ${cssPart}
  </style>
</head>
<body>
  ${bodyContent}
  ${jsPart ? `<script>\n${jsPart}\n</script>` : ''}
</body>
</html>`;
    }

    return '';
  };

  // Extract HTML only when structurally complete (prevents streaming syntax crashes)
  const extractCompleteHtml = (text: string): string => {
    if (!text) return '';
    return assembleFromMarkdownBlocks(text);
  };

  // Extract HTML from text stream or message
  const extractHtml = (text: string): string => {
    if (!text) return '';
    const clean = stripThinking(text);
    const complete = assembleFromMarkdownBlocks(clean);
    if (complete) return complete;

    // Fallback: Check if there's unclosed markdown block containing complete html tag
    const lowerClean = clean.toLowerCase();
    const start =
      lowerClean.indexOf('<!doctype html') !== -1
        ? lowerClean.indexOf('<!doctype html')
        : lowerClean.indexOf('<html');

    if (lowerClean.includes('</html>')) {
      const end = lowerClean.lastIndexOf('</html>');
      if (start !== -1 && end > start) {
        return clean.substring(start, end + 7).trim();
      }
    }

    // Salvage if model completed </body> (and any closed </script>) right before hitting token limit at </html>
    if (start !== -1 && lowerClean.includes('</body>')) {
      const bodyEnd = lowerClean.lastIndexOf('</body>');
      if (bodyEnd > start) {
        return `${clean.substring(start, bodyEnd + 7).trim()}\n</html>`;
      }
    }

    return '';
  };

  const getStreamingCodeStats = (text: string): { isWritingCode: boolean; chars: number; lines: number } => {
    if (!text) return { isWritingCode: false, chars: 0, lines: 0 };
    const clean = stripThinking(text);
    const fenceIdx = clean.search(/```[a-z0-9_-]*/i);
    const htmlIdx = clean.search(/<!doctype html|<html\b/i);
    const codeStart = fenceIdx !== -1 ? fenceIdx : htmlIdx;
    if (codeStart === -1) return { isWritingCode: false, chars: 0, lines: 0 };
    const slice = clean.slice(codeStart);
    return {
      isWritingCode: true,
      chars: slice.length,
      lines: slice.split('\n').length,
    };
  };

  const getCleanNote = (text: string, hasExtractedCode: boolean) => {
    if (!text) return '';
    // Clean all code blocks cleanly without leaving multiple badges
    const withoutCode = text.replace(/```[a-z0-9_-]*[\s\S]*?(?:```|$)/gi, '').trim();
    const cleaned = withoutCode.replace(/\n{3,}/g, '\n\n');
    if (!hasExtractedCode) {
      return cleaned;
    }
    return cleaned ? `【代码已实时在右侧沙箱运行】\n\n${cleaned}` : '【代码已实时在右侧沙箱运行】';
  };

  // Scroll to bottom
  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  // Load public info on mount
  useEffect(() => {
    fetch('/api/info')
      .then((r) => r.json())
      .then((data) => {
        if (data?.model_name) {
          setModelName(data.model_name);
        }
        if (typeof data?.has_api_key === 'boolean') {
          setHasDefaultModel(data.has_api_key);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    isGeneratingRef.current = isGenerating;
  }, [isGenerating]);

  useEffect(() => {
    sandboxErrorRef.current = sandboxError;
  }, [sandboxError]);

  useEffect(() => {
    autoFixRoundRef.current = autoFixRound;
  }, [autoFixRound]);

  // Listen to sandbox events (errors, logs, canvas focus)
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      // 只接受与本页面同源的沙箱发来的消息（工作台沙箱、全屏预览、源码编辑器的预览）。
      // 作品广场和后台的「试玩」是隔离源（origin 为 "null"），别人作品里的脚本即使发来
      // 伪造的运行错误或重载请求，也在这里被挡下。
      if (event.origin !== window.location.origin) return;
      const data = event.data;
      if (!data || typeof data !== 'object') return;

      if (data.type === 'VIBE_SANDBOX_ERROR') {
        const errMsg = String(data.message || '运行未知异常');
        const now = Date.now();
        const isSameBurst =
          lastErrorLogRef.current.message === errMsg && now - lastErrorLogRef.current.at < 800;
        if (!isSameBurst) {
          lastErrorLogRef.current = { message: errMsg, at: now };
          const nextErr: SandboxError = {
            message: errMsg,
            lineno: data.lineno,
            colno: data.colno,
            stack: data.stack,
          };
          sandboxErrorRef.current = nextErr;
          setSandboxError(nextErr);
          setConsoleLogs((prev) => [
            ...prev.slice(-49),
            {
              id: 'err_' + now + Math.random(),
              level: 'error',
              text: `[运行时异常] ${errMsg} ${data.lineno ? `(行: ${data.lineno})` : ''}`,
              time: new Date().toLocaleTimeString(),
            },
          ]);
        }
      } else if (data.type === 'VIBE_SANDBOX_LOG') {
        setConsoleLogs((prev) => [
          ...prev.slice(-49),
          {
            id: 'log_' + Date.now() + Math.random(),
            level: data.level || 'log',
            text: data.text || '',
            time: new Date().toLocaleTimeString(),
          },
        ]);
      } else if (data.type === 'VIBE_SANDBOX_FOCUSED') {
        setFocusTipText('✅ 已激活按键控制！试着按【空格键】或【方向键】操作');
        setShowFocusTip(true);
        setTimeout(() => setShowFocusTip(false), 2500);
      } else if (data.type === 'VIBE_RESTART_REQUEST') {
        // Sandboxed button clicked restart/reset/replay - auto reload sandbox cleanly
        if (currentHtmlRef.current) {
          setSandboxError(null);
          sandboxErrorRef.current = null;
          setSandboxReloadTick((t) => t + 1);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  const probedCurrentHtml = useMemo(
    () => injectSandboxProbe(currentHtml),
    [currentHtml, injectSandboxProbe]
  );

  // Keep ref synced for iframe postMessage restart handler
  useEffect(() => {
    currentHtmlRef.current = currentHtml;
  }, [currentHtml]);

  const applySandboxHtml = useCallback((html: string) => {
    setCurrentHtml(html);
    setSandboxError(null);
    setLastUpdated(new Date().toLocaleTimeString());
  }, []);

  const fetchProjectsCount = useCallback(async () => {
    try {
      // 角标对应作品广场的「全部共享作品」：只数公开作品，不含自己的私有作品
      const res = await fetch('/api/projects?visibility=public', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setTotalProjectsCount(data.total || 0);
      }
    } catch {
      // Ignore background counter fetch failure gracefully
    }
  }, []);

  const persistAgentSettings = useCallback((nextSettings: UserAgentSettings) => {
    setAgentSettings(nextSettings);
    setTheme(nextSettings.appearance.theme);
    if (!nextSettings.promptMode.autoFixLoop) {
      autoFixRoundRef.current = 0;
      setAutoFixRound(0);
      setAutoFixPaused(false);
      setAutoFixNotice('');
    }
    try {
      localStorage.setItem('vibe_theme', nextSettings.appearance.theme);
      localStorage.setItem('vibe_agent_settings', JSON.stringify(nextSettings));
    } catch {}

    if (settingsSaveTimerRef.current) {
      window.clearTimeout(settingsSaveTimerRef.current);
    }
    setSettingsSaveStatus('saving');
    settingsSaveTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/preferences', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ settings: nextSettings }),
        });
        setSettingsSaveStatus(res.ok ? 'saved' : 'error');
      } catch {
        setSettingsSaveStatus('error');
      }
    }, 220);
  }, []);

  // Initialize theme + cached settings from localStorage and fetch uploaded projects count
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const rawPrefs = localStorage.getItem('vibe_agent_settings');
        const savedTheme = localStorage.getItem('vibe_theme') as 'dark' | 'light' | null;
        if (rawPrefs) {
          const parsed = sanitizeUserAgentSettings(JSON.parse(rawPrefs), DEFAULT_USER_AGENT_SETTINGS);
          if (savedTheme === 'light' || savedTheme === 'dark') {
            parsed.appearance.theme = savedTheme;
          }
          setAgentSettings(parsed);
          setTheme(parsed.appearance.theme);
        } else if (savedTheme === 'light' || savedTheme === 'dark') {
          setTheme(savedTheme);
          setAgentSettings((prev) => ({
            ...prev,
            appearance: { ...prev.appearance, theme: savedTheme },
          }));
        }
      } catch {}
      fetchProjectsCount();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchProjectsCount]);

  // Load shared skills catalog and server-persisted user agent settings once signed in
  useEffect(() => {
    if (!user) return;
    let ignore = false;
    const timer = window.setTimeout(() => {
      if (ignore) return;
      setSkillsLoading(true);
      Promise.all([
        fetch('/api/skills', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        fetch('/api/preferences', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      ])
        .then(([skillsData, prefsData]) => {
          if (ignore) return;
          const loadedSkills: AgentSkillSummary[] = Array.isArray(skillsData?.skills)
            ? skillsData.skills
            : [];
          setAvailableSkills(loadedSkills);

          if (prefsData?.settings) {
            const clean = sanitizeUserAgentSettings(prefsData.settings, DEFAULT_USER_AGENT_SETTINGS);
            setAgentSettings(clean);
            setTheme(clean.appearance.theme);
            try {
              localStorage.setItem('vibe_theme', clean.appearance.theme);
              localStorage.setItem('vibe_agent_settings', JSON.stringify(clean));
            } catch {}
            if (!defaultSkillsAppliedRef.current) {
              defaultSkillsAppliedRef.current = true;
              const enabledSet = new Set(loadedSkills.map((s) => s.id));
              setSelectedSkillIds(clean.skills.defaultSkillIds.filter((id) => enabledSet.has(id)));
            }
          }
        })
        .finally(() => {
          if (!ignore) setSkillsLoading(false);
        });
    }, 0);
    return () => {
      ignore = true;
      window.clearTimeout(timer);
    };
  }, [user]);

  const toggleTheme = () => {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    persistAgentSettings({
      ...agentSettings,
      appearance: { ...agentSettings.appearance, theme: nextTheme },
    });
  };

  const handleToggleSkillId = useCallback((skillId: string) => {
    setSelectedSkillIds((prev) => {
      if (prev.includes(skillId)) {
        return prev.filter((id) => id !== skillId);
      }
      if (prev.length >= 6) return prev;
      return [...prev, skillId];
    });
  }, []);

  const attachStepScreenshot = useCallback(
    (stepId: string, captured: { dataUrl: string; previewUrl: string } | null) => {
      if (!captured) {
        return;
      }
      setPromptSteps((prev) =>
        prev.map((item) => {
          if (item.id !== stepId) return item;
          if (item.previewUrl && item.previewUrl.startsWith('blob:') && item.previewUrl !== captured.previewUrl) {
            URL.revokeObjectURL(item.previewUrl);
          }
          return {
            ...item,
            screenshotDataUrl: captured.dataUrl,
            previewUrl: captured.previewUrl,
          };
        })
      );
    },
    []
  );

  const captureLiveSandboxForStep = useCallback(
    async (stepId: string, fallbackHtml?: string) => {
      let shot = await captureIframeScreenshot(iframeRef.current);
      if (!shot && fallbackHtml) {
        shot = await captureHtmlOffscreen(fallbackHtml);
      }
      if (shot) {
        attachStepScreenshot(stepId, shot);
      }
      return shot;
    },
    [attachStepScreenshot]
  );

  const scheduleStepCapture = useCallback(
    (stepId: string, code: string, delayMs = 900) => {
      if (captureTimerRef.current) {
        window.clearTimeout(captureTimerRef.current);
      }
      pendingCaptureRef.current = { stepId, code };
      captureTimerRef.current = window.setTimeout(() => {
        if (pendingCaptureRef.current?.stepId === stepId) {
          pendingCaptureRef.current = null;
        }
        captureLiveSandboxForStep(stepId, code).catch(() => {});
      }, delayMs);
    },
    [captureLiveSandboxForStep]
  );

  const handleSandboxIframeLoad = useCallback(() => {
    const pending = pendingCaptureRef.current;
    if (!pending) return;
    scheduleStepCapture(pending.stepId, pending.code, 900);
  }, [scheduleStepCapture]);

  const ensureAllStepScreenshots = useCallback(async () => {
    const snapshot = promptStepsRef.current;
    if (snapshot.length === 0) return;

    const missing = snapshot.filter(
      (s) => !s.screenshotDataUrl && !s.existingScreenshotFile && s.stepHtml
    );
    if (missing.length === 0) return;

    setIsCapturingScreenshots(true);
    try {
      for (let i = 0; i < missing.length; i++) {
        const item = missing[i];
        const isCurrentLive =
          item.stepHtml &&
          item.stepHtml === currentHtmlRef.current &&
          iframeRef.current;
        const shot = isCurrentLive
          ? await captureLiveSandboxForStep(item.id, item.stepHtml)
          : item.stepHtml
          ? await captureHtmlOffscreen(item.stepHtml)
          : null;
        if (shot) {
          attachStepScreenshot(item.id, shot);
        }
      }
    } finally {
      setIsCapturingScreenshots(false);
    }
  }, [attachStepScreenshot, captureLiveSandboxForStep]);

  const handleRecaptureLatestScreenshot = useCallback(async () => {
    const steps = promptStepsRef.current;
    if (steps.length === 0) return;
    const latest = steps[steps.length - 1];
    setIsCapturingScreenshots(true);
    try {
      await captureLiveSandboxForStep(latest.id, latest.stepHtml || currentHtmlRef.current);
    } finally {
      setIsCapturingScreenshots(false);
    }
  }, [captureLiveSandboxForStep]);

  const handleOpenUploadModal = () => {
    setShowUploadModal(true);
    ensureAllStepScreenshots().catch(() => {});
  };

  const handleProjectUploaded = (project: any) => {
    if (project?.isPublic !== false) {
      setTotalProjectsCount((prev) => prev + 1);
    }
    const savedStepsCount = Array.isArray(project?.promptHistory) ? project.promptHistory.length : 0;
    const savedShotCount = Array.isArray(project?.promptHistory)
      ? project.promptHistory.filter((s: any) => Boolean(s?.screenshotFile)).length
      : 0;
    const isPublicProj = project?.isPublic !== false;
    const processText =
      savedStepsCount > 0
        ? `\n📝 已同步归档 ${savedStepsCount} 步创作提示词与 ${savedShotCount} 张界面截图，后期可在作品详情中复盘学习！`
        : '';
    const noticeMsg: ChatMessage = {
      id: 'upload_notice_' + Date.now(),
      role: 'assistant',
      isSystemNotice: true,
      content: isPublicProj
        ? `🎉 你的作品《${project.title}》（作者：${project.author}）已成功上传到社团服务器并公开共享！${processText}\n\n所有同学与老师均可在【作品广场】或【后台面板】中浏览试玩与回顾提示词过程！`
        : `🔒 你的作品《${project.title}》（作者：${project.author}）已设为私有保存至服务器！${processText}\n\n仅自己（在“我的作品”中）和带班老师可见，可随时回顾提示词过程或切换为公开共享。`,
    };
    setMessages((prev) => [...prev, noticeMsg]);
  };

  const handleLoadProjectFromGallery = (project: ProjectItem) => {
    if (project.code) {
      applySandboxHtml(project.code);
      setActiveTab('preview');
      if (Array.isArray(project.promptHistory) && project.promptHistory.length > 0) {
        setSourceProjectId(project.id);
        setPromptSteps(
          project.promptHistory.map((item, idx) => ({
            id: `loaded_${project.id}_${idx}_${Date.now()}`,
            step: item.step || idx + 1,
            prompt: item.prompt,
            assistantNote: item.assistantNote || '',
            existingScreenshotFile: item.screenshotFile,
            existingScreenshotUrl: item.screenshotFile
              ? `/api/projects/${encodeURIComponent(project.id)}/screenshots/${encodeURIComponent(item.screenshotFile)}`
              : undefined,
            codeLength: item.codeLength,
            createdAt: item.createdAt || Date.now(),
          }))
        );
      } else {
        setSourceProjectId(null);
        setPromptSteps([]);
      }
      const loadMsg: ChatMessage = {
        id: 'load_notice_' + Date.now(),
        role: 'assistant',
        isSystemNotice: true,
        content: `⚡ 已从社团作品广场载入作品《${project.title}》（作者：${project.author}）。\n代码已注入右侧沙箱即时运行！你可以在下方对话框中向 AI 输入新的需求进行迭代，例如：“增加背景音乐”、“加入得分榜”等。`,
      };
      setMessages((prev) => [...prev, loadMsg]);
    }
  };

  const handleRemixProjectFromGallery = (project: ProjectItem) => {
    if (project.code) {
      applySandboxHtml(project.code);
      setSourceProjectId(null);
      setPromptSteps([]);
      setInput(`请在同学《${project.title}》（作者：${project.author}）的代码基础上帮我改进：`);
      setActiveTab('chat');
    }
  };

  const addChatImageFiles = useCallback(
    async (rawFiles: File[]) => {
      const imageFiles = rawFiles.filter((f) => f && f.type.startsWith('image/'));
      if (imageFiles.length === 0) return;

      const remainingSlots = MAX_CHAT_IMAGES - pendingImages.length;
      if (remainingSlots <= 0) {
        setImageUploadError(`单条消息最多支持附加 ${MAX_CHAT_IMAGES} 张图片，请先删除部分后再上传`);
        return;
      }

      setImageUploadError('');
      setIsProcessingImages(true);
      const filesToProcess = imageFiles.slice(0, remainingSlots);
      const skippedCount = imageFiles.length - filesToProcess.length;

      try {
        const settled = await Promise.allSettled(
          filesToProcess.map((file) => compressImageFileToAttachment(file))
        );
        const added: ChatImageAttachment[] = [];
        const errs: string[] = [];
        settled.forEach((res) => {
          if (res.status === 'fulfilled') {
            added.push(res.value);
          } else {
            errs.push(res.reason?.message || '图片处理失败');
          }
        });
        if (added.length > 0) {
          setPendingImages((prev) => [...prev, ...added].slice(0, MAX_CHAT_IMAGES));
        }
        if (skippedCount > 0) {
          errs.push(`已自动忽略超出上限的 ${skippedCount} 张图片（最多 ${MAX_CHAT_IMAGES} 张）`);
        }
        if (errs.length > 0) {
          setImageUploadError(errs[0]);
        }
      } finally {
        setIsProcessingImages(false);
      }
    },
    [pendingImages.length]
  );

  const handleImageFileSelect = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = e.target.files ? Array.from(e.target.files) : [];
      e.target.value = '';
      if (files.length > 0) {
        void addChatImageFiles(files);
      }
    },
    [addChatImageFiles]
  );

  const handleInputPaste = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const clipboard = e.clipboardData;
      if (!clipboard) return;

      const pastedImages: File[] = [];
      if (clipboard.items && clipboard.items.length > 0) {
        for (let i = 0; i < clipboard.items.length; i++) {
          const item = clipboard.items[i];
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            const file = item.getAsFile();
            if (file) pastedImages.push(file);
          }
        }
      }
      if (pastedImages.length === 0 && clipboard.files && clipboard.files.length > 0) {
        for (let i = 0; i < clipboard.files.length; i++) {
          const f = clipboard.files[i];
          if (f.type.startsWith('image/')) pastedImages.push(f);
        }
      }

      if (pastedImages.length > 0) {
        const pastedText = clipboard.getData('text/plain');
        if (!pastedText) {
          e.preventDefault();
        }
        void addChatImageFiles(pastedImages);
      }
    },
    [addChatImageFiles]
  );

  const handleRemovePendingImage = useCallback((id: string) => {
    setPendingImages((prev) => prev.filter((img) => img.id !== id));
    setImageUploadError('');
  }, []);

  // Handle Send Message
  const handleSendMessage = async (
    customPrompt?: string,
    displayPrompt?: string,
    opts?: { isAutoFix?: boolean; images?: ChatImageAttachment[] }
  ) => {
    const rawPrompt = (customPrompt !== undefined ? customPrompt : input).trim();
    const imagesToSend =
      opts?.images !== undefined
        ? opts.images
        : customPrompt !== undefined
        ? []
        : pendingImages;

    if ((!rawPrompt && imagesToSend.length === 0) || isGenerating || isProcessingImages) return;

    const textToSend = rawPrompt || '请分析我发送的图片/截图。';

    if (!opts?.isAutoFix) {
      autoFixRoundRef.current = 0;
      setAutoFixRound(0);
      setAutoFixPaused(false);
      setAutoFixNotice('');
      setSandboxError(null);
      sandboxErrorRef.current = null;
    }

    const cleanRecordedPrompt = (displayPrompt || rawPrompt || '图片截图分析').trim();

    // Ensure the currently displayed step's screenshot is captured before replacing the sandbox
    const prevSteps = promptStepsRef.current;
    if (prevSteps.length > 0 && currentHtmlRef.current) {
      const latestPrev = prevSteps[prevSteps.length - 1];
      if (!latestPrev.screenshotDataUrl && !latestPrev.existingScreenshotFile) {
        await captureLiveSandboxForStep(latestPrev.id, latestPrev.stepHtml || currentHtmlRef.current).catch(
          () => {}
        );
      }
    }

    if (customPrompt === undefined) {
      setInput('');
      setPendingImages([]);
      setImageUploadError('');
    }
    const userMsgId = createMessageId('user');
    const assistantMsgId = createMessageId('asst');

    const newMessages: ChatMessage[] = [
      ...messages,
      {
        id: userMsgId,
        role: 'user',
        content: rawPrompt,
        ...(imagesToSend.length > 0 ? { images: imagesToSend } : {}),
      },
      { id: assistantMsgId, role: 'assistant', content: '', isStreaming: true },
    ];
    setMessages(newMessages);
    setStreamingCodeStats({ chars: 0, lines: 0 });
    setIsGenerating(true);
    setTimeout(scrollToBottom, 50);

    const cleanHistoryMsgs = messages.filter(
      (m) =>
        !m.isError &&
        !m.isIncomplete &&
        !m.content.startsWith('⚠️ 出错') &&
        (m.content.trim().length > 0 || (m.images && m.images.length > 0))
    );
    // Keep image payloads only on the most recent prior image message + current message to keep requests fast
    let keptPriorImageTurn = false;
    const mappedHistory = [...cleanHistoryMsgs]
      .reverse()
      .map((m) => {
        let msgImages: Array<{ id: string; name: string; mimeType: string; dataUrl: string }> | undefined;
        if (m.role === 'user' && m.images && m.images.length > 0 && !keptPriorImageTurn && imagesToSend.length === 0) {
          keptPriorImageTurn = true;
          msgImages = m.images.map((img) => ({
            id: img.id,
            name: img.name,
            mimeType: img.mimeType,
            dataUrl: img.dataUrl,
          }));
        }
        return {
          role: m.role,
          content: m.content.trim() || (m.images?.length ? '请分析我发送的图片/截图。' : ''),
          ...(msgImages ? { images: msgImages } : {}),
        };
      })
      .reverse();

    const apiHistory = [
      ...mappedHistory,
      {
        role: 'user' as const,
        content: textToSend,
        ...(imagesToSend.length > 0
          ? {
              images: imagesToSend.map((img) => ({
                id: img.id,
                name: img.name,
                mimeType: img.mimeType,
                dataUrl: img.dataUrl,
              })),
            }
          : {}),
      },
    ];

    abortControllerRef.current = new AbortController();

    try {
      const res = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiHistory,
          skillIds: selectedSkillIds,
          agentPreferences: agentSettings,
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.detail || `请求失败 [${res.status}]`);
      }

      if (!res.body) {
        throw new Error('响应流为空');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = '';
      let accumulatedReasoning = '';
      let buffer = '';
      let finishReason: string | null = null;
      let lastFlushAt = 0;
      let sandboxUpdatedDuringStream = false;

      const processSseLine = (rawLine: string) => {
        const trimmed = rawLine.trim();
        if (!trimmed || !trimmed.startsWith('data:')) return;
        const dataStr = trimmed.replace(/^data:\s*/, '');
        if (dataStr === '[DONE]') return;

        try {
          const parsed = JSON.parse(dataStr);
          if (parsed.error) {
            throw new Error(
              typeof parsed.error === 'string'
                ? parsed.error
                : parsed.error.message || JSON.stringify(parsed.error)
            );
          }
          const choice = parsed.choices?.[0];
          if (choice?.finish_reason) {
            finishReason = choice.finish_reason;
          }
          const deltaChoice = choice?.delta;
          const deltaContent = deltaChoice?.content || '';
          const deltaReasoning = deltaChoice?.reasoning_content || '';

          if (deltaReasoning) {
            accumulatedReasoning += deltaReasoning;
          }
          if (deltaContent) {
            accumulated += deltaContent;
          }
        } catch (innerErr: any) {
          if (!(innerErr instanceof SyntaxError)) {
            throw innerErr;
          }
        }
      };

      const flushStreamSnapshot = (force = false) => {
        const now = Date.now();
        if (!force && now - lastFlushAt < 90) return;
        lastFlushAt = now;

        const snapshotContent = accumulated;
        const snapshotReasoning = accumulatedReasoning;
        const stats = getStreamingCodeStats(snapshotContent);
        setStreamingCodeStats({ chars: stats.chars, lines: stats.lines });

        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  content: snapshotContent,
                  reasoning: snapshotReasoning,
                }
              : msg
          )
        );

        if (!sandboxUpdatedDuringStream) {
          const cleanAcc = stripThinking(snapshotContent);
          const completeCode = extractCompleteHtml(cleanAcc);
          if (completeCode && completeCode.length > 50) {
            sandboxUpdatedDuringStream = true;
            applySandboxHtml(completeCode);
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          processSseLine(line);
        }
        flushStreamSnapshot(false);
      }

      // Flush remaining decoded bytes & final line if stream ended without trailing newline
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const line of buffer.split('\n')) {
          processSseLine(line);
        }
      }
      flushStreamSnapshot(true);

      // Final code update
      const cleanAcc = stripThinking(accumulated);
      const finalCode = extractHtml(cleanAcc) || extractHtml(stripThinking(accumulatedReasoning));
      if (finalCode) {
        const noteText = getCleanNote(accumulated, true)
          .replace(/^【代码已实时在右侧沙箱运行】\s*/u, '')
          .trim();

        const alreadyLoadedSameHtml = currentHtmlRef.current === finalCode;
        setPromptSteps((prev) => [
          ...prev,
          {
            id: assistantMsgId,
            step: prev.length + 1,
            prompt: cleanRecordedPrompt,
            assistantNote: noteText,
            stepHtml: finalCode,
            codeLength: finalCode.length,
            createdAt: Date.now(),
          },
        ]);

        if (agentSettings.sandbox.autoCaptureScreenshots) {
          if (alreadyLoadedSameHtml) {
            // Iframe already loaded this exact HTML during streaming, so onLoad won't re-fire
            scheduleStepCapture(assistantMsgId, finalCode, 650);
          } else {
            // Wait for iframe onLoad (resets to 900ms), with 2200ms safety fallback
            scheduleStepCapture(assistantMsgId, finalCode, 2200);
            applySandboxHtml(finalCode);
          }
        } else if (!alreadyLoadedSameHtml) {
          applySandboxHtml(finalCode);
        }

        if (agentSettings.sandbox.autoPreviewOnFinish && window.innerWidth < 768) {
          setActiveTab('preview');
        }
      } else {
        const startedHtml = /<html|<!doctype|```html/i.test(cleanAcc);
        const isValidImageAnalysis =
          imagesToSend.length > 0 &&
          cleanAcc.trim().length > 0 &&
          finishReason !== 'length' &&
          !startedHtml;
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  isIncomplete: !isValidImageAnalysis,
                  isAnalysisReply: isValidImageAnalysis,
                  content: accumulated,
                  reasoning: accumulatedReasoning,
                }
              : msg
          )
        );
        if (finishReason === 'length') {
          console.warn('Stream truncated by max_tokens before </html> was generated.');
        }
        if (opts?.isAutoFix) {
          setAutoFixPaused(true);
          setAutoFixNotice('⚠️ 本轮修复生成未完整闭合，已自动暂停循环修复，请点击“精简重试生成”或手动调整。');
        }
      }
    } catch (err: any) {
      if (err.name !== 'AbortError') {
        const errText = err?.message || '网络连接异常，请检查后端配置';
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  isError: true,
                  content: errText,
                }
              : msg
          )
        );
        if (opts?.isAutoFix) {
          setAutoFixPaused(true);
          setAutoFixNotice('⚠️ 修复请求失败，已自动暂停循环修复。');
        }
      }
    } finally {
      setIsGenerating(false);
      isGeneratingRef.current = false;
      setStreamingCodeStats({ chars: 0, lines: 0 });
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMsgId ? { ...msg, isStreaming: false } : msg
        )
      );
      abortControllerRef.current = null;
      setTimeout(scrollToBottom, 100);
    }
  };

  useEffect(() => {
    handleSendMessageRef.current = handleSendMessage;
  });

  const handleStop = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);
    isGeneratingRef.current = false;
    if (autoFixRoundRef.current > 0 || sandboxErrorRef.current) {
      setAutoFixPaused(true);
      setAutoFixNotice('已手动停止并暂停本轮自动修复。');
    }
  };

  const handleNewProject = () => {
    handleStop();
    autoFixRoundRef.current = 0;
    setAutoFixRound(0);
    setAutoFixPaused(false);
    setAutoFixNotice('');
    if (captureTimerRef.current) {
      window.clearTimeout(captureTimerRef.current);
      captureTimerRef.current = null;
    }
    pendingCaptureRef.current = null;
    promptStepsRef.current.forEach((s) => {
      if (s.previewUrl && s.previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(s.previewUrl);
      }
    });
    setPromptSteps([]);
    setSourceProjectId(null);
    setMessages([]);
    setPendingImages([]);
    setImageUploadError('');
    setCurrentHtml('');
    setEditedFilesSnapshot(null);
    setLastUpdated('');
    setSandboxError(null);
    sandboxErrorRef.current = null;
    setConsoleLogs([]);
    if (iframeRef.current) iframeRef.current.srcdoc = '';
    if (fullscreenIframeRef.current) fullscreenIframeRef.current.srcdoc = '';
    const enabledSet = new Set(availableSkills.map((s) => s.id));
    setSelectedSkillIds(agentSettings.skills.defaultSkillIds.filter((id) => enabledSet.has(id)));
  };

  const handleApplyEditedCode = (newHtml: string, updatedFiles: ProjectFiles) => {
    autoFixRoundRef.current = 0;
    setAutoFixRound(0);
    setAutoFixPaused(false);
    setAutoFixNotice('');
    setSandboxError(null);
    sandboxErrorRef.current = null;
    setEditedFilesSnapshot({ html: newHtml, files: updatedFiles });
    applySandboxHtml(newHtml);
    setSandboxReloadTick((t) => t + 1);
  };

  const handleExportZip = async (customFiles?: ProjectFiles) => {
    const filesToExport = customFiles || projectFiles;
    if (!filesToExport['index.html'] && !currentHtml) {
      alert('当前暂无可导出的应用代码');
      return;
    }
    try {
      setIsExportingZip(true);
      const files = filesToExport['index.html'] ? filesToExport : decomposeHtmlToProject(currentHtml);
      const firstUserMsg = messages.find((m) => m.role === 'user')?.content || 'vibe-project';
      const safeProjectName = firstUserMsg.slice(0, 24).trim();
      await downloadProjectAsZip(files, safeProjectName || 'vibe-project');
    } catch (err: any) {
      console.error('Export zip failed:', err);
      handleExportHtml();
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleExportHtml = () => {
    if (!currentHtml) {
      alert('当前暂无可导出的应用代码');
      return;
    }
    const blob = new Blob([currentHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `vibe-app-${dateStr}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopySource = () => {
    if (!currentHtml) return;
    navigator.clipboard.writeText(currentHtml);
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 2000);
  };

  const handleFocusSandbox = () => {
    try {
      if (iframeRef.current && iframeRef.current.contentWindow) {
        iframeRef.current.contentWindow.focus();
        try {
          const doc = iframeRef.current.contentDocument;
          const cvs = doc?.querySelector('canvas');
          if (cvs) (cvs as HTMLElement).focus();

          iframeRef.current.contentWindow.postMessage({ type: 'TRIGGER_WAKEUP' }, '*');

          // 尝试触发内部可能存在的真实按钮
          const btns = doc?.querySelectorAll('button, [role="button"], a.btn, div.btn');
          btns?.forEach((btn) => {
            const txt = (btn.textContent || '').trim().toLowerCase();
            if (txt.includes('开始') || txt.includes('start') || txt.includes('play')) {
              (btn as HTMLElement).click();
            }
          });

          // 分发 Space / Enter 键盘事件直接唤醒游戏
          const spaceEvt = new KeyboardEvent('keydown', { key: ' ', code: 'Space', keyCode: 32, which: 32, bubbles: true });
          const enterEvt = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true });
          iframeRef.current.contentWindow.dispatchEvent(spaceEvt);
          doc?.dispatchEvent(spaceEvt);
          iframeRef.current.contentWindow.dispatchEvent(enterEvt);
          doc?.dispatchEvent(enterEvt);
          if (cvs) {
            cvs.dispatchEvent(spaceEvt);
            cvs.dispatchEvent(enterEvt);
          }
        } catch {}
      }
    } catch {}
    setFocusTipText('✅ 已触发唤醒！请试着用鼠标点击画面、按【空格键】或滑动鼠标开玩');
    setShowFocusTip(true);
    setTimeout(() => setShowFocusTip(false), 3500);
  };

  const handleAutoFixError = useCallback((isAutoLoop = false) => {
    const err = sandboxErrorRef.current;
    if (!err || isGeneratingRef.current) return;
    const nextRound = isAutoLoop ? autoFixRoundRef.current + 1 : 0;
    if (isAutoLoop) {
      autoFixRoundRef.current = nextRound;
      setAutoFixRound(nextRound);
      setAutoFixNotice(`🔧 自动修改错误中（第 ${nextRound}/${MAX_AUTO_FIX_ROUNDS} 轮）...`);
    } else {
      autoFixRoundRef.current = 0;
      setAutoFixRound(0);
      setAutoFixPaused(false);
      setAutoFixNotice('');
    }
    const stackHint = err.stack ? `\n错误堆栈摘要：${String(err.stack).slice(0, 320)}` : '';
    const prompt = `刚才生成的应用在浏览器运行时抛出异常：
"${err.message}"${err.lineno ? `（代码第 ${err.lineno} 行）` : ''}${stackHint}

【极重要防崩溃与完整功能要求】：
1. 请彻底修复该错误。所有函数和变量必须在使用前完整声明并实现逻辑，绝对严禁只写一个空壳函数或空函数体应付差事！
2. 凡涉及“一键生成”“手写/图像识别”等 AI 交互按钮，务必直接调用内置 \`await window.askAI(...)\` 或 \`await window.analyzeImage(canvasOrFile, prompt)\`（沙箱原生支持视觉识别，严禁删去识图功能或把 Base64 当纯文本传递），严禁在学生端显示“未配置”或索要本地 API Key，并确保点击有即时加载和结果展示。
3. 重新输出完整的工程代码，必须完整保留并保证运行：核心交互功能、主循环帧刷新清屏（如有 Canvas）、碰撞判定与视觉渲染！
4. 页面加载后与交互过程中必须 100% 稳定运行、零报错、画面完整！`;
    setSandboxError(null);
    sandboxErrorRef.current = null;
    void handleSendMessageRef.current(
      prompt,
      isAutoLoop ? `🤖 自动修改错误（第 ${nextRound} 轮）` : '⚡ 一键修复运行报错',
      { isAutoFix: isAutoLoop }
    );
  }, []);

  const hasSandboxError = Boolean(sandboxError);
  const autoFixLoopEnabled = agentSettings.promptMode.autoFixLoop;

  // Looping auto-fix trigger: whenever enabled and sandbox catches a runtime error while idle, repair automatically until error-free
  useEffect(() => {
    if (!autoFixLoopEnabled || !hasSandboxError || isGenerating || !currentHtml || autoFixPaused) {
      return;
    }
    const timer = window.setTimeout(() => {
      if (
        !agentSettings.promptMode.autoFixLoop ||
        !sandboxErrorRef.current ||
        isGeneratingRef.current ||
        !currentHtmlRef.current
      ) {
        return;
      }
      if (autoFixRoundRef.current >= MAX_AUTO_FIX_ROUNDS) {
        setAutoFixPaused(true);
        setAutoFixNotice(
          `⚠️ 已连续自动修复 ${MAX_AUTO_FIX_ROUNDS} 轮仍检测到异常，已暂停以防无限循环；可点击“保底重写”或“继续修复”。`
        );
        return;
      }
      handleAutoFixError(true);
    }, 750);
    return () => window.clearTimeout(timer);
  }, [
    autoFixLoopEnabled,
    hasSandboxError,
    isGenerating,
    currentHtml,
    autoFixPaused,
    autoFixRound,
    agentSettings.promptMode.autoFixLoop,
    handleAutoFixError,
  ]);

  // Reset auto-fix round counter once the repaired app runs error-free for 3.2s
  useEffect(() => {
    if (
      !autoFixLoopEnabled ||
      isGenerating ||
      hasSandboxError ||
      !currentHtml ||
      autoFixRound === 0 ||
      autoFixPaused
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      autoFixRoundRef.current = 0;
      setAutoFixRound(0);
      setAutoFixNotice('✅ 自动修复完成，当前运行零报错');
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [autoFixLoopEnabled, isGenerating, hasSandboxError, currentHtml, autoFixRound, autoFixPaused]);

  useEffect(() => {
    if (!autoFixNotice.startsWith('✅')) return;
    const timer = window.setTimeout(() => setAutoFixNotice(''), 3500);
    return () => window.clearTimeout(timer);
  }, [autoFixNotice]);

  const handleSafeFallbackRewrite = () => {
    // 寻找最初的真实需求提示词（跳过系统报错提示）
    const originalMsg =
      messages.find(
        (m) =>
          m.role === 'user' &&
          !m.content.includes('抛出异常') &&
          !m.content.includes('报错') &&
          !m.content.includes('重构指令')
      )?.content || '制作经典的星际飞机大战小游戏';

    const shortTopic = originalMsg.length > 150 ? originalMsg.slice(0, 150) + '...' : originalMsg;

    const safePrompt = `【⚠️ 降级保底重构指令：确保 100% 运行，零报错，不黑屏】
当前任务主题：“${shortTopic}”
由于刚才修修补补的代码在运行时出现异常或功能残缺，请【完全抛弃刚才的代码】，从零重新生成一个极其稳健、绝无报错的标准版 Web 工程应用：
1. 【零报错第一铁律】：宁可功能精简，绝不能出现任何 JavaScript 运行时错误！所有变量和函数（如 updateGame, gameLoop 等）必须在使用前完整声明并实现其逻辑，严禁调用未定义函数，严禁抛出 ReferenceError！
2. 【满屏视觉与自启动】：页面加载后主循环立即启动绘制，Canvas 自适应全屏居中显示（背景深邃星空，有动态实体），严禁留空黑色画布或局部空白！
3. 【Canvas 防拉丝防重影清屏铁律】：动画循环每一帧第一行必须清屏重绘背景：\`ctx.fillStyle = '#090d16'; ctx.fillRect(0, 0, canvas.width, canvas.height);\`，彻底杜绝残影竖条！
4. 【极简可用操控】：鼠标在画面内滑动直接控制实体跟随移动，支持自动判定或触屏点击。提供醒目的 HTML <button> 开始按钮（居中置顶）或点击画面任意处开局。
请直接输出完整开箱即用的模块化工程代码，确保学生一打开就能直接玩！`;

    setSandboxError(null);
    sandboxErrorRef.current = null;
    setShowTroubleshoot(false);
    handleSendMessage(safePrompt, `🛡️ 保底重写稳定版：${shortTopic}`);
  };

  const handleQuickPrompt = (promptText: string, labelText?: string) => {
    setShowTroubleshoot(false);
    handleSendMessage(promptText, labelText);
  };

  const handleRefreshIframe = () => {
    if (currentHtml) {
      autoFixRoundRef.current = 0;
      setAutoFixRound(0);
      setAutoFixPaused(false);
      setAutoFixNotice('');
      setSandboxError(null);
      sandboxErrorRef.current = null;
      setSandboxReloadTick((t) => t + 1);
    }
  };

  return (
    <div
      className={`h-screen w-screen flex flex-col select-none overflow-hidden font-sans antialiased transition-colors duration-150 ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'
      }`}
    >
      {/* Top Navigation Bar */}
      <header
        id="vibe-header"
        className={`h-14 border-b px-3 sm:px-5 flex items-center justify-between shrink-0 z-20 transition-colors ${
          isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
        }`}
      >
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold text-base shadow-sm">
            ⚡
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className={`font-bold text-sm tracking-wide ${isDark ? 'text-white' : 'text-slate-900'}`}>
                Vibe Coding <span className="text-emerald-500 font-medium">氛围编程</span>
              </span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded font-medium flex items-center space-x-1 ${
                  isDark
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-300'
                }`}
                title="AI 智能驱动引擎已就绪"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse inline-block" />
                <span>AI 智绘引擎</span>
              </span>
              <span
                className={`hidden xl:inline-flex items-center text-[10px] px-2 py-0.5 rounded border ${
                  isDark
                    ? 'bg-slate-800/80 text-slate-300 border-slate-700/60'
                    : 'bg-slate-100 text-slate-600 border-slate-200'
                }`}
              >
                🚀 50人全异步高并发
              </span>
            </div>
            <p className={`text-[11px] hidden sm:block ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              自然语言驱动 · 多文件工程解耦与 ZIP 打包导出 · 教师机 Docker 局域网接入
            </p>
          </div>
        </div>

        {/* Mobile Tab Switcher */}
        <div
          className={`flex md:hidden p-0.5 rounded-lg border text-xs ${
            isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
          }`}
        >
          <button
            onClick={() => setActiveTab('chat')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center space-x-1 ${
              activeTab === 'chat'
                ? 'bg-emerald-600 text-white shadow'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>💬 对话</span>
          </button>
          <button
            onClick={() => setActiveTab('preview')}
            className={`px-3 py-1.5 rounded-md font-medium transition-colors flex items-center space-x-1 ${
              activeTab === 'preview'
                ? 'bg-emerald-600 text-white shadow'
                : isDark
                ? 'text-slate-400 hover:text-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>⚡ 预览</span>
            {currentHtml && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>}
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-1.5 sm:space-x-2">
          {/* 社团作品展示广场 */}
          <button
            onClick={() => {
              setGalleryInitialTab('all');
              setShowGalleryModal(true);
            }}
            className={`inline-flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-xl border transition shadow-sm ${
              isDark
                ? 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
            }`}
            title="浏览全社团同学分享的优秀作品与即时试玩"
          >
            <Sparkles className="w-3.5 h-3.5 text-emerald-500" />
            <span className="hidden sm:inline">作品广场</span>
            <span className="sm:hidden">广场</span>
            {totalProjectsCount > 0 && (
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                  isDark ? 'bg-emerald-500/30 text-emerald-300' : 'bg-emerald-200 text-emerald-900'
                }`}
              >
                {totalProjectsCount}
              </span>
            )}
          </button>

          {/* 我的作品 */}
          <button
            onClick={() => {
              setGalleryInitialTab('my');
              setShowGalleryModal(true);
            }}
            className={`hidden md:inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-medium rounded-xl border transition ${
              isDark
                ? 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
            }`}
            title="查看和展示我之前上传到服务器的作品"
          >
            <User className="w-3.5 h-3.5 text-teal-400" />
            <span>我的作品</span>
          </button>

          {/* 上传当前作品 */}
          {currentHtml && (
            <button
              onClick={handleOpenUploadModal}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl transition shadow flex items-center"
              title="将当前生成的作品发布上传到社团服务器与广场"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>上传作品</span>
            </button>
          )}

          {/* 皮肤设置 (亮/暗切换) */}
          <button
            onClick={toggleTheme}
            className={`inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-medium rounded-xl border transition ${
              isDark
                ? 'bg-slate-900 hover:bg-slate-800 text-amber-300 border-slate-800'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
            }`}
            title={isDark ? '当前为深色模式，点击切换至浅色明朗模式' : '当前为浅色模式，点击切换至深色极客模式'}
          >
            {isDark ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden lg:inline">亮色皮肤</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-indigo-600" />
                <span className="hidden lg:inline">暗色皮肤</span>
              </>
            )}
          </button>

          {currentHtml && (
            <>
              <button
                onClick={() => setShowSourceCode(true)}
                className={`hidden sm:inline-flex items-center space-x-1.5 px-2.5 py-1.5 text-xs font-medium rounded-xl border transition ${
                  isDark
                    ? 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-800'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                }`}
                title="在线编辑多文件工程源码并重新编译运行 (index.html, style.css, game.js)"
              >
                <Code2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>工程源码</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full font-mono font-bold bg-emerald-500/20 text-emerald-400">
                  可编辑·运行
                </span>
              </button>

              <button
                onClick={() => handleExportZip()}
                disabled={isExportingZip}
                className={`hidden sm:inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border transition shadow-sm ${
                  isDark
                    ? 'bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border-emerald-500/40'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
                }`}
                title="导出标准多文件 ZIP 工程压缩包 (包含 index.html, style.css, game.js, README.md)"
              >
                {isExportingZip ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
                ) : (
                  <Download className="w-3.5 h-3.5 text-emerald-400" />
                )}
                <span>导出 (ZIP)</span>
              </button>
            </>
          )}

          <button
            onClick={handleNewProject}
            className={`inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-medium rounded-xl border transition ${
              isDark
                ? 'text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border-slate-800'
                : 'text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 border-slate-300'
            }`}
            title="清空记录并开启新项目"
          >
            <Trash2 className="w-3.5 h-3.5 text-slate-400" />
            <span className="hidden md:inline">新建</span>
          </button>

          {user && (
            <div
              className={`hidden md:inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xl border text-xs ${
                isDark
                  ? 'bg-slate-900 border-slate-800 text-slate-200'
                  : 'bg-slate-100 border-slate-300 text-slate-700'
              }`}
              title={`已登录：${user.name || user.username}`}
            >
              <User className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              <span className="max-w-[96px] truncate font-medium">
                {user.name || user.username}
              </span>
              {user.role !== 'student' && (
                <span className="text-[11px] text-emerald-500 font-semibold">
                  {user.role === 'superadmin' ? '超管' : '教师'}
                </span>
              )}
            </div>
          )}
          {config?.mode === 'platform' && config.ssoEnabled && (
            <a
              href={config.ssoEntryUrl}
              title="返回个性化学习平台"
              className={`p-1.5 rounded-xl border transition ${
                isDark
                  ? 'text-slate-300 hover:text-white bg-slate-900 border-slate-800 hover:bg-slate-800'
                  : 'text-slate-600 hover:text-slate-900 bg-slate-100 border-slate-300 hover:bg-slate-200'
              }`}
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            title="退出当前账号登录"
            className={`inline-flex items-center space-x-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-xl border transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
              isDark
                ? 'bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border-rose-500/30'
                : 'bg-rose-50 hover:bg-rose-100 text-rose-700 border-rose-300'
            }`}
          >
            {isLoggingOut ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <LogOut className="w-3.5 h-3.5" />
            )}
            <span className="sm:hidden">{isLoggingOut ? '退出中' : '退出'}</span>
            <span className="hidden sm:inline">{isLoggingOut ? '退出中...' : '退出登录'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSettingsSection('creation');
              setIsSettingsOpen(true);
            }}
            className={`inline-flex items-center space-x-1 px-2.5 py-1.5 text-xs font-medium rounded-xl border transition cursor-pointer whitespace-nowrap shrink-0 ${
              isDark
                ? 'text-slate-200 hover:text-white bg-slate-900 border-slate-800 hover:bg-slate-800'
                : 'text-slate-700 hover:text-slate-900 bg-slate-100 border-slate-300 hover:bg-slate-200'
            }`}
            title="智能体设置（创作偏好、沙箱交互、技能组合、账号管理）"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-500" />
            <span>设置</span>
          </button>

          {isTeachingRole && (
            <Link
              href="/admin"
              className={`p-1.5 rounded-xl border transition ${
                isDark
                  ? 'text-slate-400 hover:text-slate-200 bg-slate-900 border-slate-800 hover:bg-slate-800'
                  : 'text-slate-600 hover:text-slate-900 bg-slate-100 border-slate-300 hover:bg-slate-200'
              }`}
              title="教师后台管理"
            >
              <Settings className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </header>

      {forbiddenNotice && (
        <div
          className={`px-4 py-2 text-xs border-b flex items-center justify-between gap-3 shrink-0 ${
            isDark
              ? 'bg-amber-500/10 border-amber-500/20 text-amber-200'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          <span>仅教师或超级管理员可访问后台；如需使用管理员账号登录 /admin，请先点击右上角「退出登录」。</span>
          <button
            type="button"
            onClick={() => setForbiddenNotice(false)}
            className="p-1 rounded hover:bg-black/10 cursor-pointer"
            aria-label="关闭提示"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Workspace */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Column: Chat Dialogue Area */}
        <section
          id="chat-column"
          className={`w-full md:w-[480px] lg:w-[520px] xl:w-[560px] flex-col border-r shrink-0 h-full select-text transition-colors ${
            isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50/50'
          } ${activeTab === 'chat' ? 'flex' : 'hidden md:flex'}`}
        >
          {/* Messages List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.length === 0 && (
              <div
                className={`h-full flex flex-col items-center justify-center text-center p-6 space-y-4 select-text ${
                  isDark ? 'text-slate-400' : 'text-slate-500'
                }`}
              >
                <div
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shadow-inner ${
                    isDark
                      ? 'bg-emerald-500/10 border border-emerald-500/20 text-emerald-400'
                      : 'bg-emerald-50 border border-emerald-200 text-emerald-600'
                  }`}
                >
                  💡
                </div>
                <div className="space-y-1.5 max-w-sm">
                  <h3 className={`text-base font-bold ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>
                    开启自主氛围编程 (Vibe Coding)
                  </h3>
                  <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    请在下方输入框中，用你自己的语言自由描述你想创作的互动动画、小游戏或创意作品。
                  </p>
                </div>

                <div
                  className={`text-left text-xs p-4 rounded-2xl border max-w-md w-full space-y-2.5 leading-relaxed ${
                    isDark
                      ? 'bg-slate-900/60 border-slate-800 text-slate-300'
                      : 'bg-white border-slate-200 text-slate-700 shadow-xs'
                  }`}
                >
                  <div className="font-semibold text-emerald-500 flex items-center space-x-1.5 text-xs">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>社团自主创作灵感建议（尝试在下方输入描述）：</span>
                  </div>
                  <ul className="space-y-1.5 pl-4 list-disc text-[11px] marker:text-emerald-500">
                    <li>
                      <strong>物理模拟与自然动画：</strong>例如“两个小球弹性碰撞动画”、“双摆与混沌运动演示”、“行星引力公转模拟”
                    </li>
                    <li>
                      <strong>经典逻辑与互动游戏：</strong>例如“贪吃蛇经典小游戏”、“弹球接球反弹”、“井字棋智能对战”
                    </li>
                    <li>
                      <strong>互动视听与创意乐器：</strong>例如“带声音与光晕的四音符电音琴”、“粒子随鼠标吸附扩散特效”
                    </li>
                    <li>
                      <strong>实用学习工具与组件：</strong>例如“极简番茄钟倒计时”、“电子画板带霓虹笔刷”、“音符节拍器”
                    </li>
                  </ul>
                  <div
                    className={`text-[10px] pt-1.5 border-t ${
                      isDark ? 'border-slate-800 text-slate-400' : 'border-slate-100 text-slate-500'
                    }`}
                  >
                    🎯 提示：自主思考并详细描述实体数量、颜色和交互规则（例如：两球相撞有撞击声、可拖拽小球），生成体验更佳！
                  </div>
                </div>
              </div>
            )}

            {messages.map((msg, msgIndex) => {
              const extractedCode =
                msg.role === 'assistant' && !msg.isError && !msg.isSystemNotice
                  ? extractHtml(msg.content) || (msg.reasoning ? extractHtml(msg.reasoning) : '')
                  : '';
              const codeStats =
                msg.role === 'assistant' && msg.isStreaming
                  ? getStreamingCodeStats(msg.content)
                  : { isWritingCode: false, chars: 0, lines: 0 };
              const showIncompleteCard =
                msg.role === 'assistant' &&
                !msg.isStreaming &&
                !msg.isError &&
                !msg.isSystemNotice &&
                !extractedCode &&
                (msg.isIncomplete || !msg.content);

              return (
              <div
                key={msg.id}
                className={`flex flex-col space-y-1 ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                }`}
              >
                <div className="flex items-center space-x-1.5 text-[11px] px-1">
                  {msg.role === 'user' ? (
                    <span className={isDark ? 'text-slate-400' : 'text-slate-500'}>👤 我的需求</span>
                  ) : (
                    <span className="text-emerald-500 flex items-center space-x-1 font-medium">
                      <span>⚡ 氛围导师</span>
                      {msg.isStreaming && (
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span>
                      )}
                    </span>
                  )}
                </div>

                {msg.role === 'user' ? (
                  <div
                    className={`bg-emerald-600 text-white rounded-2xl rounded-br-sm max-w-[88%] shadow-sm whitespace-pre-wrap break-words ${
                      agentSettings.appearance.uiDensity === 'compact'
                        ? 'px-3 py-2 text-xs'
                        : agentSettings.appearance.uiDensity === 'comfortable'
                        ? 'px-4 py-3 text-sm leading-relaxed'
                        : 'px-4 py-2.5 text-xs sm:text-sm'
                    }`}
                  >
                    {msg.images && msg.images.length > 0 && (
                      <div className={`flex flex-wrap gap-2 ${msg.content ? 'mb-2' : ''}`}>
                        {msg.images.map((img) => (
                          <button
                            key={img.id}
                            type="button"
                            onClick={() => setLightboxImage({ url: img.dataUrl, name: img.name })}
                            className="group relative rounded-lg overflow-hidden border border-white/25 bg-black/20 hover:border-white/60 transition focus:outline-none"
                            title={`点击查看大图：${img.name}`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={img.dataUrl}
                              alt={img.name}
                              className="w-24 h-24 sm:w-28 sm:h-28 object-cover block"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                    {msg.content || (msg.images && msg.images.length > 0 ? '📷 已发送图片/截图进行分析' : '')}
                  </div>
                ) : (
                  <div
                    className={`rounded-2xl rounded-bl-sm max-w-[96%] shadow-sm space-y-2.5 border transition-colors ${
                      agentSettings.appearance.uiDensity === 'compact'
                        ? 'px-3 py-2 text-xs'
                        : agentSettings.appearance.uiDensity === 'comfortable'
                        ? 'px-4 py-3.5 text-sm leading-relaxed'
                        : 'px-4 py-3 text-xs sm:text-sm'
                    } ${
                      isDark
                        ? 'bg-slate-900 border-slate-800 text-slate-200'
                        : 'bg-white border-slate-200 text-slate-800 shadow-xs'
                    }`}
                  >
                    {/* 推理/思考过程流式展示 */}
                    {msg.reasoning && (
                      <details
                        className={`text-xs rounded-xl border p-2.5 space-y-2 transition ${
                          isDark
                            ? 'bg-slate-950/80 border-slate-800 text-slate-400'
                            : 'bg-slate-50 border-slate-200 text-slate-600'
                        }`}
                        open={!msg.content}
                      >
                        <summary className="cursor-pointer font-mono font-medium flex items-center justify-between select-none list-none">
                          <span className="flex items-center space-x-1.5 text-indigo-500 font-semibold">
                            <Sparkles className={`w-3.5 h-3.5 ${msg.isStreaming && !msg.content ? 'animate-spin' : ''}`} />
                            <span>🧠 导师深度构思中 ({msg.reasoning.length} 字)...</span>
                          </span>
                          <span className="text-[10px] text-slate-400 hover:text-slate-200">
                            {msg.content ? '已收起 · 点击展开' : '正在思考 · 点击折叠'}
                          </span>
                        </summary>
                        <div className="max-h-48 overflow-y-auto text-[11px] leading-relaxed whitespace-pre-wrap font-mono pt-1.5 text-slate-400 border-t border-dashed border-slate-700/50">
                          {msg.reasoning}
                        </div>
                      </details>
                    )}

                    {/* 正在请求且尚未产生字符时的明确状态指示 */}
                    {msg.isStreaming && !msg.content && !msg.reasoning && (
                      <div className="flex items-center space-x-2 text-xs text-slate-400 py-1 font-mono">
                        <Loader2 className="w-4 h-4 animate-spin text-emerald-500" />
                        <span>大模型已接收需求，正在构思并生成 HTML 应用...</span>
                      </div>
                    )}

                    {/* 导师正文与说明 / 错误诊断卡片 */}
                    {msg.isError ? (
                      <div
                        className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                          isDark
                            ? 'bg-rose-950/40 border-rose-500/40 text-rose-200'
                            : 'bg-rose-50 border-rose-200 text-rose-900'
                        }`}
                      >
                        <div className="font-semibold flex items-center space-x-1.5 text-rose-400">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>生成出错</span>
                        </div>
                        <p className="text-xs leading-relaxed whitespace-pre-wrap break-words opacity-95">
                          {msg.content}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {(msg.content.includes('401') ||
                            msg.content.includes('1000') ||
                            msg.content.includes('身份验证') ||
                            msg.content.includes('API Key') ||
                            msg.content.includes('/admin')) &&
                            (isTeachingRole ? (
                              <Link
                                href="/admin"
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium transition shadow-xs"
                              >
                                前往教师后台 (/admin) 配置有效 Key
                              </Link>
                            ) : (
                              <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[11px]">
                                请联系教师检查默认大模型配置
                              </span>
                            ))}
                          <button
                            type="button"
                            onClick={() => {
                              const lastUser = [...messages]
                                .slice(0, msgIndex)
                                .reverse()
                                .find((m) => m.role === 'user');
                              if (lastUser && (lastUser.content || lastUser.images?.length)) {
                                handleSendMessage(lastUser.content, undefined, { images: lastUser.images });
                              }
                            }}
                            className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium transition ${
                              isDark
                                ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                                : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                            }`}
                          >
                            重试生成
                          </button>
                        </div>
                      </div>
                    ) : msg.content ? (
                      <div
                        className={`leading-relaxed whitespace-pre-wrap break-words ${
                          msg.isStreaming ? 'typing-cursor' : ''
                        }`}
                      >
                        {msg.isAnalysisReply
                          ? stripThinking(msg.content)
                          : getCleanNote(msg.content, Boolean(extractedCode))}
                      </div>
                    ) : null}

                    {/* 正在实时流式编写代码时的动态进度提示 */}
                    {msg.isStreaming && codeStats.isWritingCode && !extractedCode && (
                      <div
                        className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 font-mono ${
                          isDark
                            ? 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        }`}
                      >
                        <span className="flex items-center space-x-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                          <span>正在编写应用代码，完成后自动注入右侧沙箱...</span>
                        </span>
                        <span className="text-[11px] opacity-80 shrink-0">
                          {codeStats.lines} 行 · {codeStats.chars} 字
                        </span>
                      </div>
                    )}

                    {/* 生成结束但代码未完整闭合或流中断时的自愈/重试提示卡片 */}
                    {showIncompleteCard && (
                      <div
                        className={`p-3 rounded-xl border text-xs space-y-2 ${
                          isDark
                            ? 'bg-amber-950/30 border-amber-800/80 text-amber-300'
                            : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        <div className="font-semibold flex items-center space-x-1.5 text-amber-500">
                          <AlertTriangle className="w-4 h-4 shrink-0" />
                          <span>代码生成未完整结束，右侧沙箱暂未加载</span>
                        </div>
                        <p className="text-[11px] leading-relaxed opacity-90">
                          复杂交互代码输出过长或连接中断时可能出现该情况。请点击下方「精简重试生成」，将优先输出精炼完整的单文件可运行游戏。
                        </p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const lastUser = [...messages]
                                .slice(0, msgIndex)
                                .reverse()
                                .find((m) => m.role === 'user');
                              const basePrompt = lastUser?.content || '制作一个高品质戳气球小游戏';
                              handleSendMessage(
                                `${basePrompt}（请保证代码精简紧凑、直接输出完整 <!DOCTYPE html> ... </html>，确保一次性完整运行）`,
                                basePrompt,
                                lastUser?.images?.length ? { images: lastUser.images } : undefined
                              );
                            }}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium transition shadow-xs"
                          >
                            精简重试生成
                          </button>
                          {isTeachingRole && (
                            <a
                              href="/admin"
                              target="_blank"
                              rel="noreferrer"
                              className={`px-3 py-1.5 rounded-lg border text-[11px] transition ${
                                isDark
                                  ? 'border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200'
                                  : 'border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                              }`}
                            >
                              前往后台检查模型
                            </a>
                          )}
                        </div>
                      </div>
                    )}

                    {extractedCode && (
                      <div
                        className={`pt-2 border-t flex items-center justify-between ${
                          isDark ? 'border-slate-800' : 'border-slate-100'
                        }`}
                      >
                        <div className="flex items-center space-x-1.5 text-xs text-emerald-500 font-mono font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          <span>已注入沙箱即时运行</span>
                        </div>
                        <button
                          onClick={() => {
                            applySandboxHtml(extractedCode);
                            setActiveTab('preview');
                          }}
                          className={`text-[11px] px-2.5 py-1 rounded border transition ${
                            isDark
                              ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                          }`}
                        >
                          切换到此版本
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              );
            })}
            <div ref={chatEndRef} />
          </div>

          {/* Chat Input Box */}
          <div
            className={`border-t transition-colors ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            {/* Quick Optimization Pills when HTML is available */}
            {currentHtml && !isGenerating && (
              <div
                className={`px-3.5 pt-2.5 pb-1 flex items-center space-x-1.5 overflow-x-auto no-scrollbar border-b ${
                  isDark ? 'border-slate-900 bg-slate-950/80' : 'border-slate-200 bg-slate-50/90'
                }`}
              >
                <span className={`text-[11px] shrink-0 flex items-center space-x-1 mr-1 ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                  <Zap className="w-3 h-3 text-amber-500" />
                  <span>快捷优化:</span>
                </span>
                {[
                  {
                    label: '🔊 加入清脆音效与彩带',
                    prompt:
                      '请为当前应用注入丰富的声色体验：动作或得分时调用沙箱内置 window.playSfx("pop"|"laser"|"coin"|"hit") 播放清脆音效，通关或达成高分时调用 window.confetti() 喷射彩色庆祝彩带，界面保留原有全部逻辑，保持稳定运行！',
                  },
                  {
                    label: '🎯 触控坐标精准对齐',
                    prompt:
                      '请优化画面点击判定：使用沙箱内置的 const pos = window.getCanvasCoords(canvas, e) 来获取点击物理坐标（返回 {x, y}），确保鼠标点击与手机触碰 100% 像素级精准命中，彻底解决点不中的问题！',
                  },
                  {
                    label: '🖐️ 鼠标拖拽+触屏丝滑跟随',
                    prompt:
                      '请优化操控手感：鼠标在画面内滑动或手指在手机屏幕上拖拽时，战机/挡板直接平滑跟随光标位置，响应灵敏无延迟。',
                  },
                  {
                    label: '🚀 自动开火+动态星空',
                    prompt:
                      '请让玩家战机自动连续发射金色激光并播放音效，敌机按波次下落，并绘制深邃流动的动态宇宙星空背景与击碎爆炸粒子特效。',
                  },
                  {
                    label: '🛡️ 保证运行·保底重写',
                    prompt:
                      '请重新输出一个最简单、最稳健、零报错的标准版应用。要求：所有函数和变量先声明后调用，主循环自启动，点击与滑动均灵敏可用，保证 100% 能跑起来！',
                  },
                ].map((pill, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleQuickPrompt(pill.prompt, pill.label)}
                    className={`shrink-0 text-[11px] px-2.5 py-1 rounded-full border transition whitespace-nowrap ${
                      isDark
                        ? 'bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-emerald-300 border-slate-800 hover:border-emerald-500/40'
                        : 'bg-white hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border-slate-200 hover:border-emerald-400 shadow-xs'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            )}

            {!isGenerating && (
              <SkillSelectorBar
                skills={availableSkills}
                selectedSkillIds={selectedSkillIds}
                onToggleSkill={handleToggleSkillId}
                onClearSkills={() => setSelectedSkillIds([])}
                onOpenSettingsSkills={() => {
                  setSettingsSection('skills');
                  setIsSettingsOpen(true);
                }}
                slashOpen={Boolean(!slashDismissed && /(?:^|\s)\/[^\s/]*$/.test(input))}
                slashQuery={(input.match(/(?:^|\s)\/([^\s/]*)$/)?.[1]) || ''}
                onCloseSlash={() => setSlashDismissed(true)}
                onConsumeSlashCommand={() => {
                  setInput((prev) => prev.replace(/(?:^|\s)\/[^\s/]*$/, '').trimStart());
                }}
                isDark={isDark}
              />
            )}

            <div className="p-3.5 pt-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendMessage();
                }}
                onDragOver={(e) => {
                  if (e.dataTransfer?.types?.includes('Files')) {
                    e.preventDefault();
                    if (!isDraggingImage) setIsDraggingImage(true);
                  }
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setIsDraggingImage(false);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDraggingImage(false);
                  const droppedFiles = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
                  if (droppedFiles.length > 0) {
                    void addChatImageFiles(droppedFiles);
                  }
                }}
                className={`relative rounded-xl transition ${
                  isDraggingImage
                    ? 'ring-2 ring-emerald-500 bg-emerald-500/5'
                    : ''
                }`}
              >
                <input
                  ref={imageFileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  multiple
                  onChange={handleImageFileSelect}
                  className="hidden"
                />

                {(pendingImages.length > 0 || imageUploadError) && (
                  <div
                    className={`mb-2 rounded-xl border p-2 space-y-1.5 ${
                      isDark
                        ? 'bg-slate-900/90 border-slate-800'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    {pendingImages.length > 0 && (
                      <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                        {pendingImages.map((img) => (
                          <div
                            key={img.id}
                            className={`relative shrink-0 w-16 h-16 rounded-lg overflow-hidden border group ${
                              isDark ? 'border-slate-700 bg-slate-950' : 'border-slate-300 bg-white'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setLightboxImage({ url: img.dataUrl, name: img.name })}
                              className="w-full h-full block focus:outline-none"
                              title={`点击预览：${img.name}`}
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={img.dataUrl}
                                alt={img.name}
                                className="w-full h-full object-cover"
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemovePendingImage(img.id)}
                              title="移除图片"
                              className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-slate-950/80 hover:bg-rose-600 text-white flex items-center justify-center shadow transition"
                            >
                              <X className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        ))}
                        <span
                          className={`text-[11px] shrink-0 px-1.5 ${
                            isDark ? 'text-slate-400' : 'text-slate-500'
                          }`}
                        >
                          {pendingImages.length}/{MAX_CHAT_IMAGES}
                        </span>
                      </div>
                    )}
                    {imageUploadError && (
                      <div className="flex items-center justify-between gap-2 text-[11px] text-rose-400 px-1">
                        <span>{imageUploadError}</span>
                        <button
                          type="button"
                          onClick={() => setImageUploadError('')}
                          className="text-slate-400 hover:text-slate-200"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <textarea
                  value={input}
                  onChange={(e) => {
                    setSlashDismissed(false);
                    setInput(e.target.value);
                  }}
                  onPaste={handleInputPaste}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setSlashDismissed(true);
                      return;
                    }
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  disabled={isGenerating}
                  rows={3}
                  placeholder="描述你的想法，输入 / 叠加技能包，或直接 Ctrl+V 粘贴/上传截图让 AI 分析..."
                  className={`w-full rounded-xl px-3.5 py-2.5 border transition resize-none disabled:opacity-60 focus:outline-none focus:ring-1 ${
                    agentSettings.appearance.uiDensity === 'compact'
                      ? 'text-xs'
                      : agentSettings.appearance.uiDensity === 'comfortable'
                      ? 'text-sm'
                      : 'text-xs sm:text-sm'
                  } ${
                    isDark
                      ? 'bg-slate-900 border-slate-800 text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:ring-emerald-500'
                      : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:border-emerald-600 focus:ring-emerald-500 focus:bg-white'
                  }`}
                />

                <div className="flex items-center justify-between mt-2 px-1 gap-2">
                  <div className="flex items-center space-x-2 min-w-0">
                    <button
                      type="button"
                      disabled={isGenerating || isProcessingImages || pendingImages.length >= MAX_CHAT_IMAGES}
                      onClick={() => imageFileInputRef.current?.click()}
                      title="上传图片或截图（也支持直接在输入框 Ctrl+V 粘贴或拖拽）"
                      className={`shrink-0 px-2.5 py-1 rounded-lg border text-xs font-medium transition flex items-center space-x-1.5 disabled:opacity-50 ${
                        pendingImages.length > 0
                          ? isDark
                            ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/60'
                            : 'bg-emerald-50 border-emerald-300 text-emerald-700 hover:bg-emerald-100'
                          : isDark
                          ? 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white'
                          : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {isProcessingImages ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5" />
                      )}
                      <span>{pendingImages.length > 0 ? `图片 (${pendingImages.length}/${MAX_CHAT_IMAGES})` : '上传图片'}</span>
                    </button>
                    <span className={`text-[11px] hidden sm:inline truncate ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                      支持 Ctrl+V 粘贴截图 · 回车发送 · Shift+回车换行
                    </span>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    {isGenerating ? (
                      <button
                        type="button"
                        onClick={handleStop}
                        className="px-3 py-1.5 bg-rose-600/80 hover:bg-rose-600 text-white rounded-lg text-xs font-medium transition flex items-center space-x-1.5"
                      >
                        <Square className="w-3.5 h-3.5 fill-current" />
                        <span>停止</span>
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={(!input.trim() && pendingImages.length === 0) || isProcessingImages}
                        className={`px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold shadow transition flex items-center space-x-1.5 ${
                          isDark ? 'disabled:bg-slate-800 disabled:text-slate-500' : 'disabled:bg-slate-200 disabled:text-slate-400'
                        }`}
                      >
                        <span>{pendingImages.length > 0 && !input.trim() ? '分析图片' : '生成应用'}</span>
                        <Send className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </form>
            </div>
          </div>
        </section>

        {/* Right Column: Live Preview Area */}
        <section
          id="preview-column"
          className={`flex-1 flex-col h-full overflow-hidden transition-colors ${
            isDark ? 'bg-slate-900' : 'bg-slate-200'
          } ${activeTab === 'preview' ? 'flex' : 'hidden md:flex'}`}
        >
          {/* Preview Toolbar */}
          <div
            className={`h-10 border-b px-3 flex items-center justify-between shrink-0 transition-colors ${
              isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200 shadow-xs'
            }`}
          >
            <div className="flex items-center space-x-2">
              <span className={`inline-flex items-center space-x-1.5 text-xs font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                <span
                  className={`w-2 h-2 rounded-full ${
                    sandboxError
                      ? 'bg-rose-500 animate-ping'
                      : currentHtml
                      ? 'bg-emerald-500 animate-pulse'
                      : 'bg-slate-400'
                  }`}
                />
                <span>实时沙箱 (Sandbox)</span>
              </span>

              {sandboxError ? (
                <span className="text-[10px] bg-rose-500/10 text-rose-400 border border-rose-500/30 px-2 py-0.5 rounded font-mono">
                  异常捕获
                </span>
              ) : lastUpdated ? (
                <span className={`text-[10px] font-mono hidden sm:inline ${isDark ? 'text-slate-500' : 'text-slate-400'}`}>
                  更新: {lastUpdated}
                </span>
              ) : null}

              {autoFixLoopEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    setSettingsSection('prompt');
                    setIsSettingsOpen(true);
                  }}
                  title="已启用“自动修改错误”（发现运行报错将循环自动修复直至零报错），点击打开设置"
                  className={`hidden md:inline-flex items-center space-x-1 text-[10px] px-2 py-0.5 rounded border font-medium transition cursor-pointer ${
                    autoFixRound > 0 && !autoFixPaused
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30 animate-pulse'
                      : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                  }`}
                >
                  <Wrench className="w-3 h-3" />
                  <span>
                    {autoFixRound > 0 && !autoFixPaused
                      ? `自动修错 (${autoFixRound}/${MAX_AUTO_FIX_ROUNDS})`
                      : '自动修错已启用'}
                  </span>
                </button>
              )}
            </div>

            <div className="flex items-center space-x-1.5">
              {/* 🎮 唤醒开局 / 激活按键 */}
              {currentHtml && (
                <button
                  onClick={handleFocusSandbox}
                  className={`px-2.5 py-1 rounded-lg text-xs transition flex items-center space-x-1 font-medium shadow-sm border ${
                    isDark
                      ? 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-200 border-emerald-500/40'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-300'
                  }`}
                  title="如果画面静止或等待按键，点击立即唤醒画面并激活键盘/触控"
                >
                  <Gamepad2 className="w-3.5 h-3.5 text-emerald-500" />
                  <span>唤醒开局</span>
                </button>
              )}

              {/* 💻 在线编辑源码 & 重新运行 */}
              {currentHtml && (
                <button
                  onClick={() => setShowSourceCode(true)}
                  className={`px-2.5 py-1 rounded-lg text-xs transition flex items-center space-x-1 font-medium shadow-sm border ${
                    isDark
                      ? 'bg-slate-800/80 hover:bg-slate-700 text-slate-200 border-slate-700'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                  }`}
                  title="在线编辑 HTML / CSS / JS 源码并重新编译运行"
                >
                  <Code2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>源码与编辑</span>
                </button>
              )}

              {/* 💡 画面没动静？排查向导 */}
              {currentHtml && (
                <button
                  onClick={() => setShowTroubleshoot(true)}
                  className={`px-2.5 py-1 rounded-lg text-xs transition flex items-center space-x-1 shadow-sm font-medium border ${
                    isDark
                      ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-700 border-amber-300'
                  }`}
                  title="如果生成后画面黑屏、按键没反应，点击打开排查向导"
                >
                  <HelpCircle className="w-3.5 h-3.5 text-amber-500" />
                  <span>画面没动静？</span>
                </button>
              )}

              {/* 控制台日志 */}
              {currentHtml && (
                <button
                  onClick={() => setShowConsoleLogs(!showConsoleLogs)}
                  className={`px-2 py-1 rounded-lg text-xs transition flex items-center space-x-1 border ${
                    consoleLogs.some((l) => l.level === 'error')
                      ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                      : isDark
                      ? 'bg-slate-900 text-slate-400 hover:text-slate-200 border-slate-800'
                      : 'bg-slate-100 text-slate-700 hover:text-slate-900 border-slate-300'
                  }`}
                  title="查看沙箱内控制台输出与错误"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">日志</span>
                  <span className="text-[10px] font-mono">({consoleLogs.length})</span>
                </button>
              )}

              {/* 🔄 重新开局 / 重启游戏 */}
              {currentHtml && (
                <button
                  onClick={handleRefreshIframe}
                  className={`px-2.5 py-1 rounded-lg text-xs transition flex items-center space-x-1 font-medium shadow-sm border ${
                    isDark
                      ? 'bg-slate-800/80 hover:bg-slate-700 text-slate-200 border-slate-700'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                  }`}
                  title="重新开局（Restart / 重置游戏并重新加载）"
                >
                  <RotateCcw className="w-3.5 h-3.5 text-blue-400" />
                  <span>重开 (Restart)</span>
                </button>
              )}

              <button
                onClick={() => setIsFullscreen(true)}
                disabled={!currentHtml}
                className={`p-1.5 rounded transition ${
                  isDark
                    ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                } disabled:opacity-30`}
                title="全屏运行体验"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={() => handleExportZip()}
                disabled={!currentHtml || isExportingZip}
                className={`sm:hidden p-1.5 rounded transition ${
                  isDark
                    ? 'text-emerald-400 hover:text-emerald-300 hover:bg-slate-800'
                    : 'text-emerald-600 hover:text-emerald-700 hover:bg-slate-100'
                } disabled:opacity-30`}
                title="导出多文件工程 ZIP 包"
              >
                {isExportingZip ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Auto-Fix Status Banner */}
          {autoFixNotice && !sandboxError && (
            <div
              className={`border-b px-3.5 py-2 flex items-center justify-between text-xs z-10 shrink-0 ${
                autoFixNotice.startsWith('✅')
                  ? 'bg-emerald-950/85 border-emerald-500/40 text-emerald-200'
                  : 'bg-amber-950/85 border-amber-500/40 text-amber-200'
              }`}
            >
              <div className="flex items-center space-x-2 truncate mr-3">
                {isGenerating && autoFixRound > 0 ? (
                  <Loader2 className="w-4 h-4 animate-spin text-amber-400 shrink-0" />
                ) : (
                  <Wrench className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate font-medium">{autoFixNotice}</span>
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setAutoFixNotice('')}
                  className="p-1 opacity-75 hover:opacity-100 rounded"
                  title="关闭提示"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Sandbox Error Banner */}
          {sandboxError && (
            <div className="bg-rose-950/90 border-b border-rose-500/40 px-3.5 py-2 flex items-center justify-between text-xs text-rose-200 backdrop-blur-sm z-10 shrink-0">
              <div className="flex items-center space-x-2 truncate mr-3">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="font-semibold text-rose-300 shrink-0">代码报错：</span>
                <span className="truncate font-mono text-[11px] text-rose-100">
                  {sandboxError.message}
                </span>
                {sandboxError.lineno && (
                  <span className="text-[10px] px-1.5 py-0.5 bg-rose-900/60 rounded border border-rose-800 shrink-0">
                    第 {sandboxError.lineno} 行
                  </span>
                )}
                {autoFixLoopEnabled && !autoFixPaused && !isGenerating && (
                  <span className="text-[10px] px-2 py-0.5 bg-amber-500/20 text-amber-200 rounded border border-amber-400/40 shrink-0">
                    即将自动循环修复 ({autoFixRound + 1}/{MAX_AUTO_FIX_ROUNDS})...
                  </span>
                )}
              </div>
              <div className="flex items-center space-x-2 shrink-0">
                {autoFixLoopEnabled && !autoFixPaused && (
                  <button
                    type="button"
                    onClick={() => {
                      setAutoFixPaused(true);
                      setAutoFixNotice('已暂停自动循环修复；可手动点击修复或保底重写。');
                    }}
                    className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs font-medium"
                  >
                    暂停自修
                  </button>
                )}
                {autoFixLoopEnabled && autoFixPaused && (
                  <button
                    type="button"
                    onClick={() => {
                      autoFixRoundRef.current = 0;
                      setAutoFixRound(0);
                      setAutoFixPaused(false);
                    }}
                    className="px-2 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded text-xs font-semibold"
                  >
                    继续自动修复
                  </button>
                )}
                {agentSettings.promptMode.autoFixHints && (
                  <>
                    <button
                      onClick={() => {
                        setAutoFixPaused(false);
                        handleAutoFixError(false);
                      }}
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-xs font-semibold shadow transition flex items-center space-x-1"
                      title="让 AI 定位并尝试修复报错代码"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>⚡ 修复报错</span>
                    </button>
                    <button
                      onClick={handleSafeFallbackRewrite}
                      className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded text-xs font-bold shadow transition flex items-center space-x-1"
                      title="连续报错或画面残缺时，点击彻底抛弃破损代码，让 AI 重新生成一个保证能玩的极简标准版"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-slate-950" />
                      <span>🛡️ 保底重写稳定版</span>
                    </button>
                  </>
                )}
                <button
                  onClick={() => setSandboxError(null)}
                  className="p-1 text-rose-400 hover:text-rose-200 rounded"
                  title="忽略此报错"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Sandbox Iframe */}
          <div
            className={`flex-1 relative flex items-center justify-center overflow-hidden transition-colors ${
              isDark ? 'bg-slate-950' : 'bg-slate-100'
            }`}
          >
            {/* Focus Toast Alert */}
            {showFocusTip && (
              <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 bg-emerald-950/90 border border-emerald-500/40 text-emerald-200 text-xs px-3.5 py-2 rounded-xl shadow-2xl flex items-center space-x-2 animate-in fade-in slide-in-from-top-2 duration-200 backdrop-blur-md">
                <Gamepad2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{focusTipText}</span>
              </div>
            )}

            {!currentHtml ? (
              <div className="text-center p-8 space-y-3">
                <div
                  className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center text-3xl border transition-colors ${
                    isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-300 shadow-sm'
                  }`}
                >
                  {isGenerating ? <Loader2 className="w-7 h-7 text-emerald-400 animate-spin" /> : '🎮'}
                </div>
                <div>
                  <h4 className={`text-sm font-semibold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>
                    {isGenerating
                      ? streamingCodeStats.chars > 0
                        ? `正在实时生成应用代码 (${streamingCodeStats.lines} 行 · ${streamingCodeStats.chars} 字)...`
                        : '正在构思应用架构并编写代码...'
                      : '等待生成 Web 工程应用'}
                  </h4>
                  <p className={`text-xs mt-1 max-w-sm ${isDark ? 'text-slate-500' : 'text-slate-500'}`}>
                    {isGenerating
                      ? '复杂物理互动小游戏约需 20~45 秒，代码输出完成后将自动在右侧沙箱立即运行。'
                      : '在左侧对话框输入想法，AI 生成的代码将自动提取解耦并在沙箱内秒级热渲染。'}
                  </p>
                </div>
              </div>
            ) : (
              <iframe
                key={`sandbox-${sandboxReloadTick}`}
                ref={iframeRef}
                id="live-app-sandbox"
                srcDoc={probedCurrentHtml}
                onLoad={handleSandboxIframeLoad}
                sandbox="allow-scripts allow-modals allow-same-origin"
                className="w-full h-full border-0 bg-[#090d16]"
                title="Vibe App Sandbox"
              />
            )}
          </div>

          {/* Console Logs Panel Drawer */}
          {showConsoleLogs && (
            <div
              className={`h-44 border-t flex flex-col shrink-0 z-10 transition-colors ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <div
                className={`h-7 border-b px-3 flex items-center justify-between text-xs ${
                  isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className={`flex items-center space-x-2 ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                  <Terminal className="w-3.5 h-3.5" />
                  <span className={`font-semibold ${isDark ? 'text-slate-300' : 'text-slate-800'}`}>沙箱控制台日志 (Console)</span>
                  <span className="text-[10px] font-mono">共 {consoleLogs.length} 条</span>
                </div>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => setConsoleLogs([])}
                    className={`text-[11px] px-1.5 py-0.5 rounded transition ${
                      isDark ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800' : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                    }`}
                  >
                    清空
                  </button>
                  <button
                    onClick={() => setShowConsoleLogs(false)}
                    className={`p-1 ${isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-600 hover:text-slate-900'}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="flex-1 overflow-y-auto p-2 font-mono text-[11px] space-y-1 select-text">
                {consoleLogs.length === 0 ? (
                  <div className={`text-center py-4 ${isDark ? 'text-slate-600' : 'text-slate-400'}`}>暂无控制台日志输出</div>
                ) : (
                  consoleLogs.map((log) => (
                    <div
                      key={log.id}
                      className={`flex items-start space-x-2 leading-relaxed ${
                        log.level === 'error'
                          ? 'text-rose-400 bg-rose-500/10 px-1.5 py-0.5 rounded'
                          : log.level === 'warn'
                          ? 'text-amber-500'
                          : isDark
                          ? 'text-slate-300'
                          : 'text-slate-700'
                      }`}
                    >
                      <span className={`shrink-0 text-[10px] ${isDark ? 'text-slate-600' : 'text-slate-400'}`}>{log.time}</span>
                      <span className="break-all">{log.text}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Fullscreen Mode Modal */}
      {isFullscreen && (
        <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col">
          <div className="h-10 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between shrink-0">
            <span className="text-xs text-slate-300 font-semibold flex items-center space-x-2">
              <span>⚡ Vibe Coding - 全屏预览运行模式</span>
            </span>
            <button
              onClick={() => setIsFullscreen(false)}
              className="px-3 py-1 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition flex items-center space-x-1"
            >
              <Minimize2 className="w-3 h-3" />
              <span>退出全屏</span>
            </button>
          </div>
          <div className="flex-1 relative bg-[#090d16]">
            <iframe
              key={`fullscreen-sandbox-${sandboxReloadTick}`}
              ref={fullscreenIframeRef}
              srcDoc={probedCurrentHtml}
              sandbox="allow-scripts allow-modals allow-same-origin"
              className="w-full h-full border-0 bg-[#090d16]"
              title="Fullscreen Vibe Sandbox"
            />
          </div>
        </div>
      )}

      {/* Multi-File Source Code & Online Editor Modal */}
      {showSourceCode && (
        <SourceCodeEditorModal
          isOpen={showSourceCode}
          onClose={() => setShowSourceCode(false)}
          currentHtml={currentHtml}
          projectFiles={projectFiles}
          onApplyCode={handleApplyEditedCode}
          onExportZip={handleExportZip}
          onExportHtml={handleExportHtml}
          isExportingZip={isExportingZip}
          injectSandboxProbe={injectSandboxProbe}
          isDark={isDark}
          projectName={messages.find((m) => m.role === 'user')?.content?.slice(0, 20) || 'vibe-project'}
        />
      )}

      {/* 💡 Troubleshoot Diagnostic Modal */}
      {showTroubleshoot && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60 shrink-0">
              <div className="flex items-center space-x-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 text-base">
                  💡
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">为什么生成后，画面没有动静或黑屏？</h3>
                  <p className="text-[11px] text-slate-400">社团学生常见问题排查与一键优化指引</p>
                </div>
              </div>
              <button
                onClick={() => setShowTroubleshoot(false)}
                className="p-1.5 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 overflow-y-auto select-text">
              {/* 核心痛点：气球或动画出现一根根彩色竖条/拉丝重影，或 Restart 没反应 */}
              <div className="p-4 rounded-xl bg-purple-950/40 border border-purple-500/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-xs font-bold text-purple-300">
                    <span className="w-5 h-5 rounded-full bg-purple-500/20 text-purple-400 flex items-center justify-center text-[11px] font-mono">
                      ✦
                    </span>
                    <span>为什么气球或动画出现一根根彩色长竖条/拉丝重影，或 Restart 没反应？</span>
                  </div>
                  <button
                    onClick={() => {
                      setShowTroubleshoot(false);
                      handleQuickPrompt(
                        '请修复当前 Canvas 动画代码：1. 在 requestAnimationFrame 动画主循环第一行必须添加清屏重绘背景代码：ctx.fillStyle = "#090d16"; ctx.fillRect(0, 0, canvas.width, canvas.height); 彻底杜绝残影拉丝；2. 气球生成节奏控制在每 50 帧生成 1 个（同屏保持 6~10 个），具有圆润椭圆造型与高光质感，戳破时立即从数组移除并播放 window.playSfx("pop") 伴随彩色爆裂粒子；3. 重新开始函数必须明确绑定到 window.restart = function() { ... }，确保点击 100% 灵敏重新开局！'
                      );
                    }}
                    className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded text-xs flex items-center space-x-1 shadow transition"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>一键修复拉丝与重开</span>
                  </button>
                </div>
                <div className="text-xs text-purple-100/90 leading-relaxed space-y-1.5 pl-7">
                  <p>
                    <strong>【原因 1：Canvas 动画主循环漏写清屏】</strong>：
                    小游戏在向上移动气球或物体时，若在每帧循环中漏写了 <code className="bg-purple-900/60 px-1 py-0.5 rounded text-purple-200">ctx.clearRect(...)</code> 或 <code className="bg-purple-900/60 px-1 py-0.5 rounded text-purple-200">ctx.fillRect(...)</code> 重绘背景，上一帧画出的圆点就会一直停留在屏幕上，导致气球升起时像“涂抹油漆”一样拉成一根根丑陋的实心彩色竖条！
                  </p>
                  <p>
                    <strong>【原因 2：Restart 函数作用域被锁在局部闭包】</strong>：
                    HTML 按钮的 <code className="bg-purple-900/60 px-1 py-0.5 rounded text-purple-200">onclick=&quot;restart()&quot;</code> 只能调用全局 <code className="bg-purple-900/60 px-1 py-0.5 rounded text-purple-200">window.restart</code>。如果模型将函数写在局部函数内，点击就会报错未定义或无反应。
                  </p>
                </div>
                <div className="pl-7 pt-1 flex flex-wrap gap-2">
                  <button
                    onClick={() => {
                      setShowTroubleshoot(false);
                      handleQuickPrompt(
                        '请修复当前代码：1. 在 requestAnimationFrame 动画循环每一帧第一行必须清屏重绘背景：ctx.fillStyle = "#090d16"; ctx.fillRect(0, 0, canvas.width, canvas.height); 杜绝残影拉丝；2. 气球生成节奏控制在每 50 帧 1 个（同屏 6~10 个），戳破时调用 window.playSfx("pop") 并爆裂彩色粒子；3. 重新开始函数必须明确暴露到全局 window.restart，确保点击立即重开！'
                      );
                    }}
                    className="text-xs px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-500/40 transition flex items-center space-x-1.5 font-bold"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                    <span>👉 让 AI 补齐 Canvas 每一帧清屏重绘，修复 Restart 按钮响应</span>
                  </button>
                </div>
              </div>

              {/* 核心痛点：经过几次修复代码后，画面还是不正常或残缺 */}
              <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-500/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-xs font-bold text-rose-300">
                    <span className="w-5 h-5 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center text-[11px] font-mono">
                      !
                    </span>
                    <span>为什么连续修复代码后，画面还是黑屏/残缺或反复报错？</span>
                  </div>
                  <button
                    onClick={handleSafeFallbackRewrite}
                    className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded text-xs flex items-center space-x-1 shadow transition"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>保底重写稳定版</span>
                  </button>
                </div>
                <div className="text-xs text-rose-100/90 leading-relaxed space-y-1.5 pl-7">
                  <p>
                    <strong>【原因真相】AI 陷入了“修修补补”的局部死循环：</strong>
                    大模型在尝试微修某一行报错（如 <code className="bg-rose-900/60 px-1 py-0.5 rounded text-rose-200">updateGame is not defined</code>）时，容易只写一个空的伪函数，却不小心删减了敌机生成、战机移动和游戏主循环，导致虽然不弹红字了，但画面却原地静止卡死！
                  </p>
                  <p className="text-slate-300">
                    <strong>学生应对指南（黄金法则：可运行高于一切，宁简勿崩）：</strong>
                    <br />
                    1. <strong>不要在破损代码上继续修</strong>：点击下方【🛡️ 抛弃报错·保底重写稳定版】，让 AI 抛弃历史破损代码，从零输出一个极简、100% 能跑的标准版！
                    <br />
                    2. <strong>新建项目重启上下文</strong>：点击左上角【🗑️ 新建项目】，清空积累的历史报错干扰，重新让 AI 生成；
                    <br />
                    3. <strong>分步迭代法</strong>：先让最简单的“战机移动+发射”跑起来；跑通后再发消息让 AI 逐步增加“敌机、爆炸、计分”。
                  </p>
                </div>
                <div className="pl-7 pt-1 flex flex-wrap gap-2">
                  <button
                    onClick={handleSafeFallbackRewrite}
                    className="text-xs px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 transition flex items-center space-x-1.5 font-bold"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
                    <span>👉 抛弃刚才报错的代码，保底重写一个稳定版（保证可玩）</span>
                  </button>
                </div>
              </div>

              {/* 核心问题：点了“开始游戏”为什么没反应？ */}
              <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/40 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-xs font-bold text-amber-300">
                    <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center text-[11px] font-mono">
                      ★
                    </span>
                    <span>为什么点了画面中央的【开始游戏】没有反应？（学生常见）</span>
                  </div>
                  <button
                    onClick={() => {
                      handleFocusSandbox();
                      setShowTroubleshoot(false);
                    }}
                    className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded text-xs flex items-center space-x-1 shadow transition"
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span>立即按键开局</span>
                  </button>
                </div>
                <div className="text-xs text-amber-100/90 leading-relaxed space-y-1.5 pl-7">
                  <p>
                    <strong>【原因真相】Canvas 画布上的“假按钮”：</strong>
                    大模型是用 2D 画笔把【▶ 开始游戏 / START】图案画在画布像素上的，有时候模型漏写了鼠标点击位置判断，但它的底层脚本其实在等待你按下
                    <strong className="text-white underline mx-1">键盘【空格键】(Space)</strong> 或 
                    <strong className="text-white underline mx-1">【Enter 回车键】</strong>！
                  </p>
                  <p className="text-slate-300">
                    <strong>学生现场解决 3 招：</strong>
                    <br />
                    1. <strong>最快解法</strong>：鼠标在右侧画面点一下激活焦点，直接按一下键盘的<span className="text-emerald-300 font-bold mx-1">【空格键】</span>或<span className="text-emerald-300 font-bold mx-1">【Enter 键】</span>，游戏通常会立刻开局！
                    <br />
                    2. <strong>AI 一键重构</strong>：点击下方快捷指令，让 AI 把按钮改用真实的网页按钮，或者支持“点击屏幕任意处开局”：
                  </p>
                </div>
                <div className="pl-7 pt-1 flex flex-wrap gap-2">
                  <button
                    onClick={() =>
                      handleQuickPrompt(
                        '刚才画面上的【开始游戏】按钮点击没有反应。请改用真实的 HTML <button> 元素居中覆盖在画布上方（绝对定位 z-index: 20），或者让【点击画面任意位置 / 触屏任意处 / 按空格键】都能直接开始游戏，并确保战机支持鼠标拖拽移动！'
                      )
                    }
                    className="text-xs px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 transition flex items-center space-x-1.5 font-medium"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span>👉 让 AI 改用真实 HTML 按钮 / 点击任意处开局</span>
                  </button>
                </div>
              </div>

              {/* 原因 1 */}
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/90 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-xs font-semibold text-emerald-300">
                    <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center text-[11px] font-mono">
                      1
                    </span>
                    <span>键盘按键未激活（焦点停留在左侧对话框）</span>
                  </div>
                  <button
                    onClick={() => {
                      handleFocusSandbox();
                      setShowTroubleshoot(false);
                    }}
                    className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-medium flex items-center space-x-1 shadow transition"
                  >
                    <Gamepad2 className="w-3.5 h-3.5" />
                    <span>激活键盘焦点</span>
                  </button>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed pl-7">
                  刚才在左侧输入文字后，浏览器的光标焦点停留在输入框上。右侧游戏收不到{' '}
                  <code className="bg-slate-800 px-1 py-0.5 rounded text-emerald-300 font-mono text-[11px]">
                    keydown
                  </code>{' '}
                  按键。
                  <br />
                  <strong className="text-slate-200">解决办法：</strong>
                  只需在右侧画面黑框内<strong>点击一下鼠标</strong>，或点击右上角【🎮 激活按键】，然后试着按空格或左右键！
                </p>
              </div>

              {/* 原因 2 */}
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/90 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-xs font-semibold text-purple-300">
                    <span className="w-5 h-5 rounded-full bg-purple-500/20 text-purple-400 flex items-center justify-center text-[11px] font-mono">
                      2
                    </span>
                    <span>改为鼠标直接拖拽或触屏控制（手感更爽）</span>
                  </div>
                </div>
                <p className="text-xs text-slate-400 leading-relaxed pl-7">
                  在电脑机房或手机上，鼠标滑动跟随或触屏拖拽比键盘更丝滑，也无需担心按键失焦问题。
                </p>
                <div className="pl-7 pt-1">
                  <button
                    onClick={() =>
                      handleQuickPrompt(
                        '请优化操作方式：让战机自动连续射击，鼠标光标在画面内滑动时战机直接丝滑跟随移动，手机触屏手指拖动战机，体验更流畅！'
                      )
                    }
                    className="text-xs px-3 py-1.5 rounded-lg bg-purple-500/10 hover:bg-purple-500/20 text-purple-300 border border-purple-500/30 transition flex items-center space-x-1.5"
                  >
                    <Zap className="w-3.5 h-3.5 text-purple-400" />
                    <span>👉 让战机自动开火，鼠标直接拖拽移动</span>
                  </button>
                </div>
              </div>

              {/* 原因 3 */}
              <div className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800/90 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2 text-xs font-semibold text-rose-300">
                    <span className="w-5 h-5 rounded-full bg-rose-500/20 text-rose-400 flex items-center justify-center text-[11px] font-mono">
                      3
                    </span>
                    <span>代码可能在沙箱内部产生了 JavaScript 报错</span>
                  </div>
                  {sandboxError && (
                    <button
                      onClick={() => {
                        setShowTroubleshoot(false);
                        setAutoFixPaused(false);
                        handleAutoFixError(false);
                      }}
                      className="px-2.5 py-1 bg-rose-600 hover:bg-rose-500 text-white rounded text-xs font-medium flex items-center space-x-1 shadow"
                    >
                      <Wrench className="w-3.5 h-3.5" />
                      <span>让 AI 修复此报错</span>
                    </button>
                  )}
                </div>
                <p className="text-xs text-slate-400 leading-relaxed pl-7">
                  {sandboxError ? (
                    <span className="text-rose-300 font-mono text-[11px]">
                      已捕获报错: {sandboxError.message}
                    </span>
                  ) : (
                    '当前沙箱未检测到致命报错。您可以点击右上角【日志】按钮查看内部详细输出。'
                  )}
                </p>
                <div className="pl-7 pt-1">
                  <button
                    onClick={() =>
                      handleQuickPrompt(
                        '请彻底重写一个画面极具吸引力、带华丽星空背景、开局立即自动进入战斗且自适应窗口大小的星际飞机大战单文件 HTML 应用！'
                      )
                    }
                    className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition flex items-center space-x-1.5"
                  >
                    <span>🔄 让 AI 导师重新完整生成标准版</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-950/80 border-t border-slate-800 flex items-center justify-between shrink-0">
              <span className="text-xs text-slate-500">
                氛围编程（Vibe Coding）：边看边玩，自然语言持续对话调优
              </span>
              <button
                onClick={() => setShowTroubleshoot(false)}
                className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium rounded-lg transition"
              >
                我知道了
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Upload Project Modal */}
      {showUploadModal && (
        <UploadProjectModal
          isOpen={showUploadModal}
          onClose={() => setShowUploadModal(false)}
          currentCode={currentHtml}
          theme={theme}
          promptSteps={promptSteps}
          sourceProjectId={sourceProjectId}
          isCapturingScreenshots={isCapturingScreenshots}
          onRecaptureLatestScreenshot={handleRecaptureLatestScreenshot}
          onSuccess={handleProjectUploaded}
        />
      )}

      {/* Project Showcase Gallery Modal */}
      {showGalleryModal && (
        <ProjectGalleryModal
          isOpen={showGalleryModal}
          onClose={() => {
            // 关掉广场时重数一次：里面可能改过共享或删过作品
            setShowGalleryModal(false);
            fetchProjectsCount();
          }}
          theme={theme}
          initialTab={galleryInitialTab}
          onLoadProject={handleLoadProjectFromGallery}
          onRemixProject={handleRemixProjectFromGallery}
          onUsePrompt={(promptText) => {
            setInput(promptText);
            setActiveTab('chat');
          }}
        />
      )}

      {/* Agent Settings Modal */}
      {isSettingsOpen && (
        <AgentSettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          initialSection={settingsSection}
          settings={agentSettings}
          onUpdateSettings={persistAgentSettings}
          onResetSettings={() => {
            persistAgentSettings(DEFAULT_USER_AGENT_SETTINGS);
            setSelectedSkillIds([]);
          }}
          onClearLocalDraft={() => {
            handleNewProject();
          }}
          saveStatus={settingsSaveStatus}
          skills={availableSkills}
          skillsLoading={skillsLoading}
          onApplyDefaultSkillsToCurrent={(ids) => {
            const enabledSet = new Set(availableSkills.map((s) => s.id));
            setSelectedSkillIds(ids.filter((id) => enabledSet.has(id)).slice(0, 6));
            setIsSettingsOpen(false);
          }}
          user={user}
          onLogout={handleLogout}
        />
      )}

      {/* Lightbox Image Preview Modal */}
      {lightboxImage && (
        <div
          onClick={() => setLightboxImage(null)}
          className="fixed inset-0 z-[70] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center space-y-2"
          >
            <button
              type="button"
              onClick={() => setLightboxImage(null)}
              className="self-end p-1.5 rounded-lg bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-slate-700 transition"
              title="关闭预览"
            >
              <X className="w-4 h-4" />
            </button>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxImage.url}
              alt={lightboxImage.name}
              className="max-w-full max-h-[82vh] rounded-xl border border-slate-700 shadow-2xl object-contain bg-slate-900"
            />
            <span className="text-xs text-slate-300">{lightboxImage.name}</span>
          </div>
        </div>
      )}
    </div>
  );
}
