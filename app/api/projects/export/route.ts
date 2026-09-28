import { NextResponse } from 'next/server';
import JSZip from 'jszip';
import { getAllProjects } from '@/lib/projects';

export async function GET() {
  try {
    const projects = getAllProjects();
    const zip = new JSZip();

    // Create an index readme
    let readme = '# 社团学生氛围编程（Vibe Coding）作品集\n\n';
    readme += `导出时间: ${new Date().toLocaleString('zh-CN')}\n`;
    readme += `作品总计: ${projects.length} 个\n\n`;
    readme += '| 序号 | 作品名称 | 作者 | 类别 | 上传时间 | 点赞 |\n';
    readme += '| :--- | :--- | :--- | :--- | :--- | :--- |\n';

    projects.forEach((proj, idx) => {
      const safeAuthor = (proj.author || '匿名').replace(/[\\/:*?"<>|]/g, '_');
      const safeTitle = (proj.title || '未命名作品').replace(/[\\/:*?"<>|]/g, '_');
      const filename = `${String(idx + 1).padStart(2, '0')}_${safeAuthor}_${safeTitle}.html`;

      zip.file(`作品集/${filename}`, proj.code);
      readme += `| ${idx + 1} | ${proj.title} | ${proj.author} | ${proj.category} | ${new Date(proj.createdAt).toLocaleDateString()} | ${proj.likes} |\n`;
    });

    zip.file('作品集清单说明.md', readme);

    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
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
