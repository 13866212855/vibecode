import { NextRequest, NextResponse } from 'next/server';
import { setSessionCookie } from '@/lib/cookie';
import { localMemberLogin } from '@/lib/local-login';
import { getSuperadminUsername } from '@/lib/platform/config';
import { checkRateLimit, loginRateLimitKey } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request';
import { authErrorResponse } from '@/lib/session';
import { AuthError } from '@/lib/platform/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!username || !password) throw new AuthError(400, 'MISSING_FIELDS', '请输入账号和密码');

    if (username === getSuperadminUsername()) {
      throw new AuthError(403, 'SUPERADMIN_ADMIN_ROUTE_ONLY', '超级管理员请通过管理后台（/admin）登录');
    }

    const limit = checkRateLimit(loginRateLimitKey('local', getClientIp(req)), 5, 15 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { success: false, detail: '登录尝试过于频繁，请稍后再试' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const result = await localMemberLogin(username, password);
    const res = NextResponse.json({ success: true, user: result.session });
    setSessionCookie(res, result.token, req);
    return res;
  } catch (error) {
    return authErrorResponse(error);
  }
}
