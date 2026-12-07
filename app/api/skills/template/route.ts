import { NextRequest, NextResponse } from 'next/server';
import { buildSkillTemplateZipBuffer } from '@/lib/skills';
import { authErrorResponse, requireSession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession(req);
    if (session.role !== 'teacher' && session.role !== 'superadmin') {
      return NextResponse.json({ detail: '仅教师或超级管理员可下载技能包模板' }, { status: 403 });
    }
    const buf = await buildSkillTemplateZipBuffer();
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="vibe-skill-template.zip"',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
