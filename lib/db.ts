import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

export interface MemberRow {
  id: string;
  platform_user_id: number | null;
  platform_username: string | null;
  platform_role: string | null;
  platform_status: string | null;
  platform_synced_at: string | null;
  name: string;
  role: 'student' | 'teacher' | 'superadmin';
  class_id: string | null;
  disabled: number;
  password_hash: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClassRow {
  id: string;
  platform_class_id: number | null;
  name: string;
  grade: string | null;
  grade_level: string | null;
  synced_at: string | null;
}

let instance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (instance) return instance;
  const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  const db = new Database(path.join(dataDir, 'members.db'));
  db.pragma('journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS members (
      id TEXT PRIMARY KEY,
      platform_user_id INTEGER,
      platform_username TEXT,
      platform_role TEXT,
      platform_status TEXT,
      platform_synced_at TEXT,
      name TEXT NOT NULL,
      role TEXT NOT NULL,
      class_id TEXT,
      disabled INTEGER NOT NULL DEFAULT 0,
      password_hash TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_members_platform_user_id
      ON members(platform_user_id) WHERE platform_user_id IS NOT NULL;
    CREATE TABLE IF NOT EXISTS classes (
      id TEXT PRIMARY KEY,
      platform_class_id INTEGER UNIQUE,
      name TEXT NOT NULL,
      grade TEXT,
      grade_level TEXT,
      synced_at TEXT
    );
    CREATE TABLE IF NOT EXISTS class_teachers (
      class_id TEXT NOT NULL,
      member_id TEXT NOT NULL,
      relation TEXT NOT NULL,
      PRIMARY KEY (class_id, member_id)
    );
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_id TEXT NOT NULL,
      action TEXT NOT NULL,
      detail TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS member_preferences (
      member_id TEXT PRIMARY KEY,
      settings_json TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  instance = db;
  return db;
}

export function getMemberById(id: string): MemberRow | undefined {
  return getDb().prepare('SELECT * FROM members WHERE id = ?').get(id) as MemberRow | undefined;
}

export function getMemberByPlatformId(pid: number): MemberRow | undefined {
  return getDb().prepare('SELECT * FROM members WHERE platform_user_id = ?').get(pid) as MemberRow | undefined;
}

export function getMemberByUsername(username: string): MemberRow | undefined {
  return getDb().prepare('SELECT * FROM members WHERE platform_username = ? OR id = ?').get(username, `mem-local-${username}`) as MemberRow | undefined;
}

export function getClaimedSuperadmin(): MemberRow | undefined {
  return getDb()
    .prepare(
      "SELECT * FROM members WHERE role = 'superadmin' AND disabled = 0 AND password_hash IS NOT NULL AND password_hash != '' ORDER BY created_at ASC LIMIT 1"
    )
    .get() as MemberRow | undefined;
}

export function listMembers(): MemberRow[] {
  return getDb().prepare('SELECT * FROM members ORDER BY created_at ASC').all() as MemberRow[];
}

export function listClasses(): ClassRow[] {
  return getDb().prepare('SELECT * FROM classes ORDER BY name ASC').all() as ClassRow[];
}

export function getClassIdsForMember(memberId: string): string[] {
  const db = getDb();
  const direct = db.prepare('SELECT class_id FROM class_teachers WHERE member_id = ?').all(memberId) as { class_id: string }[];
  const own = db.prepare('SELECT class_id FROM members WHERE id = ?').get(memberId) as { class_id: string | null } | undefined;
  const ids = new Set<string>(direct.map((r) => r.class_id));
  if (own?.class_id) ids.add(own.class_id);
  return Array.from(ids);
}

export function getMemberPreferencesRow(memberId: string): { settings_json: string; updated_at: string } | undefined {
  return getDb()
    .prepare('SELECT settings_json, updated_at FROM member_preferences WHERE member_id = ?')
    .get(memberId) as { settings_json: string; updated_at: string } | undefined;
}

export function upsertMemberPreferencesRow(memberId: string, settingsJson: string): string {
  const now = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT INTO member_preferences (member_id, settings_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(member_id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at`
    )
    .run(memberId, settingsJson, now);
  return now;
}

export function audit(actorId: string, action: string, detail: unknown): void {
  getDb()
    .prepare('INSERT INTO audit_logs (actor_id, action, detail, created_at) VALUES (?, ?, ?, ?)')
    .run(actorId, action, JSON.stringify(detail) || '{}', new Date().toISOString());
}
