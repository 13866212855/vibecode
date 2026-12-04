import { NextRequest, NextResponse } from 'next/server';
import { listMembers } from '@/lib/db';
import { authErrorResponse, requireSuperadmin } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireSuperadmin(req);
    return NextResponse.json({ success: true, members: listMembers() });
  } catch (error) {
    return authErrorResponse(error);
  }
}
