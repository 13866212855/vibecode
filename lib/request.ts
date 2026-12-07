import type { NextRequest } from 'next/server';

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

export function wantsJson(req: NextRequest): boolean {
  return (req.headers.get('content-type') || '').toLowerCase().includes('application/json');
}

export function verifySameOriginRequest(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) {
    // Non-browser clients or same-origin tools without Origin header: allow unless Sec-Fetch-Site says cross-site
    const secFetchSite = (req.headers.get('sec-fetch-site') || '').toLowerCase();
    return secFetchSite !== 'cross-site';
  }
  try {
    const parsedOrigin = new URL(origin);
    const forwardedHost = req.headers.get('x-forwarded-host');
    const hostHeader = (forwardedHost || req.headers.get('host') || '').split(',')[0].trim();
    if (!hostHeader) return true;
    // Compare exact host or hostname (reverse proxies sometimes strip non-default port)
    const expectedHostname = hostHeader.split(':')[0].toLowerCase();
    return (
      parsedOrigin.host.toLowerCase() === hostHeader.toLowerCase() ||
      parsedOrigin.hostname.toLowerCase() === expectedHostname
    );
  } catch {
    return false;
  }
}
