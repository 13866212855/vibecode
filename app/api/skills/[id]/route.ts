import { NextRequest, NextResponse } from 'next/server';
import { getSkillDetailById, isValidSkillId } from '@/lib/skills';
import { authErrorResponse, requireSession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(req);
    const { id } = await context.params;
    if (!isValidSkillId(id)) {
      return NextResponse.json({ detail: '无效的技能标识' }, { status: 400 });
    }
    const skill = getSkillDetailById(id);
    const isTeacherOrAdmin = session.role === 'teacher' || session.role === 'superadmin';
    if (!skill || (!skill.enabled && !isTeacherOrAdmin)) {
      return NextResponse.json({ detail: '未找到该技能或已被停用' }, { status: 404 });
    }
    return NextResponse.json({ success: true, skill }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return authErrorResponse(error);
  }
}
