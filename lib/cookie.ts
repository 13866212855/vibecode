import type { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/jwt';
import { getSessionMaxAgeSeconds } from '@/lib/platform/config';

export function setSessionCookie(res: NextResponse, token: string): void {
  res.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.HTTPS === 'true',
    path: '/',
    maxAge: getSessionMaxAgeSeconds(),
  });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.HTTPS === 'true',
    path: '/',
    maxAge: 0,
  });
}
