import { NextRequest, NextResponse } from 'next/server';
import {
  getAllProjects,
  getProjectById,
  addProject,
  canViewProject,
  sanitizeProjectForClient,
  hashOwnerSecret,
  type IncomingPromptStepInput,
} from '@/lib/projects';
import { getProjectContext, teacherCanViewProject } from '@/lib/project-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authorIdFilter = searchParams.get('authorId');
    const category = searchParams.get('category');
    const search = searchParams.get('search')?.toLowerCase().trim();
    const sort = searchParams.get('sort') || 'newest'; // 'newest' | 'likes' | 'views'
    const featuredOnly = searchParams.get('featured') === 'true';
    const includeCode = searchParams.get('includeCode') === 'true';
    const visibility = searchParams.get('visibility'); // 'public' | 'private'

    const ctx = await getProjectContext(req);
    const scope = searchParams.get('scope');

    // Enforce server-side privacy: private works are only returned to their verified owner or admin
    let list = getAllProjects().filter((p) => canViewProject(p, ctx));
    if (scope === 'class' && ctx.isAdmin && !ctx.isSuperadmin) {
      list = list.filter((p) => teacherCanViewProject(ctx, p));
    }

    if (visibility === 'public') {
      list = list.filter((p) => p.isPublic !== false);
    } else if (visibility === 'private') {
      list = list.filter((p) => p.isPublic === false);
    }

    if (authorIdFilter) {
      list = list.filter((p) => p.authorId === authorIdFilter);
    }
    if (category && category !== 'all') {
      list = list.filter((p) => p.category === category);
    }
    if (featuredOnly) {
      list = list.filter((p) => p.featured && p.isPublic !== false);
    }
    if (search) {
      list = list.filter(
        (p) =>
          p.title.toLowerCase().includes(search) ||
          p.author.toLowerCase().includes(search) ||
          (p.description && p.description.toLowerCase().includes(search))
      );
    }

    if (sort === 'likes') {
      list.sort((a, b) => (b.likes || 0) - (a.likes || 0));
    } else if (sort === 'views') {
      list.sort((a, b) => (b.views || 0) - (a.views || 0));
    } else {
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }

    const result = list.map((p) => {
      const safe = sanitizeProjectForClient(p);
      const promptCount = Array.isArray(safe.promptHistory) ? safe.promptHistory.length : 0;
      if (includeCode) {
        return {
          ...safe,
          promptCount,
        };
      }
      const { code, ...rest } = safe;
      return {
        ...rest,
        codeLength: code ? code.length : 0,
        hasCode: !!code,
        promptCount,
      };
    });

    return NextResponse.json({
      success: true,
      total: result.length,
      projects: result,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Server error' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      title,
      description,
      author,
      authorId,
      code,
      category,
      tags,
      isPublic,
      ownerSecret,
      promptHistory,
      sourceProjectId,
    } = body;
    const ctx = await getProjectContext(req);

    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return NextResponse.json({ success: false, error: '作品标题不能为空' }, { status: 400 });
    }

    if (!code || typeof code !== 'string' || code.trim().length === 0) {
      return NextResponse.json({ success: false, error: '代码内容不能为空' }, { status: 400 });
    }

    const cleanAuthor = author && typeof author === 'string' && author.trim() ? author.trim() : '匿名同学';
    const cleanAuthorId =
      typeof authorId === 'string' && authorId.trim()
        ? authorId.trim()
        : ctx.memberId || 'anonymous';
    const cleanCategory = ['game', 'tool', 'art', 'music', 'other'].includes(category) ? category : 'game';
    const cleanIsPublic = typeof isPublic === 'boolean' ? isPublic : true;
    const cleanOwnerSecret =
      typeof ownerSecret === 'string' && ownerSecret.trim().length >= 8 ? ownerSecret.trim() : '';

    const rawPromptSteps: IncomingPromptStepInput[] | undefined = Array.isArray(promptHistory)
      ? promptHistory
      : undefined;

    let copyOptions: { sourceProjectId?: string; canCopyFromSource?: boolean } | undefined;
    if (typeof sourceProjectId === 'string' && sourceProjectId.trim()) {
      const sourceProj = getProjectById(sourceProjectId.trim());
      if (sourceProj && canViewProject(sourceProj, ctx)) {
        copyOptions = {
          sourceProjectId: sourceProj.id,
          canCopyFromSource: true,
        };
      }
    }

    const newProject = addProject(
      {
        title: title.trim().slice(0, 50),
        description: (description || '').trim().slice(0, 300),
        author: cleanAuthor.slice(0, 30),
        authorId: cleanAuthorId,
        code: code.trim(),
        category: cleanCategory,
        tags: Array.isArray(tags) ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 5) : [],
        isPublic: cleanIsPublic,
        ownerSecretHash: cleanOwnerSecret ? hashOwnerSecret(cleanOwnerSecret) : undefined,
        memberId: ctx.memberId || undefined,
        classId: ctx.classIds[0] || null,
      },
      rawPromptSteps,
      copyOptions
    );

    return NextResponse.json({
      success: true,
      message: cleanIsPublic
        ? '作品上传成功！已公开同步至作品共享广场'
        : '作品已以私有模式上传至服务器（仅自己与教师归档可见）',
      project: sanitizeProjectForClient(newProject),
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Upload failed' }, { status: 500 });
  }
}
