import { NextRequest, NextResponse } from 'next/server';
import { getConfig, sanitizeApiKey } from '@/lib/config';
import { requireSession, authErrorResponse } from '@/lib/session';
import { aiRateLimitKey, checkRateLimit } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req);
    const limit = checkRateLimit(aiRateLimitKey(session.sub), 10, 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { detail: '请求过于频繁，请稍后再试' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }
    const body = await req.json().catch(() => ({}));
    const prompt = String(body?.prompt || '').trim();
    const size = String(body?.size || '1024x1024').trim();
    const n = Math.min(Math.max(Number(body?.n) || 1, 1), 2);

    if (!prompt) {
      return NextResponse.json({ detail: '缺少图片生成描述 prompt' }, { status: 400 });
    }

    const config = getConfig();
    const apiKey = sanitizeApiKey(config.api_key);
    const imageModel = (config.image_model_name || 'agnes-image-2.1-flash').trim();

    if (!apiKey) {
      return NextResponse.json(
        { detail: '尚未配置有效的 API Key，无法生成图片' },
        { status: 401 }
      );
    }

    let baseUrl = config.base_url?.trim() || 'https://apihub.agnes-ai.com/v1/';
    if (!baseUrl.endsWith('/')) {
      baseUrl += '/';
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    const upstream = await fetch(`${baseUrl}images/generations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: imageModel,
        prompt,
        n,
        size,
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      return NextResponse.json(
        { detail: `图片模型返回异常 [${upstream.status}]: ${errText}` },
        { status: upstream.status }
      );
    }

    const data = await upstream.json();
    const item = data?.data?.[0];
    const url = item?.url || (item?.b64_json ? `data:image/png;base64,${item.b64_json}` : '');

    if (!url) {
      return NextResponse.json({ detail: '图片模型未返回有效图片地址' }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      url,
      model: imageModel,
      task_id: data?.task_id || undefined,
    });
  } catch (err: any) {
    if (err?.status === 401 || err?.status === 403) return authErrorResponse(err);
    const msg =
      err?.name === 'AbortError'
        ? '图片生成请求超时，请稍后重试'
        : err?.message || '图片生成服务内部错误';
    return NextResponse.json({ detail: msg }, { status: 500 });
  }
}
