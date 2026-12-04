import { NextRequest, NextResponse } from 'next/server';
import { completePlatformLogin } from '@/lib/auth-flow';
import { setSessionCookie } from '@/lib/cookie';
import { getMemberByUsername } from '@/lib/db';
import { localMemberLogin, localSuperadminLogin } from '@/lib/local-login';
import { platformLogin } from '@/lib/platform/client';
import { getAuthMode, getStudentDirectLogin } from '@/lib/platform/config';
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
    if (!username || !password) throw new AuthError(400, 'MISSING_FIELDS', '请输入用户名和密码');

    const clientIp = getClientIp(req);
    const limit = checkRateLimit(loginRateLimitKey('login', `${clientIp}:${username}`), 5, 15 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { success: false, detail: '登录尝试过于频繁，请稍后再试' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    let result: Awaited<ReturnType<typeof localSuperadminLogin>>;
    if (getAuthMode() === 'local') {
      try {
        result = await localSuperadminLogin(username, password);
      } catch (error) {
        if (error instanceof AuthError && error.status === 401) {
          result = await localMemberLogin(username, password);
        } else {
          throw error;
        }
      }
    } else if (body?.localAdmin === true) {
      result = await localSuperadminLogin(username, password);
    } else {
      const directLogin = getStudentDirectLogin();
      const known = getMemberByUsername(username);
      if (directLogin === 'deny' && known?.role === 'student') {
        throw new AuthError(403, 'STUDENT_DIRECT_LOGIN_DENIED', '学生请从个性化学习平台进入本应用');
      }
      const platform = await platformLogin(username, password, 'vibecode-direct-login');
      if (directLogin === 'deny' && platform.user.role === 'student') {
        throw new AuthError(403, 'STUDENT_DIRECT_LOGIN_DENIED', '学生请从个性化学习平台进入本应用');
      }
      result = await completePlatformLogin(platform.token);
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
