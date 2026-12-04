import { getClassIdsForMember, type MemberRow } from '@/lib/db';
import { signSession, type SessionPayload } from '@/lib/jwt';
import { platformMe } from '@/lib/platform/client';
import { fetchPlatformMemberDetails, syncPlatformMember } from '@/lib/platform/memberSync';
import { AuthError, mapPlatformError } from '@/lib/platform/errors';

export interface CompletedLogin {
  token: string;
  session: SessionPayload;
  member: MemberRow;
}

export async function completePlatformLogin(platformToken: string): Promise<CompletedLogin> {
  try {
    const user = await platformMe(platformToken);
    const details = await fetchPlatformMemberDetails(platformToken, user.role);
    const member = syncPlatformMember(user, details);
    if (member.disabled) {
      throw new AuthError(403, 'ACCOUNT_DISABLED', '本地账号已被禁用，请联系教师');
    }
    const session: SessionPayload = {
      sub: member.id,
      username: member.name || user.username,
      role: member.role,
      pid: user.id,
      classIds: getClassIdsForMember(member.id),
    };
    return { token: await signSession(session), session, member };
  } catch (error) {
    throw mapPlatformError(error);
  }
}
