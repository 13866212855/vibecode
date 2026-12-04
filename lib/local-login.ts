import {
  audit,
  getClaimedSuperadmin,
  getClassIdsForMember,
  getDb,
  getMemberByUsername,
  type MemberRow,
} from '@/lib/db';
import { signSession } from '@/lib/jwt';
import { hashPassword, verifyPassword } from '@/lib/password';
import { getEnvSuperadminPasswordHash, getSuperadminUsername } from '@/lib/platform/config';
import { AuthError } from '@/lib/platform/errors';
import type { CompletedLogin } from '@/lib/auth-flow';

export function isSuperadminConfigured(): boolean {
  if (getEnvSuperadminPasswordHash()) return true;
  return Boolean(getClaimedSuperadmin()?.password_hash);
}

export function resolveActiveSuperadminHash(): string | null {
  const envHash = getEnvSuperadminPasswordHash();
  if (envHash) return envHash;
  const expectedUsername = getSuperadminUsername();
  const byName = getMemberByUsername(expectedUsername);
  if (byName && !byName.disabled && byName.role === 'superadmin' && byName.password_hash) {
    return byName.password_hash;
  }
  return getClaimedSuperadmin()?.password_hash ?? null;
}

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
  const expectedHash = resolveActiveSuperadminHash();
  if (!expectedHash) {
    throw new AuthError(
      409,
      'SUPERADMIN_NOT_INITIALIZED',
      '超级管理员尚未设置初始密码，请先完成首次初始化设置'
    );
  }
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

export async function setupInitialSuperadmin(usernameInput: string, password: string): Promise<CompletedLogin> {
  if (getEnvSuperadminPasswordHash()) {
    throw new AuthError(409, 'ALREADY_CONFIGURED', '环境变量已配置超级管理员密码，请直接登录');
  }
  const expectedUsername = getSuperadminUsername();
  const username = usernameInput.trim() || expectedUsername;
  if (username !== expectedUsername) {
    throw new AuthError(400, 'INVALID_USERNAME', `首次初始化管理员账号必须为 ${expectedUsername}`);
  }
  if (password.length < 6) {
    throw new AuthError(400, 'WEAK_PASSWORD', '管理员密码长度至少为 6 位');
  }

  const hashed = hashPassword(password);
  const now = new Date().toISOString();
  const db = getDb();
  const id = `mem-local-${expectedUsername}`;

  const tx = db.transaction(() => {
    const claimed = getClaimedSuperadmin();
    if (claimed?.password_hash) {
      throw new AuthError(409, 'ALREADY_INITIALIZED', '超级管理员已完成初始化，请直接登录');
    }
    const existing = getMemberByUsername(expectedUsername);
    if (existing) {
      db.prepare(
        `UPDATE members SET name = ?, password_hash = ?, platform_status = NULL, role = 'superadmin',
          disabled = 0, updated_at = ? WHERE id = ?`
      ).run(expectedUsername, hashed, now, existing.id);
    } else {
      db.prepare(
        `INSERT INTO members (id, platform_user_id, platform_username, platform_role, platform_status,
          platform_synced_at, name, role, class_id, disabled, password_hash, created_at, updated_at)
         VALUES (?, NULL, NULL, NULL, NULL, NULL, ?, 'superadmin', NULL, 0, ?, ?, ?)`
      ).run(id, expectedUsername, hashed, now, now);
    }
    audit(existing?.id || id, 'superadmin.initial_setup', { username: expectedUsername });
  });

  tx();

  const member = getMemberByUsername(expectedUsername);
  if (!member || member.disabled) {
    throw new AuthError(500, 'SETUP_FAILED', '超级管理员初始化失败');
  }

  const session = {
    sub: member.id,
    username: member.name,
    role: 'superadmin' as const,
    classIds: getClassIdsForMember(member.id),
  };
  return { token: await signSession(session), session, member };
}
