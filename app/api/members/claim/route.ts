import { NextRequest, NextResponse } from 'next/server';
import { audit, getClassIdsForMember } from '@/lib/db';
import { claimProjectsForMember } from '@/lib/projects';
import { checkRateLimit } from '@/lib/rate-limit';
import { authErrorResponse, requireSession } from '@/lib/session';
import { AuthError } from '@/lib/platform/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req);
    const body = await req.json().catch(() => ({}));
    const authorId = typeof body?.authorId === 'string' ? body.authorId.trim() : '';
    const ownerSecret = typeof body?.ownerSecret === 'string' ? body.ownerSecret : '';
    if (!authorId) throw new AuthError(400, 'MISSING_FIELDS', '缺少本机作品标识');

    const limit = checkRateLimit(`claim:${session.sub}`, 10, 60 * 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { success: false, detail: '认领过于频繁，请稍后再试' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const classIds = getClassIdsForMember(session.sub);
    const claimed = claimProjectsForMember({
      memberId: session.sub,
      classId: classIds[0] || null,
      authorId,
      ownerSecret,
    });
    audit(session.sub, 'member.claim_projects', { authorId, claimed });
    return NextResponse.json({ success: true, claimed });
  } catch (error) {
    return authErrorResponse(error);
  }
}
