import { NextResponse } from 'next/server';
import { isSuperadminConfigured } from '@/lib/local-login';
import {
  getAuthMode,
  getPlatformRegisterUrl,
  getPlatformWebUrl,
  getSsoEntryUrl,
  getStudentDirectLogin,
  getSuperadminUsername,
  isSsoEnabled,
} from '@/lib/platform/config';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  const mode = getAuthMode();
  return NextResponse.json(
    {
      mode,
      platformName: '个性化学习平台',
      platformWebUrl: getPlatformWebUrl(),
      platformRegisterUrl: getPlatformRegisterUrl(),
      ssoEnabled: mode === 'platform' && isSsoEnabled(),
      ssoEntryUrl: getSsoEntryUrl(),
      studentDirectLogin: getStudentDirectLogin(),
      registrationEnabled: mode === 'local',
      memberManagement: mode === 'local',
      superadminNeedsSetup: !isSuperadminConfigured(),
      superadminUsername: getSuperadminUsername(),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
