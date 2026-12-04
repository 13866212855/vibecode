import fs from 'fs';
import path from 'path';
import { NextRequest, NextResponse } from 'next/server';
import { getDb, getMemberById } from '@/lib/db';
import { resolveActiveSuperadminHash } from '@/lib/local-login';
import { hashPassword, verifyPassword } from '@/lib/password';
import { platformChangePassword, platformLogin } from '@/lib/platform/client';
import { getEnvSuperadminPasswordHash } from '@/lib/platform/config';
import { AuthError, mapPlatformError } from '@/lib/platform/errors';
import { checkRateLimit } from '@/lib/rate-limit';
import { authErrorResponse, requireSession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req);
    const body = await req.json().catch(() => ({}));
    const oldPassword = typeof body?.oldPassword === 'string' ? body.oldPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
    if (!oldPassword || !newPassword) throw new AuthError(400, 'MISSING_FIELDS', '请输入原密码和新密码');
    if (newPassword.length < 6) throw new AuthError(400, 'WEAK_PASSWORD', '新密码至少 6 位');

    const limit = checkRateLimit(`password:${session.sub}`, 5, 15 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { success: false, detail: '修改过于频繁，请稍后再试' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    if (session.role === 'superadmin') {
      const currentHash = resolveActiveSuperadminHash();
      if (!currentHash || !verifyPassword(oldPassword, currentHash)) {
        throw new AuthError(400, 'INVALID_PASSWORD', '原密码不正确');
      }
      const nextHash = hashPassword(newPassword);
      const db = getDb();
      db.prepare('UPDATE members SET password_hash = ?, updated_at = ? WHERE id = ?').run(
        nextHash,
        new Date().toISOString(),
        session.sub
      );
      const envPath = path.join(process.env.DATA_DIR || path.join(process.cwd(), 'data'), '.env');
      if (fs.existsSync(envPath) || getEnvSuperadminPasswordHash()) {
        let text = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf-8') : '';
        text = text.replace(/^SUPERADMIN_PASSWORD_HASH=.*$/m, `SUPERADMIN_PASSWORD_HASH=${nextHash}`);
        if (!text.includes('SUPERADMIN_PASSWORD_HASH=')) {
          text += `${text.endsWith('\n') || text.length === 0 ? '' : '\n'}SUPERADMIN_PASSWORD_HASH=${nextHash}\n`;
        }
        fs.mkdirSync(path.dirname(envPath), { recursive: true });
        fs.writeFileSync(envPath, text.replace(/\r?\n/g, '\r\n'), 'utf-8');
        process.env.SUPERADMIN_PASSWORD_HASH = nextHash;
      }
      return NextResponse.json({ success: true, message: '超级管理员密码已更新，重启后继续生效' });
    }

    const member = getMemberById(session.sub);
    if (!member?.platform_username) {
      throw new AuthError(400, 'NO_PLATFORM_USERNAME', '缺少平台账号，请联系教师');
    }
    try {
      const platform = await platformLogin(member.platform_username, oldPassword, 'vibecode-password-change');
      await platformChangePassword(platform.token, oldPassword, newPassword);
      return NextResponse.json({ success: true, message: '密码已同步修改，平台与本应用均可用新密码登录' });
    } catch (error) {
      throw mapPlatformError(error);
    }
  } catch (error) {
    return authErrorResponse(error);
  }
}
