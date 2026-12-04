import { NextRequest, NextResponse } from 'next/server';
import {
  getProjectById,
  canViewProject,
  readProjectScreenshotFile,
  isSafeProjectId,
  isSafeScreenshotFile,
} from '@/lib/projects';
import { getProjectContext } from '@/lib/project-auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; file: string }> }
) {
  try {
    const { id, file } = await params;

    if (!isSafeProjectId(id) || !isSafeScreenshotFile(file)) {
      return NextResponse.json({ success: false, error: '无效的截图参数' }, { status: 400 });
    }

    const project = getProjectById(id);
    if (!project) {
      return NextResponse.json({ success: false, error: '作品不存在' }, { status: 404 });
    }

    const ctx = await getProjectContext(req);
    if (!canViewProject(project, ctx)) {
      return NextResponse.json({ success: false, error: '无权查看该私有作品的截图' }, { status: 403 });
    }

    const fileData = readProjectScreenshotFile(id, file);
    if (!fileData) {
      return NextResponse.json({ success: false, error: '截图文件不存在' }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(fileData.buffer), {
      status: 200,
      headers: {
        'Content-Type': fileData.contentType,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  } catch {
    return NextResponse.json({ success: false, error: '读取截图失败' }, { status: 500 });
  }
}
