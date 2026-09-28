import { NextRequest, NextResponse } from 'next/server';

const ADMIN_USER = 'admin';
const ADMIN_PASS = 'admin123';
const DUMMY_TOKEN = 'vibe_token_' + Buffer.from('admin_session_valid').toString('base64');

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const username = (body.username ?? '').toString().trim();
    const password = (body.password ?? '').toString().trim();

    if (!username || !password) {
      return NextResponse.json({ detail: '请输入管理员账号与密码' }, { status: 400 });
    }

    if (username === ADMIN_USER && password === ADMIN_PASS) {
      return NextResponse.json({
        success: true,
        token: DUMMY_TOKEN,
        username: ADMIN_USER,
        message: '管理员身份验证成功',
      });
    }

    return NextResponse.json({ detail: '账号或密码不正确，请重新输入' }, { status: 401 });
  } catch (err: any) {
    return NextResponse.json({ detail: '服务器处理请求异常: ' + (err?.message || '未知错误') }, { status: 500 });
  }
}

