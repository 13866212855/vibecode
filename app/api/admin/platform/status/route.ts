import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getBreakerState } from '@/lib/platform/client';
import {
  getAuthMode,
  getPlatformBaseUrl,
  getPlatformWebUrl,
  isSsoEnabled,
  getStudentDirectLogin,
} from '@/lib/platform/config';
import { authErrorResponse, requireSuperadmin } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireSuperadmin(req);
    const db = getDb();
    const bound = (db.prepare('SELECT COUNT(*) AS n FROM members WHERE platform_user_id IS NOT NULL').get() as { n: number }).n;
    const local = (db.prepare('SELECT COUNT(*) AS n FROM members WHERE platform_user_id IS NULL').get() as { n: number }).n;
    const classes = (db.prepare('SELECT COUNT(*) AS n FROM classes').get() as { n: number }).n;
    return NextResponse.json({
      success: true,
      status: {
        mode: getAuthMode(),
        platformBaseUrl: getPlatformBaseUrl(),
        platformWebUrl: getPlatformWebUrl(),
        ssoEnabled: isSsoEnabled(),
        studentDirectLogin: getStudentDirectLogin(),
        breaker: getBreakerState(),
        members: { bound, local, total: bound + local },
        classes,
      },
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
