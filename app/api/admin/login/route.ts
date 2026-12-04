import { NextRequest, NextResponse } from 'next/server';
import { setSessionCookie } from '@/lib/cookie';
import { localSuperadminLogin } from '@/lib/local-login';
import { AuthError } from '@/lib/platform/errors';
import { checkRateLimit, loginRateLimitKey } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request';
import { authErrorResponse } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!username || !password) throw new AuthError(400, 'MISSING_FIELDS', '请输入管理员账号与密码');

    const limit = checkRateLimit(loginRateLimitKey('admin', getClientIp(req)), 5, 15 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { detail: '登录尝试过于频繁，请稍后再试' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const result = await localSuperadminLogin(username, password);
    const res = NextResponse.json({
      success: true,
      token: result.token,
      username: result.session.username,
      message: '超级管理员身份验证成功',
    });
    setSessionCookie(res, result.token, req);
    return res;
  } catch (error) {
    return authErrorResponse(error);
  }
}
