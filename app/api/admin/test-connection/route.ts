import { NextRequest, NextResponse } from 'next/server';
import { getConfig, sanitizeApiKey, isExpiredDemoKey } from '@/lib/config';

export const dynamic = 'force-dynamic';

function checkAuth(req: NextRequest): boolean {
  const auth = req.headers.get('authorization');
  return Boolean(auth && auth.includes('vibe_token_'));
}

export async function POST(req: NextRequest) {
  if (!checkAuth(req)) {
    return NextResponse.json({ detail: '请先登录管理员账号' }, { status: 401 });
  }

  try {
    const current = getConfig();
    const body = await req.json().catch(() => ({}));
    const apiKey = sanitizeApiKey(body.api_key ?? current.api_key);
    let baseUrl = (body.base_url || current.base_url)?.trim() || 'https://open.bigmodel.cn/api/paas/v4/';
    if (!baseUrl.endsWith('/')) baseUrl += '/';
    const modelName = (body.model_name || current.model_name)?.trim() || 'glm-4-flash';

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

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 12000);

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
        max_tokens: 15,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (resp.ok) {
      const data = await resp.json();
      const reply = data.choices?.[0]?.message?.content || '收到';
      return NextResponse.json({
        success: true,
        message: `大模型接口测试成功！连接正常，模型响应：“${reply.trim()}”`,
      });
    } else {
      const errText = await resp.text();
      let hint = '';
      if (resp.status === 401) {
        if (errText.includes('1000') || errText.includes('身份验证失败')) {
          hint = '\n\n🔍 原因诊断：智谱开放平台返回 HTTP 401 (Code 1000: 身份验证失败)。这说明当前填写的 API Key 已失效、已过期、在开放平台被删除/重置，或者账号未激活。\n👉 解决方案：\n1. 请使用浏览器登录智谱大模型开放平台：https://open.bigmodel.cn/ \n2. 进入「个人中心 / 控制台」-> 点击「API Keys」\n3. 点击「添加新的 API Key」或复制最新有效的 Key\n4. 粘贴到下方 API Key 输入框，点击【保存并下发生效】后再次点击【测试大模型连通性】。';
        } else {
          hint = '\n\n🔍 原因诊断：API Key 鉴权失败（HTTP 401 Unauthorized）。请检查填写的 API Key 是否完整，前后是否有误包含多余空格或换行。';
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
