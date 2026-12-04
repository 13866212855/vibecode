import { NextRequest, NextResponse } from 'next/server';
import { audit } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { claimProjectsForMember } from '@/lib/projects';
import { getAuthMode } from '@/lib/platform/config';
import { AuthError } from '@/lib/platform/errors';
import { authErrorResponse, requireSuperadmin } from '@/lib/session';
import { getDb } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const session = await requireSuperadmin(req);
    const body = await req.json().catch(() => ({}));
    const memberId = typeof body?.memberId === 'string' ? body.memberId.trim() : '';
    const authorId = typeof body?.authorId === 'string' ? body.authorId.trim() : '';
    const ownerSecret = typeof body?.ownerSecret === 'string' ? body.ownerSecret : '';
    if (!memberId || !authorId) throw new AuthError(400, 'MISSING_FIELDS', '请选择成员并填写旧作品署名标识');
    const member = getDb().prepare('SELECT id, class_id FROM members WHERE id = ?').get(memberId) as
      | { id: string; class_id: string | null }
      | undefined;
    if (!member) throw new AuthError(404, 'MEMBER_NOT_FOUND', '目标成员不存在');

    const claimed = claimProjectsForMember({ memberId, classId: member.class_id, authorId, ownerSecret });
    audit(session.sub, 'platform.admin_claim', { memberId, authorId, claimed });
    return NextResponse.json({ success: true, claimed });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await requireSuperadmin(req);
    if (getAuthMode() !== 'local') {
      throw new AuthError(403, 'LOCAL_ONLY', '仅 local 模式可创建本地成员');
    }
    const body = await req.json().catch(() => ({}));
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const name = typeof body?.name === 'string' ? body.name.trim() : username;
    const role = body?.role === 'student' ? 'student' : body?.role === 'teacher' ? 'teacher' : null;
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!username || !role || password.length < 6) {
      throw new AuthError(400, 'MISSING_FIELDS', '请填写账号、角色（学生/教师）和至少 6 位密码');
    }
    const id = `mem-local-${username}`;
    const db = getDb();
    if (db.prepare('SELECT id FROM members WHERE id = ?').get(id)) {
      throw new AuthError(409, 'USERNAME_EXISTS', '该本地账号已存在');
    }
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO members (id, platform_user_id, platform_username, platform_role, platform_status,
        platform_synced_at, name, role, class_id, disabled, password_hash, created_at, updated_at)
       VALUES (?, NULL, ?, NULL, NULL, NULL, ?, ?, NULL, 0, ?, ?, ?)`
    ).run(id, username, name, role, hashPassword(password), now, now);
    audit(session.sub, 'platform.create_local_member', { id, role });
    const created = db.prepare('SELECT * FROM members WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (created && 'password_hash' in created) {
      delete created.password_hash;
    }
    return NextResponse.json({ success: true, member: created });
  } catch (error) {
    return authErrorResponse(error);
  }
}
