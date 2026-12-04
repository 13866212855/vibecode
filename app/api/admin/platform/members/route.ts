import { NextRequest, NextResponse } from 'next/server';
import { listMembers } from '@/lib/db';
import { authErrorResponse, requireSuperadmin } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireSuperadmin(req);
    const members = listMembers().map(({ password_hash: _ignored, ...safe }) => safe);
    return NextResponse.json({ success: true, members });
  } catch (error) {
    return authErrorResponse(error);
  }
}
