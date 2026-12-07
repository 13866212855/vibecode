import { NextRequest, NextResponse } from 'next/server';
import { audit } from '@/lib/db';
import { verifySameOriginRequest } from '@/lib/request';
import { authErrorResponse, requireSession } from '@/lib/session';
import {
  MAX_SKILL_ZIP_BYTES,
  createSkillFromDraft,
  listSkills,
  parseSkillZipBuffer,
  toSkillSummary,
} from '@/lib/skills';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isTeacherOrAdmin(role: string): boolean {
  return role === 'teacher' || role === 'superadmin';
}

export async function GET(req: NextRequest) {
  try {
    const session = await requireSession(req);
    if (!isTeacherOrAdmin(session.role)) {
      return NextResponse.json({ detail: '仅教师或超级管理员可管理技能包' }, { status: 403 });
    }
    const skills = listSkills({ includeDisabled: true });
    return NextResponse.json({ success: true, skills }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return authErrorResponse(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await requireSession(req);
    if (!isTeacherOrAdmin(session.role)) {
      return NextResponse.json({ detail: '仅教师或超级管理员可上传技能压缩包' }, { status: 403 });
    }
    if (!verifySameOriginRequest(req)) {
      return NextResponse.json({ detail: '非法跨站请求' }, { status: 403 });
    }

    const formData = await req.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json({ detail: '请使用表单上传 .zip 技能压缩包' }, { status: 400 });
    }

    const fileEntry = formData.get('file');
    if (!(fileEntry instanceof File)) {
      return NextResponse.json({ detail: '请选择要上传的 .zip 技能压缩包文件' }, { status: 400 });
    }

    const filename = fileEntry.name || 'skill.zip';
    if (!filename.toLowerCase().endsWith('.zip')) {
      return NextResponse.json({ detail: '仅支持上传 .zip 格式的技能压缩包' }, { status: 400 });
    }
    if (fileEntry.size > MAX_SKILL_ZIP_BYTES) {
      return NextResponse.json(
        { detail: `技能压缩包体积不能超过 ${Math.round(MAX_SKILL_ZIP_BYTES / 1024 / 1024)}MB` },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    let draft;
    try {
      draft = await parseSkillZipBuffer(buffer, filename);
    } catch (parseErr: any) {
      return NextResponse.json(
        { detail: parseErr?.message || '技能压缩包解析失败' },
        { status: 400 }
      );
    }

    const mode = typeof formData.get('mode') === 'string' ? String(formData.get('mode')).trim() : 'publish';
    if (mode === 'preview') {
      return NextResponse.json({ success: true, preview: draft });
    }

    const nameOverride = typeof formData.get('name') === 'string' ? String(formData.get('name')) : undefined;
    const descOverride =
      typeof formData.get('description') === 'string' ? String(formData.get('description')) : undefined;
    const catOverride = typeof formData.get('category') === 'string' ? String(formData.get('category')) : undefined;
    const enabledRaw = formData.get('enabled');
    const enabled = enabledRaw === 'false' || enabledRaw === '0' ? false : true;
    const overwriteId =
      typeof formData.get('overwriteId') === 'string' ? String(formData.get('overwriteId')).trim() : undefined;

    const created = createSkillFromDraft(draft, {
      name: nameOverride,
      description: descOverride,
      category: catOverride,
      enabled,
      createdBy: session.username,
      overwriteId,
    });

    audit(session.sub, overwriteId ? 'skill_update_zip' : 'skill_upload', {
      skillId: created.id,
      name: created.name,
      fileCount: created.fileCount,
    });

    return NextResponse.json({
      success: true,
      skill: toSkillSummary(created),
      warnings: draft.warnings,
      skippedFiles: draft.skippedFiles,
    });
  } catch (error) {
    return authErrorResponse(error);
  }
}
