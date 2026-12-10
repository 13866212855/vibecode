import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { ProjectAuthContext } from '@/lib/project-auth';
import { teacherCanViewProject } from '@/lib/project-auth';
import type { ProjectPromptStep } from '@/lib/prompt-history';

export type { ProjectPromptStep } from '@/lib/prompt-history';

export interface StudentProject {
  id: string;
  title: string;
  description: string;
  author: string;
  authorId: string;
  code: string;
  category: 'game' | 'tool' | 'art' | 'music' | 'other';
  tags: string[];
  createdAt: number;
  updatedAt: number;
  likes: number;
  views: number;
  featured?: boolean;
  isPublic?: boolean;
  ownerSecretHash?: string;
  memberId?: string;
  classId?: string | null;
  promptHistory?: ProjectPromptStep[];
}

const dataDir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
const projectsFilePath = path.join(dataDir, 'projects.json');
const screenshotsBaseDir = path.resolve(dataDir, 'project-screenshots');

const MAX_PROMPT_STEPS = 30;
const MAX_SCREENSHOT_BYTES = 750 * 1024;
// 示范作品（下方 SEED_PROJECTS）的 authorId 都以此开头；它们不属于任何学生，不能被认领
const SEED_AUTHOR_ID_PREFIX = 'system_seed_';

// Initial seed projects so the gallery is never empty and demonstrates high-quality works immediately
const SEED_PROJECTS: StudentProject[] = [
  {
    id: 'seed_balloon_pop',
    title: '欢乐戳气球',
    description: '彩色气球缓缓升起，点击或触摸戳破得分，带清脆 Web Audio 合成音效与爆炸粒子。',
    author: '示范作品 (高二·王同学)',
    authorId: 'system_seed_1',
    category: 'game',
    tags: ['益智', '音效', '开箱即玩'],
    createdAt: Date.now() - 3600 * 1000 * 5,
    updatedAt: Date.now() - 3600 * 1000 * 5,
    likes: 28,
    views: 114,
    featured: true,
    isPublic: true,
    promptHistory: [
      {
        step: 1,
        prompt: '请制作一个彩色气球从底部缓缓飘起的点击小游戏，包含顶部得分与漏网计数面板。',
        assistantNote: '已构建全屏 Canvas 气球上升动画与顶部 HUD 计分面板，支持点击戳破气球。',
        createdAt: Date.now() - 3600 * 1000 * 5 - 120000,
      },
      {
        step: 2,
        prompt: '给气球被戳破时加上清脆的音效和彩色粒子爆炸效果，并增加重新开始按钮。',
        assistantNote: '已接入 Web Audio API 气泡音效、粒子爆裂动画及一键重置逻辑。',
        createdAt: Date.now() - 3600 * 1000 * 5,
      },
    ],
    code: `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>欢乐戳气球</title>
  <style>
    * { margin:0; padding:0; box-sizing: border-box; }
    body { background: #0f172a; overflow: hidden; font-family: sans-serif; user-select: none; }
    #hud {
      position: absolute; top: 16px; left: 16px; color: #fff; z-index: 10;
      font-size: 20px; font-weight: bold; background: rgba(0,0,0,0.4);
      padding: 8px 18px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.1);
      display: flex; gap: 20px; align-items: center;
    }
    #resetBtn {
      background: #3b82f6; border: none; color: #fff; font-size: 14px;
      padding: 6px 14px; border-radius: 12px; cursor: pointer; transition: 0.2s;
    }
    #resetBtn:hover { background: #2563eb; }
    canvas { display: block; }
  </style>
</head>
<body>
  <div id="hud">
    <div>🎈 得分: <span id="scoreVal" style="color: #38bdf8;">0</span></div>
    <div>❤️ 漏网: <span id="missVal" style="color: #f43f5e;">0</span>/10</div>
    <button id="resetBtn" onclick="resetGame()">🔄 重新开始</button>
  </div>
  <canvas id="cvs"></canvas>
  <script>
    const cvs = document.getElementById('cvs');
    const ctx = cvs.getContext('2d');
    const scoreVal = document.getElementById('scoreVal');
    const missVal = document.getElementById('missVal');

    let w, h;
    function resize() {
      w = cvs.width = window.innerWidth || 800;
      h = cvs.height = window.innerHeight || 600;
    }
    window.addEventListener('resize', resize);
    resize();

    let score = 0;
    let missed = 0;
    let balloons = [];
    let particles = [];
    const colors = ['#f43f5e', '#fb923c', '#eab308', '#22c55e', '#06b6d4', '#a855f7', '#ec4899'];

    let audioCtx = null;
    function playPopSound() {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.frequency.setValueAtTime(400, audioCtx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(80, audioCtx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.12);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.12);
      } catch(e) {}
    }

    function spawnBalloon() {
      const radius = 24 + Math.random() * 18;
      balloons.push({
        x: radius + Math.random() * (w - radius * 2),
        y: h + radius + 10,
        r: radius,
        speed: 1.5 + Math.random() * 2.2,
        color: colors[Math.floor(Math.random() * colors.length)],
        swing: Math.random() * Math.PI * 2,
        swingSpeed: 0.02 + Math.random() * 0.03
      });
    }

    function createExplosion(x, y, color) {
      for (let i = 0; i < 16; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 2 + Math.random() * 5;
        particles.push({
          x: x, y: y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          r: 3 + Math.random() * 3,
          color: color,
          alpha: 1
        });
      }
    }

    function handleClick(clientX, clientY) {
      for (let i = balloons.length - 1; i >= 0; i--) {
        const b = balloons[i];
        const dx = clientX - b.x;
        const dy = clientY - b.y;
        if (Math.hypot(dx, dy) <= b.r + 10) {
          score += 10;
          scoreVal.innerText = score;
          playPopSound();
          createExplosion(b.x, b.y, b.color);
          balloons.splice(i, 1);
          return;
        }
      }
    }

    window.addEventListener('click', (e) => handleClick(e.clientX, e.clientY));
    window.addEventListener('touchstart', (e) => {
      if (e.touches[0]) handleClick(e.touches[0].clientX, e.touches[0].clientY);
    });

    let spawnTimer = 0;
    function loop() {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, h);

      spawnTimer++;
      if (spawnTimer % 45 === 0 && balloons.length < 15) {
        spawnBalloon();
      }

      for (let i = balloons.length - 1; i >= 0; i--) {
        const b = balloons[i];
        b.y -= b.speed;
        b.swing += b.swingSpeed;
        const drawX = b.x + Math.sin(b.swing) * 12;

        ctx.beginPath();
        ctx.arc(drawX, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = b.color;
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(drawX, b.y + b.r);
        ctx.lineTo(drawX, b.y + b.r + 18);
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        if (b.y < -b.r - 20) {
          balloons.splice(i, 1);
          missed++;
          missVal.innerText = missed;
        }
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= 0.025;
        if (p.alpha <= 0) {
          particles.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
        ctx.restore();
      }

      requestAnimationFrame(loop);
    }

    window.resetGame = function() {
      score = 0;
      missed = 0;
      balloons = [];
      particles = [];
      scoreVal.innerText = '0';
      missVal.innerText = '0';
    };

    // 初始生成3个气球
    spawnBalloon();
    spawnBalloon();
    spawnBalloon();
    requestAnimationFrame(loop);
  </script>
</body>
</html>`
  },
  {
    id: 'seed_neon_pad',
    title: '霓虹流光画板',
    description: '赛博霓虹彩虹轨迹画板，支持鼠标滑动与手指触屏，带一键清屏与粒子渐隐特效。',
    author: '示范作品 (高一·李同学)',
    authorId: 'system_seed_2',
    category: 'art',
    tags: ['创意', 'Canvas', '色彩'],
    createdAt: Date.now() - 3600 * 1000 * 3,
    updatedAt: Date.now() - 3600 * 1000 * 3,
    likes: 42,
    views: 189,
    featured: true,
    isPublic: true,
    promptHistory: [
      {
        step: 1,
        prompt: '帮我做一个暗黑背景的霓虹流光画板，鼠标拖动可以画出随时间变换的彩虹发光线条。',
        assistantNote: '已实现 HSL 色相自动流转与阴影霓虹笔刷效果，同时支持触屏绘制与一键清屏。',
        createdAt: Date.now() - 3600 * 1000 * 3,
      },
    ],
    code: `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>霓虹流光画板</title>
  <style>
    * { margin:0; padding:0; box-sizing: border-box; }
    body { background: #030712; overflow: hidden; font-family: sans-serif; }
    #toolbar {
      position: absolute; top: 16px; left: 16px; z-index: 10;
      display: flex; gap: 10px; align-items: center;
      background: rgba(15, 23, 42, 0.7); backdrop-filter: blur(8px);
      padding: 8px 16px; border-radius: 16px; border: 1px solid rgba(255,255,255,0.1);
      color: #fff; font-size: 14px;
    }
    button {
      background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2);
      color: #fff; padding: 6px 14px; border-radius: 10px; cursor: pointer; transition: 0.2s;
    }
    button:hover { background: rgba(255,255,255,0.25); }
    canvas { display: block; touch-action: none; }
  </style>
</head>
<body>
  <div id="toolbar">
    <span>🎨 霓虹流光画板</span>
    <span style="color: #94a3b8; font-size: 12px;">鼠标或触摸滑动绘制</span>
    <button onclick="clearCanvas()">清屏</button>
  </div>
  <canvas id="cvs"></canvas>
  <script>
    const cvs = document.getElementById('cvs');
    const ctx = cvs.getContext('2d');
    let w, h, hue = 0;
    function resize() {
      w = cvs.width = window.innerWidth;
      h = cvs.height = window.innerHeight;
      ctx.fillStyle = '#030712';
      ctx.fillRect(0, 0, w, h);
    }
    window.addEventListener('resize', resize);
    resize();

    let isDrawing = false;
    let lastX = 0, lastY = 0;

    function draw(x, y) {
      if (!isDrawing) return;
      ctx.beginPath();
      ctx.moveTo(lastX, lastY);
      ctx.lineTo(x, y);
      ctx.strokeStyle = 'hsl(' + hue + ', 100%, 65%)';
      ctx.lineWidth = 12;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowBlur = 18;
      ctx.shadowColor = 'hsl(' + hue + ', 100%, 50%)';
      ctx.stroke();
      lastX = x;
      lastY = y;
      hue = (hue + 2) % 360;
    }

    window.addEventListener('mousedown', e => { isDrawing = true; lastX = e.clientX; lastY = e.clientY; });
    window.addEventListener('mouseup', () => isDrawing = false);
    window.addEventListener('mousemove', e => draw(e.clientX, e.clientY));

    window.addEventListener('touchstart', e => {
      isDrawing = true;
      const t = e.touches[0];
      lastX = t.clientX; lastY = t.clientY;
    });
    window.addEventListener('touchend', () => isDrawing = false);
    window.addEventListener('touchmove', e => {
      const t = e.touches[0];
      draw(t.clientX, t.clientY);
    });

    window.clearCanvas = function() {
      ctx.fillStyle = '#030712';
      ctx.fillRect(0, 0, w, h);
    };
  </script>
</body>
</html>`
  }
];

function ensureDataDir() {
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
}

export function getAllProjects(): StudentProject[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(projectsFilePath)) {
      fs.writeFileSync(projectsFilePath, JSON.stringify(SEED_PROJECTS, null, 2), 'utf-8');
      return SEED_PROJECTS;
    }
    const data = fs.readFileSync(projectsFilePath, 'utf-8');
    const parsed = JSON.parse(data);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      fs.writeFileSync(projectsFilePath, JSON.stringify(SEED_PROJECTS, null, 2), 'utf-8');
      return SEED_PROJECTS;
    }
    return parsed;
  } catch (err) {
    console.error('Failed to read projects.json:', err);
    return SEED_PROJECTS;
  }
}

export function saveProjects(projects: StudentProject[]): boolean {
  try {
    ensureDataDir();
    fs.writeFileSync(projectsFilePath, JSON.stringify(projects, null, 2), 'utf-8');
    return true;
  } catch (err) {
    console.error('Failed to write projects.json:', err);
    return false;
  }
}

export function getProjectById(id: string): StudentProject | null {
  const projects = getAllProjects();
  return projects.find(p => p.id === id) || null;
}

export function hashOwnerSecret(secret: string): string {
  return crypto.createHash('sha256').update(secret).digest('hex');
}

export function verifyProjectOwner(
  project: StudentProject,
  authorId?: string | null,
  ownerSecret?: string | null
): boolean {
  if (!authorId || project.authorId !== authorId) return false;
  if (project.ownerSecretHash) {
    if (!ownerSecret) return false;
    const candidateHash = hashOwnerSecret(ownerSecret);
    const expectedBuf = Buffer.from(project.ownerSecretHash, 'utf8');
    const candidateBuf = Buffer.from(candidateHash, 'utf8');
    if (expectedBuf.length !== candidateBuf.length) return false;
    return crypto.timingSafeEqual(expectedBuf, candidateBuf);
  }
  return true;
}

export function canViewProject(project: StudentProject, ctx: ProjectAuthContext): boolean {
  // 没有有效会话（成员被停用或被平台删除后残留的请求）一律不可见
  if (!ctx.memberId) return false;
  if (ctx.isSuperadmin) return true;
  if (isProjectOwner(project, ctx)) return true; // 本人作品：公开、私有都可见
  if (project.isPublic !== false) return true; // 公开共享：所有已登录成员可见
  return ctx.isAdmin && teacherCanViewProject(ctx, project); // 私有：仅带班教师可见
}

export function isProjectOwner(project: StudentProject, ctx: ProjectAuthContext): boolean {
  if (!ctx.memberId) return false;
  // 示范作品不属于任何学生：谁都不能凭浏览器编号把自己当成它们的作者
  if (isSeedProject(project)) return false;
  if (project.memberId || project.classId) {
    return Boolean(project.memberId && project.memberId === ctx.memberId);
  }
  // 尚未认领的旧匿名作品：凭原浏览器凭证识别
  return verifyProjectOwner(project, ctx.authorId, ctx.ownerSecret);
}

export function canManageProject(project: StudentProject, ctx: ProjectAuthContext): boolean {
  if (!ctx.memberId) return false;
  if (ctx.isSuperadmin) return true;
  return isProjectOwner(project, ctx);
}

export function isSeedProject(project: Pick<StudentProject, 'authorId'>): boolean {
  return typeof project.authorId === 'string' && project.authorId.startsWith(SEED_AUTHOR_ID_PREFIX);
}

export function claimProjectsForMember(input: {
  memberId: string;
  classId?: string | null;
  authorId: string;
  ownerSecret?: string | null;
}): number {
  const { memberId, classId, authorId, ownerSecret } = input;
  if (!memberId || !authorId) return 0;
  const projects = getAllProjects();
  let claimed = 0;
  for (const project of projects) {
    if (project.memberId || project.authorId !== authorId) continue;
    if (isSeedProject(project)) continue;
    if (project.ownerSecretHash && (!ownerSecret || hashOwnerSecret(ownerSecret) !== project.ownerSecretHash)) {
      continue;
    }
    project.memberId = memberId;
    if (classId) project.classId = classId;
    project.updatedAt = Date.now();
    claimed += 1;
  }
  if (claimed > 0) saveProjects(projects);
  return claimed;
}

export type ProjectForViewer = Omit<StudentProject, 'ownerSecretHash' | 'authorId'> & {
  // authorId 是旧匿名作品的归属凭证之一，只下发给作者本人与超管，避免被他人拿去冒认
  authorId?: string;
  isPublic: boolean;
  isOwner: boolean;
  canManage: boolean;
};

export function presentProjectForViewer(project: StudentProject, ctx: ProjectAuthContext): ProjectForViewer {
  const { ownerSecretHash: _ignored, authorId, ...rest } = project;
  const isOwner = isProjectOwner(project, ctx);
  return {
    ...rest,
    ...(isOwner || ctx.isSuperadmin ? { authorId } : {}),
    isPublic: project.isPublic !== false,
    isOwner,
    canManage: canManageProject(project, ctx),
  };
}

export function addProject(
  project: Omit<StudentProject, 'id' | 'createdAt' | 'updatedAt' | 'likes' | 'views' | 'promptHistory'>,
  rawPromptHistory?: IncomingPromptStepInput[],
  screenshotCopyOptions?: {
    sourceProjectId?: string;
    canCopyFromSource?: boolean;
  }
): StudentProject {
  const projects = getAllProjects();
  const isPublic = project.isPublic !== false;
  const projectId = 'proj_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
  const promptHistory =
    Array.isArray(rawPromptHistory) && rawPromptHistory.length > 0
      ? saveProjectPromptSteps(projectId, rawPromptHistory, screenshotCopyOptions)
      : undefined;

  const newProj: StudentProject = {
    ...project,
    id: projectId,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    likes: 0,
    views: 1,
    featured: false,
    isPublic,
    ...(promptHistory && promptHistory.length > 0 ? { promptHistory } : {}),
  };
  projects.unshift(newProj);
  saveProjects(projects);
  return newProj;
}

export function likeProject(id: string): number {
  const projects = getAllProjects();
  const proj = projects.find(p => p.id === id);
  if (proj) {
    proj.likes = (proj.likes || 0) + 1;
    saveProjects(projects);
    return proj.likes;
  }
  return 0;
}

export function incrementProjectViews(id: string): number {
  const projects = getAllProjects();
  const proj = projects.find(p => p.id === id);
  if (proj) {
    proj.views = (proj.views || 0) + 1;
    saveProjects(projects);
    return proj.views;
  }
  return 0;
}

export function toggleFeatureProject(id: string): { featured: boolean; blockedPrivate?: boolean } {
  const projects = getAllProjects();
  const proj = projects.find(p => p.id === id);
  if (proj) {
    if (proj.isPublic === false) {
      proj.featured = false;
      saveProjects(projects);
      return { featured: false, blockedPrivate: true };
    }
    proj.featured = !proj.featured;
    saveProjects(projects);
    return { featured: !!proj.featured };
  }
  return { featured: false };
}

export function setProjectVisibility(id: string, isPublic: boolean): StudentProject | null {
  const projects = getAllProjects();
  const proj = projects.find(p => p.id === id);
  if (proj) {
    proj.isPublic = isPublic;
    proj.updatedAt = Date.now();
    if (!isPublic) {
      proj.featured = false;
    }
    saveProjects(projects);
    return proj;
  }
  return null;
}

export function isSafeProjectId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{3,80}$/.test(id);
}

export function isSafeScreenshotFile(fileName: string): boolean {
  return /^step-\d{1,3}\.(png|jpg|webp)$/.test(fileName);
}

function getScreenshotMimeType(fileName: string): string {
  if (fileName.endsWith('.webp')) return 'image/webp';
  if (fileName.endsWith('.jpg')) return 'image/jpeg';
  return 'image/png';
}

function validateImageMagicBytes(buf: Buffer, declaredType: 'png' | 'jpeg' | 'webp'): boolean {
  if (buf.length < 12) return false;
  if (declaredType === 'png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (declaredType === 'jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (declaredType === 'webp') {
    return (
      buf.toString('ascii', 0, 4) === 'RIFF' &&
      buf.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
}

function parseScreenshotDataUrl(
  dataUrl: string
): { buffer: Buffer; ext: 'png' | 'jpg' | 'webp' } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) return null;
  const declared = match[1] as 'png' | 'jpeg' | 'webp';
  const cleanB64 = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(cleanB64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_SCREENSHOT_BYTES) return null;
  if (!validateImageMagicBytes(buffer, declared)) return null;
  const ext = declared === 'jpeg' ? 'jpg' : declared;
  return { buffer, ext };
}

export interface IncomingPromptStepInput {
  step?: unknown;
  prompt?: unknown;
  assistantNote?: unknown;
  screenshotDataUrl?: unknown;
  existingScreenshotFile?: unknown;
  createdAt?: unknown;
  codeLength?: unknown;
}

export function saveProjectPromptSteps(
  projectId: string,
  rawSteps: IncomingPromptStepInput[],
  options?: {
    sourceProjectId?: string;
    canCopyFromSource?: boolean;
  }
): ProjectPromptStep[] {
  if (!isSafeProjectId(projectId) || !Array.isArray(rawSteps) || rawSteps.length === 0) {
    return [];
  }

  const projectShotDir = path.resolve(screenshotsBaseDir, projectId);
  if (!projectShotDir.startsWith(screenshotsBaseDir + path.sep)) {
    return [];
  }

  const savedSteps: ProjectPromptStep[] = [];
  const capped = rawSteps.slice(0, MAX_PROMPT_STEPS);

  capped.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') return;
    const promptText = typeof raw.prompt === 'string' ? raw.prompt.trim().slice(0, 2000) : '';
    if (!promptText) return;

    const stepNum = idx + 1;
    const assistantNote =
      typeof raw.assistantNote === 'string' && raw.assistantNote.trim()
        ? raw.assistantNote.trim().slice(0, 1000)
        : undefined;
    const createdAt =
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt)
        ? raw.createdAt
        : Date.now();
    const codeLength =
      typeof raw.codeLength === 'number' && Number.isFinite(raw.codeLength) && raw.codeLength >= 0
        ? Math.round(raw.codeLength)
        : undefined;

    let screenshotFile: string | undefined;

    if (typeof raw.screenshotDataUrl === 'string' && raw.screenshotDataUrl) {
      const parsed = parseScreenshotDataUrl(raw.screenshotDataUrl);
      if (parsed) {
        try {
          if (!fs.existsSync(projectShotDir)) {
            fs.mkdirSync(projectShotDir, { recursive: true });
          }
          const fileName = `step-${stepNum}.${parsed.ext}`;
          const targetPath = path.resolve(projectShotDir, fileName);
          if (targetPath.startsWith(projectShotDir + path.sep)) {
            fs.writeFileSync(targetPath, parsed.buffer);
            screenshotFile = fileName;
          }
        } catch (err) {
          console.error('Failed to save screenshot file:', err);
        }
      }
    } else if (
      options?.canCopyFromSource &&
      options?.sourceProjectId &&
      isSafeProjectId(options.sourceProjectId) &&
      typeof raw.existingScreenshotFile === 'string' &&
      isSafeScreenshotFile(raw.existingScreenshotFile)
    ) {
      const sourceFile = readProjectScreenshotFile(options.sourceProjectId, raw.existingScreenshotFile);
      if (sourceFile) {
        try {
          if (!fs.existsSync(projectShotDir)) {
            fs.mkdirSync(projectShotDir, { recursive: true });
          }
          const ext = raw.existingScreenshotFile.split('.').pop() || 'webp';
          const fileName = `step-${stepNum}.${ext}`;
          const targetPath = path.resolve(projectShotDir, fileName);
          if (targetPath.startsWith(projectShotDir + path.sep)) {
            fs.writeFileSync(targetPath, sourceFile.buffer);
            screenshotFile = fileName;
          }
        } catch (err) {
          console.error('Failed to copy existing screenshot file:', err);
        }
      }
    }

    savedSteps.push({
      step: stepNum,
      prompt: promptText,
      ...(assistantNote ? { assistantNote } : {}),
      ...(screenshotFile ? { screenshotFile } : {}),
      createdAt,
      ...(codeLength !== undefined ? { codeLength } : {}),
    });
  });

  return savedSteps;
}

export function readProjectScreenshotFile(
  projectId: string,
  fileName: string
): { buffer: Buffer; contentType: string } | null {
  if (!isSafeProjectId(projectId) || !isSafeScreenshotFile(fileName)) {
    return null;
  }
  const projectShotDir = path.resolve(screenshotsBaseDir, projectId);
  if (!projectShotDir.startsWith(screenshotsBaseDir + path.sep)) {
    return null;
  }
  const targetPath = path.resolve(projectShotDir, fileName);
  if (!targetPath.startsWith(projectShotDir + path.sep)) {
    return null;
  }
  try {
    if (!fs.existsSync(targetPath)) return null;
    const buffer = fs.readFileSync(targetPath);
    return {
      buffer,
      contentType: getScreenshotMimeType(fileName),
    };
  } catch {
    return null;
  }
}

export function deleteProject(id: string): boolean {
  const projects = getAllProjects();
  const idx = projects.findIndex(p => p.id === id);
  if (idx !== -1) {
    projects.splice(idx, 1);
    saveProjects(projects);
    if (isSafeProjectId(id)) {
      const projectShotDir = path.resolve(screenshotsBaseDir, id);
      if (projectShotDir.startsWith(screenshotsBaseDir + path.sep)) {
        try {
          fs.rmSync(projectShotDir, { recursive: true, force: true });
        } catch {
          // ignore cleanup failure
        }
      }
    }
    return true;
  }
  return false;
}
