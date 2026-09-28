import { NextRequest, NextResponse } from 'next/server';
import { likeProject } from '@/lib/projects';

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const likes = likeProject(id);
    return NextResponse.json({ success: true, likes });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Like failed' }, { status: 500 });
  }
}
