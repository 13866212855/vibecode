import { NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';

export const dynamic = 'force-dynamic';

export async function GET() {
  const config = getConfig();
  return NextResponse.json({
    model_name: config.model_name || 'agnes-2.5-flash',
    vision_model_name: config.vision_model_name || config.model_name || 'agnes-2.5-flash',
    image_model_name: config.image_model_name || 'agnes-image-2.1-flash',
    has_api_key: Boolean(config.api_key),
    version: '1.0.0',
  });
}
