import { NextRequest, NextResponse } from 'next/server';
import { getProjectById, deleteProject, incrementProjectViews, toggleFeatureProject } from '@/lib/projects';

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

    incrementProjectViews(id);
    return NextResponse.json({
      success: true,
      project: {
        ...project,
        views: (project.views || 0) + 1,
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
    const body = await req.json();
    if (body.action === 'toggle_featured') {
      const isFeatured = toggleFeatureProject(id);
      return NextResponse.json({ success: true, featured: isFeatured });
    }
    return NextResponse.json({ success: false, error: 'Invalid action' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Update failed' }, { status: 500 });
  }
}
