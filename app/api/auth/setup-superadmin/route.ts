import { NextRequest, NextResponse } from 'next/server';
import { setSessionCookie } from '@/lib/cookie';
import { setupInitialSuperadmin } from '@/lib/local-login';
import { AuthError } from '@/lib/platform/errors';
import { checkRateLimit, loginRateLimitKey } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/request';
import { authErrorResponse } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const limit = checkRateLimit(loginRateLimitKey('setup-superadmin', getClientIp(req)), 8, 15 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { success: false, detail: '操作过于频繁，请稍后再试' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => ({}));
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!password) {
      throw new AuthError(400, 'MISSING_FIELDS', '请设置超级管理员密码');
    }

    const result = await setupInitialSuperadmin(username, password);
    const res = NextResponse.json({
      success: true,
      user: {
        id: result.session.sub,
        username: result.session.username,
        role: result.session.role,
        classIds: result.session.classIds,
      },
      message: '超级管理员初始密码已设置并登录成功',
    });
    setSessionCookie(res, result.token, req);
    return res;
  } catch (error) {
    return authErrorResponse(error);
  }
}
