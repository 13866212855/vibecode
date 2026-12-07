import type { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/jwt';
import { getSessionMaxAgeSeconds } from '@/lib/platform/config';

function isHttpsRequest(req?: NextRequest): boolean {
  if (process.env.HTTPS === 'true') return true;
  if (!req) return false;
  const forwardedProto = req.headers.get('x-forwarded-proto');
  if (forwardedProto) {
    const first = forwardedProto.split(',')[0]?.trim().toLowerCase();
    if (first === 'https') return true;
  }
  return req.nextUrl?.protocol === 'https:';
}

export function setSessionCookie(res: NextResponse, token: string, req?: NextRequest): void {
  const https = isHttpsRequest(req);
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: https ? 'none' : 'lax',
    secure: https,
    ...(https ? { partitioned: true } : {}),
    path: '/',
    maxAge: getSessionMaxAgeSeconds(),
  });
}

export function clearSessionCookie(res: NextResponse, req?: NextRequest): void {
  const https = isHttpsRequest(req);
  res.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: https ? 'none' : 'lax',
    secure: https,
    ...(https ? { partitioned: true } : {}),
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  });
  if (https) {
    // Also expire any unpartitioned HTTPS cookie if present
    res.headers.append(
      'Set-Cookie',
      `${SESSION_COOKIE}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=None; Secure`
    );
  }
}
