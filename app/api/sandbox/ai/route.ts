import { NextRequest, NextResponse } from 'next/server';
import { getConfig, sanitizeApiKey, isExpiredDemoKey } from '@/lib/config';
import { checkRateLimit } from '@/lib/rate-limit';
import { verifySameOriginRequest } from '@/lib/request';
import { requireSession, authErrorResponse } from '@/lib/session';
import { MAX_CHAT_IMAGES, isValidChatImageDataUrl } from '@/lib/chat-images';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type LlmContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

interface NormalizedMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | LlmContentPart[];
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

function extractValidImageUrls(rawList: unknown, singleRaw?: unknown): string[] {
  const candidates: unknown[] = [];
  if (Array.isArray(rawList)) {
    candidates.push(...rawList);
  }
  if (singleRaw !== undefined && singleRaw !== null) {
    candidates.push(singleRaw);
  }
  const urls: string[] = [];
  for (const item of candidates) {
    if (urls.length >= MAX_CHAT_IMAGES) break;
    let candidateUrl: unknown;
    if (typeof item === 'string') {
      candidateUrl = item;
    } else if (item && typeof item === 'object') {
      const rec = item as Record<string, unknown>;
      candidateUrl =
        rec.dataUrl ??
        rec.url ??
        (rec.image_url && typeof rec.image_url === 'object'
          ? (rec.image_url as Record<string, unknown>).url
          : rec.image_url);
    }
    if (isValidChatImageDataUrl(candidateUrl) && !urls.includes(candidateUrl)) {
      urls.push(candidateUrl);
    }
  }
  return urls;
}

function resolveSandboxModel(
  config: ReturnType<typeof getConfig>,
  baseUrl: string,
  hasImages: boolean
): string {
  const textModel = (config.model_name || 'agnes-2.5-flash').trim();
  if (!hasImages) return textModel;

  const isAgnesHub = baseUrl.includes('apihub.agnes-ai.com');
  const configuredVision = (config.vision_model_name || '').trim();
  const isImageGenOnlyModel = (name: string) =>
    /^(agnes-image-|cogview|dall-e|flux|sdxl|stable-diffusion|midjourney)/i.test(name);

  if (configuredVision && !isImageGenOnlyModel(configuredVision)) {
    return configuredVision;
  }
  if (!isImageGenOnlyModel(textModel)) {
    return textModel;
  }
  return isAgnesHub ? 'agnes-2.5-flash' : textModel;
}

function extractAssistantText(choiceMessage: any): string {
  if (!choiceMessage) return '';
  if (typeof choiceMessage.content === 'string' && choiceMessage.content.trim()) {
    return choiceMessage.content.trim();
  }
  if (Array.isArray(choiceMessage.content)) {
    const joined = choiceMessage.content
      .map((part: any) => (part && typeof part.text === 'string' ? part.text : ''))
      .join('')
      .trim();
    if (joined) return joined;
  }
  if (typeof choiceMessage.reasoning_content === 'string' && choiceMessage.reasoning_content.trim()) {
    return choiceMessage.reasoning_content.trim();
  }
  return '';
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

    const topLevelImages = extractValidImageUrls(body.images, body.image);
    let hasImages = false;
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
        if (role === 'system' && llmMessages.some((m) => m.role === 'system')) continue;

        let textPart = '';
        const itemImageUrls: string[] = [];

        if (typeof item.content === 'string') {
          textPart = item.content.trim().slice(0, 12000);
        } else if (Array.isArray(item.content)) {
          const texts: string[] = [];
          for (const part of item.content) {
            if (!part || typeof part !== 'object') continue;
            if (part.type === 'text' && typeof part.text === 'string') {
              texts.push(part.text);
            } else if (
              (part.type === 'image_url' || part.type === 'input_image' || part.type === 'image') &&
              itemImageUrls.length < MAX_CHAT_IMAGES
            ) {
              const rawUrl =
                typeof part.image_url === 'string'
                  ? part.image_url
                  : part.image_url?.url ?? part.dataUrl ?? part.url;
              if (isValidChatImageDataUrl(rawUrl) && !itemImageUrls.includes(rawUrl)) {
                itemImageUrls.push(rawUrl);
              }
            }
          }
          textPart = texts.join('\n').trim().slice(0, 12000);
        }

        if (role === 'user') {
          const extraImages = extractValidImageUrls(item.images, item.image);
          for (const url of extraImages) {
            if (itemImageUrls.length >= MAX_CHAT_IMAGES) break;
            if (!itemImageUrls.includes(url)) itemImageUrls.push(url);
          }
        }

        if (role === 'user' && itemImageUrls.length > 0) {
          hasImages = true;
          const parts: LlmContentPart[] = [
            { type: 'text', text: textPart || '请识别并分析这张图片的内容。' },
            ...itemImageUrls.map((url) => ({
              type: 'image_url' as const,
              image_url: { url },
            })),
          ];
          llmMessages.push({ role, content: parts });
        } else if (textPart) {
          llmMessages.push({ role, content: textPart });
        }
      }
      // Attach top-level images to the last user message if present and none were attached directly
      if (topLevelImages.length > 0) {
        const lastUserIdx = [...llmMessages].reverse().findIndex((m) => m.role === 'user');
        if (lastUserIdx !== -1) {
          const realIdx = llmMessages.length - 1 - lastUserIdx;
          const targetMsg = llmMessages[realIdx];
          if (typeof targetMsg.content === 'string') {
            hasImages = true;
            llmMessages[realIdx] = {
              role: 'user',
              content: [
                { type: 'text', text: targetMsg.content },
                ...topLevelImages.map((url) => ({
                  type: 'image_url' as const,
                  image_url: { url },
                })),
              ],
            };
          }
        }
      }
    } else {
      const promptText = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 12000) : '';
      if (topLevelImages.length > 0) {
        hasImages = true;
        llmMessages.push({
          role: 'user',
          content: [
            { type: 'text', text: promptText || '请识别并分析这张图片的内容。' },
            ...topLevelImages.map((url) => ({
              type: 'image_url' as const,
              image_url: { url },
            })),
          ],
        });
      } else if (promptText) {
        llmMessages.push({ role: 'user', content: promptText });
      }
    }

    if (!llmMessages.some((m) => m.role === 'user')) {
      return NextResponse.json({ detail: '缺少有效生成内容 prompt 或图片数据' }, { status: 400 });
    }

    const config = getConfig();
    const apiKey = sanitizeApiKey(config.api_key);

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

    const modelName = resolveSandboxModel(config, baseUrl, hasImages);
    const safeMaxTokens = resolveSafeMaxTokens(modelName, requestedMaxTokens);

    const callUpstream = async (targetModel: string) => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 60000);
      return fetch(`${baseUrl}chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: targetModel,
          messages: llmMessages,
          stream: false,
          temperature,
          max_tokens: resolveSafeMaxTokens(targetModel, safeMaxTokens),
        }),
        signal: controller.signal,
      }).finally(() => clearTimeout(timeoutId));
    };

    let activeModel = modelName;
    let upstream = await callUpstream(activeModel);

    // If on Agnes Hub and a custom text model rejected vision, fallback automatically to agnes-2.5-flash
    if (
      !upstream.ok &&
      hasImages &&
      baseUrl.includes('apihub.agnes-ai.com') &&
      activeModel !== 'agnes-2.5-flash' &&
      (upstream.status === 400 || upstream.status === 404 || upstream.status === 422)
    ) {
      activeModel = 'agnes-2.5-flash';
      upstream = await callUpstream(activeModel);
    }

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      const isVisionUnsupported =
        hasImages &&
        (upstream.status === 400 || upstream.status === 422) &&
        /image_url|multimodal|vision|does not support image|content.*string|unknown variant/i.test(errText);
      return NextResponse.json(
        {
          detail:
            upstream.status === 401
              ? '平台默认大模型鉴权异常，请联系教师核对后台配置。'
              : isVisionUnsupported
              ? `当前视觉模型（${activeModel}）暂不支持图片识别输入，请教师在后台 (/admin) 设置支持视觉的模型（如 agnes-2.5-flash、glm-4v-plus）。`
              : `模型生成服务返回异常 [${upstream.status}]${errText ? `: ${errText.slice(0, 200)}` : ''}`,
        },
        { status: upstream.status >= 500 ? 502 : upstream.status }
      );
    }

    const data = await upstream.json().catch(() => null);
    const choice = data?.choices?.[0]?.message;
    const text = extractAssistantText(choice);

    if (!text) {
      return NextResponse.json({ detail: '大模型未返回有效内容，请稍后重试' }, { status: 502 });
    }

    return NextResponse.json({
      success: true,
      text,
      model: activeModel,
      vision: hasImages,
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
