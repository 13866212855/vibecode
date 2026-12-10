'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Search,
  Download,
  Trash2,
  Star,
  Eye,
  Heart,
  Play,
  X,
  ExternalLink,
  Layers,
  Sparkles,
  RefreshCw,
  User,
  Clock,
  CheckCircle2,
  FileArchive,
  Gamepad2,
  Palette,
  Music,
  Wrench,
  Globe,
  Lock,
  History,
} from 'lucide-react';
import type { ProjectPromptStep } from '@/lib/prompt-history';
import { buildIsolatedPreviewHtml } from '@/lib/preview-isolation';
import PromptProcessViewer from '@/components/PromptProcessViewer';

interface Project {
  id: string;
  title: string;
  description: string;
  author: string;
  authorId?: string;
  // 由服务端按登录身份算好：是不是我上传的、能不能改共享/删除（教师不是作者时为 false）
  isOwner?: boolean;
  canManage?: boolean;
  category: string;
  createdAt: number;
  likes: number;
  views: number;
  featured?: boolean;
  isPublic?: boolean;
  codeLength?: number;
  code?: string;
  promptHistory?: ProjectPromptStep[];
  promptCount?: number;
}

export default function AdminProjectsTab() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [previewProject, setPreviewProject] = useState<Project | null>(null);
  const [previewCode, setPreviewCode] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewTab, setPreviewTab] = useState<'play' | 'prompts'>('play');
  const [previewError, setPreviewError] = useState('');
  // 连续点开多个作品时只认最后一次请求的结果
  const previewRequestRef = useRef(0);
  // 关闭预览时让在途的详情请求失效，否则响应回来后预览又会弹出来
  const closePreview = () => {
    previewRequestRef.current += 1;
    setPreviewProject(null);
  };
  // 试玩预览在隔离源里运行（不带 allow-same-origin），补一份内存版本地存储兜底
  const isolatedPreviewHtml = useMemo(() => buildIsolatedPreviewHtml(previewCode), [previewCode]);
  const [actionMessage, setActionMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const getAdminHeaders = (): Record<string, string> => ({});

  const fetchProjects = async () => {
    try {
      const res = await fetch('/api/projects?includeCode=false&scope=class', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setProjects(data.projects || []);
      }
    } catch {
      // Gracefully handle network glitch
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    async function load() {
      try {
        const res = await fetch('/api/projects?includeCode=false&scope=class', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (!ignore) {
            setProjects(data.projects || []);
          }
        }
      } catch {
        // Gracefully handle network glitch
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }
    load();
    return () => {
      ignore = true;
    };
  }, []);

  const showMsg = (text: string, type: 'success' | 'error' = 'success') => {
    setActionMessage({ text, type });
    setTimeout(() => setActionMessage(null), 3500);
  };

  const handleToggleFeatured = async (id: string, currentStatus: boolean) => {
    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAdminHeaders() },
        body: JSON.stringify({ action: 'toggle_featured' }),
      });
      const data = await res.json();
      if (res.ok) {
        setProjects((prev) =>
          prev.map((p) => (p.id === id ? { ...p, featured: data.featured } : p))
        );
        showMsg(data.featured ? '已设为社团精选推荐！' : '已取消精选推荐');
      } else {
        showMsg(data.error || '操作失败', 'error');
      }
    } catch {
      showMsg('操作失败', 'error');
    }
  };

  // 服务端失败文案：业务接口用 error，登录中间件用 detail
  const readResponse = async (res: Response): Promise<{ ok: boolean; data: any }> => {
    const data = await res.json().catch(() => null);
    return { ok: res.ok, data };
  };
  const responseError = (data: any, fallback: string): string => data?.error || data?.detail || fallback;

  const handleToggleVisibility = async (proj: Project) => {
    const nextIsPublic = proj.isPublic === false;
    try {
      const res = await fetch(`/api/projects/${proj.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...getAdminHeaders() },
        body: JSON.stringify({ action: 'set_visibility', isPublic: nextIsPublic }),
      });
      const { ok, data } = await readResponse(res);
      if (ok && data) {
        setProjects((prev) =>
          prev.map((p) =>
            p.id === proj.id ? { ...p, isPublic: data.isPublic, featured: data.featured } : p
          )
        );
        showMsg(data.isPublic ? '已调整为公开共享' : '已设为学生私有（广场不可见）');
      } else {
        showMsg(responseError(data, '调整共享权限失败'), 'error');
      }
    } catch {
      showMsg('调整共享权限失败', 'error');
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`确定要永久删除作品《${title}》吗？`)) return;

    try {
      const res = await fetch(`/api/projects/${id}`, {
        method: 'DELETE',
        headers: getAdminHeaders(),
      });
      const { ok, data } = await readResponse(res);
      if (ok) {
        setProjects((prev) => prev.filter((p) => p.id !== id));
        showMsg(`作品《${title}》已删除`);
        if (previewProject?.id === id) {
          closePreview();
        }
      } else {
        showMsg(responseError(data, '删除失败'), 'error');
      }
    } catch {
      showMsg('删除失败', 'error');
    }
  };

  const handleOpenPreview = async (proj: Project, initialTab: 'play' | 'prompts' = 'play') => {
    const requestId = ++previewRequestRef.current;
    setPreviewProject(proj);
    setPreviewTab(initialTab);
    // 先清空上一个作品的代码：详情取不到时，预览框里不能残留别的作品
    setPreviewCode('');
    setPreviewError('');
    setPreviewLoading(true);

    try {
      const res = await fetch(`/api/projects/${proj.id}`, {
        headers: getAdminHeaders(),
      });
      const { ok, data } = await readResponse(res);
      if (requestId !== previewRequestRef.current) return;
      if (!ok || !data?.project) {
        setPreviewError(responseError(data, '作品加载失败，可能已被删除'));
        return;
      }
      setPreviewCode(data.project.code || '');
      setPreviewProject(data.project);
    } catch {
      if (requestId === previewRequestRef.current) {
        setPreviewError('网络连接异常，作品加载失败');
      }
    } finally {
      if (requestId === previewRequestRef.current) {
        setPreviewLoading(false);
      }
    }
  };

  const handleDownloadSingle = async (proj: Project) => {
    try {
      const res = await fetch(`/api/projects/${proj.id}`, {
        headers: getAdminHeaders(),
      });
      const { ok, data } = await readResponse(res);
      if (!ok || !data?.project?.code) {
        showMsg(responseError(data, '下载失败'), 'error');
        return;
      }
      const blob = new Blob([data.project.code as string], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${proj.author || '学生'}_${proj.title || '作品'}.html`;
      a.click();
      URL.revokeObjectURL(url);
      showMsg('单文件 HTML 下载已触发');
    } catch {
      showMsg('下载失败', 'error');
    }
  };

  const handleExportAllZip = async () => {
    try {
      const res = await fetch('/api/projects/export?includePrivate=true', {
        headers: getAdminHeaders(),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        showMsg(responseError(data, '打包下载失败'), 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `student-vibe-coding-projects-${Date.now()}.zip`;
      a.click();
      URL.revokeObjectURL(url);
      showMsg('全班作品打包下载已触发');
    } catch {
      showMsg('打包下载失败', 'error');
    }
  };

  const filtered = projects.filter((p) => {
    if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase().trim();
    return (
      p.title.toLowerCase().includes(q) ||
      p.author.toLowerCase().includes(q) ||
      (p.description && p.description.toLowerCase().includes(q))
    );
  });

  // Unique authors count
  const uniqueAuthors = new Set(projects.map((p) => p.author)).size;
  const totalLikes = projects.reduce((acc, p) => acc + (p.likes || 0), 0);
  const featuredCount = projects.filter((p) => p.featured).length;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400 font-medium">学生上传作品总数</div>
          <div className="text-2xl font-bold text-white mt-1 flex items-baseline space-x-1.5">
            <span>{projects.length}</span>
            <span className="text-xs font-normal text-slate-500">个作品工程</span>
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400 font-medium">参与学生人数</div>
          <div className="text-2xl font-bold text-emerald-400 mt-1 flex items-baseline space-x-1.5">
            <span>{uniqueAuthors}</span>
            <span className="text-xs font-normal text-slate-500">位独立作者</span>
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400 font-medium">学生点赞互动数</div>
          <div className="text-2xl font-bold text-rose-400 mt-1 flex items-baseline space-x-1.5">
            <span>{totalLikes}</span>
            <span className="text-xs font-normal text-slate-500">次点赞</span>
          </div>
        </div>

        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
          <div className="text-xs text-slate-400 font-medium">已设为精选展出</div>
          <div className="text-2xl font-bold text-amber-400 mt-1 flex items-baseline space-x-1.5">
            <span>{featuredCount}</span>
            <span className="text-xs font-normal text-slate-500">个标杆作品</span>
          </div>
        </div>
      </div>

      {/* Action Toast */}
      {actionMessage && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center space-x-2 ${
            actionMessage.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{actionMessage.text}</span>
        </div>
      )}

      {/* Main Panel */}
      <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        {/* Controls Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center space-x-2">
              <span>社团学生作品归档库</span>
              <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded font-mono">
                自动收录
              </span>
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              可在线试玩审核、设为广场精选，或一键打包下载全部学生作业
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={fetchProjects}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl border border-slate-700 transition"
              title="刷新列表"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>

            <button
              type="button"
              onClick={handleExportAllZip}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold flex items-center space-x-2 transition shadow-sm cursor-pointer"
              title="将所有学生的单文件 HTML 打包成 ZIP 文件下载（含共享与私有归档）"
            >
              <FileArchive className="w-4 h-4" />
              <span>一键打包下载全班作品 (ZIP)</span>
            </button>
          </div>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2">
          <div className="flex items-center space-x-1.5 overflow-x-auto w-full sm:w-auto">
            {[
              { id: 'all', label: '全部' },
              { id: 'game', label: '🎮 游戏' },
              { id: 'art', label: '🎨 艺术' },
              { id: 'music', label: '🎵 音乐' },
              { id: 'tool', label: '🛠️ 工具' },
            ].map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  selectedCategory === cat.id
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索作品名称或学生姓名..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-950 border border-slate-800 rounded-xl text-white focus:border-emerald-500 outline-none transition"
            />
          </div>
        </div>

        {/* Projects List Table */}
        <div className="border border-slate-800 rounded-xl overflow-hidden mt-3">
          {loading ? (
            <div className="h-40 flex flex-col items-center justify-center space-y-2 text-slate-400">
              <div className="w-6 h-6 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
              <span className="text-xs">加载作品数据中...</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="h-40 flex flex-col items-center justify-center text-slate-500 space-y-1">
              <p className="text-sm">暂无匹配的作品记录</p>
              <p className="text-xs">学生在首页完成编程并点击【上传作品】后即可在此处汇总呈现</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 font-semibold">
                  <tr>
                    <th className="py-3 px-4">作品名称</th>
                    <th className="py-3 px-4">学生作者</th>
                    <th className="py-3 px-4">分类</th>
                    <th className="py-3 px-4">互动数据</th>
                    <th className="py-3 px-4">上传时间</th>
                    <th className="py-3 px-4 text-right">操作管理</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filtered.map((proj) => (
                    <tr key={proj.id} className="hover:bg-slate-800/30 transition">
                      <td className="py-3 px-4">
                        <div className="flex items-center space-x-2">
                          <span className="font-semibold text-white">{proj.title}</span>
                          {proj.isPublic === false ? (
                            <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/30 px-1.5 py-0.2 rounded font-medium flex items-center space-x-0.5">
                              <Lock className="w-2.5 h-2.5" />
                              <span>私有</span>
                            </span>
                          ) : (
                            <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.2 rounded font-medium flex items-center space-x-0.5">
                              <Globe className="w-2.5 h-2.5" />
                              <span>共享</span>
                            </span>
                          )}
                          {proj.featured && (
                            <span className="text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/30 px-1.5 py-0.2 rounded font-medium flex items-center space-x-0.5">
                              <span>⭐</span>
                              <span>精选</span>
                            </span>
                          )}
                        </div>
                        {proj.description && (
                          <div className="text-[11px] text-slate-500 truncate max-w-xs mt-0.5">
                            {proj.description}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-4 text-slate-300 font-medium">
                        <div className="flex items-center space-x-1.5">
                          <User className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{proj.author}</span>
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 text-[11px]">
                          {proj.category === 'game' ? '小游戏' : proj.category === 'art' ? '艺术' : proj.category === 'music' ? '音乐' : '工具'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-slate-400">
                        <div className="flex items-center space-x-3 text-[11px]">
                          <span className="flex items-center space-x-1 text-rose-400/80">
                            <Heart className="w-3 h-3" />
                            <span>{proj.likes || 0}</span>
                          </span>
                          <span className="flex items-center space-x-1 text-slate-400">
                            <Eye className="w-3 h-3" />
                            <span>{proj.views || 0}</span>
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                        {new Date(proj.createdAt).toLocaleString('zh-CN', {
                          month: 'numeric',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end space-x-1.5">
                          {(proj.promptCount || proj.promptHistory?.length || 0) > 0 && (
                            <button
                              onClick={() => handleOpenPreview(proj, 'prompts')}
                              className="px-2 py-1 bg-sky-500/10 hover:bg-sky-500/20 text-sky-300 border border-sky-500/20 rounded-lg transition flex items-center space-x-1"
                              title="查看学生生成此作品的全部提示词与每步界面截图"
                            >
                              <History className="w-3 h-3" />
                              <span>{proj.promptCount || proj.promptHistory?.length}步提示词</span>
                            </button>
                          )}
                          <button
                            onClick={() => handleOpenPreview(proj, 'play')}
                            className="px-2.5 py-1 bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-300 border border-emerald-500/20 rounded-lg transition flex items-center space-x-1"
                            title="在线试玩与代码运行"
                          >
                            <Play className="w-3 h-3 fill-emerald-400" />
                            <span>试玩</span>
                          </button>

                          {/* 改共享与删除只有作者本人和超管可以做；其他人不显示按钮（服务端会 403） */}
                          {proj.canManage && (
                            <button
                              onClick={() => handleToggleVisibility(proj)}
                              className={`p-1.5 rounded-lg border transition ${
                                proj.isPublic === false
                                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                                  : 'bg-slate-800 border-slate-700 text-emerald-400 hover:bg-slate-700'
                              }`}
                              title={proj.isPublic === false ? '当前学生私有，点击转为公开共享' : '当前公开共享，点击设为私有'}
                            >
                              {proj.isPublic === false ? <Lock className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                            </button>
                          )}

                          <button
                            onClick={() => handleToggleFeatured(proj.id, !!proj.featured)}
                            className={`p-1.5 rounded-lg border transition ${
                              proj.featured
                                ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                                : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-amber-400'
                            }`}
                            title={proj.featured ? '取消精选' : '设为标杆精选推荐'}
                          >
                            <Star className={`w-3.5 h-3.5 ${proj.featured ? 'fill-amber-400' : ''}`} />
                          </button>

                          <button
                            onClick={() => handleDownloadSingle(proj)}
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-300 transition"
                            title="下载单个 HTML 文件"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          {proj.canManage && (
                            <button
                              onClick={() => handleDelete(proj.id, proj.title)}
                              className="p-1.5 bg-slate-800 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/30 rounded-lg text-slate-400 hover:text-rose-400 transition"
                              title="删除作品"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Live Preview Modal for Admin */}
      {previewProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="w-full max-w-4xl h-[85vh] bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
            <div className="px-5 py-3 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center space-x-2.5">
                <span className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 font-bold">
                  🎮
                </span>
                <div>
                  <h4 className="text-sm font-bold text-white flex items-center space-x-2">
                    <span>{previewProject.title}</span>
                    <span className="text-xs font-normal text-slate-400">
                      作者: {previewProject.author}
                    </span>
                  </h4>
                  <p className="text-[11px] text-slate-400 line-clamp-1">
                    {previewProject.description || '无附加说明'}
                  </p>
                </div>
              </div>

              <div className="flex items-center space-x-2">
                <button
                  onClick={() => handleDownloadSingle(previewProject)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-lg text-xs font-medium flex items-center space-x-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>下载源码</span>
                </button>
                <button
                  onClick={closePreview}
                  className="p-1.5 text-slate-400 hover:text-white rounded-lg transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="px-5 py-2 bg-slate-900 border-b border-slate-800 flex items-center space-x-2 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewTab('play')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                  previewTab === 'play'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <Play className="w-3.5 h-3.5" />
                <span>实时试玩</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('prompts')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center space-x-1.5 transition ${
                  previewTab === 'prompts'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>提示词过程与界面截图</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-white/15 font-mono">
                  {previewProject.promptHistory?.length ?? previewProject.promptCount ?? 0} 步
                </span>
              </button>
            </div>

            <div className="flex-1 bg-black relative overflow-hidden">
              {previewLoading ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400 space-y-2">
                  <div className="w-7 h-7 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
                  <span className="text-xs">加载作品详情中...</span>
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
                  theme="dark"
                />
              ) : (
                <iframe
                  srcDoc={isolatedPreviewHtml}
                  // 学生作品在隔离源里运行（不带 allow-same-origin），
                  // 读不到教师/超管的登录会话与管理接口
                  sandbox="allow-scripts allow-modals allow-pointer-lock allow-forms"
                  className="w-full h-full border-0"
                  title={previewProject.title}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
