import { NextRequest, NextResponse } from 'next/server';
import { getProjectById, likeProject, isAdminAuthHeader, canViewProject } from '@/lib/projects';

export const dynamic = 'force-dynamic';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const project = getProjectById(id);
    if (!project) {
      return NextResponse.json({ success: false, error: '作品不存在' }, { status: 404 });
    }

    const allowed = canViewProject(project, {
      isAdmin: isAdminAuthHeader(req.headers.get('authorization')),
      authorId: req.headers.get('x-author-id'),
      ownerSecret: req.headers.get('x-owner-secret'),
    });

    if (!allowed) {
      return NextResponse.json({ success: false, error: '无权访问私有作品' }, { status: 403 });
    }

    const likes = likeProject(id);
    return NextResponse.json({ success: true, likes });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Like failed' }, { status: 500 });
  }
}
