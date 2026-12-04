import type { NextRequest } from 'next/server';

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

export function wantsJson(req: NextRequest): boolean {
  return (req.headers.get('content-type') || '').toLowerCase().includes('application/json');
}
