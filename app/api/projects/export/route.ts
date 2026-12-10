import { NextRequest, NextResponse } from 'next/server';
import JSZip from 'jszip';
import { getAllProjects, readProjectScreenshotFile, canViewProject } from '@/lib/projects';
import { getProjectContext, teacherCanViewProject } from '@/lib/project-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const ctx = await getProjectContext(req);
    // 后台「一键打包下载全班作品」按钮带的参数：教师取本班全部（含私有），超管取全部
    const classScope = req.nextUrl.searchParams.get('includePrivate') === 'true';
    if (classScope && ctx.isAdmin && !ctx.isSuperadmin && ctx.classIds.length === 0) {
      return NextResponse.json(
        { success: false, error: '当前账号没有带班，没有可打包的班级作品' },
        { status: 400 }
      );
    }

    // 与作品广场同一套可见规则，避免学生绕过广场批量拿走他人作品
    const projects = getAllProjects().filter((p) => {
      if (!canViewProject(p, ctx)) return false;
      if (classScope && ctx.isAdmin && !ctx.isSuperadmin) return teacherCanViewProject(ctx, p);
      return true;
    });

    const zip = new JSZip();

    let readme = '# 社团学生氛围编程（Vibe Coding）作品集\n\n';
    readme += `导出时间: ${new Date().toLocaleString('zh-CN')}\n`;
    readme += `作品总计: ${projects.length} 个\n\n`;
    readme += '| 序号 | 作品名称 | 作者 | 类别 | 共享状态 | 提示词步数 | 上传时间 | 点赞 |\n';
    readme += '| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |\n';

    projects.forEach((proj, idx) => {
      const safeAuthor = (proj.author || '匿名').replace(/[\\/:*?"<>|]/g, '_');
      const safeTitle = (proj.title || '未命名作品').replace(/[\\/:*?"<>|]/g, '_');
      const prefix = `${String(idx + 1).padStart(2, '0')}_${safeAuthor}_${safeTitle}`;
      const filename = `${prefix}.html`;
      const visLabel = proj.isPublic === false ? '仅自己可见(私有)' : '公开共享';
      const stepsCount = Array.isArray(proj.promptHistory) ? proj.promptHistory.length : 0;

      zip.file(`作品集/${filename}`, proj.code);

      if (stepsCount > 0 && proj.promptHistory) {
        let promptMd = `# 《${proj.title}》AI 创作提示词复盘记录\n\n`;
        promptMd += `- 作者：${proj.author}\n`;
        promptMd += `- 迭代轮次：${stepsCount} 步\n\n`;
        proj.promptHistory.forEach((s) => {
          promptMd += `## 第 ${s.step} 步提示词\n\n`;
          promptMd += `> ${s.prompt}\n\n`;
          if (s.assistantNote) {
            promptMd += `**AI 响应摘要：** ${s.assistantNote}\n\n`;
          }
          if (s.screenshotFile) {
            const shot = readProjectScreenshotFile(proj.id, s.screenshotFile);
            if (shot) {
              const shotPath = `提示词过程/${prefix}/${s.screenshotFile}`;
              zip.file(`作品集/${shotPath}`, shot.buffer);
              promptMd += `![第 ${s.step} 步界面截图](./${prefix}/${s.screenshotFile})\n\n`;
            }
          }
        });
        zip.file(`作品集/提示词过程/${prefix}_提示词记录.md`, promptMd);
      }

      readme += `| ${idx + 1} | ${proj.title} | ${proj.author} | ${proj.category} | ${visLabel} | ${stepsCount} 步 | ${new Date(proj.createdAt).toLocaleDateString()} | ${proj.likes} |\n`;
    });

    zip.file('作品集清单说明.md', readme);

    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    const filename = `student-vibe-coding-projects-${Date.now()}.zip`;

    return new NextResponse(buffer as any, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err?.message || 'Export failed' }, { status: 500 });
  }
}
