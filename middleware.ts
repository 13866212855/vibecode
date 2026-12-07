import { NextRequest, NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession } from '@/lib/jwt';

const PUBLIC_PATHS = new Set([
  '/login',
  '/sso',
  '/api/auth/config',
  '/api/auth/sso',
  '/api/auth/login',
  '/api/auth/local-login',
  '/api/auth/setup-superadmin',
  '/api/auth/logout',
  '/api/admin/login',
]);

function json(status: number, detail: string): NextResponse {
  return NextResponse.json({ success: false, detail }, { status });
}

// CSRF 防护：优先使用浏览器强制携带且 JS 无法伪造的 Sec-Fetch-Site 头；
// 老旧浏览器无该头时，回退到 Origin 与 Host 的比对（兼容 Docker 端口映射 /
// 反向代理导致的 nextUrl.host 与实际访问地址不一致的情况）。
function isTrustedOrigin(req: NextRequest): boolean {
  const secFetchSite = req.headers.get('sec-fetch-site');
  if (secFetchSite) return secFetchSite !== 'cross-site';

  const origin = req.headers.get('origin');
  if (!origin) return true; // 非浏览器客户端（无 Origin 头）不构成 CSRF 风险
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return true; // 无法解析的 Origin 按老浏览器行为放行，避免误伤
  }
  const allowedHosts = [
    req.headers.get('host'),
    req.headers.get('x-forwarded-host'),
    req.nextUrl.host,
  ].filter((h): h is string => Boolean(h));
  return allowedHosts.some((h) => h === originHost);
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    if (!isTrustedOrigin(req)) return json(403, '请求来源校验失败');
  }
  if (pathname === '/admin') {
    const adminSession = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
    if (!adminSession) return NextResponse.next();
    if (adminSession.role !== 'superadmin' && adminSession.role !== 'teacher') {
      const url = req.nextUrl.clone();
      url.pathname = '/';
      url.search = '?forbidden=1';
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }
  if (PUBLIC_PATHS.has(pathname)) return NextResponse.next();

  const session = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  const isApi = pathname.startsWith('/api/');

  if (!session) {
    if (isApi) return json(401, '请先登录后再使用本应用');
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    if (!isTrustedOrigin(req)) return json(403, '请求来源校验失败');
  }

  if (pathname.startsWith('/api/admin/platform/') && session.role !== 'superadmin') {
    return json(403, '仅超级管理员可执行此操作');
  }
  if (pathname.startsWith('/api/admin/') && session.role !== 'superadmin' && session.role !== 'teacher') {
    return json(403, '无权访问管理接口');
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/', '/login', '/sso', '/admin/:path*', '/api/:path*'],
};
