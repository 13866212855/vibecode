import { NextRequest, NextResponse } from 'next/server';
import { getConfig, sanitizeApiKey, isExpiredDemoKey } from '@/lib/config';
import { getSession } from '@/lib/session';

export const dynamic = 'force-dynamic';

async function checkAuth(req: NextRequest): Promise<boolean> {
  const session = await getSession(req);
  return session?.role === 'superadmin' || session?.role === 'teacher';
}

export async function POST(req: NextRequest) {
  if (!(await checkAuth(req))) {
    return NextResponse.json({ detail: '请先登录管理员账号' }, { status: 401 });
  }

  try {
    const current = getConfig();
    const body = await req.json().catch(() => ({}));
    const apiKey = sanitizeApiKey(body.api_key ?? current.api_key);
    let baseUrl = (body.base_url || current.base_url)?.trim() || 'https://apihub.agnes-ai.com/v1/';
    if (!baseUrl.endsWith('/')) baseUrl += '/';
    const modelName = (body.model_name || current.model_name)?.trim() || 'agnes-2.5-flash';
    const imageModelName = (body.image_model_name || current.image_model_name)?.trim() || 'agnes-image-2.1-flash';
    const testImage = Boolean(body.test_image);

    if (!apiKey) {
      return NextResponse.json({
        success: false,
        message: '尚未填写 API Key。即使是免费的 glm-4-flash 模型，也需要在智谱开放平台免费注册并创建一个 API Key 填入下方输入框。',
      });
    }

    if (isExpiredDemoKey(apiKey)) {
      return NextResponse.json({
        success: false,
        message:
          '当前填写的是已失效的内置示例 API Key（触发智谱 401 / Code 1000: 身份验证失败）。\n\n👉 请登录智谱开放平台（https://open.bigmodel.cn/usercenter/apikeys）免费新建并复制您自己的 API Key，粘贴到下方输入框并点击【保存并下发生效】。',
      });
    }

    if (baseUrl.includes('bigmodel.cn') && apiKey.startsWith('sk-')) {
      // Probe common sk- OpenAI-compatible platforms so we can guide or 1-click switch if valid there
      const candidates = [
        {
          name: '硅基流动 SiliconFlow (免费 GLM-4-9B)',
          base_url: 'https://api.siliconflow.cn/v1/',
          model_name: 'THUDM/glm-4-9b-chat',
        },
        {
          name: 'DeepSeek 官方 API',
          base_url: 'https://api.deepseek.com/v1/',
          model_name: 'deepseek-chat',
        },
        {
          name: '阿里云百炼 DashScope',
          base_url: 'https://dashscope.aliyuncs.com/compatible-mode/v1/',
          model_name: 'qwen-turbo',
        },
        {
          name: '魔搭 ModelScope',
          base_url: 'https://api-inference.modelscope.cn/v1/',
          model_name: 'Qwen/Qwen2.5-Coder-7B-Instruct',
        },
      ];

      for (const cand of candidates) {
        try {
          const probeRes = await fetch(`${cand.base_url}chat/completions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
              model: cand.model_name,
              messages: [{ role: 'user', content: 'hi' }],
              max_tokens: 5,
            }),
            signal: AbortSignal.timeout(5000),
          });
          if (probeRes.ok) {
            return NextResponse.json({
              success: false,
              detectedProvider: cand,
              message: `检测到您的 API Key 属于【${cand.name}】，而不是智谱开放平台！\n\n🔍 原因：智谱官方 Key 必须为【ID.Secret】带英文句号(.)格式，不支持 sk- 开头的 Key。\n👉 请点击下方【一键切换为 ${cand.name}】按钮即可立即连通使用！`,
            });
          }
        } catch {
          // continue probing next candidate
        }
      }

      return NextResponse.json({
        success: false,
        needsCustomBaseUrl: true,
        message:
          '格式与通道不匹配，且该 sk- Key 未通过主流官方平台鉴权（HTTP 401）。\n\n🔍 原因诊断：\n1. 智谱官方平台 (open.bigmodel.cn) 的 API Key 格式固定为【32位字符.16位字符】（中间带有一个英文句号 .），绝不以 sk- 开头；传入 sk- Key 会直接报「令牌已过期或验证不正确」。\n2. 我们已自动帮您测试了硅基流动、DeepSeek、阿里云百炼与魔搭平台，均返回 Key 无效/已过期。\n\n👉 解决方案（二选一）：\n• 方案 A（推荐 · 免费 glm-4-flash）：登录智谱开放平台 https://open.bigmodel.cn/usercenter/apikeys 新建并复制带点号(.)的智谱专属 Key 填入。\n• 方案 B（如果您使用的是第三方中转站/OneAPI 免费 Key）：请在下方将 Base URL 修改为该中转站提供给您的专属接口地址（例如 https://中转站域名/v1/），并确认模型名称与中转站一致；若仍报 401，则说明该免费 Key 本身已过期失效，需要更换新 Key。',
      });
    }

    if (testImage) {
      const imgController = new AbortController();
      const imgTimeout = setTimeout(() => imgController.abort(), 45000);
      try {
        const imgResp = await fetch(`${baseUrl}images/generations`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model: imageModelName,
            prompt: 'minimalist glowing blue star icon on dark background',
            n: 1,
            size: '1024x1024',
          }),
          signal: imgController.signal,
        });
        clearTimeout(imgTimeout);

        if (imgResp.ok) {
          const imgData = await imgResp.json();
          const imgUrl = imgData?.data?.[0]?.url || '';
          return NextResponse.json({
            success: true,
            imageUrl: imgUrl,
            message: `图片模型【${imageModelName}】连通测试成功！已真实生成测试图像。`,
          });
        }
        const imgErr = await imgResp.text();
        return NextResponse.json({
          success: false,
          message: `图片模型返回错误 (HTTP ${imgResp.status}): ${imgErr}`,
        });
      } catch (err: any) {
        clearTimeout(imgTimeout);
        return NextResponse.json({
          success: false,
          message: `图片模型连接或超时错误: ${err?.message || '无法连接'}`,
        });
      }
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    const targetUrl = `${baseUrl}chat/completions`;
    const resp = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: modelName,
        messages: [{ role: 'user', content: '连接连通性测试。请仅回复两个字：收到' }],
        max_tokens: 256,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (resp.ok) {
      const data = await resp.json();
      const rawContent = data.choices?.[0]?.message?.content?.trim();
      const rawReasoning = data.choices?.[0]?.message?.reasoning_content?.trim();
      const reply = rawContent || (rawReasoning ? `${rawReasoning.slice(0, 40)}...` : '收到');
      return NextResponse.json({
        success: true,
        message: `文本模型【${modelName}】接口测试成功！连接正常，模型响应：“${reply}”`,
      });
    } else {
      const errText = await resp.text();
      let hint = '';
      if (resp.status === 401) {
        if (errText.includes('1000') || errText.includes('身份验证失败') || errText.includes('令牌已过期')) {
          hint =
            '\n\n🔍 原因诊断：服务商返回 HTTP 401 鉴权失败（Key 已过期、被删除、或与当前 Base URL 所属平台不匹配）。\n👉 请确认：\n1. 若使用智谱开放平台（glm-4-flash），Key 格式必须包含英文句号(.)，请前往 https://open.bigmodel.cn/usercenter/apikeys 获取最新有效 Key；\n2. 若使用第三方中转站或其它平台（sk- 开头），请核对 Base URL 是否也已改为对应平台地址，或检查该免费 Key 是否已失效。';
        } else {
          hint = '\n\n🔍 原因诊断：API Key 鉴权失败（HTTP 401 Unauthorized）。请检查填写的 API Key 是否完整有效，前后是否有误包含多余空格或换行。';
        }
      } else if (resp.status === 404) {
        hint = '\n\n🔍 原因诊断：接口地址不存在（HTTP 404 Not Found）。请检查 Base URL 是否正确（例如智谱标准地址为 https://open.bigmodel.cn/api/paas/v4/）。';
      } else if (resp.status === 429) {
        if (errText.includes('1113') || errText.includes('余额不足或无可用资源包')) {
          hint = '\n\n🔍 原因诊断：智谱开放平台返回「余额不足或无可用资源包 (1113)」。\n💡 您购买的【GLM Coding Plan 编程套餐（包季度/包月会员）】与普通 Token 计费账户是完全独立的！\n- 普通端点 (https://open.bigmodel.cn/api/paas/v4/) 仅扣除普通按量计费余额；\n- 您的包季度额度必须使用【Coding Plan 专属端点】：\n  👉 请将 Base URL 修改为：https://open.bigmodel.cn/api/coding/paas/v4/ （注意中间包含 /coding/）\n  👉 点击上方预设【智谱 GLM Coding Plan】可一键填入，保存后即可直接消耗您的季度额度！';
        } else {
          hint = '\n\n🔍 原因诊断：请求频率超限或并发过高（HTTP 429 Too Many Requests）。请稍候重试或检查账户并发配额。';
        }
      }

      return NextResponse.json({
        success: false,
        message: `大模型返回错误 (HTTP ${resp.status}): ${errText}${hint}`,
      });
    }
  } catch (err: any) {
    return NextResponse.json({
      success: false,
      message: `网络或连接超时错误: ${err.message || '无法连接到大模型服务器'}`,
    });
  }
}
