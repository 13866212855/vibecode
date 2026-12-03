import { NextRequest, NextResponse } from 'next/server';
import { getConfig, saveConfig, isExpiredDemoKey } from '@/lib/config';

export const dynamic = 'force-dynamic';

function checkAuth(req: NextRequest): boolean {
  const auth = req.headers.get('authorization');
  return Boolean(auth && auth.includes('vibe_token_'));
}

export async function GET(req: NextRequest) {
  if (!checkAuth(req)) {
    return NextResponse.json({ detail: '请先登录管理员账号' }, { status: 401 });
  }
  const cfg = getConfig();
  return NextResponse.json({
    ...cfg,
    is_expired_demo_key: isExpiredDemoKey(cfg.api_key),
  });
}

export async function POST(req: NextRequest) {
  if (!checkAuth(req)) {
    return NextResponse.json({ detail: '请先登录管理员账号' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const updated = saveConfig(body);
    return NextResponse.json({
      success: true,
      message: '配置已即时更新生效（热更新无需重启）',
      config: {
        ...updated,
        is_expired_demo_key: isExpiredDemoKey(updated.api_key),
      },
    });
  } catch (err: any) {
    return NextResponse.json({ detail: err.message || '保存配置失败' }, { status: 500 });
  }
}
