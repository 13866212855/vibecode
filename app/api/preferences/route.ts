import { NextRequest, NextResponse } from 'next/server';
import { getMemberPreferencesRow, upsertMemberPreferencesRow } from '@/lib/db';
import { verifySameOriginRequest } from '@/lib/request';
import { authErrorResponse, requireSession } from '@/lib/session';
import {
  DEFAULT_USER_AGENT_SETTINGS,
  sanitizeUserAgentSettings,
} from '@/lib/user-settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function readMemberSettings(memberId: string) {
  const row = getMemberPreferencesRow(memberId);
  if (!row) {
    return { settings: DEFAULT_USER_AGENT_SETTINGS, updatedAt: null as string | null };
  }
  try {
    const parsed = JSON.parse(row.settings_json);
    return {
      settings: sanitizeUserAgentSettings(parsed, DEFAULT_USER_AGENT_SETTINGS),
      updatedAt: row.updated_at,
    };
  } catch {
    return { settings: DEFAULT_USER_AGENT_SETTINGS, updatedAt: row.updated_at };
  }
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession(req);
    const { settings, updatedAt } = readMemberSettings(session.sub);
    return NextResponse.json(
      { success: true, settings, updatedAt },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const session = await requireSession(req);
    if (!verifySameOriginRequest(req)) {
      return NextResponse.json({ detail: '非法跨站请求' }, { status: 403 });
    }
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ detail: '设置参数格式无效' }, { status: 400 });
    }

    const current = readMemberSettings(session.sub).settings;
    const rawSettings =
      'settings' in body && body.settings && typeof body.settings === 'object'
        ? body.settings
        : body;
    const sanitized = sanitizeUserAgentSettings(rawSettings, current);
    const updatedAt = upsertMemberPreferencesRow(session.sub, JSON.stringify(sanitized));

    return NextResponse.json({
      success: true,
      settings: sanitized,
      updatedAt,
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
