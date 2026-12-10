'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  X,
  Search,
  Heart,
  Eye,
  Play,
  RotateCcw,
  Download,
  Share2,
  Trophy,
  Sparkles,
  User,
  Clock,
  Trash2,
  ExternalLink,
  Code2,
  SlidersHorizontal,
  Gamepad2,
  Palette,
  Music,
  Wrench,
  Maximize2,
  Layers,
  Check,
  ChevronRight,
  Globe,
  Lock,
  History,
} from 'lucide-react';
import { getAuthorCredentials } from '@/lib/author-client';
import { buildIsolatedPreviewHtml } from '@/lib/preview-isolation';
import type { ProjectPromptStep } from '@/lib/prompt-history';
import PromptProcessViewer from '@/components/PromptProcessViewer';

export interface ProjectItem {
  id: string;
  title: string;
  description: string;
  author: string;
  // authorId 只下发给作者本人与超管（旧匿名作品的归属凭证），界面上判断归属一律用 isOwner
  authorId?: string;
  // 由服务端按登录身份算好：是不是我上传的、能不能改共享/删除
  isOwner?: boolean;
  canManage?: boolean;
  code?: string;
  codeLength?: number;
  hasCode?: boolean;
  category: 'game' | 'tool' | 'art' | 'music' | 'other';
  tags: string[];
  createdAt: number;
  updatedAt: number;
  likes: number;
  views: number;
  featured?: boolean;
  isPublic?: boolean;
  promptHistory?: ProjectPromptStep[];
  promptCount?: number;
}

interface ProjectGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'dark' | 'light';
  initialTab?: 'all' | 'my' | 'featured';
  onLoadProject: (project: ProjectItem) => void;
  onRemixProject?: (project: ProjectItem) => void;
  onUsePrompt?: (prompt: string) => void;
}

export default function ProjectGalleryModal({
  isOpen,
  onClose,
  theme,
  initialTab = 'all',
  onLoadProject,
  onRemixProject,
  onUsePrompt,
}: ProjectGalleryModalProps) {
  const [activeTab, setActiveTab] = useState<'all' | 'my' | 'featured'>(initialTab);
  const [prevInitialTab, setPrevInitialTab] = useState(initialTab);
  if (initialTab !== prevInitialTab) {
    setPrevInitialTab(initialTab);
    if (initialTab) {
      setActiveTab(initialTab);
    }
  }

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'newest' | 'likes' | 'views'>('newest');
  const [authorCreds] = useState(() => getAuthorCredentials());
  const currentAuthorId = authorCreds.authorId;
  const ownerSecret = authorCreds.ownerSecret;
  const [likedMap, setLikedMap] = useState<Record<string, boolean>>(() => {
    if (typeof window !== 'undefined') {
      try {
        return JSON.parse(localStorage.getItem('vibe_liked_projects') || '{}');
      } catch {
        return {};
      }
    }
    return {};
  });

  // Preview Modal state
  const [previewProject, setPreviewProject] = useState<ProjectItem | null>(null);
  const [previewCode, setPreviewCode] = useState<string>('');
  const [previewError, setPreviewError] = useState('');
  const [loadingCode, setLoadingCode] = useState(false);
  const [previewTab, setPreviewTab] = useState<'play' | 'prompts'>('play');
  const [previewFullscreen, setPreviewFullscreen] = useState(false);

  const previewIframeRef = useRef<HTMLIFrameElement>(null);
  // 连续点开多个作品时只认最后一次请求的结果，避免旧作品的代码盖到新标题下
  const previewRequestRef = useRef(0);
  // 关闭预览时让在途的详情请求失效，否则响应回来后预览又会弹出来
  const closePreview = () => {
    previewRequestRef.current += 1;
    setPreviewProject(null);
  };

  // 试玩预览在隔离源里运行（不带 allow-same-origin），这里补一份内存版本地存储兜底
  const isolatedPreviewHtml = useMemo(() => buildIsolatedPreviewHtml(previewCode), [previewCode]);

  // 服务端失败文案：业务接口用 error，登录中间件用 detail
  const readResponse = async (res: Response): Promise<{ ok: boolean; data: any }> => {
    const data = await res.json().catch(() => null);
    return { ok: res.ok, data };
  };
  const responseError = (data: any, fallback: string): string => data?.error || data?.detail || fallback;

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = {};
    if (currentAuthorId) h['X-Author-Id'] = currentAuthorId;
    if (ownerSecret) h['X-Owner-Secret'] = ownerSecret;
    return h;
  }, [currentAuthorId, ownerSecret]);

  useEffect(() => {
    let ignore = false;
    if (isOpen) {
      const load = async () => {
        try {
          const params = new URLSearchParams();
          if (selectedCategory !== 'all') {
            params.set('category', selectedCategory);
          }
          params.set('sort', sortBy);

          const res = await fetch(`/api/projects?${params.toString()}`, {
            headers: authHeaders(),
          });
          if (res.ok) {
            const data = await res.json();
            if (!ignore) {
              setProjects(data.projects || []);
            }
          }
        } catch {
          // Gracefully handle network error
        } finally {
          if (!ignore) {
            setLoading(false);
          }
        }
      };
      load();
    }
    return () => {
      ignore = true;
    };
  }, [isOpen, selectedCategory, sortBy, authHeaders]);

  const handleLike = async (e: React.MouseEvent, proj: ProjectItem) => {
    e.stopPropagation();
    if (likedMap[proj.id]) return;

    // Optimistic update
    setProjects((prev) =>
      prev.map((p) => (p.id === proj.id ? { ...p, likes: (p.likes || 0) + 1 } : p))
    );
    const newLiked = { ...likedMap, [proj.id]: true };
    setLikedMap(newLiked);
    localStorage.setItem('vibe_liked_projects', JSON.stringify(newLiked));

    try {
      await fetch(`/api/projects/${proj.id}/like`, {
        method: 'POST',
        headers: authHeaders(),
      });
    } catch {
      // Like failure handled gracefully
    }
  };

  const handleToggleVisibility = async (e: React.MouseEvent, proj: ProjectItem) => {
    e.stopPropagation();
    const nextIsPublic = proj.isPublic === false;
    try {
      const res = await fetch(`/api/projects/${proj.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders(),
        },
        body: JSON.stringify({ action: 'set_visibility', isPublic: nextIsPublic }),
      });
      const { ok, data } = await readResponse(res);
      if (ok && data) {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === proj.id
              ? { ...p, isPublic: data.isPublic, featured: data.featured }
              : p
          )
        );
        if (previewProject?.id === proj.id) {
          setPreviewProject((prev) =>
            prev ? { ...prev, isPublic: data.isPublic, featured: data.featured } : prev
          );
        }
      } else {
        alert(responseError(data, '切换共享权限失败，请重试'));
      }
    } catch {
      alert('切换共享权限失败，请重试');
    }
  };

  const handleDelete = async (e: React.MouseEvent, projId: string) => {
    e.stopPropagation();
    if (!confirm('确定要删除这个作品吗？')) return;

    try {
      const res = await fetch(`/api/projects/${projId}`, {
        method: 'DELETE',
        headers: authHeaders(),
      });
      if (res.ok) {
        setProjects((prev) => prev.filter((p) => p.id !== projId));
        if (previewProject?.id === projId) {
          closePreview();
        }
      } else {
        const data = await res.json().catch(() => null);
        alert(responseError(data, '删除失败，请重试'));
      }
    } catch {
      alert('删除失败，请重试');
    }
  };

  const handleOpenPreview = async (proj: ProjectItem, initialViewTab: 'play' | 'prompts' = 'play') => {
    const requestId = ++previewRequestRef.current;
    setPreviewProject(proj);
    setPreviewTab(initialViewTab);
    // 先清空上一个作品的代码：详情取不到时，预览框里不能残留别人作品的代码
    setPreviewCode('');
    setPreviewError('');
    setLoadingCode(true);

    try {
      const res = await fetch(`/api/projects/${proj.id}`, {
        headers: authHeaders(),
      });
      const { ok, data } = await readResponse(res);
      if (requestId !== previewRequestRef.current) return;
      if (!ok || !data?.project) {
        setPreviewError(responseError(data, '作品加载失败，可能已被作者设为私有或删除'));
        return;
      }
      setPreviewCode(data.project.code || '');
      setPreviewProject(data.project);
    } catch {
      if (requestId === previewRequestRef.current) {
        setPreviewError('网络连接异常，作品加载失败，请稍后重试');
      }
    } finally {
      if (requestId === previewRequestRef.current) {
        setLoadingCode(false);
      }
    }
  };

  const handleDownload = (e: React.MouseEvent, proj: ProjectItem) => {
    e.stopPropagation();
    fetch(`/api/projects/${proj.id}`, { headers: authHeaders() })
      .then(readResponse)
      .then(({ ok, data }) => {
        if (!ok || !data?.project?.code) {
          alert(responseError(data, '下载失败，作品可能已被作者设为私有或删除'));
          return;
        }
        const blob = new Blob([data.project.code as string], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${proj.title || 'vibe-project'}.html`;
        a.click();
        URL.revokeObjectURL(url);
      })
      .catch(() => alert('下载失败，请重试'));
  };

  const handleLoadIntoWorkbench = (proj: ProjectItem) => {
    fetch(`/api/projects/${proj.id}`, { headers: authHeaders() })
      .then(readResponse)
      .then(({ ok, data }) => {
        if (!ok || !data?.project) {
          alert(responseError(data, '载入失败，作品可能已被作者设为私有或删除'));
          return;
        }
        onLoadProject(data.project);
        onClose();
      })
      .catch(() => alert('载入失败，请重试'));
  };

  const handleRemix = (proj: ProjectItem) => {
    fetch(`/api/projects/${proj.id}`, { headers: authHeaders() })
      .then(readResponse)
      .then(({ ok, data }) => {
        if (!ok || !data?.project) {
          alert(responseError(data, '载入失败，作品可能已被作者设为私有或删除'));
          return;
        }
        if (onRemixProject) {
          onRemixProject(data.project);
          onClose();
        }
      })
      .catch(() => alert('载入失败，请重试'));
  };

  const filteredProjects = projects.filter((p) => {
    if (activeTab === 'all' && p.isPublic === false) return false;
    if (activeTab === 'featured' && (!p.featured || p.isPublic === false)) return false;
    if (activeTab === 'my' && !p.isOwner) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      p.title.toLowerCase().includes(q) ||
      p.author.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q))
    );
  });

  const publicCount = projects.filter((p) => p.isPublic !== false).length;
  const myCount = projects.filter((p) => p.isOwner).length;

  const isDark = theme === 'dark';

  const formatRelativeTime = (timestamp: number) => {
    try {
      const d = new Date(timestamp);
      return `${d.getMonth() + 1}月${d.getDate()}日`;
    } catch {
      return '';
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'game':
        return <Gamepad2 className="w-3.5 h-3.5 text-rose-500" />;
      case 'art':
        return <Palette className="w-3.5 h-3.5 text-purple-500" />;
      case 'music':
        return <Music className="w-3.5 h-3.5 text-sky-500" />;
      case 'tool':
        return <Wrench className="w-3.5 h-3.5 text-amber-500" />;
      default:
        return <Layers className="w-3.5 h-3.5 text-emerald-500" />;
    }
  };

  const getCategoryLabel = (category: string) => {
    switch (category) {
      case 'game':
        return '游戏互动';
      case 'art':
        return '视觉艺术';
      case 'music':
        return '声音音乐';
      case 'tool':
        return '实用工具';
      default:
        return '创意作品';
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/70 backdrop-blur-md animate-fadeIn">
      <div
        className={`w-full max-w-5xl h-[88vh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col transition-all ${
          isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        {/* Top Header */}
        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between shrink-0 ${
            isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold shadow-sm">
              🌟
            </div>
            <div>
              <h2 className="text-sm font-bold flex items-center space-x-2">
                <span>社团作品共享广场</span>
                <span className="text-[10px] bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 px-2 py-0.5 rounded font-mono font-medium">
                  {publicCount} 个共享作品
                </span>
              </h2>
              <p className="text-[11px] opacity-70">
                学生优秀 Vibe Coding 作品在线展厅 · 即时试玩 · 灵感交流 · 二次创作
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className={`p-1.5 rounded-lg transition ${
                isDark
                  ? 'text-slate-400 hover:text-white hover:bg-slate-800'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-200'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Tab & Filter Bar */}
        <div
          className={`px-5 py-2.5 border-b flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 shrink-0 ${
            isDark ? 'bg-slate-900/90 border-slate-800/80' : 'bg-white border-slate-200'
          }`}
        >
          {/* Main Tabs */}
          <div className="flex items-center space-x-1.5 overflow-x-auto">
            <button
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center space-x-1.5 ${
                activeTab === 'all'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <span>🌐 全部共享作品</span>
            </button>
            <button
              onClick={() => setActiveTab('featured')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center space-x-1.5 ${
                activeTab === 'featured'
                  ? 'bg-amber-500 text-white shadow-sm'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>精选推荐</span>
            </button>
            <button
              onClick={() => setActiveTab('my')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center space-x-1.5 ${
                activeTab === 'my'
                  ? 'bg-teal-600 text-white shadow-sm'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>我的作品</span>
              {myCount > 0 && (
                <span className="text-[10px] bg-white/20 px-1.5 py-0.2 rounded-full font-mono">
                  {myCount}
                </span>
              )}
            </button>
          </div>

          {/* Search & Sort Controls */}
          <div className="flex items-center space-x-2">
            <div className="relative flex-1 md:w-56">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索作品或作者..."
                className={`w-full pl-8 pr-3 py-1.5 text-xs rounded-xl border transition outline-none ${
                  isDark
                    ? 'bg-slate-950 border-slate-800 focus:border-emerald-500 text-white'
                    : 'bg-slate-50 border-slate-300 focus:border-emerald-600 text-slate-900'
                }`}
              />
            </div>

            <select
              value={sortBy}
              onChange={(e: any) => setSortBy(e.target.value)}
              className={`px-2.5 py-1.5 text-xs rounded-xl border outline-none font-medium ${
                isDark ? 'bg-slate-950 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-300 text-slate-700'
              }`}
            >
              <option value="newest">🕒 最新发布</option>
              <option value="likes">❤️ 最多点赞</option>
              <option value="views">👁️ 最多浏览</option>
            </select>
          </div>
        </div>

        {/* Category Pills */}
        <div
          className={`px-5 py-2 border-b flex items-center space-x-1.5 overflow-x-auto shrink-0 ${
            isDark ? 'bg-slate-950/40 border-slate-800/60' : 'bg-slate-50/70 border-slate-200'
          }`}
        >
          {[
            { id: 'all', label: '全部分类' },
            { id: 'game', label: '🎮 游戏互动' },
            { id: 'art', label: '🎨 视觉艺术' },
            { id: 'music', label: '🎵 声音音乐' },
            { id: 'tool', label: '🛠️ 实用工具' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                selectedCategory === cat.id
                  ? isDark
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : isDark
                  ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Project Cards Grid */}
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="h-48 flex flex-col items-center justify-center space-y-2 opacity-60">
              <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-xs">加载广场作品中...</p>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="h-64 flex flex-col items-center justify-center text-center space-y-3 opacity-70">
              <div className="w-12 h-12 rounded-2xl bg-slate-800/50 flex items-center justify-center text-2xl">
                📂
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold">暂无匹配的作品</p>
                <p className="text-xs opacity-80">
                  {activeTab === 'my'
                    ? '你还没有上传过作品，在右侧生成代码后点击【☁️ 上传作品】即可收录！'
                    : '换个搜索关键词试试看，或者成为第一个发布作品的同学吧！'}
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProjects.map((proj) => {
                const isMyOwn = proj.isOwner === true;
                const canManage = proj.canManage === true;
                const isLiked = likedMap[proj.id];

                return (
                  <div
                    key={proj.id}
                    onClick={() => handleOpenPreview(proj)}
                    className={`group rounded-2xl border p-4 flex flex-col justify-between transition-all duration-200 cursor-pointer hover:shadow-xl hover:-translate-y-0.5 ${
                      isDark
                        ? 'bg-slate-950/60 hover:bg-slate-950 border-slate-800 hover:border-emerald-500/50'
                        : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-emerald-400'
                    }`}
                  >
                    <div className="space-y-2.5">
                      {/* Card Header */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center space-x-1.5 flex-1 min-w-0">
                          <span className="p-1 rounded-md bg-slate-800/30 shrink-0">
                            {getCategoryIcon(proj.category)}
                          </span>
                          <h3 className="text-sm font-bold truncate group-hover:text-emerald-400 transition">
                            {proj.title}
                          </h3>
                        </div>

                        <div className="flex items-center space-x-1 shrink-0">
                          {proj.featured && (
                            <span className="text-[10px] bg-amber-500/10 text-amber-500 border border-amber-500/20 px-1.5 py-0.2 rounded font-semibold flex items-center space-x-0.5">
                              <span>⭐</span>
                              <span>精选</span>
                            </span>
                          )}
                          {proj.isPublic === false && (
                            <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/30 px-1.5 py-0.2 rounded font-medium flex items-center space-x-0.5">
                              <Lock className="w-2.5 h-2.5" />
                              <span>私有</span>
                            </span>
                          )}
                          {isMyOwn && (
                            <span className="text-[10px] bg-teal-500/10 text-teal-400 border border-teal-500/20 px-1.5 py-0.2 rounded font-medium">
                              我的
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Description */}
                      <p className="text-xs opacity-75 line-clamp-2 leading-relaxed min-h-[36px]">
                        {proj.description || '由高中编程社团学生通过自然语言 Vibe Coding 编写的互动应用作品。'}
                      </p>

                      {/* Author & Meta */}
                      <div className="flex items-center justify-between text-[11px] opacity-65 font-medium pt-1">
                        <div className="flex items-center space-x-1.5 truncate">
                          <User className="w-3.5 h-3.5 shrink-0 text-emerald-500" />
                          <span className="truncate">{proj.author}</span>
                        </div>
                        <div className="flex items-center space-x-2 shrink-0">
                          {(proj.promptCount || proj.promptHistory?.length || 0) > 0 && (
                            <span
                              className="inline-flex items-center space-x-1 px-1.5 py-0.2 rounded bg-sky-500/10 text-sky-400 border border-sky-500/20 text-[10px]"
                              title="已记录生成提示词与过程截图，点击查看复盘"
                            >
                              <History className="w-2.5 h-2.5" />
                              <span>{proj.promptCount || proj.promptHistory?.length}步</span>
                            </span>
                          )}
                          <span className="flex items-center space-x-1">
                            <Clock className="w-3 h-3" />
                            <span>{formatRelativeTime(proj.createdAt)}</span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Card Footer Actions */}
                    <div
                      className={`mt-4 pt-3 border-t flex items-center justify-between text-xs ${
                        isDark ? 'border-slate-800/80' : 'border-slate-100'
                      }`}
                    >
                      {/* Stats */}
                      <div className="flex items-center space-x-3">
                        <button
                          onClick={(e) => handleLike(e, proj)}
                          className={`flex items-center space-x-1 transition ${
                            isLiked ? 'text-rose-500 font-bold' : 'opacity-60 hover:text-rose-500'
                          }`}
                          title="点赞"
                        >
                          <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-rose-500 text-rose-500' : ''}`} />
                          <span>{proj.likes || 0}</span>
                        </button>
                        <div className="flex items-center space-x-1 opacity-60">
                          <Eye className="w-3.5 h-3.5" />
                          <span>{proj.views || 0}</span>
                        </div>
                      </div>

                      {/* Quick Buttons */}
                      <div className="flex items-center space-x-1">
                        {canManage && (
                          <>
                            <button
                              onClick={(e) => handleToggleVisibility(e, proj)}
                              className={`px-1.5 py-1 rounded-md border text-[10px] font-medium flex items-center space-x-1 transition ${
                                proj.isPublic === false
                                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-400 hover:bg-amber-500/20'
                                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                              }`}
                              title={proj.isPublic === false ? '当前为私有（仅自己可见），点击转为公开共享' : '当前为公开共享，点击设为私有'}
                            >
                              {proj.isPublic === false ? <Lock className="w-2.5 h-2.5" /> : <Globe className="w-2.5 h-2.5" />}
                              <span>{proj.isPublic === false ? '转公开' : '共享中'}</span>
                            </button>
                            <button
                              onClick={(e) => handleDelete(e, proj.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-400 transition"
                              title={isMyOwn ? '删除我的作品' : '删除作品'}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        <button
                          onClick={(e) => handleDownload(e, proj)}
                          className="p-1.5 text-slate-400 hover:text-emerald-400 transition"
                          title="下载工程代码"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        {(proj.promptCount || proj.promptHistory?.length || 0) > 0 && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenPreview(proj, 'prompts');
                            }}
                            className="px-2 py-1 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 border border-sky-500/20 rounded-lg font-medium flex items-center space-x-1 transition shadow-sm"
                            title="查看生成此作品的提示词过程与每步截图"
                          >
                            <History className="w-3 h-3" />
                            <span>复盘</span>
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenPreview(proj, 'play');
                          }}
                          className="px-2.5 py-1 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 border border-emerald-500/20 rounded-lg font-medium flex items-center space-x-1 transition shadow-sm"
                        >
                          <Play className="w-3 h-3 fill-emerald-400" />
                          <span>试玩</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Live Preview Modal (Sub-dialog for instant playing) */}
        {previewProject && (
          <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md animate-fadeIn">
            <div
              className={`w-full max-w-4xl h-[88vh] rounded-2xl border shadow-2xl overflow-hidden flex flex-col ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              {/* Preview Header */}
              <div
                className={`px-4 py-3 border-b flex items-center justify-between shrink-0 ${
                  isDark ? 'bg-slate-950 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center space-x-2.5">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                    <Play className="w-4 h-4 fill-emerald-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold flex items-center space-x-2">
                      <span>{previewProject.title}</span>
                      <span className="text-[10px] bg-slate-800 text-slate-300 px-2 py-0.2 rounded font-normal">
                        作者: {previewProject.author}
                      </span>
                    </h3>
                    <p className="text-[11px] opacity-70 line-clamp-1">
                      {previewProject.description || '纯原生 Web 互动工程作品'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center space-x-2">
                  {previewProject.canManage && (
                    <button
                      onClick={(e) => handleToggleVisibility(e, previewProject)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center space-x-1 transition ${
                        previewProject.isPublic === false
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-400 hover:bg-amber-500/20'
                          : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
                      }`}
                    >
                      {previewProject.isPublic === false ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                      <span>{previewProject.isPublic === false ? '私有 · 点击公开' : '公开 · 设为私有'}</span>
                    </button>
                  )}

                  <button
                    onClick={() => handleLoadIntoWorkbench(previewProject)}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition shadow"
                    title="将此作品直接载入到我的主工作台中"
                  >
                    <span>⚡ 载入此作品到工作台</span>
                  </button>

                  {onRemixProject && (
                    <button
                      onClick={() => handleRemix(previewProject)}
                      className="hidden sm:inline-flex px-3 py-1.5 bg-teal-600/20 hover:bg-teal-600/30 text-teal-300 border border-teal-500/30 rounded-lg text-xs font-semibold items-center space-x-1.5 transition"
                      title="在此代码基础上继续向 AI 提要求进行二次创作"
                    >
                      <span>🪄 二次创作 (Remix)</span>
                    </button>
                  )}

                  <button
                    onClick={(e) => handleDownload(e, previewProject)}
                    className="p-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 transition"
                    title="下载 HTML 文件"
                  >
                    <Download className="w-4 h-4" />
                  </button>

                  <button
                    onClick={closePreview}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Preview Sub-tabs: Live Play vs Prompt Process & Screenshots */}
              <div
                className={`px-4 py-2 border-b flex items-center justify-between shrink-0 ${
                  isDark ? 'bg-slate-900/70 border-slate-800' : 'bg-slate-100/70 border-slate-200'
                }`}
              >
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setPreviewTab('play')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                      previewTab === 'play'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : isDark
                        ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>实时试玩效果</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewTab('prompts')}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                      previewTab === 'prompts'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : isDark
                        ? 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                    }`}
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>提示词过程与界面截图</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                        previewTab === 'prompts'
                          ? 'bg-white/20 text-white'
                          : 'bg-sky-500/20 text-sky-400'
                      }`}
                    >
                      {previewProject.promptHistory?.length ?? previewProject.promptCount ?? 0} 步
                    </span>
                  </button>
                </div>

                <span className="hidden md:inline text-[11px] opacity-65">
                  对比每步提示词与界面截图，学习如何一步步引导 AI 写出好作品
                </span>
              </div>

              {/* Preview Body */}
              <div className="flex-1 bg-black relative overflow-hidden">
                {loadingCode ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 space-y-2">
                    <div className="w-7 h-7 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                    <p className="text-xs">加载作品详情中...</p>
                  </div>
                ) : previewError ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-300 space-y-2 p-6 text-center">
                    <div className="w-10 h-10 rounded-xl bg-slate-800/70 flex items-center justify-center">
                      <Lock className="w-5 h-5 text-amber-400" />
                    </div>
                    <p className="text-sm font-semibold text-slate-200">无法查看这个作品</p>
                    <p className="text-xs opacity-80 max-w-md">{previewError}</p>
                  </div>
                ) : previewTab === 'prompts' ? (
                  <PromptProcessViewer
                    projectId={previewProject.id}
                    projectTitle={previewProject.title}
                    promptHistory={previewProject.promptHistory || []}
                    theme={theme}
                    onUsePrompt={
                      onUsePrompt
                        ? (promptText) => {
                            onUsePrompt(promptText);
                            closePreview();
                            onClose();
                          }
                        : undefined
                    }
                  />
                ) : (
                  <iframe
                    ref={previewIframeRef}
                    srcDoc={isolatedPreviewHtml}
                    // 作品来自其他同学：不给 allow-same-origin，让它在隔离源里运行，
                    // 读不到登录会话与主页面（旧作品的本地存储由注入的内存兜底承接）
                    sandbox="allow-scripts allow-modals allow-pointer-lock allow-forms"
                    className="w-full h-full border-0 bg-transparent"
                    title={previewProject.title}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
