import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await getSession(req);
  if (!session) {
    return NextResponse.json({ detail: '未授权或登录已过期' }, { status: 401 });
  }
  return NextResponse.json({
    valid: true,
    username: session.username,
    role: session.role,
    classIds: session.classIds,
  });
}
