import { NextRequest, NextResponse } from 'next/server';
import {
  getProjectById,
  deleteProject,
  incrementProjectViews,
  toggleFeatureProject,
  setProjectVisibility,
  isAdminAuthHeader,
  canViewProject,
  canManageProject,
  sanitizeProjectForClient,
} from '@/lib/projects';

export const dynamic = 'force-dynamic';

function extractAuthContext(req: NextRequest) {
  return {
    isAdmin: isAdminAuthHeader(req.headers.get('authorization')),
    authorId: req.headers.get('x-author-id'),
    ownerSecret: req.headers.get('x-owner-secret'),
  };
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const project = getProjectById(id);
    if (!project) {
      return NextResponse.json({ success: false, error: '作品不存在或已被删除' }, { status: 404 });
    }

    const ctx = extractAuthContext(req);
    if (!canViewProject(project, ctx)) {
      return NextResponse.json(
        { success: false, error: '该作品已设为私有，未对其他人开放观看和下载' },
        { status: 403 }
      );
    }

    const views = incrementProjectViews(id);
    return NextResponse.json({
      success: true,
      project: {
        ...sanitizeProjectForClient(project),
        views: views || (project.views || 0) + 1,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Server error' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const project = getProjectById(id);
    if (!project) {
      return NextResponse.json({ success: false, error: '作品未找到' }, { status: 404 });
    }

    const ctx = extractAuthContext(req);
    if (!canManageProject(project, ctx)) {
      return NextResponse.json({ success: false, error: '无权删除他人作品' }, { status: 403 });
    }

    const success = deleteProject(id);
    return NextResponse.json({ success, message: '作品已成功删除' });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Delete failed' }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const project = getProjectById(id);
    if (!project) {
      return NextResponse.json({ success: false, error: '作品未找到' }, { status: 404 });
    }

    const ctx = extractAuthContext(req);
    const body = await req.json();

    if (body.action === 'toggle_featured') {
      if (!ctx.isAdmin) {
        return NextResponse.json({ success: false, error: '仅管理员可设置精选推荐' }, { status: 401 });
      }
      const res = toggleFeatureProject(id);
      if (res.blockedPrivate) {
        return NextResponse.json(
          { success: false, error: '私有作品未开启共享，无法设为广场精选' },
          { status: 400 }
        );
      }
      return NextResponse.json({ success: true, featured: res.featured });
    }

    if (body.action === 'set_visibility') {
      if (!canManageProject(project, ctx)) {
        return NextResponse.json({ success: false, error: '无权修改该作品的共享权限' }, { status: 403 });
      }
      if (typeof body.isPublic !== 'boolean') {
        return NextResponse.json({ success: false, error: '无效的共享权限参数' }, { status: 400 });
      }
      const updated = setProjectVisibility(id, body.isPublic);
      if (!updated) {
        return NextResponse.json({ success: false, error: '更新失败' }, { status: 500 });
      }
      return NextResponse.json({
        success: true,
        isPublic: updated.isPublic !== false,
        featured: !!updated.featured,
        project: sanitizeProjectForClient(updated),
      });
    }

    return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Update failed' }, { status: 500 });
  }
}
