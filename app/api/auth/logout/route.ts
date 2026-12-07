import { NextRequest, NextResponse } from 'next/server';
import { clearSessionCookie } from '@/lib/cookie';

export const dynamic = 'force-dynamic';

export function POST(req: NextRequest) {
  const res = NextResponse.json(
    { success: true },
    { headers: { 'Cache-Control': 'no-store' } }
  );
  clearSessionCookie(res, req);
  return res;
}
