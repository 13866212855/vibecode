import type { NextRequest } from 'next/server';
import { getDb, getClassIdsForMember } from '@/lib/db';
import { getSession } from '@/lib/session';

export interface ProjectAuthContext {
  memberId: string | null;
  isAdmin: boolean;
  isSuperadmin: boolean;
  classIds: string[];
  authorId: string | null;
  ownerSecret: string | null;
}

export async function getProjectContext(req: NextRequest): Promise<ProjectAuthContext> {
  const session = await getSession(req);
  return {
    memberId: session?.sub ?? null,
    isAdmin: session?.role === 'teacher' || session?.role === 'superadmin',
    isSuperadmin: session?.role === 'superadmin',
    classIds: session ? getClassIdsForMember(session.sub) : [],
    authorId: req.headers.get('x-author-id'),
    ownerSecret: req.headers.get('x-owner-secret'),
  };
}

export function projectClassId(project: { classId?: string | null; memberId?: string | null }): string | null {
  if (project.classId) return project.classId;
  if (!project.memberId) return null;
  const row = getDb().prepare('SELECT class_id FROM members WHERE id = ?').get(project.memberId) as
    | { class_id: string | null }
    | undefined;
  return row?.class_id ?? null;
}

export function teacherCanViewProject(ctx: ProjectAuthContext, project: { classId?: string | null; memberId?: string | null }): boolean {
  if (!ctx.isAdmin) return false;
  if (ctx.isSuperadmin) return true;
  const classId = projectClassId(project);
  return Boolean(classId && ctx.classIds.includes(classId));
}
