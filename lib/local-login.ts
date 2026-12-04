import { getClassIdsForMember, getDb, getMemberByUsername, type MemberRow } from '@/lib/db';
import { signSession } from '@/lib/jwt';
import { verifyPassword } from '@/lib/password';
import { getSuperadminPasswordHash, getSuperadminUsername } from '@/lib/platform/config';
import { AuthError } from '@/lib/platform/errors';
import type { CompletedLogin } from '@/lib/auth-flow';

export async function localMemberLogin(username: string, password: string): Promise<CompletedLogin> {
  const member = getMemberByUsername(username);
  if (!member || member.disabled || member.role === 'superadmin' || !verifyPassword(password, member.password_hash)) {
    throw new AuthError(401, 'INVALID_CREDENTIALS', '账号或密码错误');
  }
  const session = {
    sub: member.id,
    username: member.name,
    role: member.role,
    classIds: getClassIdsForMember(member.id),
  };
  return { token: await signSession(session), session, member };
}

export async function localSuperadminLogin(username: string, password: string): Promise<CompletedLogin> {
  const expectedUsername = getSuperadminUsername();
  const expectedHash = getSuperadminPasswordHash();
  if (username !== expectedUsername || !verifyPassword(password, expectedHash)) {
    throw new AuthError(401, 'INVALID_CREDENTIALS', '超级管理员账号或密码不正确');
  }

  const now = new Date().toISOString();
  const db = getDb();
  let member: MemberRow | undefined = getMemberByUsername(expectedUsername);
  const id = member?.id || `mem-local-${expectedUsername}`;
  if (member) {
    db.prepare(
      `UPDATE members SET name = ?, password_hash = ?, platform_status = NULL, role = 'superadmin',
        disabled = 0, updated_at = ? WHERE id = ?`
    ).run(expectedUsername, expectedHash, now, id);
  } else {
    db.prepare(
      `INSERT INTO members (id, platform_user_id, platform_username, platform_role, platform_status,
        platform_synced_at, name, role, class_id, disabled, password_hash, created_at, updated_at)
       VALUES (?, NULL, NULL, NULL, NULL, NULL, ?, 'superadmin', NULL, 0, ?, ?, ?)`
    ).run(id, expectedUsername, expectedHash, now, now);
  }
  member = getMemberByUsername(expectedUsername);
  if (!member || member.disabled) throw new AuthError(403, 'ACCOUNT_DISABLED', '账号已被禁用');

  const session = {
    sub: member.id,
    username: member.name,
    role: 'superadmin' as const,
    classIds: getClassIdsForMember(member.id),
  };
  return { token: await signSession(session), session, member };
}
