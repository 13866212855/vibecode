import { NextRequest, NextResponse } from 'next/server';
import { listSkills } from '@/lib/skills';
import { authErrorResponse, requireSession } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireSession(req);
    const skills = listSkills({ includeDisabled: false });
    return NextResponse.json({ success: true, skills }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return authErrorResponse(error);
  }
}
