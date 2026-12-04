import { NextRequest, NextResponse } from 'next/server';
import { platformHealth } from '@/lib/platform/client';
import { mapPlatformError } from '@/lib/platform/errors';
import { authErrorResponse, requireSuperadmin } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    await requireSuperadmin(req);
    const started = Date.now();
    const health = await platformHealth();
    return NextResponse.json({ success: true, health, elapsedMs: Date.now() - started });
  } catch (error) {
    return authErrorResponse(mapPlatformError(error));
  }
}
