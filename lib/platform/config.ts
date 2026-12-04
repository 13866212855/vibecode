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

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error('JWT_SECRET 未配置或过短，请在数据卷 .env 中设置至少 16 位随机密钥');
  }
  return secret;
}

export function getSuperadminUsername(): string {
  return (process.env.SUPERADMIN_USERNAME || 'admin').trim();
}

export function getSuperadminPasswordHash(): string {
  const hash = process.env.SUPERADMIN_PASSWORD_HASH;
  if (!hash || hash.length < 20) {
    throw new Error('SUPERADMIN_PASSWORD_HASH 未配置，请使用 npm run hash-password 生成后写入数据卷 .env');
  }
  return hash;
}

export function getSessionMaxAgeSeconds(): number {
  return 60 * 60 * 24 * 7;
}
