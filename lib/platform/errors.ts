export class PlatformError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'PlatformError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class AuthError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function mapPlatformError(error: unknown): AuthError {
  if (error instanceof AuthError) return error;
  if (!(error instanceof PlatformError)) {
    return new AuthError(500, 'INTERNAL_ERROR', '服务器处理请求异常');
  }
  const { status, code, details } = error;
  if (status === 0) {
    return new AuthError(503, 'PLATFORM_UNAVAILABLE', '成员验证服务暂时不可用，请稍后再试');
  }
  if (code === 'BAD_RESPONSE' || code === 'BAD_SHAPE') {
    return new AuthError(502, 'BAD_RESPONSE', '成员验证服务返回了异常数据');
  }
  if (code === 'MISSING_FIELDS') {
    return new AuthError(400, 'MISSING_FIELDS', '请输入用户名和密码');
  }
  if (code === 'INVALID_CREDENTIALS') {
    return new AuthError(401, 'INVALID_CREDENTIALS', '账号或密码错误', {
      hasSecurityQuestions: details.hasSecurityQuestions === true,
    });
  }
  if (code === 'ROLE_FORBIDDEN') {
    return new AuthError(403, code, '当前平台角色无权使用本应用');
  }
  if (code === 'APPLICATION_PENDING') {
    return new AuthError(403, code, '您的角色申请正在审核中，请耐心等待');
  }
  if (code === 'APPLICATION_REJECTED') {
    return new AuthError(403, code, '您的角色申请已被拒绝，请到个性化学习平台查看原因');
  }
  if (code === 'TOKEN_EXPIRED' || code === 'INVALID_TOKEN' || code === 'SESSION_REPLACED') {
    return new AuthError(401, 'PLATFORM_LOGIN_EXPIRED', '平台登录已过期，请回到个性化学习平台重新登录');
  }
  if (code === 'WEAK_PASSWORD') {
    return new AuthError(400, code, '新密码过短，请至少输入 6 位');
  }
  if (code === 'INVALID_PASSWORD') {
    return new AuthError(400, code, '原密码不正确');
  }
  if (status === 401) {
    return new AuthError(401, 'INVALID_CREDENTIALS', '账号或密码错误', {
      hasSecurityQuestions: details.hasSecurityQuestions === true,
    });
  }
  if (status === 403) {
    return new AuthError(403, code || 'ROLE_FORBIDDEN', error.message || '当前平台角色无权使用本应用');
  }
  if (status === 429) {
    return new AuthError(429, 'TOO_MANY_REQUESTS', '登录过于频繁，请稍后再试');
  }
  if (status >= 500) {
    return new AuthError(502, 'PLATFORM_ERROR', '成员验证服务异常，请稍后再试');
  }
  return new AuthError(502, 'PLATFORM_ERROR', '成员验证失败，请稍后再试');
}
