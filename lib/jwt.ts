import { SignJWT, jwtVerify } from 'jose';
import { getJwtSecret } from '@/lib/platform/config';

export const SESSION_COOKIE = 'vibe_session';

export type MemberRole = 'student' | 'teacher' | 'superadmin';

export interface SessionPayload {
  sub: string;
  username: string;
  role: MemberRole;
  pid?: number;
  classIds: string[];
}

export async function signSession(payload: SessionPayload): Promise<string> {
  const secret = new TextEncoder().encode(getJwtSecret());
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(secret);
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const secret = new TextEncoder().encode(getJwtSecret());
    const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'] });
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.username !== 'string' ||
      (payload.role !== 'student' && payload.role !== 'teacher' && payload.role !== 'superadmin')
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      username: payload.username,
      role: payload.role,
      pid: typeof payload.pid === 'number' ? payload.pid : undefined,
      classIds: Array.isArray(payload.classIds) ? payload.classIds.filter((v): v is string => typeof v === 'string') : [],
    };
  } catch {
    return null;
  }
}
