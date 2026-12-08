

export interface ProjectFiles {
  'index.html': string;
  'style.css': string;
  'game.js': string;
  'README.md': string;
  [key: string]: string;
}

/**
 * Cleanly extract <style> and <script> from an HTML string into a multi-file project structure.
 */
export function decomposeHtmlToProject(html: string, topicPrompt: string = ''): ProjectFiles {
  if (!html || typeof html !== 'string') {
    return {
      'index.html': '<!DOCTYPE html>\n<html>\n<head>\n  <title>Vibe Coding Project</title>\n  <link rel="stylesheet" href="style.css">\n</head>\n<body>\n  <script src="game.js"></script>\n</body>\n</html>',
      'style.css': '/* Vibe Coding Style */\nbody { margin: 0; overflow: hidden; background: #0f172a; }',
      'game.js': '// Vibe Coding Game Logic\nconsole.log("Ready");',
      'README.md': '# Vibe Coding Project\n\nDouble click index.html to run.',
    };
  }

  // 1. Extract title
  const titleMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  const projectTitle = titleMatch ? titleMatch[1].trim() : 'Vibe Coding 氛围编程作品';

  // 2. Extract <style> contents
  const styleMatches: string[] = [];
  let htmlWithoutStyle = html.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/gi, (_, cssContent) => {
    styleMatches.push(cssContent.trim());
    return '';
  });

  const combinedCss = styleMatches.length > 0
    ? styleMatches.join('\n\n/* ==================== */\n\n')
    : `/* Vibe Coding 样式表 */
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background: #090d16;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: #fff;
  user-select: none;
}
`;

  // 3. Extract inline <script> contents (excluding external <script src="...">)
  const scriptMatches: string[] = [];
  let htmlWithoutScript = htmlWithoutStyle.replace(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi, (_, jsContent) => {
    scriptMatches.push(jsContent.trim());
    return '';
  });

  const combinedJs = scriptMatches.length > 0
    ? scriptMatches.join('\n\n// ====================\n\n')
    : `// Vibe Coding 核心交互脚本
console.log("Game initialized.");
`;

  // 4. Clean up index.html by injecting link and script tags
  let cleanedHtml = htmlWithoutScript;

  // Insert <link rel="stylesheet" href="style.css"> into <head>
  if (cleanedHtml.includes('</head>')) {
    cleanedHtml = cleanedHtml.replace('</head>', '  <link rel="stylesheet" href="style.css">\n</head>');
  } else if (cleanedHtml.includes('<body')) {
    cleanedHtml = cleanedHtml.replace('<body', '<link rel="stylesheet" href="style.css">\n<body');
  }

  // Insert <script src="game.js"></script> before </body>
  if (cleanedHtml.includes('</body>')) {
    cleanedHtml = cleanedHtml.replace('</body>', '  <script src="game.js"></script>\n</body>');
  } else {
    cleanedHtml += '\n<script src="game.js"></script>';
  }

  // Format HTML indentation lightly
  cleanedHtml = cleanedHtml.replace(/\n{3,}/g, '\n\n').trim();

  // 5. Generate README.md
  const readme = `# 🎮 ${projectTitle}

> 本项目通过 **Vibe Coding (氛围编程)** 自然语言驱动生成。

---

## 📁 多文件工程结构说明

本项目包含标准的前端工程多文件架构，结构清晰解耦，开箱即用：

| 文件名 | 类型 | 说明 |
| :--- | :--- | :--- |
| \`index.html\` | HTML5 骨架 | 页面结构、Canvas 画布、悬浮状态栏及控制按钮 |
| \`style.css\` | CSS3 样式表 | 视觉主题、毛玻璃背景、按键交互与动效规则 |
| \`game.js\` | JavaScript 脚本 | 核心逻辑：物理动画循环、触控/鼠标/按键监听、音效与粒子 |
| \`README.md\` | Markdown 文档 | 项目说明、操作指南与文件结构介绍 |

---

## 🚀 本地运行方式

1. **无需安装任何构建环境**（无需 Node.js / Webpack / Vite）。
2. 在解压后的文件夹中，**直接双击 \`index.html\`**，即可在任意现代浏览器（Chrome、Edge、Safari、Firefox）中流畅运行！

---

## 🕹️ 核心操作与玩法

- **鼠标/触控操作**：在画面内移动或手指拖拽控制目标实体；点击画面触发动作或戳破气球。
- **重新开始**：如需重新开局，点击界面上的【重新开始】或【Restart】按钮即可。
- **声效与特效**：内置 Web Audio 清脆合成音效与通关彩带粒子！
`;

  return {
    'index.html': cleanedHtml,
    'style.css': combinedCss,
    'game.js': combinedJs,
    'README.md': readme,
  };
}

/**
 * Reassemble multi-file project into a single bundled HTML for the sandbox iframe.
 */
export function assembleProjectToBundle(files: ProjectFiles): string {
  let html = files['index.html'] || '';
  const css = files['style.css'] || '';
  const js = files['game.js'] || '';

  if (!html.trim()) {
    html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Vibe Coding App</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <canvas id="canvas"></canvas>
  <script src="game.js"></script>
</body>
</html>`;
  }

  let bundled = html;

  // Replace <link rel="stylesheet" href="style.css"> with <style>
  const linkRegex = /<link\b[^>]*href=['"]\s*style\.css\s*['"][^>]*\/?>/gi;
  if (linkRegex.test(bundled)) {
    bundled = bundled.replace(linkRegex, `<style>\n${css}\n</style>`);
  } else if (bundled.includes('</head>')) {
    bundled = bundled.replace('</head>', `  <style>\n${css}\n  </style>\n</head>`);
  } else if (bundled.includes('<body')) {
    bundled = bundled.replace('<body', `<style>\n${css}\n</style>\n<body`);
  } else {
    bundled = `<style>\n${css}\n</style>\n` + bundled;
  }

  // Replace <script src="game.js"></script> with inline <script>
  const scriptRegex = /<script\b[^>]*src=['"]\s*game\.js\s*['"][^>]*>([\s\S]*?)<\/script>/gi;
  if (scriptRegex.test(bundled)) {
    bundled = bundled.replace(scriptRegex, `<script>\n${js}\n</script>`);
  } else if (bundled.includes('</body>')) {
    bundled = bundled.replace('</body>', `  <script>\n${js}\n  </script>\n</body>`);
  } else {
    bundled += `\n<script>\n${js}\n</script>`;
  }

  return bundled;
}

/**
 * Perform a lightweight syntax validation on JavaScript code without executing it.
 */
export function validateJavaScriptSyntax(code: string): { valid: boolean; error?: string; lineno?: number } {
  if (!code || !code.trim()) return { valid: true };
  try {
    // new Function parses JS syntax without invoking the body
    new Function(code);
    return { valid: true };
  } catch (err: any) {
    let lineno: number | undefined;
    const match = err?.stack?.match(/<anonymous>:(\d+):(\d+)/) || err?.message?.match(/line (\d+)/i);
    if (match) {
      lineno = parseInt(match[1], 10);
    }
    return {
      valid: false,
      error: err?.message || 'JavaScript 语法异常',
      lineno,
    };
  }
}

/**
 * Export all project files as a downloadable ZIP package.
 */
export async function downloadProjectAsZip(files: ProjectFiles, projectName = 'vibe-project'): Promise<void> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();

  // Add files to zip
  Object.entries(files).forEach(([filename, content]) => {
    zip.file(filename, content);
  });

  // Also include bundle.html as an easy-preview file inside the zip
  const bundleHtml = assembleProjectToBundle(files);
  zip.file('preview-single-file.html', bundleHtml);

  // Generate zip blob
  const zipBlob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });

  // Trigger browser download
  const dateStr = new Date().toISOString().slice(0, 10);
  const safeName = projectName.replace(/[^a-zA-Z0-9_\u4e00-\u9fa5-]/g, '_');
  const filename = `${safeName}-${dateStr}.zip`;

  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
