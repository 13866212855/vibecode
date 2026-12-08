import { PlatformError } from '@/lib/platform/errors';
import { getPlatformBaseUrl, getPlatformTimeoutMs } from '@/lib/platform/config';

const TOKEN_PATTERN = /^[\x21-\x7e]{1,4096}$/;
const BREAKER_THRESHOLD = 3;
const BREAKER_COOLDOWN_MS = 30_000;
const CLASS_CACHE_TTL_MS = 10 * 60_000;

interface BreakerState {
  failures: number;
  openedAt: number;
}

const breaker: BreakerState = { failures: 0, openedAt: 0 };
let classCache: { classes: PlatformClass[]; cachedAt: number } | null = null;

export interface PlatformUser {
  id: number;
  username: string;
  name: string;
  role: string;
  class_id?: number | null;
  grade?: string | null;
  grade_level?: string | null;
  current_subject_id?: number | null;
}

export interface PlatformClass {
  id: number;
  class_name?: string;
  className?: string;
  grade: string;
  grade_level?: string;
  gradeLevel?: string;
}

export interface ClassInfo {
  id: number;
  className: string;
  grade: string;
  gradeLevel: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function breakerOpen(): boolean {
  return breaker.failures >= BREAKER_THRESHOLD && Date.now() - breaker.openedAt < BREAKER_COOLDOWN_MS;
}

function noteFailure(): void {
  breaker.failures += 1;
  if (breaker.failures >= BREAKER_THRESHOLD) breaker.openedAt = Date.now();
}

function noteSuccess(): void {
  breaker.failures = 0;
  breaker.openedAt = 0;
}

export function getBreakerState(): { open: boolean; failures: number; openedAt: number } {
  return { open: breakerOpen(), failures: breaker.failures, openedAt: breaker.openedAt };
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT';
  token?: string;
  body?: Record<string, unknown>;
  realIp?: string;
  ignoreBreaker?: boolean;
  expect?: (data: unknown) => boolean;
}

async function platformRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!options.ignoreBreaker && breakerOpen()) {
    throw new PlatformError(503, 'PLATFORM_CIRCUIT_OPEN', '成员验证服务暂时不可用，请稍后再试', {
      retryAfter: Math.ceil((BREAKER_COOLDOWN_MS - (Date.now() - breaker.openedAt)) / 1000),
    });
  }
  if (options.token !== undefined && (typeof options.token !== 'string' || !TOKEN_PATTERN.test(options.token))) {
    throw new PlatformError(401, 'INVALID_PLATFORM_TOKEN', '平台登录凭证格式不正确');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), getPlatformTimeoutMs());
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (options.body) headers['Content-Type'] = 'application/json';
    if (options.token) headers.Authorization = `Bearer ${options.token}`;
    if (options.realIp) headers['X-Client-Real-IP'] = options.realIp;

    const response = await fetch(`${getPlatformBaseUrl()}${path}`, {
      method: options.method || 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
      cache: 'no-store',
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      const detail =
        isObject(payload) && isObject(payload.error)
          ? payload.error
          : isObject(payload)
          ? payload
          : {};
      throw new PlatformError(
        response.status,
        String(detail.code || `HTTP_${response.status}`),
        String(detail.message || detail.detail || '平台请求失败'),
        detail
      );
    }

    const data: unknown = await response.json().catch(() => {
      throw new PlatformError(200, 'BAD_RESPONSE', '平台响应不是合法 JSON');
    });
    if (options.expect && !options.expect(data)) {
      throw new PlatformError(200, 'BAD_SHAPE', '平台响应结构不符合预期');
    }
    noteSuccess();
    return data as T;
  } catch (error) {
    if (error instanceof PlatformError) {
      if (error.status === 0) noteFailure();
      throw error;
    }
    noteFailure();
    throw new PlatformError(0, 'NETWORK_ERROR', '无法连接成员验证服务');
  } finally {
    clearTimeout(timer);
  }
}

const expectUser = (data: unknown): boolean =>
  isObject(data) && isObject(data.user) && typeof data.user.id === 'number' && typeof data.user.username === 'string';

export async function platformLogin(
  username: string,
  password: string,
  realIp: string
): Promise<{ token: string; user: PlatformUser; nameConflict?: unknown }> {
  const data = await platformRequest<Record<string, unknown>>('/api/auth/login', {
    method: 'POST',
    body: { username, password },
    realIp,
    expect: (value) =>
      isObject(value) && typeof value.token === 'string' && expectUser(value),
  });
  return {
    token: data.token as string,
    user: (data.user as unknown) as PlatformUser,
    nameConflict: data.nameConflict,
  };
}

export async function platformMe(token: string): Promise<PlatformUser> {
  const data = await platformRequest<{ user: PlatformUser }>('/api/auth/me', {
    token,
    expect: expectUser,
  });
  return data.user;
}

export async function platformStudentProfile(token: string): Promise<PlatformUser> {
  const data = await platformRequest<{ user: PlatformUser }>('/api/student/profile', {
    token,
    expect: expectUser,
  });
  return data.user;
}

export async function platformTeacherClassInfo(token: string): Promise<ClassInfo | null> {
  try {
    const data = await platformRequest<{ classInfo: ClassInfo }>('/api/parent/teacher/class-info', {
      token,
      expect: (value) => isObject(value) && isObject(value.classInfo) && typeof value.classInfo.id === 'number',
    });
    return normalizeClassInfo(data.classInfo as unknown as Record<string, unknown>);
  } catch (error) {
    if (error instanceof PlatformError && ['NO_CLASS', 'CLASS_NOT_FOUND'].includes(error.code)) return null;
    throw error;
  }
}

export async function platformSubjectTeacherInfo(token: string): Promise<ClassInfo[]> {
  const data = await platformRequest<{ classes: unknown }>('/api/parent/subject-teacher/info', {
    token,
    expect: (value) => isObject(value) && Array.isArray(value.classes),
  });
  return (data.classes as Record<string, unknown>[])
    .filter((item) => isObject(item) && typeof item.id === 'number')
    .map((item) => normalizeClassInfo(item));
}

function normalizeClassInfo(raw: Record<string, unknown>): ClassInfo {
  return {
    id: raw.id as number,
    className: String(raw.className ?? raw.class_name ?? `班级${raw.id}`),
    grade: String(raw.grade ?? ''),
    gradeLevel: String(raw.gradeLevel ?? raw.grade_level ?? ''),
  };
}

export async function platformPublicClasses(force = false): Promise<PlatformClass[]> {
  const now = Date.now();
  if (!force && classCache && now - classCache.cachedAt < CLASS_CACHE_TTL_MS) return classCache.classes;
  try {
    const data = await platformRequest<{ classes: unknown }>('/api/auth/public/classes', {
      expect: (value) => isObject(value) && Array.isArray(value.classes),
    });
    const classes = (data.classes as Record<string, unknown>[])
      .filter((item) => isObject(item) && typeof item.id === 'number')
      .map((item) => normalizeClassInfo(item) as unknown as PlatformClass);
    if (classes.length > 0 || (data.classes as unknown[]).length === 0) {
      classCache = { classes, cachedAt: now };
    }
    return classes;
  } catch (error) {
    if (classCache) return classCache.classes;
    throw error;
  }
}

export async function platformHealth(): Promise<{ status: string; timestamp?: string; service?: string }> {
  return platformRequest<{ status: string; timestamp?: string; service?: string }>('/health', {
    ignoreBreaker: true,
    expect: (value) => isObject(value) && typeof value.status === 'string',
  });
}

export async function platformChangePassword(
  token: string,
  oldPassword: string,
  newPassword: string
): Promise<void> {
  await platformRequest('/api/auth/profile/password', {
    method: 'PUT',
    token,
    body: { oldPassword, newPassword },
    expect: (value) => isObject(value),
  });
}
