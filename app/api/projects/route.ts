import { NextRequest, NextResponse } from 'next/server';
import { getAllProjects, addProject } from '@/lib/projects';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const authorId = searchParams.get('authorId');
    const category = searchParams.get('category');
    const search = searchParams.get('search')?.toLowerCase().trim();
    const sort = searchParams.get('sort') || 'newest'; // 'newest' | 'likes' | 'views'
    const featuredOnly = searchParams.get('featured') === 'true';
    const includeCode = searchParams.get('includeCode') === 'true';

    let list = getAllProjects();

    if (authorId) {
      list = list.filter(p => p.authorId === authorId);
    }
    if (category && category !== 'all') {
      list = list.filter(p => p.category === category);
    }
    if (featuredOnly) {
      list = list.filter(p => p.featured);
    }
    if (search) {
      list = list.filter(p => 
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

    // Unless includeCode is true, we can return a lighter payload
    const result = list.map(p => {
      if (includeCode) return p;
      const { code, ...rest } = p;
      return {
        ...rest,
        codeLength: code ? code.length : 0,
        // include small preview snippet
        hasCode: !!code,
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
    const { title, description, author, authorId, code, category, tags } = body;

    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return NextResponse.json({ success: false, error: '作品标题不能为空' }, { status: 400 });
    }

    if (!code || typeof code !== 'string' || code.trim().length === 0) {
      return NextResponse.json({ success: false, error: '代码内容不能为空' }, { status: 400 });
    }

    const cleanAuthor = (author && typeof author === 'string' && author.trim()) ? author.trim() : '匿名同学';
    const cleanAuthorId = (authorId && typeof authorId === 'string') ? authorId : 'anonymous';
    const cleanCategory = ['game', 'tool', 'art', 'music', 'other'].includes(category) ? category : 'game';

    const newProject = addProject({
      title: title.trim().slice(0, 50),
      description: (description || '').trim().slice(0, 300),
      author: cleanAuthor.slice(0, 30),
      authorId: cleanAuthorId,
      code: code.trim(),
      category: cleanCategory,
      tags: Array.isArray(tags) ? tags.map(t => String(t).trim()).filter(Boolean).slice(0, 5) : [],
    });

    return NextResponse.json({
      success: true,
      message: '作品上传成功！已同步至作品共享广场与教师后台',
      project: newProject,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Upload failed' }, { status: 500 });
  }
}
