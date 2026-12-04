export type AuthMode = 'local' | 'platform';
export type StudentDirectLogin = 'warn' | 'deny' | 'allow';

export function getAuthMode(): AuthMode {
  return process.env.AUTH_MODE === 'platform' ? 'platform' : 'local';
}

export function isPlatformMode(): boolean {
  return getAuthMode() === 'platform';
}

export function getPlatformBaseUrl(): string {
  return (process.env.PLATFORM_BASE_URL || 'http://adaptive-learning-backend:3000').replace(/\/+$/, '');
}

export function getPlatformWebUrl(): string {
  return (process.env.PLATFORM_WEB_URL || 'http://192.168.123.3:7669').replace(/\/+$/, '');
}

export function getPlatformRegisterUrl(): string {
  return `${getPlatformWebUrl()}/register`;
}

export function getSsoEntryUrl(): string {
  return `${getPlatformWebUrl()}/vibecode/`;
}

export function isSsoEnabled(): boolean {
  return process.env.PLATFORM_SSO_ENABLED === 'true';
}

export function getStudentDirectLogin(): StudentDirectLogin {
  const value = process.env.PLATFORM_STUDENT_DIRECT_LOGIN;
  return value === 'deny' || value === 'allow' ? value : 'warn';
}

export function getPlatformTimeoutMs(): number {
  const parsed = Number(process.env.PLATFORM_TIMEOUT_MS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 6000;
}

const globalForConfig = globalThis as unknown as {
  __vibeFallbackJwtSecret?: string;
};

function generateInMemorySecret(): string {
  const bytes = new Uint8Array(32);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (secret && secret.length >= 16 && !secret.startsWith('replace-with-')) {
    return secret;
  }
  if (!globalForConfig.__vibeFallbackJwtSecret) {
    globalForConfig.__vibeFallbackJwtSecret = generateInMemorySecret();
  }
  return globalForConfig.__vibeFallbackJwtSecret;
}

export function getSuperadminUsername(): string {
  return (process.env.SUPERADMIN_USERNAME || 'admin').trim();
}

export function getEnvSuperadminPasswordHash(): string | null {
  const hash = process.env.SUPERADMIN_PASSWORD_HASH?.trim();
  if (!hash || hash.length < 20 || hash.startsWith('replace-with-')) {
    return null;
  }
  return hash;
}

export function getSuperadminPasswordHash(): string | null {
  return getEnvSuperadminPasswordHash();
}

export function getSessionMaxAgeSeconds(): number {
  return 60 * 60 * 24 * 7;
}

