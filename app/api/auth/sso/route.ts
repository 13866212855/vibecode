import { NextRequest, NextResponse } from 'next/server';
import { completePlatformLogin } from '@/lib/auth-flow';
import { setSessionCookie } from '@/lib/cookie';
import { getClientIp } from '@/lib/request';
import { checkRateLimit, loginRateLimitKey } from '@/lib/rate-limit';
import { authErrorResponse } from '@/lib/session';
import { isPlatformMode } from '@/lib/platform/config';
import { AuthError } from '@/lib/platform/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TOKEN_PATTERN = /^[\x21-\x7e]{1,4096}$/;

export async function POST(req: NextRequest) {
  try {
    if (!isPlatformMode()) throw new AuthError(403, 'SSO_DISABLED', '当前未启用平台对接');
    const body = await req.json().catch(() => ({}));
    const token = typeof body?.token === 'string' ? body.token : '';
    if (!TOKEN_PATTERN.test(token)) {
      throw new AuthError(401, 'INVALID_PLATFORM_TOKEN', '平台登录凭证格式不正确');
    }

    const limit = checkRateLimit(loginRateLimitKey('sso', getClientIp(req)), 10, 15 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { success: false, detail: '登录尝试过于频繁，请稍后再试' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const result = await completePlatformLogin(token);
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
