import { NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/cookie';

export const dynamic = 'force-dynamic';

export function POST() {
  const res = NextResponse.json({ success: true });
  clearSessionCookie(res);
  return res;
}
