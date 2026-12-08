import type { NextRequest } from 'next/server';
import { SESSION_COOKIE, verifySession, type SessionPayload } from '@/lib/jwt';
import { getClassIdsForMember, getMemberById } from '@/lib/db';
import { isPlatformMode } from '@/lib/platform/config';
import { AuthError, PlatformError, mapPlatformError } from '@/lib/platform/errors';

export async function getSession(req: NextRequest): Promise<SessionPayload | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const payload = await verifySession(token);
  if (!payload) return null;
  const member = getMemberById(payload.sub);
  if (!member || member.disabled) return null;
  if (isPlatformMode()) {
    if (member.platform_status === 'deleted') return null;
    if (payload.pid !== undefined && payload.pid !== member.platform_user_id) return null;
    if (member.role !== 'superadmin' && !member.platform_user_id) return null;
  }
  return { ...payload, classIds: getClassIdsForMember(member.id) };
}

export async function requireSession(req: NextRequest): Promise<SessionPayload> {
  const session = await getSession(req);
  if (!session) throw new AuthError(401, 'UNAUTHORIZED', '请先登录后再使用本应用');
  return session;
}

export async function requireSuperadmin(req: NextRequest): Promise<SessionPayload> {
  const session = await requireSession(req);
  if (session.role !== 'superadmin') throw new AuthError(403, 'FORBIDDEN', '仅超级管理员可执行此操作');
  return session;
}

export function authErrorResponse(error: unknown): Response {
  const normalized = error instanceof PlatformError ? mapPlatformError(error) : error;
  if (!(normalized instanceof AuthError)) console.error('[auth] unexpected error:', normalized);
  const authError =
    normalized instanceof AuthError ? normalized : new AuthError(500, 'INTERNAL_ERROR', '服务器处理请求异常');
  const body: Record<string, unknown> = {
    success: false,
    code: authError.code,
    detail: authError.message,
  };
  if (authError.details && Object.keys(authError.details).length > 0) {
    body.details = authError.details;
  }
  return new Response(JSON.stringify(body), {
    status: authError.status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
