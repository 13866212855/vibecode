import { NextRequest, NextResponse } from 'next/server';
import { audit, listClasses } from '@/lib/db';
import { platformPublicClasses } from '@/lib/platform/client';
import { precreatePlatformClasses } from '@/lib/platform/memberSync';
import { mapPlatformError } from '@/lib/platform/errors';
import { authErrorResponse, requireSuperadmin } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireSuperadmin(req);
    const platform = await platformPublicClasses(true);
    return NextResponse.json({
      success: true,
      platformClasses: platform.map((c) => ({
        id: c.id,
        name: c.className || c.class_name,
        grade: c.grade,
        gradeLevel: c.grade_level || c.gradeLevel,
      })),
      localClasses: listClasses(),
    });
  } catch (error) {
    return authErrorResponse(mapPlatformError(error));
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSuperadmin(req);
    const body = await req.json().catch(() => ({}));
    const ids = Array.isArray(body?.ids) ? body.ids.filter((v: unknown) => typeof v === 'number') : [];
    if (ids.length === 0) {
      return NextResponse.json({ success: false, detail: '请选择要预置的平台班级' }, { status: 400 });
    }
    const all = await platformPublicClasses(true);
    const selected = all.filter((c) => ids.includes(c.id)).map((c) => ({
      id: c.id,
      className: String(c.className || c.class_name || `班级${c.id}`),
      grade: String(c.grade || ''),
      gradeLevel: String(c.grade_level || c.gradeLevel || ''),
    }));
    const count = precreatePlatformClasses(selected);
    audit(session.sub, 'platform.precreate_classes', { ids, count });
    return NextResponse.json({ success: true, imported: count, localClasses: listClasses() });
  } catch (error) {
    return authErrorResponse(mapPlatformError(error));
  }
}
