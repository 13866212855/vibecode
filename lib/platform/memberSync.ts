import { getDb, getMemberByPlatformId, type MemberRow } from '@/lib/db';
import { randomPasswordHash } from '@/lib/password';
import { PlatformError } from '@/lib/platform/errors';
import {
  platformStudentProfile,
  platformSubjectTeacherInfo,
  platformTeacherClassInfo,
  type ClassInfo,
  type PlatformUser,
} from '@/lib/platform/client';

const ALLOWED_ROLES = new Set(['student', 'teacher', 'subject_teacher']);

export interface PlatformMemberDetails {
  classes: ClassInfo[];
  primaryClassId: number | null;
}

export async function fetchPlatformMemberDetails(
  token: string,
  role: string
): Promise<PlatformMemberDetails> {
  if (role === 'student') {
    const profile = await platformStudentProfile(token);
    return {
      classes: profile.class_id ? normalizeProfileClass(profile) : [],
      primaryClassId: profile.class_id ?? null,
    };
  }
  if (role === 'teacher') {
    const info = await platformTeacherClassInfo(token);
    return {
      classes: info ? [info] : [],
      primaryClassId: info?.id ?? null,
    };
  }
  if (role === 'subject_teacher') {
    const classes = await platformSubjectTeacherInfo(token);
    return { classes, primaryClassId: classes[0]?.id ?? null };
  }
  throw new PlatformError(403, 'ROLE_FORBIDDEN', '当前平台角色无权使用本应用');
}

function normalizeProfileClass(profile: PlatformUser): ClassInfo[] {
  return [
    {
      id: profile.class_id as number,
      className: String((profile as unknown as Record<string, unknown>).className ?? `班级${profile.class_id}`),
      grade: String(profile.grade ?? ''),
      gradeLevel: String(profile.grade_level ?? ''),
    },
  ];
}

export function syncPlatformMember(
  user: PlatformUser,
  details: PlatformMemberDetails
): MemberRow {
  if (!ALLOWED_ROLES.has(user.role)) {
    throw new PlatformError(403, 'ROLE_FORBIDDEN', '当前平台角色无权使用本应用');
  }
  const db = getDb();
  const now = new Date().toISOString();
  const localRole = user.role === 'student' ? 'student' : 'teacher';
  const existing = getMemberByPlatformId(user.id);
  let memberId = existing?.id || `mem-plat-${user.id}`;

  if (!existing) {
    const conflict = db.prepare('SELECT id FROM members WHERE id = ?').get(memberId) as { id: string } | undefined;
    if (conflict) memberId = `${memberId}-${Date.now()}`;
  }

  const run = db.transaction(() => {
    if (existing) {
      db.prepare(
        `UPDATE members SET platform_username = ?, platform_role = ?, platform_status = 'ok',
          platform_synced_at = ?, name = ?, role = ?, password_hash = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        user.username,
        user.role,
        now,
        user.name,
        localRole,
        randomPasswordHash(),
        now,
        memberId
      );
    } else {
      db.prepare(
        `INSERT INTO members
          (id, platform_user_id, platform_username, platform_role, platform_status, platform_synced_at,
           name, role, class_id, disabled, password_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'ok', ?, ?, ?, NULL, 0, ?, ?, ?)`
      ).run(
        memberId,
        user.id,
        user.username,
        user.role,
        now,
        user.name,
        localRole,
        randomPasswordHash(),
        now,
        now
      );
    }

    const upsertClass = db.prepare(
      `INSERT INTO classes (id, platform_class_id, name, grade, grade_level, synced_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         platform_class_id = excluded.platform_class_id,
         name = excluded.name,
         grade = excluded.grade,
         grade_level = excluded.grade_level,
         synced_at = excluded.synced_at`
    );
    const insertRelation = db.prepare(
      'INSERT OR REPLACE INTO class_teachers (class_id, member_id, relation) VALUES (?, ?, ?)'
    );
    const removeHomeroomOthers = db.prepare(
      'DELETE FROM class_teachers WHERE class_id = ? AND member_id <> ? AND relation = ?'
    );

    for (const cls of details.classes) {
      const classId = `cls-plat-${cls.id}`;
      upsertClass.run(
        classId,
        cls.id,
        cls.gradeLevel ? `${cls.gradeLevel}${cls.className}` : cls.className,
        cls.grade,
        cls.gradeLevel,
        now
      );
    }

    if (localRole === 'teacher') {
      db.prepare(
        "DELETE FROM class_teachers WHERE member_id = ? AND relation IN ('homeroom', 'subject')"
      ).run(memberId);
      for (const cls of details.classes) {
        const classId = `cls-plat-${cls.id}`;
        const relation = user.role === 'teacher' && details.primaryClassId === cls.id ? 'homeroom' : 'subject';
        insertRelation.run(classId, memberId, relation);
        if (relation === 'homeroom') removeHomeroomOthers.run(classId, memberId, 'homeroom');
      }
    } else {
      const classId = details.primaryClassId ? `cls-plat-${details.primaryClassId}` : null;
      db.prepare('UPDATE members SET class_id = ? WHERE id = ?').run(classId, memberId);
    }
  });
  run();

  return db.prepare('SELECT * FROM members WHERE id = ?').get(memberId) as MemberRow;
}

export function precreatePlatformClasses(classes: ClassInfo[]): number {
  const db = getDb();
  const now = new Date().toISOString();
  const upsert = db.prepare(
    `INSERT INTO classes (id, platform_class_id, name, grade, grade_level, synced_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       platform_class_id = excluded.platform_class_id,
       name = excluded.name,
       grade = excluded.grade,
       grade_level = excluded.grade_level,
       synced_at = excluded.synced_at`
  );
  const run = db.transaction(() => {
    for (const cls of classes) {
      upsert.run(
        `cls-plat-${cls.id}`,
        cls.id,
        cls.gradeLevel ? `${cls.gradeLevel}${cls.className}` : cls.className,
        cls.grade,
        cls.gradeLevel,
        now
      );
    }
  });
  run();
  return classes.length;
}
