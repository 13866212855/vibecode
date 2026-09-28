import { NextRequest, NextResponse } from 'next/server';

export async function GET(req: NextRequest) {
  const auth = req.headers.get('authorization');
  if (auth && auth.includes('vibe_token_')) {
    return NextResponse.json({ valid: true, username: 'admin' });
  }
  return NextResponse.json({ detail: '未授权或登录已过期' }, { status: 401 });
}
