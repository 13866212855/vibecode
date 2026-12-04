import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getSession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const session = await getSession(req);
  if (!session) return NextResponse.json({ success: false, detail: '未登录' }, { status: 401 });
  const member = getDb().prepare('SELECT name, role, class_id FROM members WHERE id = ?').get(session.sub) as
    | { name: string; role: string; class_id: string | null }
    | undefined;
  return NextResponse.json({
    success: true,
    user: {
      id: session.sub,
      username: session.username,
      role: session.role,
      pid: session.pid ?? null,
      classIds: session.classIds,
      name: member?.name || session.username,
    },
  });
}
