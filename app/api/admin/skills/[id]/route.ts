import { NextRequest, NextResponse } from 'next/server';
import { audit } from '@/lib/db';
import { verifySameOriginRequest } from '@/lib/request';
import { authErrorResponse, requireSession } from '@/lib/session';
import {
  deleteSkillById,
  isValidSkillId,
  toSkillSummary,
  updateSkillMetadata,
} from '@/lib/skills';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isTeacherOrAdmin(role: string): boolean {
  return role === 'teacher' || role === 'superadmin';
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(req);
    if (!isTeacherOrAdmin(session.role)) {
      return NextResponse.json({ detail: '仅教师或超级管理员可修改技能包' }, { status: 403 });
    }
    if (!verifySameOriginRequest(req)) {
      return NextResponse.json({ detail: '非法跨站请求' }, { status: 403 });
    }
    const { id } = await context.params;
    if (!isValidSkillId(id)) {
      return NextResponse.json({ detail: '无效的技能标识' }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ detail: '请求参数格式无效' }, { status: 400 });
    }

    const updated = updateSkillMetadata(id, {
      name: typeof body.name === 'string' ? body.name : undefined,
      description: typeof body.description === 'string' ? body.description : undefined,
      category: typeof body.category === 'string' ? body.category : undefined,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
    });

    if (!updated) {
      return NextResponse.json({ detail: '未找到指定技能包' }, { status: 404 });
    }

    audit(session.sub, 'skill_update', {
      skillId: id,
      enabled: updated.enabled,
      name: updated.name,
    });

    return NextResponse.json({ success: true, skill: toSkillSummary(updated) });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireSession(req);
    if (!isTeacherOrAdmin(session.role)) {
      return NextResponse.json({ detail: '仅教师或超级管理员可删除技能包' }, { status: 403 });
    }
    if (!verifySameOriginRequest(req)) {
      return NextResponse.json({ detail: '非法跨站请求' }, { status: 403 });
    }
    const { id } = await context.params;
    if (!isValidSkillId(id)) {
      return NextResponse.json({ detail: '无效的技能标识' }, { status: 400 });
    }

    const deleted = deleteSkillById(id);
    if (!deleted) {
      return NextResponse.json({ detail: '未找到指定技能包' }, { status: 404 });
    }

    audit(session.sub, 'skill_delete', { skillId: id });
    return NextResponse.json({ success: true });
  } catch (error) {
    return authErrorResponse(error);
  }
}
