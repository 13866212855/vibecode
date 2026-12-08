import { NextRequest, NextResponse } from 'next/server';
import { getConfig, sanitizeApiKey, isExpiredDemoKey } from '@/lib/config';
import { checkRateLimit } from '@/lib/rate-limit';
import { verifySameOriginRequest } from '@/lib/request';
import { requireSession, authErrorResponse } from '@/lib/session';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface NormalizedMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

function resolveSafeMaxTokens(modelName: string, requestedMaxTokens: number): number {
  const lower = (modelName || '').toLowerCase();
  if (
    (lower === 'glm-4-flash' || lower === 'glm-4-plus' || lower === 'glm-4-air' || lower === 'glm-4') &&
    requestedMaxTokens > 4095
  ) {
    return 4095;
  }
  return requestedMaxTokens;
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req);
    if (!verifySameOriginRequest(req)) {
      return NextResponse.json({ detail: '非法跨站请求' }, { status: 403 });
    }

    const limit = checkRateLimit(`sandbox-ai:${session.sub}`, 25, 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { detail: '请求过于频繁，请稍后再试' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ detail: '请求参数格式无效' }, { status: 400 });
    }

    const systemPrompt =
      typeof body.systemPrompt === 'string' ? body.systemPrompt.trim().slice(0, 4000) : '';
    const temperatureRaw = Number(body.temperature);
    const temperature = Number.isFinite(temperatureRaw)
      ? Math.min(Math.max(temperatureRaw, 0), 1.5)
      : 0.7;
    const maxTokensRaw = Number(body.maxTokens ?? body.max_tokens);
    const requestedMaxTokens = Number.isFinite(maxTokensRaw)
      ? Math.min(Math.max(Math.round(maxTokensRaw), 64), 8192)
      : 4096;

    const llmMessages: NormalizedMessage[] = [];
    if (systemPrompt) {
      llmMessages.push({ role: 'system', content: systemPrompt });
    }

    if (Array.isArray(body.messages) && body.messages.length > 0) {
      const sliced = body.messages.slice(0, 20);
      for (const item of sliced) {
        if (!item || typeof item !== 'object') continue;
        const role = item.role;
        if (role !== 'user' && role !== 'assistant' && role !== 'system') continue;
        const content = typeof item.content === 'string' ? item.content.trim().slice(0, 12000) : '';
        if (!content) continue;
        if (role === 'system' && llmMessages.some((m) => m.role === 'system')) continue;
        llmMessages.push({ role, content });
      }
    } else if (typeof body.prompt === 'string' && body.prompt.trim()) {
      llmMessages.push({ role: 'user', content: body.prompt.trim().slice(0, 12000) });
    }

    if (!llmMessages.some((m) => m.role === 'user')) {
      return NextResponse.json({ detail: '缺少有效生成内容 prompt' }, { status: 400 });
    }

    const config = getConfig();
    const apiKey = sanitizeApiKey(config.api_key);
    const modelName = (config.model_name || 'agnes-2.5-flash').trim();

    if (!apiKey || isExpiredDemoKey(apiKey)) {
      return NextResponse.json(
        { detail: '平台默认大模型尚未就绪，请联系教师检查后台模型配置。' },
        { status: 503 }
      );
    }

    let baseUrl = config.base_url?.trim() || 'https://apihub.agnes-ai.com/v1/';
    if (!baseUrl.endsWith('/')) {
      baseUrl += '/';
    }

    const safeMaxTokens = resolveSafeMaxTokens(modelName, requestedMaxTokens);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 60000);

    const upstream = await fetch(`${baseUrl}chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelName,
        messages: llmMessages,
        stream: false,
        temperature,
        max_tokens: safeMaxTokens,
      }),
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      return NextResponse.json(
        {
          detail:
            upstream.status === 401
              ? '平台默认大模型鉴权异常，请联系教师核对后台配置。'
              : `模型生成服务返回异常 [${upstream.status}]${errText ? `: ${errText.slice(0, 200)}` : ''}`,
        },
        { status: upstream.status >= 500 ? 502 : upstream.status }
      );
    }

    const data = await upstream.json().catch(() => null);
    const choice = data?.choices?.[0]?.message;
    const text =
      (typeof choice?.content === 'string' && choice.content.trim()) ||
      (typeof choice?.reasoning_content === 'string' && choice.reasoning_content.trim()) ||
      '';

    if (!text) {
      return NextResponse.json({ detail: '大模型未返回有效内容，请稍后重试' }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      text,
      model: modelName,
    });
  } catch (err: any) {
    if (err?.status === 401 || err?.status === 403) return authErrorResponse(err);
    const msg =
      err?.name === 'AbortError'
        ? 'AI 生成请求超时，请精简输入后重试'
        : err?.message || 'AI 生成服务内部错误';
    return NextResponse.json({ detail: msg }, { status: 500 });
  }
}
