import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const zip = new JSZip();
    const rootDir = process.cwd();

    const filesToInclude = [
      'docker-compose.yml',
      'Dockerfile',
      'redeploy.bat',
      'config.json',
      'README.md',
      'backend/main.py',
      'backend/requirements.txt',
      'frontend/index.html',
      'frontend/admin.html',
    ];

    for (const relPath of filesToInclude) {
      const fullPath = path.join(rootDir, relPath);
      if (fs.existsSync(fullPath)) {
        const content = fs.readFileSync(fullPath);
        zip.file(relPath, content);
      }
    }

    const zipBuffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 9 },
    });

    return new Response(zipBuffer as any, {
      status: 200,
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': 'attachment; filename="vibe-coding-club-deployment.zip"',
        'Cache-Control': 'no-cache',
      },
    });
  } catch (error: any) {
    return NextResponse.json({ detail: error.message || '打包失败' }, { status: 500 });
  }
}
