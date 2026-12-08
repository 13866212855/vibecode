import { NextRequest, NextResponse } from 'next/server';
import { completePlatformLogin } from '@/lib/auth-flow';
import { setSessionCookie } from '@/lib/cookie';
import { getMemberByUsername } from '@/lib/db';
import { localMemberLogin } from '@/lib/local-login';
import { platformLogin } from '@/lib/platform/client';
import { getAuthMode, getStudentDirectLogin, getSuperadminUsername } from '@/lib/platform/config';
import { AuthError, mapPlatformError } from '@/lib/platform/errors';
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
    if (!username || !password) throw new AuthError(400, 'MISSING_FIELDS', '请输入用户名和密码');

    if (body?.localAdmin === true || username === getSuperadminUsername()) {
      throw new AuthError(403, 'SUPERADMIN_ADMIN_ROUTE_ONLY', '超级管理员请通过管理后台（/admin）登录');
    }

    const clientIp = getClientIp(req);
    const limit = checkRateLimit(loginRateLimitKey('login', `${clientIp}:${username}`), 5, 15 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { success: false, detail: '登录尝试过于频繁，请稍后再试' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    let result: Awaited<ReturnType<typeof localMemberLogin>>;
    if (getAuthMode() === 'local') {
      result = await localMemberLogin(username, password);
    } else {
      const directLogin = getStudentDirectLogin();
      const known = getMemberByUsername(username);
      if (directLogin === 'deny' && known?.role === 'student') {
        throw new AuthError(403, 'STUDENT_DIRECT_LOGIN_DENIED', '学生请从个性化学习平台进入本应用');
      }
      let platform: Awaited<ReturnType<typeof platformLogin>>;
      try {
        platform = await platformLogin(username, password, 'vibecode-direct-login');
      } catch (error) {
        throw mapPlatformError(error);
      }
      if (directLogin === 'deny' && platform.user.role === 'student') {
        throw new AuthError(403, 'STUDENT_DIRECT_LOGIN_DENIED', '学生请从个性化学习平台进入本应用');
      }
      result = await completePlatformLogin(platform.token);
      if (result.session.role === 'superadmin') {
        throw new AuthError(403, 'SUPERADMIN_ADMIN_ROUTE_ONLY', '超级管理员请通过管理后台（/admin）登录');
      }
    }

    const res = NextResponse.json({
      success: true,
      user: {
        id: result.session.sub,
        username: result.session.username,
        role: result.session.role,
        classIds: result.session.classIds,
      },
    });
    setSessionCookie(res, result.token, req);
    return res;
  } catch (error) {
    return authErrorResponse(error);
  }
}
