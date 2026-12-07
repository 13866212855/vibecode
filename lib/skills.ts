import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import JSZip from 'jszip';
import type {
  AgentSkillDetail,
  AgentSkillSummary,
  ParsedSkillDraft,
  SkillFileEntry,
} from '@/lib/skills-types';

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const skillsBaseDir = path.resolve(dataDir, 'skills');
const catalogFilePath = path.join(skillsBaseDir, 'catalog.json');

export const MAX_SKILL_ZIP_BYTES = 5 * 1024 * 1024; // 5 MB compressed
const MAX_ZIP_ENTRIES = 100;
const MAX_SINGLE_TEXT_BYTES = 180 * 1024; // 180 KB per extracted text file
const MAX_TOTAL_TEXT_BYTES = 512 * 1024; // 512 KB total extracted text
const MAX_INSTRUCTION_CHARS = 12000;
const MAX_REFERENCE_CHARS = 8000;
const MAX_RUNTIME_COMBINED_SKILL_CHARS = 10000;

const ALLOWED_TEXT_EXTS = new Set([
  '.md',
  '.txt',
  '.json',
  '.yaml',
  '.yml',
  '.html',
  '.css',
  '.js',
  '.ts',
]);

const SEED_SKILLS: AgentSkillDetail[] = [
  {
    id: 'skill_physics_lab',
    slug: 'physics-collision-lab',
    name: '物理实验室高精度规范',
    description: '确保碰撞动量守恒、防穿模纠偏、矢量箭头与参数调节面板开箱可用。',
    category: '科学模拟',
    enabled: true,
    isBuiltIn: true,
    instructionLength: 560,
    fileCount: 2,
    files: [
      { path: 'SKILL.md', size: 560 },
      { path: 'references/physics-checklist.md', size: 320 },
    ],
    createdBy: '系统内置示范',
    createdAt: 1733500000000,
    updatedAt: 1733500000000,
    instructions: `【物理实验室高精度规范】
1. 必须采用亚步长积分（substeps >= 2）与精确法向冲量公式处理物体/小球间的弹性或非弹性碰撞，防止高速穿模与粘连。
2. 在画面右上角或底部提供简洁半透明悬浮参数调节条（如重力 g、恢复系数 e、初速度滑块与实时数字显示），调节后实时生效。
3. 严禁物体飞出画布：四壁边界夹紧与能量守恒校验并重；提供一键「暂停/继续」与全局 \`window.restart\` 重置按钮。`,
    references: [
      {
        path: 'references/physics-checklist.md',
        content:
          '优先绘制清晰的速度/受力指示箭头或轨迹尾迹；保证数字使用等宽字体防止抖动；移动端支持手指拖拽物体直接赋予初速度。',
      },
    ],
  },
  {
    id: 'skill_retro_pixel_arcade',
    slug: 'retro-pixel-arcade',
    name: '复古像素街机视觉风格',
    description: '为小游戏注入高对比度像素霓虹色板、像素粒子爆裂与街机计分 HUD。',
    category: '游戏视觉',
    enabled: true,
    isBuiltIn: true,
    instructionLength: 520,
    fileCount: 1,
    files: [{ path: 'SKILL.md', size: 520 }],
    createdBy: '系统内置示范',
    createdAt: 1733500000000,
    updatedAt: 1733500000000,
    instructions: `【复古像素街机视觉风格】
1. 禁用模糊渐变堆砌，优先使用高饱和复古街机色板（深邃墨蓝背景 #0b1020 搭配亮青 #22d3ee、琥珀黄 #facc15、珊瑚红 #fb7185）与清晰像素描边网格（ctx.imageSmoothingEnabled = false）。
2. 得分、命中、连击触发屏幕微震（screen shake <= 6px）与像素方块飞溅粒子，并调用 \`window.playSfx('coin'|'laser'|'hit')\` 强化打击反馈。
3. HUD 采用高对比度等宽像素计分板（SCORE / HIGH / LIVES），支持键盘方向键 + 屏幕虚拟触控按键双操作。`,
    references: [],
  },
  {
    id: 'skill_teaching_step_guide',
    slug: 'teaching-concept-card',
    name: '课堂教学原理与交互卡片',
    description: '在作品旁嵌入可折叠的原理讲解卡片与关键参数实时观测窗，便于课堂展示。',
    category: '教学模板',
    enabled: true,
    isBuiltIn: true,
    instructionLength: 500,
    fileCount: 1,
    files: [{ path: 'SKILL.md', size: 500 }],
    createdBy: '系统内置示范',
    createdAt: 1733500000000,
    updatedAt: 1733500000000,
    instructions: `【课堂教学原理与交互卡片】
1. 界面保持主交互画布占 75% 以上视觉焦点，同时在角落提供一枚可折叠「原理说明 / 观测数据」浮窗按钮，默认收起或半透明不遮挡操作。
2. 展开后用中学生能看懂的通俗中文解释核心算法/科学公式，并实时同步当前运行的 2~4 个核心变量数值（如帧率/坐标/角度/得分）。
3. 严禁写死静态假数据，所有观测数值必须绑定真实运行态变量。`,
    references: [],
  },
];

function ensureSkillsDir(): void {
  if (!fs.existsSync(skillsBaseDir)) {
    fs.mkdirSync(skillsBaseDir, { recursive: true });
  }
}

export function isValidSkillId(id: string): boolean {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{3,64}$/.test(id);
}

function normalizeZipEntryPath(rawPath: string): string | null {
  const unified = rawPath.replace(/\\/g, '/').replace(/^\.\//, '').trim();
  if (!unified || unified.endsWith('/')) return null;
  if (unified.startsWith('/') || /^[a-zA-Z]:/.test(unified)) return null;
  if (/[\x00-\x1f]/.test(unified)) return null;
  const parts = unified.split('/');
  if (parts.some((seg) => !seg || seg === '.' || seg === '..')) return null;
  // Ignore OS archive clutter
  if (parts[0] === '__MACOSX' || parts.some((seg) => seg === '.DS_Store' || seg === 'Thumbs.db')) {
    return null;
  }
  return parts.join('/');
}

function stripTopRootFolder(paths: string[]): Map<string, string> {
  // If every non-ignored entry shares a single top-level directory (common when zipping a folder),
  // expose clean relative paths like SKILL.md instead of my-skill/SKILL.md.
  const map = new Map<string, string>();
  if (paths.length === 0) return map;
  const firstSegments = paths.map((p) => p.split('/')[0]);
  const allNested = paths.every((p) => p.includes('/'));
  const commonRoot = firstSegments[0];
  const sameRoot = allNested && firstSegments.every((seg) => seg === commonRoot);
  for (const p of paths) {
    map.set(p, sameRoot ? p.slice(commonRoot.length + 1) : p);
  }
  return map;
}

function parseFrontmatter(markdown: string): {
  meta: Record<string, string>;
  body: string;
} {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\s*\n([\s\S]*?)\n---\s*\n?([\s\S]*)$/);
  if (!match) {
    return { meta: {}, body: normalized.trim() };
  }
  const metaBlock = match[1];
  const body = match[2].trim();
  const meta: Record<string, string> = {};
  const lines = metaBlock.split('\n');
  let currentKey: string | null = null;
  let multilineBuffer: string[] = [];

  const flushMultiline = () => {
    if (currentKey && multilineBuffer.length > 0) {
      meta[currentKey] = multilineBuffer.join(' ').replace(/\s+/g, ' ').trim();
    }
    currentKey = null;
    multilineBuffer = [];
  };

  for (const line of lines) {
    const kv = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (kv && !line.startsWith(' ') && !line.startsWith('\t')) {
      flushMultiline();
      const key = kv[1].toLowerCase();
      let val = kv[2].trim();
      if (val === '>' || val === '>-' || val === '|' || val === '|-') {
        currentKey = key;
        multilineBuffer = [];
      } else {
        val = val.replace(/^["']|["']$/g, '').trim();
        meta[key] = val;
      }
    } else if (currentKey && (line.startsWith('  ') || line.startsWith('\t'))) {
      multilineBuffer.push(line.trim());
    }
  }
  flushMultiline();
  return { meta, body };
}

function slugifyName(raw: string): string {
  const ascii = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return ascii || `skill-${crypto.randomBytes(3).toString('hex')}`;
}

function readCatalogRaw(): AgentSkillDetail[] {
  ensureSkillsDir();
  if (!fs.existsSync(catalogFilePath)) {
    atomicWriteCatalog(SEED_SKILLS);
    return [...SEED_SKILLS];
  }
  try {
    const raw = fs.readFileSync(catalogFilePath, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('[skills] Failed to read catalog.json:', err);
    return [];
  }
}

function atomicWriteCatalog(items: AgentSkillDetail[]): void {
  ensureSkillsDir();
  const tmpPath = `${catalogFilePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(items, null, 2), 'utf-8');
  fs.renameSync(tmpPath, catalogFilePath);
}

export function toSkillSummary(skill: AgentSkillDetail): AgentSkillSummary {
  return {
    id: skill.id,
    slug: skill.slug,
    name: skill.name,
    description: skill.description,
    category: skill.category,
    enabled: skill.enabled,
    isBuiltIn: skill.isBuiltIn,
    instructionLength: skill.instructionLength,
    fileCount: skill.fileCount,
    files: skill.files,
    createdBy: skill.createdBy,
    createdAt: skill.createdAt,
    updatedAt: skill.updatedAt,
  };
}

export function listSkills(options: { includeDisabled?: boolean } = {}): AgentSkillSummary[] {
  const items = readCatalogRaw();
  const filtered = options.includeDisabled ? items : items.filter((item) => item.enabled);
  return filtered
    .slice()
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(toSkillSummary);
}

export function getSkillDetailById(id: string): AgentSkillDetail | null {
  if (!isValidSkillId(id)) return null;
  const items = readCatalogRaw();
  return items.find((item) => item.id === id) || null;
}

export function getEnabledSkillDetailsByIds(ids: string[]): AgentSkillDetail[] {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  const items = readCatalogRaw();
  const byId = new Map<string, AgentSkillDetail>();
  for (const item of items) {
    if (item.enabled) byId.set(item.id, item);
  }
  const seen = new Set<string>();
  const selected: AgentSkillDetail[] = [];
  for (const id of ids) {
    if (typeof id !== 'string' || seen.has(id)) continue;
    const found = byId.get(id);
    if (found) {
      seen.add(id);
      selected.push(found);
      if (selected.length >= 6) break;
    }
  }
  return selected;
}

export async function parseSkillZipBuffer(
  buffer: Buffer,
  originalFilename: string
): Promise<ParsedSkillDraft> {
  if (!buffer || buffer.length === 0) {
    throw new Error('上传的压缩包为空');
  }
  if (buffer.length > MAX_SKILL_ZIP_BYTES) {
    throw new Error(`技能压缩包体积不能超过 ${Math.round(MAX_SKILL_ZIP_BYTES / 1024 / 1024)}MB`);
  }

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new Error('无法解析该压缩包，请确认上传的是有效的 .zip 文件');
  }

  const allEntries = Object.keys(zip.files);
  if (allEntries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`压缩包内文件数量过多（上限 ${MAX_ZIP_ENTRIES} 个）`);
  }

  const rawValidPaths: string[] = [];
  for (const entryName of allEntries) {
    const entry = zip.files[entryName];
    if (entry.dir) continue;
    const normalized = normalizeZipEntryPath(entryName);
    if (!normalized) {
      if (entryName.includes('..') || entryName.startsWith('/')) {
        throw new Error('检测到不安全的压缩包路径（含目录穿越字符）');
      }
      continue;
    }
    rawValidPaths.push(normalized);
  }

  if (rawValidPaths.length === 0) {
    throw new Error('压缩包中没有可识别的文件');
  }

  const relMap = stripTopRootFolder(rawValidPaths);
  const extractedTexts = new Map<string, string>();
  const fileEntries: SkillFileEntry[] = [];
  const skippedFiles: string[] = [];
  const warnings: string[] = [];
  let totalTextBytes = 0;

  for (const rawPath of rawValidPaths) {
    const relPath = relMap.get(rawPath) || rawPath;
    const ext = path.extname(relPath).toLowerCase();
    if (!ALLOWED_TEXT_EXTS.has(ext)) {
      skippedFiles.push(relPath);
      continue;
    }

    const zipObj = zip.files[rawPath];
    const data = await zipObj.async('nodebuffer');
    if (data.length > MAX_SINGLE_TEXT_BYTES) {
      skippedFiles.push(`${relPath} (超出单文件大小限制)`);
      warnings.push(`文件 ${relPath} 超过 180KB，已跳过读取`);
      continue;
    }
    totalTextBytes += data.length;
    if (totalTextBytes > MAX_TOTAL_TEXT_BYTES) {
      throw new Error('技能压缩包解压后文本总体积超过 512KB 上限，请精简附件内容');
    }
    // Reject NUL bytes (binary disguised as text)
    if (data.includes(0)) {
      skippedFiles.push(relPath);
      continue;
    }

    const content = data.toString('utf-8').replace(/^\uFEFF/, '');
    extractedTexts.set(relPath, content);
    fileEntries.push({ path: relPath, size: data.length });
  }

  if (extractedTexts.size === 0) {
    throw new Error('压缩包内未找到可读的 Markdown/文本技能说明文件（如 SKILL.md 或 .txt/.md）');
  }

  // Locate primary instruction file: SKILL.md (case-insensitive) > README.md > first .md/.txt
  const paths = Array.from(extractedTexts.keys());
  const primaryPath =
    paths.find((p) => path.basename(p).toLowerCase() === 'skill.md') ||
    paths.find((p) => path.basename(p).toLowerCase() === 'readme.md') ||
    paths.find((p) => p.toLowerCase().endsWith('.md')) ||
    paths.find((p) => p.toLowerCase().endsWith('.txt')) ||
    paths[0];

  const primaryRaw = extractedTexts.get(primaryPath) || '';
  const { meta, body } = parseFrontmatter(primaryRaw);

  // Optional skill.json manifest
  const manifestPath = paths.find((p) => path.basename(p).toLowerCase() === 'skill.json');
  let manifest: Record<string, unknown> = {};
  if (manifestPath) {
    try {
      const parsed = JSON.parse(extractedTexts.get(manifestPath) || '{}');
      if (parsed && typeof parsed === 'object') manifest = parsed;
    } catch {
      warnings.push('skill.json 格式无效，已忽略');
    }
  }

  const baseZipName = path.basename(originalFilename || 'custom-skill.zip', path.extname(originalFilename || ''));
  const headingMatch = body.match(/^#\s+(.+)$/m);
  const rawName =
    (typeof manifest.name === 'string' && manifest.name.trim()) ||
    meta.name ||
    (headingMatch ? headingMatch[1].trim() : '') ||
    baseZipName ||
    '自定义教学技能';

  const name = rawName.slice(0, 60);
  const slug = slugifyName(meta.slug || (typeof manifest.slug === 'string' ? manifest.slug : name));

  const firstParagraph = body
    .replace(/^#.*$/gm, '')
    .split(/\n{2,}/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .find((s) => s.length >= 8);

  const description = (
    (typeof manifest.description === 'string' && manifest.description.trim()) ||
    meta.description ||
    firstParagraph ||
    `来自 ${originalFilename} 的教学技能包`
  ).slice(0, 220);

  const category = (
    (typeof manifest.category === 'string' && manifest.category.trim()) ||
    meta.category ||
    '教师自定义'
  ).slice(0, 24);

  let instructions = body || primaryRaw;
  if (instructions.length > MAX_INSTRUCTION_CHARS) {
    instructions = instructions.slice(0, MAX_INSTRUCTION_CHARS) + '\n\n[指令过长，已截断超出部分]';
    warnings.push(`主技能指令超过 ${MAX_INSTRUCTION_CHARS} 字符，已自动裁剪`);
  }

  // Collect reference snippets from other text files (within reference budget)
  const references: Array<{ path: string; content: string }> = [];
  let refBudget = MAX_REFERENCE_CHARS;
  for (const filePath of paths) {
    if (filePath === primaryPath || filePath === manifestPath) continue;
    const raw = (extractedTexts.get(filePath) || '').trim();
    if (!raw) continue;
    if (refBudget <= 200) {
      warnings.push(`部分参考文档（含 ${filePath}）因超出参考总配额未内联注入提示词`);
      break;
    }
    const snippet = raw.length > refBudget ? raw.slice(0, refBudget) + '\n[已裁剪]' : raw;
    references.push({ path: filePath, content: snippet });
    refBudget -= snippet.length;
  }

  return {
    slug,
    name,
    description,
    category,
    instructions,
    references,
    files: fileEntries,
    skippedFiles,
    warnings,
  };
}

export function createSkillFromDraft(
  draft: ParsedSkillDraft,
  options: {
    name?: string;
    description?: string;
    category?: string;
    enabled?: boolean;
    createdBy: string;
    overwriteId?: string;
  }
): AgentSkillDetail {
  const items = readCatalogRaw();
  const now = Date.now();
  const cleanName = (options.name?.trim() || draft.name).slice(0, 60);
  const cleanDesc = (options.description?.trim() || draft.description).slice(0, 220);
  const cleanCat = (options.category?.trim() || draft.category || '教师自定义').slice(0, 24);
  const enabled = typeof options.enabled === 'boolean' ? options.enabled : true;

  if (options.overwriteId && isValidSkillId(options.overwriteId)) {
    const idx = items.findIndex((item) => item.id === options.overwriteId);
    if (idx !== -1) {
      const updated: AgentSkillDetail = {
        ...items[idx],
        slug: draft.slug,
        name: cleanName,
        description: cleanDesc,
        category: cleanCat,
        enabled,
        isBuiltIn: false,
        instructionLength: draft.instructions.length,
        fileCount: draft.files.length,
        files: draft.files,
        instructions: draft.instructions,
        references: draft.references,
        createdBy: options.createdBy,
        updatedAt: now,
      };
      items[idx] = updated;
      atomicWriteCatalog(items);
      return updated;
    }
  }

  const id = `skill_${now}_${crypto.randomBytes(3).toString('hex')}`;
  const created: AgentSkillDetail = {
    id,
    slug: draft.slug,
    name: cleanName,
    description: cleanDesc,
    category: cleanCat,
    enabled,
    isBuiltIn: false,
    instructionLength: draft.instructions.length,
    fileCount: draft.files.length,
    files: draft.files,
    instructions: draft.instructions,
    references: draft.references,
    createdBy: options.createdBy,
    createdAt: now,
    updatedAt: now,
  };
  items.unshift(created);
  atomicWriteCatalog(items);
  return created;
}

export function updateSkillMetadata(
  id: string,
  patch: { name?: string; description?: string; category?: string; enabled?: boolean }
): AgentSkillDetail | null {
  if (!isValidSkillId(id)) return null;
  const items = readCatalogRaw();
  const idx = items.findIndex((item) => item.id === id);
  if (idx === -1) return null;

  const current = items[idx];
  const updated: AgentSkillDetail = {
    ...current,
    name: typeof patch.name === 'string' && patch.name.trim() ? patch.name.trim().slice(0, 60) : current.name,
    description:
      typeof patch.description === 'string' && patch.description.trim()
        ? patch.description.trim().slice(0, 220)
        : current.description,
    category:
      typeof patch.category === 'string' && patch.category.trim()
        ? patch.category.trim().slice(0, 24)
        : current.category,
    enabled: typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled,
    updatedAt: Date.now(),
  };
  items[idx] = updated;
  atomicWriteCatalog(items);
  return updated;
}

export function deleteSkillById(id: string): boolean {
  if (!isValidSkillId(id)) return false;
  const items = readCatalogRaw();
  const next = items.filter((item) => item.id !== id);
  if (next.length === items.length) return false;
  atomicWriteCatalog(next);
  return true;
}

export function formatSkillsForPromptContext(skills: AgentSkillDetail[]): string {
  if (!skills || skills.length === 0) return '';
  let remaining = MAX_RUNTIME_COMBINED_SKILL_CHARS;
  const blocks: string[] = [];

  for (const skill of skills) {
    if (remaining < 200) break;
    let body = skill.instructions.trim();
    if (skill.references.length > 0 && remaining > body.length + 300) {
      const refText = skill.references
        .map((r) => `--- 参考文档: ${r.path} ---\n${r.content}`)
        .join('\n\n');
      body = `${body}\n\n${refText}`;
    }
    if (body.length > remaining) {
      body = body.slice(0, remaining) + '\n[已按总上下文配额裁剪]';
    }
    remaining -= body.length;
    // Escape closing delimiter to keep prompt boundary intact
    const safeBody = body.replace(/<\/agent_skill>/gi, '&lt;/agent_skill&gt;');
    blocks.push(
      `<agent_skill name="${skill.name.replace(/"/g, "'")}" category="${skill.category.replace(/"/g, "'")}">\n${safeBody}\n</agent_skill>`
    );
  }

  return blocks.join('\n\n');
}

export async function buildSkillTemplateZipBuffer(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    'SKILL.md',
    `---
name: 交互式几何画板规范
description: 为数学与几何类题目提供带网格坐标系、拖拽控制点与角度标注的清晰矢量画板。
category: 数学与几何
---

# 交互式几何画板技能指令

当学生请求绘制几何图形、函数图像或力学矢量示意图时，优先遵循以下设计规范：

1. **坐标系与网格背景**：
   - 使用深蓝夜空背景 \`#090d16\` 配合极浅参考网格线（透明度 0.08）。
   - 坐标轴与关键顶点使用高对比度颜色（如亮青 \`#38bdf8\`、暖金 \`#facc15\`）清晰标注字母与数值。

2. **可拖拽教学交互**：
   - 关键顶点或控制点支持鼠标与手指直接拖拽（使用 \`window.getCanvasCoords(canvas, e)\` 映射坐标），拖拽时所有边长、角度或面积读数实时同步更新。

3. **重置与展示**：
   - 右上角提供简洁悬浮参数卡与全局 \`window.restart\` 一键复位初始几何构型。
`
  );
  zip.file(
    'references/color-tokens.md',
    `# 推荐教学配色参考
- 主画布背景: #090d16
- 坐标网格线: rgba(148, 163, 184, 0.12)
- 主图形线段: #38bdf8
- 辅助线与垂线: #fbbf24 (虚线)
- 高亮交点/顶点: #f43f5e
`
  );
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
