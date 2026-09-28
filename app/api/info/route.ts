import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function GET() {
  const config = getConfig();
  return NextResponse.json({
    model_name: config.model_name || 'glm-4-flash',
    has_api_key: Boolean(config.api_key),
    version: '1.0.0',
  });
}
