import { NextRequest, NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';
import { enhanceStudentPrompt } from '@/lib/prompt-enhancer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const { messages, temperature = 0.7, max_tokens = 16384 } = await req.json();

    const config = getConfig();
    const apiKey = config.api_key?.trim();
    if (!apiKey) {
      return NextResponse.json(
        { detail: '未配置大模型 API Key，请在教师管理后台(/admin)中设置' },
        { status: 500 }
      );
    }

    let baseUrl = config.base_url?.trim() || 'https://open.bigmodel.cn/api/paas/v4/';
    if (!baseUrl.endsWith('/')) {
      baseUrl += '/';
    }
    const targetUrl = `${baseUrl}chat/completions`;

    // Inject strict system prompt
    const systemPrompt = config.system_prompt;
    const llmMessages = [{ role: 'system', content: systemPrompt }];

    if (Array.isArray(messages)) {
      const validMessages = messages.filter(
        (msg) => msg && (msg.role === 'user' || msg.role === 'assistant') && msg.content
      );

      validMessages.forEach((msg, index) => {
        let content = String(msg.content);
        // 如果是最后一条用户需求，自动进行任务分解与防错优化，帮助 GLM-4 避开语法截断与未定义错误
        if (msg.role === 'user' && index === validMessages.length - 1) {
          const isMultiTurn = validMessages.some((m, idx) => idx < index && m.role === 'assistant');
          const lastAssistant = validMessages
            .slice(0, index)
            .reverse()
            .find((m) => m.role === 'assistant');
          content = enhanceStudentPrompt(content, {
            modelName: config.model_name,
            isMultiTurn,
            previousAssistantMsg: lastAssistant ? String(lastAssistant.content) : undefined,
          });
        }
        llmMessages.push({ role: msg.role, content });
      });
    }

    const payload = {
      model: config.model_name || 'glm-4-flash',
      messages: llmMessages,
      stream: true,
      temperature,
      max_tokens,
    };

    const upstreamResponse = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });

    if (!upstreamResponse.ok) {
      const errText = await upstreamResponse.text();
      return NextResponse.json(
        { detail: `大模型接口返回异常 [${upstreamResponse.status}]: ${errText}` },
        { status: upstreamResponse.status }
      );
    }

    if (!upstreamResponse.body) {
      return NextResponse.json({ detail: '大模型返回流为空' }, { status: 500 });
    }

    // Stream through SSE
    const reader = upstreamResponse.body.getReader();
    const stream = new ReadableStream({
      async start(controller) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            controller.enqueue(value);
          }
          controller.close();
        } catch (err: any) {
          console.error('Stream piping error:', err);
          controller.error(err);
        }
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
    console.error('Chat stream error:', error);
    return NextResponse.json(
      { detail: error.message || '内部服务错误' },
      { status: 500 }
    );
  }
}
