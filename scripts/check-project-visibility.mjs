import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// 作品可见性回归检查。只读：不改仓库里的任何文件，所有产物写在系统临时目录。
//
// 用法（仓库根目录）：
//   node scripts/check-project-visibility.mjs              # 跑真实代码的断言 + 变异测试
//   node scripts/check-project-visibility.mjs --no-mutants # 只跑真实代码的断言
//   node scripts/check-project-visibility.mjs --repo <目录> # 检查另一份源码（例如旧版本）
//
// 做法：把 lib/projects.ts、lib/project-auth.ts 与 app/api/projects/** 的真实源码拷到临时目录，
// 用仓库自带的 TypeScript 转成 CommonJS，直接执行真实的路由处理函数（会话与成员库换成内存桩），
// 按《作品共享逻辑优化-设计文档》第 2 节的规则表逐格断言。
// 最后做变异测试：把判定临时改错，断言必须变红，防止这套检查自己失效。
// 对应的界面行为（页签、按钮）不在本脚本范围内，需要教师机用真实账号验收。

const SOURCE_FILES = [
  'lib/projects.ts',
  'lib/project-auth.ts',
  'app/api/projects/route.ts',
  'app/api/projects/export/route.ts',
  'app/api/projects/[id]/route.ts',
  'app/api/projects/[id]/like/route.ts',
  'app/api/projects/[id]/screenshots/[file]/route.ts',
];

// 桩模块：数据来源换成内存，被检查的判定逻辑本身不用桩
const STUB_MODULES = {
  'lib/db': `'use strict';
const state = { memberClass: {}, teaching: {} };
module.exports.__state = state;
module.exports.getDb = () => ({
  prepare(sql) {
    if (/SELECT class_id FROM members/i.test(sql)) {
      return {
        get: (id) =>
          Object.prototype.hasOwnProperty.call(state.memberClass, id)
            ? { class_id: state.memberClass[id] }
            : undefined,
      };
    }
    throw new Error('check-project-visibility: 未预料的 SQL：' + sql);
  },
});
module.exports.getClassIdsForMember = (id) => [...(state.teaching[id] || [])];
`,
  'lib/session': `'use strict';
const state = { session: null };
module.exports.__state = state;
module.exports.getSession = async () => state.session;
`,
  'next/server': `'use strict';
class NextRequest {
  constructor(url, init = {}) {
    this.url = url;
    this.nextUrl = new URL(url);
    this.headers = new Headers(init.headers || {});
    this._body = init.body || null;
  }
  async json() {
    return JSON.parse(this._body || 'null');
  }
}
class NextResponse extends Response {
  static json(body, init = {}) {
    const headers = new Headers(init.headers || {});
    headers.set('content-type', 'application/json');
    return new NextResponse(JSON.stringify(body), { status: init.status || 200, headers });
  }
}
module.exports = { NextRequest, NextResponse };
`,
  jszip: `'use strict';
class JSZip {
  constructor() {
    this.names = [];
  }
  file(name) {
    this.names.push(name);
  }
  async generateAsync() {
    return Buffer.from('ZIP');
  }
}
module.exports = JSZip;
module.exports.default = JSZip;
`,
};

// 变异测试：每一项都是把某条规则临时改错，改完断言必须至少红一条
const MUTANTS = [
  {
    id: '无有效会话也能看到作品',
    patches: [
      {
        file: 'lib/projects.ts',
        find: 'export function canViewProject(project: StudentProject, ctx: ProjectAuthContext): boolean {\n  // 没有有效会话（成员被停用或被平台删除后残留的请求）一律不可见\n  if (!ctx.memberId) return false;\n',
        replace: 'export function canViewProject(project: StudentProject, ctx: ProjectAuthContext): boolean {\n',
      },
    ],
  },
  {
    id: '公开作品不再对所有人可见（回到 12-04 的缺陷）',
    patches: [
      {
        file: 'lib/projects.ts',
        find: '  if (project.isPublic !== false) return true; // 公开共享：所有已登录成员可见\n',
        replace: '',
      },
    ],
  },
  {
    id: '无有效会话也能管理作品',
    patches: [
      {
        file: 'lib/projects.ts',
        find: 'export function canManageProject(project: StudentProject, ctx: ProjectAuthContext): boolean {\n  if (!ctx.memberId) return false;\n',
        replace: 'export function canManageProject(project: StudentProject, ctx: ProjectAuthContext): boolean {\n',
      },
      {
        file: 'lib/projects.ts',
        find: 'export function isProjectOwner(project: StudentProject, ctx: ProjectAuthContext): boolean {\n  if (!ctx.memberId) return false;\n',
        replace: 'export function isProjectOwner(project: StudentProject, ctx: ProjectAuthContext): boolean {\n',
      },
    ],
  },
  {
    id: '示范作品又可被认领',
    patches: [
      { file: 'lib/projects.ts', find: '    if (isSeedProject(project)) continue;\n', replace: '' },
    ],
  },
  {
    id: '把别人的 authorId 下发给所有人',
    patches: [
      {
        file: 'lib/projects.ts',
        find: '    ...(isOwner || ctx.isSuperadmin ? { authorId } : {}),\n',
        replace: '    authorId,\n',
      },
    ],
  },
  {
    id: '作者看不到自己的私有作品',
    patches: [
      { file: 'lib/projects.ts', find: '  if (isProjectOwner(project, ctx)) return true; // 本人作品：公开、私有都可见\n', replace: '' },
    ],
  },
  {
    id: '示范作品凭浏览器编号就能被当成自己的',
    patches: [{ file: 'lib/projects.ts', find: '  if (isSeedProject(project)) return false;\n', replace: '' }],
  },
  {
    id: '无有效会话也能上传作品',
    patches: [
      {
        file: 'app/api/projects/route.ts',
        find: "    if (!ctx.memberId) {\n      return NextResponse.json({ success: false, error: '登录已失效，请重新登录后再上传' }, { status: 401 });\n    }\n",
        replace: '',
      },
    ],
  },
  {
    id: '教师能看到不带班学生的私有作品',
    patches: [
      {
        file: 'lib/projects.ts',
        find: '  return ctx.isAdmin && teacherCanViewProject(ctx, project); // 私有：仅带班教师可见\n',
        replace: '  return ctx.isAdmin;\n',
      },
    ],
  },
  {
    id: '教师范围只看作品上的班级快照，不回查成员现班级',
    patches: [{ file: 'lib/project-auth.ts', find: '  return row?.class_id ?? null;\n', replace: '  return null;\n' }],
  },
  {
    id: '精选不检查管理员身份',
    patches: [
      {
        file: 'app/api/projects/[id]/route.ts',
        find: "      if (!ctx.isAdmin) {\n        return NextResponse.json({ success: false, error: '仅管理员可设置精选推荐' }, { status: 401 });\n      }\n",
        replace: '',
      },
    ],
  },
  {
    id: '只有班级没有作者的作品，凭编号就能当成自己的',
    patches: [
      {
        file: 'lib/projects.ts',
        find: '  if (project.memberId || project.classId) {\n    return Boolean(project.memberId && project.memberId === ctx.memberId);\n',
        replace: '  if (project.memberId) {\n    return Boolean(project.memberId && project.memberId === ctx.memberId);\n',
      },
    ],
  },
];

// ---------- 测试数据 ----------

const ALL_IDS = [
  '01_seed',
  '02_legacy_public',
  '03_legacy_private',
  '04_A_public',
  '05_A_private',
  '06_B_public',
  '07_B_private',
  '08_C_public',
  '09_C_private',
  '10_D_public_noclass',
  '11_E_private_noclass',
  '12_classonly_private',
];

function seedProjects() {
  const now = Date.now();
  const base = (over) => ({
    id: over.id,
    title: over.id,
    description: '',
    author: over.id,
    authorId: 'stu_anon',
    code: '<!DOCTYPE html><html><body>demo</body></html>',
    category: 'game',
    tags: [],
    createdAt: now - 100000,
    updatedAt: now,
    likes: 0,
    views: 1,
    featured: false,
    ...over,
  });
  const sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');
  // 登录成员上传的作品都带密钥哈希（12-04 之后上传必带），只有更早的旧匿名作品没有
  return [
    base({ id: '01_seed', authorId: 'system_seed_1', isPublic: true, featured: true }),
    base({ id: '02_legacy_public', authorId: 'stu_OLDBROWSER', isPublic: true }),
    base({ id: '03_legacy_private', authorId: 'stu_B_BROWSER', isPublic: false, ownerSecretHash: sha256('SECRET_B') }),
    base({ id: '04_A_public', authorId: 'stu_A_BROWSER', memberId: 'A', classId: 'c1', isPublic: true, ownerSecretHash: sha256('SECRET_A') }),
    base({ id: '05_A_private', authorId: 'stu_A_BROWSER', memberId: 'A', classId: 'c1', isPublic: false, ownerSecretHash: sha256('SECRET_A') }),
    base({ id: '06_B_public', authorId: 'stu_B_BROWSER', memberId: 'B', classId: 'c1', isPublic: true, ownerSecretHash: sha256('SECRET_B') }),
    base({ id: '07_B_private', authorId: 'stu_B_BROWSER', memberId: 'B', classId: 'c1', isPublic: false, ownerSecretHash: sha256('SECRET_B') }),
    base({ id: '08_C_public', authorId: 'stu_C_BROWSER', memberId: 'C', classId: 'c2', isPublic: true, ownerSecretHash: sha256('SECRET_C') }),
    base({ id: '09_C_private', authorId: 'stu_C_BROWSER', memberId: 'C', classId: 'c2', isPublic: false, ownerSecretHash: sha256('SECRET_C') }),
    base({ id: '10_D_public_noclass', authorId: 'stu_D_BROWSER', memberId: 'D', classId: null, isPublic: true, ownerSecretHash: sha256('SECRET_D') }),
    // 有 memberId、没有班级快照的私有作品：带班教师要靠回查成员现班级才能看到（本地模式的学生、认领时没带班级）
    base({ id: '11_E_private_noclass', authorId: 'stu_E_BROWSER', memberId: 'E', classId: null, isPublic: false, ownerSecretHash: sha256('SECRET_E') }),
    // 只有班级、没有作者的私有作品：现有写入路径产生不了，留一条守住"凭浏览器编号不能当成自己的"
    base({ id: '12_classonly_private', authorId: 'stu_NOBODY', classId: 'c1', isPublic: false }),
  ];
}

const STUDENT_A = { sub: 'A', username: 'a', role: 'student', classIds: ['c1'] };
const VIEWERS = {
  A: { label: '学生A（作者本人，原浏览器）', session: STUDENT_A, headers: { 'x-author-id': 'stu_A_BROWSER' } },
  A2: { label: '学生A（换一台电脑登录）', session: STUDENT_A, headers: {} },
  B: { label: '学生B（与A同班）', session: { sub: 'B', username: 'b', role: 'student', classIds: ['c1'] }, headers: { 'x-author-id': 'stu_B_BROWSER', 'x-owner-secret': 'SECRET_B' } },
  B2: { label: '学生B（换一台电脑登录）', session: { sub: 'B', username: 'b', role: 'student', classIds: ['c1'] }, headers: {} },
  C: { label: '学生C（外班 c2）', session: { sub: 'C', username: 'c', role: 'student', classIds: ['c2'] }, headers: { 'x-author-id': 'stu_C_BROWSER' } },
  // 学生 E 在 c1 班，但作品上没有班级快照
  E: { label: '学生E（作品无班级快照）', session: { sub: 'E', username: 'e', role: 'student', classIds: ['c1'] }, headers: { 'x-author-id': 'stu_E_BROWSER', 'x-owner-secret': 'SECRET_E' } },
  // 冒用者：伪造别人的浏览器编号请求头，想把手伸向别人的作品
  FORGER: { label: '冒用者（伪造别人的浏览器编号）', session: { sub: 'F', username: 'f', role: 'student', classIds: ['c9'] }, headers: { 'x-author-id': 'stu_NOBODY' } },
  // 冒用示范作品的固定编号
  SEEDFORGER: { label: '冒用者（伪造示范作品的编号）', session: { sub: 'G', username: 'g', role: 'student', classIds: ['c9'] }, headers: { 'x-author-id': 'system_seed_1' } },
  // 没有任何带班关系的教师
  T9: { label: '教师T9（没有带班）', session: { sub: 'T9', username: 't9', role: 'teacher', classIds: [] }, headers: {} },
  T1: { label: '教师T1（带 c1 班）', session: { sub: 'T1', username: 't1', role: 'teacher', classIds: ['c1'] }, headers: {} },
  T2: { label: '教师T2（不带 c1 班）', session: { sub: 'T2', username: 't2', role: 'teacher', classIds: ['c9'] }, headers: {} },
  ROOT: { label: '超级管理员', session: { sub: 'S', username: 's', role: 'superadmin', classIds: [] }, headers: {} },
  // JWT 仍有效、但成员已被停用或被平台删除：getSession 返回 null。带着别人的浏览器凭证也不该看到任何作品
  GHOST: { label: '无有效会话', session: null, headers: { 'x-author-id': 'stu_B_BROWSER', 'x-owner-secret': 'SECRET_B' } },
};

// 设计文档第 2 节的规则表
const PUBLIC_ALL = ['01', '02', '04', '06', '08', '10']; // 所有已登录成员都能看到的公开作品
const EXPECT_LIST = {
  A: [...PUBLIC_ALL, '05'],
  A2: [...PUBLIC_ALL, '05'],
  B: [...PUBLIC_ALL, '03', '07'],
  B2: [...PUBLIC_ALL, '07'],
  C: [...PUBLIC_ALL, '09'],
  E: [...PUBLIC_ALL, '11'],
  FORGER: PUBLIC_ALL,
  SEEDFORGER: PUBLIC_ALL,
  T1: [...PUBLIC_ALL, '05', '07', '11', '12'],
  T2: PUBLIC_ALL,
  T9: PUBLIC_ALL,
  ROOT: ALL_IDS.map((id) => id.slice(0, 2)),
  GHOST: [],
};
const EXPECT_OWNER = {
  A: ['04', '05'],
  A2: ['04', '05'],
  B: ['03', '06', '07'],
  B2: ['06', '07'],
  C: ['08', '09'],
  E: ['11'],
  FORGER: [],
  SEEDFORGER: [],
  T1: [],
  T2: [],
  T9: [],
  ROOT: [],
  GHOST: [],
};
const EXPECT_MANAGE = {
  A: ['04', '05'],
  A2: ['04', '05'],
  B: ['03', '06', '07'],
  B2: ['06', '07'],
  C: ['08', '09'],
  E: ['11'],
  FORGER: [],
  SEEDFORGER: [],
  T1: [],
  T2: [],
  T9: [],
  ROOT: ALL_IDS.map((id) => id.slice(0, 2)),
  GHOST: [],
};
const EXPECT_DETAIL = [
  ['B', '04', 200],
  ['B', '05', 403],
  ['B', '07', 200],
  ['C', '04', 200],
  ['C', '05', 403],
  ['C', '09', 200],
  ['A2', '05', 200],
  ['A', '07', 403],
  ['E', '11', 200],
  ['T1', '05', 200],
  ['T1', '09', 403],
  ['T1', '11', 200],
  ['T1', '12', 200],
  ['T2', '04', 200],
  ['T2', '05', 403],
  ['T2', '09', 403],
  ['T2', '11', 403],
  ['FORGER', '04', 200],
  ['FORGER', '12', 403],
  ['ROOT', '09', 200],
  ['ROOT', '12', 200],
  ['GHOST', '01', 403],
  ['GHOST', '03', 403],
  ['GHOST', '04', 403],
];
const EXPECT_MANAGE_CALLS = [
  // [登录者, 请求, 作品, 期望状态码]。自上而下顺序执行，成功的调用会改动测试数据
  ['C', 'FEATURE', '04', 401],
  ['FORGER', 'FEATURE', '04', 401],
  ['SEEDFORGER', 'PATCH', '01', 403],
  ['SEEDFORGER', 'DELETE', '01', 403],
  ['GHOST', 'FEATURE', '04', 401],
  ['T1', 'FEATURE', '05', 400],
  ['T1', 'FEATURE', '04', 200],
  ['A', 'PATCH', '04', 200],
  ['B', 'PATCH', '04', 403],
  ['T1', 'PATCH', '04', 403],
  ['FORGER', 'PATCH', '12', 403],
  ['GHOST', 'PATCH', '07', 403],
  ['GHOST', 'DELETE', '07', 403],
  ['GHOST', 'PATCH', '03', 403],
  ['GHOST', 'DELETE', '03', 403],
  ['ROOT', 'PATCH', '07', 200],
  ['C', 'DELETE', '04', 403],
  ['T1', 'DELETE', '04', 403],
  ['B', 'DELETE', '07', 200],
];

// ---------- 构建：拷贝 → （改错）→ 转译 → 改写 require ----------

function buildVariant(repoRoot, workRoot, variantId, patches) {
  const srcDir = path.join(workRoot, variantId, 'src');
  const outDir = path.join(workRoot, variantId, 'out');
  const sources = new Map();
  for (const rel of SOURCE_FILES) {
    // 统一成 LF 再做匹配与转译，语义不变
    sources.set(rel, fs.readFileSync(path.join(repoRoot, rel), 'utf8').replace(/\r\n/g, '\n'));
  }
  for (const patch of patches) {
    const current = sources.get(patch.file);
    const hits = current.split(patch.find).length - 1;
    if (hits !== 1) {
      throw new Error(`变异点没找到或出现 ${hits} 次（${patch.file}），检查脚本需要随代码更新：\n${patch.find}`);
    }
    sources.set(patch.file, current.replace(patch.find, patch.replace));
  }

  const ts = createRequire(path.join(repoRoot, 'package.json'))('typescript');
  for (const [rel, text] of sources) {
    const outPath = path.join(outDir, rel.replace(/\.ts$/, '.js'));
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const emitted = ts.transpileModule(text, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true },
      fileName: rel,
    }).outputText;
    fs.writeFileSync(outPath, rewriteRequires(emitted, outDir));
  }
  for (const [name, code] of Object.entries(STUB_MODULES)) {
    const stubPath = path.join(outDir, 'stubs', `${name.replace(/\//g, '__')}.js`);
    fs.mkdirSync(path.dirname(stubPath), { recursive: true });
    fs.writeFileSync(stubPath, code);
  }
  return outDir;
}

function rewriteRequires(code, outDir) {
  const stubFile = (name) => path.join(outDir, 'stubs', `${name.replace(/\//g, '__')}.js`);
  return code.replace(/require\((['"])(@\/[^'"]+|next\/[^'"]+|jszip)\1\)/g, (whole, _quote, spec) => {
    if (spec.startsWith('@/lib/')) {
      const libName = spec.slice('@/lib/'.length);
      if (Object.prototype.hasOwnProperty.call(STUB_MODULES, `lib/${libName}`)) {
        return `require(${JSON.stringify(stubFile(`lib/${libName}`))})`;
      }
      return `require(${JSON.stringify(path.join(outDir, 'lib', `${libName}.js`))})`;
    }
    if (Object.prototype.hasOwnProperty.call(STUB_MODULES, spec)) {
      return `require(${JSON.stringify(stubFile(spec))})`;
    }
    throw new Error(`check-project-visibility: 没有映射的依赖 ${spec}，请把它加进 SOURCE_FILES 或 STUB_MODULES`);
  });
}

// ---------- 执行 ----------

function loadWorld(outDir, dataDir) {
  // lib/projects.ts 在加载时读取 DATA_DIR，必须先设好再 require
  process.env.DATA_DIR = dataDir;
  fs.rmSync(dataDir, { recursive: true, force: true });
  fs.mkdirSync(dataDir, { recursive: true });
  const req = createRequire(path.join(outDir, 'package.json'));
  const db = req('./stubs/lib__db.js');
  const session = req('./stubs/lib__session.js');
  const server = req('./stubs/next__server.js');
  // 成员的班级与授课关系（对应 lib/db.ts 的 members.class_id / class_teachers）
  Object.assign(db.__state.memberClass, { A: 'c1', B: 'c1', C: 'c2', D: null, E: 'c1', F: 'c9' });
  Object.assign(db.__state.teaching, { A: ['c1'], B: ['c1'], C: ['c2'], E: ['c1'], F: ['c9'], T1: ['c1'], T2: ['c9'] });
  return {
    dataDir,
    session,
    server,
    lib: req('./lib/projects.js'),
    list: req('./app/api/projects/route.js'),
    detail: req('./app/api/projects/[id]/route.js'),
    like: req('./app/api/projects/[id]/like/route.js'),
    shot: req('./app/api/projects/[id]/screenshots/[file]/route.js'),
    exportAll: req('./app/api/projects/export/route.js'),
    zipStub: req('./stubs/jszip.js'),
  };
}

const short = (ids) => ids.map((id) => id.slice(0, 2)).sort();
const sameSet = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());

function resetProjects(world) {
  fs.writeFileSync(path.join(world.dataDir, 'projects.json'), JSON.stringify(seedProjects(), null, 2));
}

function request(world, viewer, url, init = {}) {
  return new world.server.NextRequest(url, {
    ...init,
    headers: { ...(viewer.headers || {}), ...(init.headers || {}) },
  });
}

async function as(world, viewer, fn) {
  world.session.__state.session = viewer.session;
  return fn();
}

async function listFor(world, viewer, query = '') {
  const res = await as(world, viewer, () => world.list.GET(request(world, viewer, `http://x/api/projects${query}`)));
  const data = await res.json();
  return { res, data, projects: data.projects || [] };
}

async function runAssertions(world) {
  const failures = [];
  const passed = [];
  const check = (ok, message) => (ok ? passed.push(message) : failures.push(message));

  // 1. 列表：谁能看到什么
  resetProjects(world);
  const listCache = {};
  for (const [key, viewer] of Object.entries(VIEWERS)) {
    const { res, projects } = await listFor(world, viewer, '?sort=newest');
    listCache[key] = projects;
    check(res.status === 200, `${viewer.label}：列表接口应返回 200，实际 ${res.status}`);
    check(
      sameSet(short(projects.map((p) => p.id)), EXPECT_LIST[key]),
      `${viewer.label}：列表可见作品应为 [${EXPECT_LIST[key].join(' ')}]，实际 [${short(projects.map((p) => p.id)).join(' ')}]`
    );
    check(
      sameSet(short(projects.filter((p) => p.isOwner).map((p) => p.id)), EXPECT_OWNER[key]),
      `${viewer.label}：isOwner 应为 [${EXPECT_OWNER[key].join(' ')}]，实际 [${short(projects.filter((p) => p.isOwner).map((p) => p.id)).join(' ')}]`
    );
    check(
      sameSet(short(projects.filter((p) => p.canManage).map((p) => p.id)), EXPECT_MANAGE[key]),
      `${viewer.label}：canManage 应为 [${EXPECT_MANAGE[key].join(' ')}]，实际 [${short(projects.filter((p) => p.canManage).map((p) => p.id)).join(' ')}]`
    );
    // authorId 是旧匿名作品的归属凭证，只能下发给作者本人与超管
    const leaked = projects.filter((p) => p.authorId !== undefined && !p.isOwner && viewer.session?.role !== 'superadmin');
    check(leaked.length === 0, `${viewer.label}：不应拿到别人的 authorId，实际泄露 [${short(leaked.map((p) => p.id)).join(' ')}]`);
    const secretLeak = projects.filter((p) => 'ownerSecretHash' in p);
    check(secretLeak.length === 0, `${viewer.label}：不应拿到 ownerSecretHash`);
    check(
      res.headers.get('cache-control') === 'private, no-store',
      `${viewer.label}：列表响应应带 Cache-Control: private, no-store，实际 ${res.headers.get('cache-control')}`
    );
  }
  const ghost = listCache.GHOST;
  check(ghost.length === 0, '无有效会话：列表应为空');
  // 断言在变异后的代码上也要能跑完，找不到作品时按空对象处理
  const pick = (who, id) => listCache[who].find((p) => p.id === id) || {};
  check(!('authorId' in pick('B', '04_A_public')), '同班学生：不应拿到 A 的公开作品的 authorId');
  check('authorId' in pick('A', '04_A_public'), '作者本人：应拿到自己作品的 authorId');
  check('authorId' in pick('ROOT', '04_A_public'), '超管：应拿到 authorId（后台合并旧作品要用）');

  // 2. 详情 / 截图 / 点赞 与列表同一套判定
  for (const [who, id, expected] of EXPECT_DETAIL) {
    const viewer = VIEWERS[who];
    const fullId = ALL_IDS.find((x) => x.startsWith(id));
    const params = { params: Promise.resolve({ id: fullId }) };
    const detail = await as(world, viewer, () => world.detail.GET(request(world, viewer, `http://x/api/projects/${fullId}`), params));
    const like = await as(world, viewer, () => world.like.POST(request(world, viewer, `http://x/api/projects/${fullId}/like`), params));
    const shot = await as(world, viewer, () =>
      world.shot.GET(request(world, viewer, `http://x/api/projects/${fullId}/screenshots/step-1.png`), {
        params: Promise.resolve({ id: fullId, file: 'step-1.png' }),
      })
    );
    const allowed = expected === 200;
    check(
      detail.status === expected,
      `${viewer.label} 取 ${id} 详情应为 ${expected}，实际 ${detail.status}`
    );
    check(like.status === expected, `${viewer.label} 给 ${id} 点赞应为 ${expected}，实际 ${like.status}`);
    check(
      shot.status === (allowed ? 404 : 403),
      `${viewer.label} 取 ${id} 截图应为 ${allowed ? '404（测试数据没有截图文件）' : '403'}，实际 ${shot.status}`
    );
    if (detail.status === 200) {
      const data = await detail.json();
      check(
        data.project?.isOwner === EXPECT_OWNER[who].includes(id),
        `${viewer.label} 取 ${id} 详情里的 isOwner 应为 ${EXPECT_OWNER[who].includes(id)}`
      );
      check(
        data.project?.canManage === EXPECT_MANAGE[who].includes(id),
        `${viewer.label} 取 ${id} 详情里的 canManage 应为 ${EXPECT_MANAGE[who].includes(id)}`
      );
      // authorId 只给作者本人与超管；密钥哈希任何人都拿不到
      const shouldGetAuthorId = EXPECT_OWNER[who].includes(id) || who === 'ROOT';
      check(
        ('authorId' in (data.project || {})) === shouldGetAuthorId,
        `${viewer.label} 取 ${id} 详情：authorId ${shouldGetAuthorId ? '应' : '不应'}下发`
      );
      check(Boolean(data.project) && !('ownerSecretHash' in data.project), `${viewer.label} 取 ${id} 详情：不应拿到 ownerSecretHash`);
      check(
        detail.headers.get('cache-control') === 'private, no-store',
        `${viewer.label} 取 ${id} 详情响应应带 Cache-Control: private, no-store`
      );
    }
  }

  // 3. 改共享 / 删除 只有作者本人和超管可以
  resetProjects(world);
  // 3. 改共享 / 删除 / 设精选：各归其人
  resetProjects(world);
  for (const [who, method, id, expected] of EXPECT_MANAGE_CALLS) {
    const viewer = VIEWERS[who];
    const fullId = ALL_IDS.find((x) => x.startsWith(id));
    const params = { params: Promise.resolve({ id: fullId }) };
    const patchBody = method === 'FEATURE' ? { action: 'toggle_featured' } : { action: 'set_visibility', isPublic: false };
    const res =
      method === 'DELETE'
        ? await as(world, viewer, () => world.detail.DELETE(request(world, viewer, `http://x/api/projects/${fullId}`, { method: 'DELETE' }), params))
        : await as(
            world,
            viewer,
            () =>
              world.detail.PATCH(
                request(world, viewer, `http://x/api/projects/${fullId}`, {
                  method: 'PATCH',
                  body: JSON.stringify(patchBody),
                }),
                params
              )
          );
    check(res.status === expected, `${viewer.label} ${method} ${id} 应为 ${expected}，实际 ${res.status}`);
    if (method === 'PATCH' && expected === 200) {
      const data = await res.json();
      check(Boolean(data.project) && !('ownerSecretHash' in data.project), `${viewer.label} 改 ${id} 共享的响应：不应有 ownerSecretHash`);
      const shouldGetAuthorId = EXPECT_OWNER[who].includes(id) || who === 'ROOT';
      check(
        ('authorId' in (data.project || {})) === shouldGetAuthorId,
        `${viewer.label} 改 ${id} 共享的响应：authorId ${shouldGetAuthorId ? '应' : '不应'}下发`
      );
    }
  }
  check(world.lib.getProjectById('04_A_public')?.isPublic === false, '作者把作品转为私有后：落库为私有');
  check(world.lib.getProjectById('04_A_public')?.featured === false, '作者把作品转为私有后：精选自动取消');

  // 4. 上传：公开的作品立刻进别人的广场；归属由登录会话决定，不信任请求体里的 authorId
  resetProjects(world);
  const upload = (who, body) =>
    as(world, VIEWERS[who], () =>
      world.list.POST(
        request(world, VIEWERS[who], 'http://x/api/projects', {
          method: 'POST',
          body: JSON.stringify({
            title: '新作品',
            author: '署名',
            authorId: VIEWERS[who].headers?.['x-author-id'] || 'anonymous',
            ownerSecret: VIEWERS[who].headers?.['x-owner-secret'],
            code: '<!DOCTYPE html><html><body>new</body></html>',
            category: 'game',
            ...body,
          }),
        })
      )
    );
  const pubRes = await upload('A', { title: 'A的公开新作品', isPublic: true });
  const pubData = await pubRes.json();
  check(pubRes.status === 200 && pubData.success, `A 上传公开作品应成功，实际 ${pubRes.status}`);
  check(pubData.project?.isOwner === true && pubData.project?.canManage === true, 'A 上传公开作品：返回里 isOwner/canManage 应为 true');
  check(pubData.project?.memberId === 'A' && pubData.project?.isPublic === true, 'A 上传公开作品：服务端应写入 memberId 并保持公开');
  check('authorId' in pubData.project && !('ownerSecretHash' in pubData.project), 'A 上传公开作品：返回里有自己的 authorId，没有 ownerSecretHash');
  const pubId = pubData.project?.id;
  const listB = await listFor(world, VIEWERS.B, '?sort=newest');
  check(listB.projects.some((p) => p.id === pubId), 'A 上传公开作品后：同班学生 B 的列表里应能看到它');
  check(listB.projects.every((p) => p.id !== pubId || p.canManage === false), 'B 对 A 的新作品：canManage 应为 false');
  const privRes = await upload('A', { title: 'A的私有新作品', isPublic: false });
  const privId = (await privRes.json()).project?.id;
  const listB2 = await listFor(world, VIEWERS.B, '?sort=newest');
  const listA = await listFor(world, VIEWERS.A2, '?sort=newest');
  const listT1 = await listFor(world, VIEWERS.T1, '?sort=newest');
  check(!listB2.projects.some((p) => p.id === privId), 'A 上传私有作品后：同班学生 B 看不到它');
  check(listA.projects.some((p) => p.id === privId && p.isOwner), 'A 上传私有作品后：A 换设备登录也能在自己的列表里看到它');
  check(listT1.projects.some((p) => p.id === privId), 'A 上传私有作品后：带班教师 T1 能看到它');
  const forgedRes = await upload('B', { title: 'B冒用A的编号', isPublic: false, authorId: 'stu_A_BROWSER' });
  const forged = (await forgedRes.json()).project || {};
  check(forged.memberId === 'B' && forged.isOwner === true, 'B 冒用 A 的浏览器编号上传：归属仍是 B（看登录会话）');
  check(forged.authorId === 'stu_A_BROWSER' && !('ownerSecretHash' in forged), 'B 冒用 A 的编号上传：authorId 只回给上传者本人，ownerSecretHash 不下发');
  const listA3 = await listFor(world, VIEWERS.A, '?sort=newest');
  check(!listA3.projects.some((p) => p.id === forged.id), 'B 冒用 A 的编号上传的私有作品：A 看不到');
  // 列表接口的 visibility=public（首页角标用）只数公开作品
  const pubOnly = await listFor(world, VIEWERS.A, '?visibility=public');
  check(
    pubOnly.data.total === pubOnly.projects.length && pubOnly.projects.every((p) => p.isPublic !== false),
    'visibility=public：返回的应全部是公开作品'
  );
  check(!pubOnly.projects.some((p) => p.id === privId), 'visibility=public：不含 A 自己的私有作品');
  // 没有有效会话不能上传：否则会产出一条不属于任何人的公开作品
  const countBefore = world.lib.getAllProjects().length;
  const ghostUpload = await upload('GHOST', { title: '无会话上传', isPublic: true });
  check(ghostUpload.status === 401, `无有效会话上传作品应 401，实际 ${ghostUpload.status}`);
  check(world.lib.getAllProjects().length === countBefore, '无有效会话上传：不应落库');

  // 5. 导出接口与广场同一套规则
  resetProjects(world);
  const exportIds = async (who, query) => {
    let names = [];
    const original = world.zipStub.prototype.generateAsync;
    world.zipStub.prototype.generateAsync = function () {
      names = this.names.slice();
      return original.call(this);
    };
    try {
      const res = await as(world, VIEWERS[who], () => world.exportAll.GET(request(world, VIEWERS[who], `http://x/api/projects/export${query}`)));
      await res.arrayBuffer().catch(() => null);
      const files = res.status === 200 ? names.filter((n) => /^作品集\/\d+_/.test(n)).map((n) => ALL_IDS.find((id) => n.endsWith(`_${id}.html`))).filter(Boolean) : [];
      return { status: res.status, ids: files };
    } finally {
      world.zipStub.prototype.generateAsync = original;
    }
  };
  // 不带参数 = 调用者能看到的全部；带 includePrivate=true（后台按钮）= 教师只取本班学生的作品（含私有），
  // 与后台「社团学生作品归档」列表同口径，所以不带班级的示范作品和旧匿名作品不在其中。
  // 学生带不带这个参数结果一样（学生没有"本班"概念）
  const EVERYONE = ALL_IDS.map((id) => id.slice(0, 2));
  const expectExport = {
    'B ': ['01', '02', '03', '04', '06', '07', '08', '10'],
    'B ?includePrivate=true': ['01', '02', '03', '04', '06', '07', '08', '10'],
    'C ': ['01', '02', '04', '06', '08', '09', '10'],
    'E ': ['01', '02', '04', '06', '08', '10', '11'],
    'T1 ': ['01', '02', '04', '05', '06', '07', '08', '10', '11', '12'],
    'T1 ?includePrivate=true': ['04', '05', '06', '07', '11', '12'],
    'T2 ': ['01', '02', '04', '06', '08', '10'],
    'T2 ?includePrivate=true': [],
    'T9 ': ['01', '02', '04', '06', '08', '10'],
    'T9 ?includePrivate=true': [],
    'ROOT ': EVERYONE,
    'ROOT ?includePrivate=true': EVERYONE,
    'GHOST ': [],
  };
  // 个别身份的导出应直接给出明确状态码，而不是一个空包
  const expectExportStatus = { 'T9 ?includePrivate=true': 400 };
  for (const key of Object.keys(expectExport)) {
    const [who, query] = key.split(' ');
    const exported = await exportIds(who, query || '');
    const ids = short(exported.ids);
    check(
      sameSet(ids, expectExport[key]),
      `${VIEWERS[who].label} 导出（参数 ${query || '无'}）应含 [${expectExport[key].join(' ')}]，实际 [${ids.join(' ')}]`
    );
    if (expectExportStatus[key] !== undefined) {
      check(exported.status === expectExportStatus[key], `${VIEWERS[who].label} 导出（参数 ${query || '无'}）应返回 ${expectExportStatus[key]} 并说明原因，实际 ${exported.status}`);
    }
  }

  // 6. 旧作品认领：示范作品不能被认领；带密钥的旧作品必须密钥也对
  resetProjects(world);
  const lib = world.lib;
  check(lib.claimProjectsForMember({ memberId: 'X', classId: 'c9', authorId: 'system_seed_1' }) === 0, '认领：用示范作品的编号不应认领到任何作品');
  check(lib.getProjectById('01_seed')?.memberId === undefined, '认领：示范作品不应被绑定 memberId');
  check(
    lib.claimProjectsForMember({ memberId: 'B', classId: 'c1', authorId: 'stu_B_BROWSER', ownerSecret: 'WRONG' }) === 0,
    '认领：带密钥的旧作品，密钥不对不应认领'
  );
  check(
    lib.claimProjectsForMember({ memberId: 'B', classId: 'c1', authorId: 'stu_B_BROWSER', ownerSecret: 'SECRET_B' }) === 1,
    '认领：原浏览器编号加正确密钥应认领到 1 条旧作品'
  );
  check(lib.getProjectById('03_legacy_private')?.memberId === 'B', '认领：旧私有作品应绑定到当前成员');
  const listB3 = await listFor(world, VIEWERS.B2, '?sort=newest');
  check(listB3.projects.some((p) => p.id === '03_legacy_private' && p.isOwner), '认领后：B 换设备登录也能看到并管理自己的旧私有作品');
  const listC3 = await listFor(world, VIEWERS.C, '?sort=newest');
  check(!listC3.projects.some((p) => p.id === '03_legacy_private'), '认领后：外班学生仍然看不到这条旧私有作品');

  return { failures, passed };
}

// ---------- 入口 ----------

function parseArgs(argv) {
  const options = { mutants: true, repo: null };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--no-mutants') options.mutants = false;
    else if (argv[i] === '--repo') options.repo = path.resolve(argv[i + 1] || '');
  }
  return options;
}

async function main() {
  const scriptDir = path.dirname(fileURLToPath(import.meta.url));
  const options = parseArgs(process.argv.slice(2));
  const repoRoot = options.repo || path.resolve(scriptDir, '..');
  const workRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'vibecode-visibility-'));
  const broken = [];
  try {
    const realOut = buildVariant(repoRoot, workRoot, 'real', []);
    const real = await runAssertions(loadWorld(realOut, path.join(workRoot, 'real', 'data')));
    console.log(`真实代码：${real.passed.length} 条断言通过，${real.failures.length} 条失败`);
    for (const message of real.failures) {
      console.log(`  ✗ ${message}`);
    }
    if (real.failures.length > 0) broken.push('真实代码未通过全部断言');

    if (options.mutants) {
      for (const mutant of MUTANTS) {
        const outDir = buildVariant(repoRoot, workRoot, `mutant-${MUTANTS.indexOf(mutant)}`, mutant.patches);
        const result = await runAssertions(loadWorld(outDir, path.join(workRoot, `mutant-${MUTANTS.indexOf(mutant)}`, 'data')));
        if (result.failures.length === 0) {
          console.log(`  ✗ 变异「${mutant.id}」后断言全部通过——检查太弱`);
          broken.push(`变异「${mutant.id}」没有被检查出来`);
        } else {
          console.log(`  ✓ 变异「${mutant.id}」被 ${result.failures.length} 条断言拦下，例如：${result.failures[0]}`);
        }
      }
    }

    if (broken.length > 0) {
      console.log(`\n检查未通过：\n  - ${broken.join('\n  - ')}`);
      process.exitCode = 1;
    } else {
      console.log(`\n检查通过${options.mutants ? `（含 ${MUTANTS.length} 项变异测试）` : ''}。界面上的页签、按钮与试玩预览仍需教师机用真实账号验收。`);
    }
  } finally {
    fs.rmSync(workRoot, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error('\n[检查脚本自身出错]', error);
  process.exitCode = 2;
});
