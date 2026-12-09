import { NextRequest, NextResponse } from 'next/server';
import { getConfig, sanitizeApiKey, isExpiredDemoKey } from '@/lib/config';
import { getMemberPreferencesRow } from '@/lib/db';
import { enhanceStudentPrompt } from '@/lib/prompt-enhancer';
import { getEnabledSkillDetailsByIds } from '@/lib/skills';
import { requireSession, authErrorResponse } from '@/lib/session';
import { aiRateLimitKey, checkRateLimit } from '@/lib/rate-limit';
import { DEFAULT_USER_AGENT_SETTINGS, sanitizeUserAgentSettings } from '@/lib/user-settings';
import { MAX_CHAT_IMAGES, sanitizeIncomingChatImages } from '@/lib/chat-images';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function resolveSafeMaxTokens(modelName: string, requestedMaxTokens: number): number {
  const lower = (modelName || '').toLowerCase();
  // 智谱早期 glm-4-flash / glm-4-plus / glm-4 默认最大输出为 4095 tokens，传 16384 可能触发 400 参数超限
  if (
    (lower === 'glm-4-flash' || lower === 'glm-4-plus' || lower === 'glm-4-air' || lower === 'glm-4') &&
    requestedMaxTokens > 4095
  ) {
    return 4095;
  }
  return requestedMaxTokens;
}

function formatUpstreamError(status: number, errText: string, modelName: string, baseUrl: string, apiKey: string): string {
  if (status === 401) {
    if (baseUrl.includes('bigmodel.cn') && apiKey.startsWith('sk-')) {
      return `API Key 格式与智谱通道不匹配 [401]：智谱官方接口必须使用包含英文句号(.)的【ID.Secret】格式 Key，不支持 sk- 开头的 Key。请教师前往后台 (/admin) 更换为智谱 Key，或将 Base URL 修改为该 sk- Key 所属的服务商/中转站地址。\n原始返回：${errText}`;
    }
    if (errText.includes('1000') || errText.includes('身份验证失败') || errText.includes('令牌已过期')) {
      return `大模型身份验证失败 [401]：当前后台配置的 API Key 无效、已过期或与所选平台不匹配。\n说明：即使是免费模型（如 ${modelName}），也必须在教师后台 (/admin) 填入对应平台有效的个人 API Key。\n原始返回：${errText}`;
    }
    return `大模型接口鉴权失败 [401]：请检查教师后台 (/admin) 中的 API Key 是否填写正确、是否与当前 Base URL 匹配。\n原始返回：${errText}`;
  }
  if (status === 429 && (errText.includes('1113') || errText.includes('余额不足'))) {
    return `大模型通道或额度受限 [429 / Code 1113]：如果您使用的是智谱 Coding Plan 包季/包月套餐，请在教师后台 (/admin) 将 Base URL 切换为 https://open.bigmodel.cn/api/coding/paas/v4/。\n原始返回：${errText}`;
  }
  if (status === 404) {
    return `大模型接口地址或模型名称不存在 [404]：请检查教师后台 (/admin) 中的 Base URL 与模型名称 (${modelName})。\n原始返回：${errText}`;
  }
  if (
    (status === 400 || status === 422) &&
    /image_url|multimodal|vision|does not support image|content.*string|unknown variant/i.test(errText)
  ) {
    return `当前默认模型（${modelName}）暂不支持图片/视觉识别输入 [${status}]。请教师前往管理后台 (/admin) 切换支持多模态视觉的模型（例如 agnes-2.5-flash、glm-4v-plus 等）后再发送图片。\n原始返回：${errText}`;
  }
  return `大模型接口返回异常 [${status}]: ${errText}`;
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req);
    const limit = checkRateLimit(aiRateLimitKey(session.sub), 30, 60 * 1000);
    if (!limit.ok) {
      return NextResponse.json(
        { detail: '请求过于频繁，请稍后再试' },
        { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } }
      );
    }
    const { messages, temperature = 0.7, max_tokens = 16384, skillIds, agentPreferences } = await req.json();

    let savedPrefs = DEFAULT_USER_AGENT_SETTINGS;
    const prefRow = getMemberPreferencesRow(session.sub);
    if (prefRow) {
      try {
        savedPrefs = sanitizeUserAgentSettings(JSON.parse(prefRow.settings_json), DEFAULT_USER_AGENT_SETTINGS);
      } catch {
        savedPrefs = DEFAULT_USER_AGENT_SETTINGS;
      }
    }
    const effectivePrefs = agentPreferences
      ? sanitizeUserAgentSettings(agentPreferences, savedPrefs)
      : savedPrefs;
    const activeSkills = getEnabledSkillDetailsByIds(Array.isArray(skillIds) ? skillIds : []);

    const config = getConfig();
    const apiKey = sanitizeApiKey(config.api_key);
    const configuredTextModel = (config.model_name || 'agnes-2.5-flash').trim();
    const configuredVisionModel = (config.vision_model_name || '').trim();
    const isImageGenOnly = (name: string) =>
      /^(agnes-image-|cogview|dall-e|flux|sdxl|stable-diffusion|midjourney)/i.test(name);

    if (!apiKey) {
      return NextResponse.json(
        {
          detail:
            '尚未配置大模型 API Key。请教师前往管理后台 (/admin) 填入有效的 API Key 并测试连通性。',
        },
        { status: 401 }
      );
    }

    if (isExpiredDemoKey(apiKey)) {
      return NextResponse.json(
        {
          detail:
            '当前使用的是已失效的内置示例 API Key [401 / Code 1000: 身份验证失败]。请教师前往管理后台 (/admin) 替换为有效的 API Key。',
        },
        { status: 401 }
      );
    }

    let baseUrl = config.base_url?.trim() || 'https://apihub.agnes-ai.com/v1/';
    if (!baseUrl.endsWith('/')) {
      baseUrl += '/';
    }
    const targetUrl = `${baseUrl}chat/completions`;

    // Inject strict system prompt
    const systemPrompt = config.system_prompt;
    type LlmContentPart =
      | { type: 'text'; text: string }
      | { type: 'image_url'; image_url: { url: string } };
    const llmMessages: Array<{ role: string; content: string | LlmContentPart[] }> = [
      { role: 'system', content: systemPrompt },
    ];

    let hasConversationImages = false;

    if (Array.isArray(messages)) {
      const validMessages = messages
        .map((msg) => {
          if (!msg || (msg.role !== 'user' && msg.role !== 'assistant')) return null;
          const rawText = typeof msg.content === 'string' ? msg.content : '';
          const validImages = msg.role === 'user' ? sanitizeIncomingChatImages(msg.images, MAX_CHAT_IMAGES) : [];
          if (!rawText.trim() && validImages.length === 0) return null;
          return {
            role: msg.role as 'user' | 'assistant',
            content: rawText,
            images: validImages,
          };
        })
        .filter((m): m is { role: 'user' | 'assistant'; content: string; images: ReturnType<typeof sanitizeIncomingChatImages> } => Boolean(m));

      let totalImagesBudget = 6;
      const preparedImagesPerIndex = new Map<number, ReturnType<typeof sanitizeIncomingChatImages>>();
      for (let i = validMessages.length - 1; i >= 0; i--) {
        const imgs = validMessages[i].images;
        if (imgs.length > 0 && totalImagesBudget > 0) {
          const slice = imgs.slice(0, totalImagesBudget);
          preparedImagesPerIndex.set(i, slice);
          totalImagesBudget -= slice.length;
        }
      }

      hasConversationImages = preparedImagesPerIndex.size > 0;
      const provisionalModel =
        hasConversationImages && configuredVisionModel && !isImageGenOnly(configuredVisionModel)
          ? configuredVisionModel
          : configuredTextModel;

      validMessages.forEach((msg, index) => {
        const attachedImages = preparedImagesPerIndex.get(index) || [];
        const hasImages = attachedImages.length > 0;
        let textContent = msg.content.trim();
        if (!textContent && hasImages) {
          textContent = '请分析我发送的图片/截图。';
        }
        if (msg.role === 'user' && index === validMessages.length - 1) {
          const isMultiTurn = validMessages.some((m, idx) => idx < index && m.role === 'assistant');
          const lastAssistant = validMessages
            .slice(0, index)
            .reverse()
            .find((m) => m.role === 'assistant');
          textContent = enhanceStudentPrompt(textContent, {
            modelName: provisionalModel,
            isMultiTurn,
            previousAssistantMsg: lastAssistant ? String(lastAssistant.content) : undefined,
            agentPreferences: effectivePrefs,
            activeSkills,
            userRole: session.role,
            hasImages,
          });
        }
        if (hasImages) {
          const parts: LlmContentPart[] = [
            { type: 'text', text: textContent },
            ...attachedImages.map((img) => ({
              type: 'image_url' as const,
              image_url: { url: img.dataUrl },
            })),
          ];
          llmMessages.push({ role: msg.role, content: parts });
        } else {
          llmMessages.push({ role: msg.role, content: textContent });
        }
      });
    }

    const modelName =
      hasConversationImages && configuredVisionModel && !isImageGenOnly(configuredVisionModel)
        ? configuredVisionModel
        : hasConversationImages && isImageGenOnly(configuredTextModel) && baseUrl.includes('apihub.agnes-ai.com')
        ? 'agnes-2.5-flash'
        : configuredTextModel;

    const safeMaxTokens = resolveSafeMaxTokens(modelName, max_tokens);
    const makePayload = (tokensLimit: number) => ({
      model: modelName,
      messages: llmMessages,
      stream: true,
      temperature,
      max_tokens: tokensLimit,
    });

    const controller = new AbortController();
    const connectTimeout = setTimeout(() => controller.abort(), 90000);

    let upstreamResponse = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(makePayload(safeMaxTokens)),
      signal: controller.signal,
    }).finally(() => clearTimeout(connectTimeout));

    // Retry automatically with conservative max_tokens if provider rejects token limit with 400
    if (upstreamResponse.status === 400 && safeMaxTokens > 4095) {
      const errPreview = await upstreamResponse.text();
      if (errPreview.toLowerCase().includes('max_tokens')) {
        const retryController = new AbortController();
        const retryTimeout = setTimeout(() => retryController.abort(), 90000);
        upstreamResponse = await fetch(targetUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify(makePayload(4095)),
          signal: retryController.signal,
        }).finally(() => clearTimeout(retryTimeout));
      } else {
        return NextResponse.json(
          { detail: formatUpstreamError(400, errPreview, modelName, baseUrl, apiKey) },
          { status: 400 }
        );
      }
    }

    if (!upstreamResponse.ok) {
      const errText = await upstreamResponse.text();
      return NextResponse.json(
        { detail: formatUpstreamError(upstreamResponse.status, errText, modelName, baseUrl, apiKey) },
        { status: upstreamResponse.status }
      );
    }

    if (!upstreamResponse.body) {
      return NextResponse.json({ detail: '大模型返回流为空' }, { status: 500 });
    }

    // Stream through SSE with per-chunk inactivity timeout & graceful error emission
    const reader = upstreamResponse.body.getReader();
    const encoder = new TextEncoder();
    const stream = new ReadableStream({
      async start(streamController) {
        const CHUNK_IDLE_MS = 45000;
        let idleTimer: ReturnType<typeof setTimeout> | null = null;
        try {
          while (true) {
            const readPromise = reader.read();
            const timeoutPromise = new Promise<never>((_, reject) => {
              idleTimer = setTimeout(() => {
                reject(new Error('大模型流式输出等待超时，请重试或精简需求'));
              }, CHUNK_IDLE_MS);
            });
            const { done, value } = await Promise.race([readPromise, timeoutPromise]);
            if (idleTimer) {
              clearTimeout(idleTimer);
              idleTimer = null;
            }
            if (done) break;
            streamController.enqueue(value);
          }
          streamController.close();
        } catch (err: any) {
          if (idleTimer) clearTimeout(idleTimer);
          console.error('Stream piping error:', err);
          try {
            await reader.cancel().catch(() => undefined);
            const errPayload = JSON.stringify({
              error: { message: err?.message || '流式传输中断，请重试' },
            });
            streamController.enqueue(encoder.encode(`\ndata: ${errPayload}\n\n`));
          } catch {
            // ignore enqueue after cancel
          }
          streamController.close();
        }
      },
      async cancel() {
        await reader.cancel().catch(() => undefined);
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (error: any) {
    if (error?.status === 401 || error?.status === 403) return authErrorResponse(error);
    console.error('Chat stream error:', error);
    const msg =
      error?.name === 'AbortError'
        ? '连接大模型服务超时，请检查教师机网络或 Base URL 配置'
        : error?.message || '内部服务错误';
    return NextResponse.json({ detail: msg }, { status: 500 });
  }
}
