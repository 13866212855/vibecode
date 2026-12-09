/**
 * Prompt Enhancer & Task Decomposer for High School Vibe Coding
 * 
 * 作用：将学生的自然语言需求转化为结构清晰、体验饱满、充分利用沙箱预装超能力（免编译音效合成、精确触控坐标、粒子特效）的专业前端代码。
 * 核心原则：严格尊重学生需求的主体、数量与场景类型，绝不强制添加不相干的消除逻辑或波次敌人，确保物理模拟、动画和游戏永不崩溃、永不留空。
 */

import type { AgentSkillDetail } from '@/lib/skills-types';
import { formatSkillsForPromptContext } from '@/lib/skills';
import type { UserAgentSettings } from '@/lib/user-settings';

interface EnhanceOptions {
  modelName?: string;
  isMultiTurn?: boolean;
  previousAssistantMsg?: string;
  agentPreferences?: UserAgentSettings;
  activeSkills?: AgentSkillDetail[];
  userRole?: 'student' | 'teacher' | 'superadmin';
  hasImages?: boolean;
}

function buildAgentContextBlock(options: EnhanceOptions): string {
  const sections: string[] = [];
  const prefs = options.agentPreferences;
  const isTeachingRole = options.userRole === 'teacher' || options.userRole === 'superadmin';

  sections.push(
    `【沙箱内置 AI 生成与多模态图像视觉识别超能力】：
- 沙箱已内置免密钥、自动鉴权的多模态 AI 接口，**同时支持文本生成与图像视觉识别 / OCR（手写识别、涂鸦识别、上传图片分析、物体/题目识别）**：
  1. 文本生成：\`await window.askAI(prompt, { systemPrompt, temperature, maxTokens })\`（别名 \`window.generateText\`，返回字符串）。
  2. 图像视觉识别（OCR/看图首选）：\`await window.analyzeImage(imageOrCanvas, prompt, { systemPrompt, temperature, maxTokens })\`（别名 \`window.recognizeImage\`）。第一个参数可直接传 \`<canvas>\` DOM 元素、\`<img>\`、\`File\`、\`data:image/...\` Base64 或图片数组，底层自动压缩编码并调用多模态视觉模型！也可调用 \`await window.askAI(prompt, { images: [imageOrCanvas], ... })\`。
- **严禁误判**：沙箱 **100% 支持视觉图像识别**！绝不允许在代码注释、提示或界面中声称“沙箱不支持图像识别/OCR”而阉割识别功能，也绝不允许把 Base64 字符串当作纯文本拼进 prompt！
- 凡包含“一键生成”“识别”“OCR”“手写转文字”“生成”“AI创作”等按钮的功能，必须可靠绑定点击事件并直接调用 \`await window.analyzeImage(...)\` 或 \`await window.askAI(...)\`：点击后须立即展示加载中状态，将结果渲染到面板，并用 try/catch 清晰展示异常，绝对严禁点击无反应、静默 return 或弹窗索要 API Key！
- 权限隔离铁律：当前沙箱环境变量 \`window.__VIBE_CAN_CONFIGURE_MODEL__\` 为 \`${isTeachingRole ? 'true' : 'false'}\`。${
      isTeachingRole
        ? '仅教师/管理员可见默认模型参数调节入口；绝不可在未配置本地 Key 时显示“未配置”，默认可直接通过 window.askAI / window.analyzeImage 运行。'
        : '当前为学生端运行环境，绝对禁止渲染“未配置”徽标、API Key 输入弹窗或大模型参数配置界面！所有 AI 与图像识别功能默认就绪，直接使用 window.askAI / window.analyzeImage 即可。'
    }`
  );

  if (prefs) {
    const lines: string[] = [];
    if (prefs.creation.codeStyle === 'modular') {
      lines.push('- 代码风格：内部函数与状态对象清晰分层（状态初始化、物理/逻辑更新、渲染绘制、事件绑定各自独立），便于多文件解耦导出。');
    } else if (prefs.creation.codeStyle === 'experimental') {
      lines.push('- 代码风格：在保证 100% 稳定运行的前提下，积极加入富有创意的微交互动效、粒子反馈与视觉细节探索。');
    } else {
      lines.push('- 代码风格：保持单文件代码紧凑精炼、零冗余逻辑，优先保障首屏打开速度与高稳定性。');
    }

    if (prefs.creation.commentLevel === 'tutorial') {
      lines.push('- 注释详略：请在关键算法、物理公式、事件监听和数据结构处编写清晰易懂的高中生教学级中文注释。');
    } else if (prefs.creation.commentLevel === 'minimal') {
      lines.push('- 注释详略：代码保持极简清爽，省略非必要装饰注释，节省输出篇幅。');
    }

    if (prefs.creation.preferredRuntime === 'canvas2d') {
      lines.push('- 技术栈偏好：优先使用 HTML5 `<canvas>` 2D 上下文进行绘制与动画渲染（每帧先清屏重绘）。');
    } else if (prefs.creation.preferredRuntime === 'svg') {
      lines.push('- 技术栈偏好：优先使用高清晰度 `<svg>` 矢量图形与精确坐标变换构建图形与交互元素。');
    } else if (prefs.creation.preferredRuntime === 'dom') {
      lines.push('- 技术栈偏好：优先使用语义化 HTML DOM 元素配合 Tailwind / CSS 动画构建现代交互界面。');
    }

    const effectiveCanvasDark =
      prefs.creation.canvasTheme === 'dark' ||
      (prefs.creation.canvasTheme === 'follow_ui' && prefs.appearance.theme === 'dark');
    if (prefs.creation.canvasTheme === 'light' || (prefs.creation.canvasTheme === 'follow_ui' && prefs.appearance.theme === 'light')) {
      lines.push('- 视觉氛围：采用明亮清爽实验室浅色风格（如柔和浅灰白背景 #f8fafc 配深石板文字 #0f172a 与鲜明高对比主题色），确保文字与图形清晰易读。');
    } else if (effectiveCanvasDark) {
      lines.push('- 视觉氛围：采用深邃极客暗夜风格（如 #090d16 背景配高亮荧光色与高对比度文字）。');
    }

    if (!prefs.sandbox.autoPlaySfx) {
      lines.push('- 音效设置：用户偏好静音创作，除非需求明确要求声音，否则不要主动触发自动音效。');
    }
    if (prefs.sandbox.enhancedTouch) {
      lines.push('- 触控适配：所有按钮与可拖拽热区保持足够点击面积（>= 40px），同时响应 pointer/mouse 与 touch 事件。');
    }

    if (prefs.promptMode.mentorTone === 'socratic') {
      lines.push('- 导师回复语气：请在代码块之后，额外提出 1 个启发学生思考扩展玩法或改进算法的简短思考题。');
    } else if (prefs.promptMode.mentorTone === 'explanatory' || prefs.promptMode.enhanceStrength === 'teaching') {
      lines.push('- 导师回复语气：请在代码块之后，用 2~3 条通俗中文要点讲解本次代码背后的核心原理或知识点。');
    }

    if (lines.length > 0) {
      sections.push(`【学生个人智能体偏好设置】：\n${lines.join('\n')}`);
    }
  }

  if (options.activeSkills && options.activeSkills.length > 0) {
    const formatted = formatSkillsForPromptContext(options.activeSkills);
    if (formatted) {
      sections.push(
        `【本次叠加激活的共享技能包（共 ${options.activeSkills.length} 项，请协同遵守以下技能规范，同时严格确保最终输出唯一完整 <!DOCTYPE html> ... </html> 单代码块可运行）】：\n<active_skills>\n${formatted}\n</active_skills>`
      );
    }
  }

  return sections.length > 0 ? `\n\n${sections.join('\n\n')}` : '';
}

export function enhanceStudentPrompt(originalPrompt: string, options: EnhanceOptions = {}): string {
  const prompt = originalPrompt.trim();
  const modelLabel = 'AI';
  const contextSuffix = buildAgentContextBlock(options);

  // 如果已经包含特定结构化标记，避免重复包装，仅附加本轮技能与偏好上下文
  if (
    prompt.includes('【任务分解与防错指导】') ||
    prompt.includes('【代码构建规范与分解步骤】') ||
    prompt.includes('【极重要防崩溃与完整功能要求】') ||
    prompt.includes('【⚠️ 降级保底重构指令') ||
    prompt.includes('【沙箱原生超能力') ||
    prompt.includes('【多轮迭代修改构建铁律')
  ) {
    return `${prompt}${contextSuffix}`;
  }

  // 0.5 多模态图片/截图分析与视觉辅助编程
  if (options.hasImages) {
    const isDefaultImageOnlyPrompt = prompt === '请分析我发送的图片/截图。';
    const wantsCodeOutput =
      /做一|制作|创建|生成|编写|开发|仿照|复刻|还原|实现一个|修改代码|重写|重构|改成|换成|修复.*代码|修好|帮我改/.test(prompt);
    const wantsPureAnalysis =
      isDefaultImageOnlyPrompt ||
      (!wantsCodeOutput &&
        /分析|看看|怎么回事|原因|解释|识别|提取|读一下|什么意思|哪里错|为什么|问题|诊断|检查|评估|截图/.test(prompt));

    if (wantsPureAnalysis) {
      return `用户发送了图片/截图，并附带需求：“${prompt}”

【${modelLabel} 视觉截图分析与开发协助指引】：
1. 请仔细观察用户上传的图片/截图中的所有细节（包括界面布局、文案、控制台报错堆栈、代码片段、样式异常或图表内容）。
2. 请用清晰、有条理的中文直接回答与分析图片中的内容：
   - 若为报错或异常截图：准确指出错误原因、出错位置与具体的修复步骤；
   - 若为界面/设计稿/效果截图：总结核心交互、视觉布局要点及可改进之处；
   - 若为其他内容（题目、流程图、文档等）：精准提炼关键信息并解答。
3. 仅当用户在提问中明确要求生成或修改网页应用时，才输出唯一的完整 <!DOCTYPE html> ... </html> 单文件代码块；若用户仅需分析解答，直接给出清晰实用的文字分析即可，不必强行输出完整 HTML。${contextSuffix}`;
    }
  }

  // 1. 错误自愈增强 (Auto-Fix Prompt)
  if (
    prompt.includes('抛出异常') ||
    prompt.includes('TypeError') ||
    prompt.includes('ReferenceError') ||
    prompt.includes('SyntaxError') ||
    prompt.includes('报错') ||
    prompt.includes('修复该错误')
  ) {
    return `${prompt}

【导师诊断与修复指引（严禁空函数应付）】：
1. 语法与作用域检查：所有函数在使用前必须先声明并实现，绝对不能出现未定义引用或调用错误。
2. 避免数值异常：所有参与坐标与动画计算的变量必须做好 NaN 防护与除零保护（如 \`Math.hypot(...) || 0.001\`）。
3. 坐标转换纠偏：在 Canvas 点击事件中，请使用内置的 \`const pos = window.getCanvasCoords(canvas, e);\`，避免因视口偏移导致点击无响应。
4. 按钮与 AI 调用自愈：凡涉及“一键生成”“手写/图像识别”等 AI 交互按钮，务必使用 \`addEventListener\` 可靠绑定，直接调用 \`await window.askAI(...)\` 或 \`await window.analyzeImage(canvasOrFile, prompt)\`（严禁把 Base64 拼成纯文本，也不得删除识图功能），不索要本地 API Key、不显示“未配置”，并立刻呈现加载与结果。
5. 动态音效：如需播放声音，直接使用全局内置的 \`window.playSfx('pop'|'hit'|'coin'|'win'|'gameover')\`，无需手写 AudioContext。
6. 请重新输出一个完整的、排版考究、功能饱满且零报错的模块化工程代码。${contextSuffix}`;
  }

  // 2. 降级保底重构增强 (Fallback Rewrite Prompt)
  if (prompt.includes('保底重写') || prompt.includes('稳定版') || prompt.includes('保证运行')) {
    return `${prompt}

【高可靠保底架构指南】：
1. 目标是 100% 能在浏览器跑起来，零报错，严防页面留空！
2. 结构清晰，实体永不消失（小球/物体碰撞反弹，持续运动）。
3. 交互直接：支持鼠标拖拽或按键控制，四壁有刚性碰撞反弹，绝对不会飞出屏幕。
4. 音效直接调用 \`window.playSfx('hit')\` 或 \`window.playSfx('pop')\`。
5. 动画循环每帧第一行必须清屏重绘背景：\`ctx.fillStyle = '#090d16'; ctx.fillRect(0, 0, canvas.width, canvas.height);\`，杜绝残影拉丝。
6. 开箱即动，加载后主循环立即运转。${contextSuffix}`;
  }

  // 2.5 极简生成模式（保留核心单一完整 HTML 输出约束，省略长篇分解指引）
  if (options.agentPreferences?.promptMode.enhanceStrength === 'minimal') {
    const inheritHint = options.isMultiTurn
      ? '请在上一轮完整 HTML 代码的基础上精准修改，绝不丢弃已有主体功能；'
      : '';
    return `学生编程任务需求：“${prompt}”

【极简直接构建要求】：
${inheritHint}直接输出唯一一个从 <!DOCTYPE html> 到 </html> 的完整可运行单文件代码块（样式写于 <style>，逻辑写于 <script>），保证开箱即用、零报错、实现全局函数 window.restart = function() { ... }。${contextSuffix}`;
  }

  // 3. 物理模拟、动画演示与碰撞检测 (Physics & Animation Intent - 最高优先级匹配)
  const isPhysicsOrAnimation =
    prompt.includes('小球') ||
    prompt.includes('碰撞') ||
    prompt.includes('弹性') ||
    prompt.includes('物理') ||
    prompt.includes('重力') ||
    prompt.includes('模拟') ||
    prompt.includes('双摆') ||
    prompt.includes('单摆') ||
    prompt.includes('摆锤') ||
    prompt.includes('运动') ||
    prompt.includes('轨迹') ||
    prompt.includes('动画') ||
    prompt.includes('粒子') ||
    prompt.includes('弹球') ||
    prompt.includes('弹射') ||
    prompt.includes('反弹');

  const isSpecificTwoBalls =
    prompt.includes('两小球') ||
    prompt.includes('两个小球') ||
    prompt.includes('2个小球') ||
    prompt.includes('双球');

  if (isPhysicsOrAnimation) {
    const quantityInstruction = isSpecificTwoBalls
      ? `【实体数量严格保真铁律】：学生明确要求“两个小球”，整张画布中【必须且只能有正好 2 个小球】（例如：小球 A 为璀璨荧光蓝 #38bdf8，小球 B 为暖阳耀金 #fbbf24，赋予立体径向高光渐变与微妙外发光）。严禁擅自生成多个小球或无休止生成！`
      : `【实体数量与形态】：严格根据学生要求生成实体，保持造型圆润、富有光泽与高对比度。`;

    return `学生编程任务需求：“${prompt}”

【${modelLabel} 物理动画与高保真交互构建指南（100% 运行、零报错、开箱即动）】：
你正在指导高中生进行“氛围编程（Vibe Coding）”。请将上述物理动画需求实现为一个高品质、极度稳健、交互流畅的单文件 Web 工程应用。
沙箱已预装关键音效引擎，请严格执行以下物理学与工程规范：

1. ${quantityInstruction}

2. 【物理碰撞闭环与永不留空铁律（严禁小球消失导致黑屏/空屏）】：
   - 【物体永不销毁】：这属于物理模拟/动画演示，两小球相撞是【弹性碰撞反弹】，【绝对不能把小球从数组中删除或销毁】！两球必须在画布与四壁之间持续运动反弹，永远保持画面生动！
   - 【弹性碰撞与动量守恒标准公式】：
     * 距离检测：const dx = b2.x - b1.x; const dy = b2.y - b1.y; const dist = Math.hypot(dx, dy) || 0.001;
     * 碰撞时：if (dist < b1.r + b2.r) {
         // A. 深度防重合纠偏（防止两球黏连陷在一起）
         const overlap = 0.5 * (b1.r + b2.r - dist);
         const nx = dx / dist; const ny = dy / dist;
         b1.x -= nx * overlap; b1.y -= ny * overlap;
         b2.x += nx * overlap; b2.y += ny * overlap;
         // B. 速度矢量交换（标准 2D 完全弹性碰撞）
         const kx = b1.vx - b2.vx; const ky = b1.vy - b2.vy;
         const p = 2 * (nx * kx + ny * ky) / (b1.mass + b2.mass);
         b1.vx -= p * b2.mass * nx; b1.vy -= p * b2.mass * ny;
         b2.vx += p * b1.mass * nx; b2.vy += p * b1.mass * ny;
         // C. 撞击音效与微粒子火花
         try { window.playSfx && window.playSfx('hit'); } catch(e) {}
       }

3. 【画布四壁刚性碰撞约束（防小球飞出屏幕）】：
   在每帧更新中，对小球做四壁边界夹紧（Clamp Bounds）：
   if (ball.x - ball.r < 0) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); try { window.playSfx && window.playSfx('pop'); } catch(e){} }
   if (ball.x + ball.r > canvas.width) { ball.x = canvas.width - ball.r; ball.vx = -Math.abs(ball.vx); try { window.playSfx && window.playSfx('pop'); } catch(e){} }
   if (ball.y - ball.r < 0) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); try { window.playSfx && window.playSfx('pop'); } catch(e){} }
   if (ball.y + ball.r > canvas.height) { ball.y = canvas.height - ball.r; ball.vy = -Math.abs(ball.vy); try { window.playSfx && window.playSfx('pop'); } catch(e){} }

4. 【Canvas 帧刷新与 NaN 数值安全防线】：
   - 动画循环 requestAnimationFrame 每一帧第一步必须先清空重绘画布背景：
     ctx.fillStyle = '#090d16'; ctx.fillRect(0, 0, canvas.width, canvas.height);
   - 检查小球坐标若为 NaN 自动恢复：if (isNaN(ball.x)) ball.x = canvas.width / 2;

5. 【全交互与可控性】：
   - 页面加载后立即启动动画循环（开箱即动，无需等待用户操作）。
   - 允许鼠标点击/手指触屏拖拽任意一个小球并松手甩出（更新初速度）。
   - 顶部悬浮毛玻璃控制面板：提供【Restart 重新开始】按钮，必须绑定到全局函数：
     window.restart = function() { ...重新随机赋给两球初速度与位置... };

6. 【极重要 - 单一完整 HTML 代码块输出（严禁拆分代码块，严禁冗长草稿）】：
   - 必须且只能输出一个从 <!DOCTYPE html> 到 </html> 的完整代码块。
   - 所有样式写在 <style> 内，所有逻辑写在 <script> 内，严禁在代码块外输出大量冗余分析，直接输出标准 \`\`\`html 代码！

请直接输出包含完整动画应用的 HTML 代码。${contextSuffix}`;
  }

  // 4. 多轮迭代修改与增量变更检测 (Multi-Turn Iteration / Color / Style Modification)
  const isModificationIntent =
    options.isMultiTurn &&
    (
      prompt.startsWith('要') ||
      prompt.includes('改成') ||
      prompt.includes('换成') ||
      prompt.includes('变成') ||
      prompt.includes('颜色') ||
      prompt.includes('红') ||
      prompt.includes('蓝') ||
      prompt.includes('绿') ||
      prompt.includes('黄') ||
      prompt.includes('白') ||
      prompt.includes('黑') ||
      prompt.includes('变大') ||
      prompt.includes('变小') ||
      prompt.includes('加个') ||
      prompt.includes('添加') ||
      prompt.includes('修改') ||
      prompt.includes('调整') ||
      prompt.includes('加速') ||
      prompt.includes('减速') ||
      prompt.includes('不要') ||
      (!options.hasImages && prompt.length <= 15)
    );

  if (isModificationIntent) {
    return `学生提出的增量修改需求：“${prompt}”

【${modelLabel} 多轮迭代修改构建铁律（严防代码缺失与页面留空，100% 渲染呈现）】：
学生正在对上一轮已经运行的前端作品提出修改指令（如：“${prompt}”）。
请在上一轮代码的基础上进行精准修改，并严格执行以下要求：

1. 【继承前作全部架构与功能】：
   - 完整保留上一轮代码的所有主体（包括 HTML 画布结构、已有的图形/小球、动画循环、音效、重置按钮等），绝不能丢弃前作逻辑！
   - 精准响应本次修改点：若学生要求颜色修改（如“要红色”），请将填充/边框颜色修改为鲜艳亮色（如高对比度亮红 #ef4444 或耀眼红 #f43f5e），确保在深色背景下醒目清晰！

2. 【极重要 - 单一完整代码块输出（严禁拆分代码块，严禁局部 diff）】：
   - 输出中【必须且只能包含一个唯一的完整 HTML 代码块】（从 <!DOCTYPE html> 到 </html>）。
   - 绝对严禁只输出局部代码片段、CSS 修改补丁或 JS 函数！
   - 绝对严禁将代码拆分为多个单独的代码块！所有样式必须写在 <style> 内，所有逻辑必须写在 <script> 内，全部整合成一个单一的 HTML 代码块，确保沙箱一次性接收并完整运行！

3. 【开箱即画即见（零空白屏铁律）】：
   - 在 <script> 顶部必须立即初始化画布真实尺寸与自适应：
     const canvas = document.getElementById('canvas'); canvas.width = window.innerWidth; canvas.height = window.innerHeight;
   - 页面加载后，修改后的主体必须立刻在画布中央或指定坐标清晰绘制呈现，动画主循环立即持续运转。

4. 【Restart 按钮必须可用】：
   - 必须实现全局函数 window.restart = function() { ... }，点击时清空画布并重新开始运行！

请直接输出包含本次修改的完整 HTML 代码。${contextSuffix}`;
  }

  // 5. 纯静态绘制/画板涂鸦需求定向增强 (Draw Shape / Canvas Whiteboard Intent - 排除动画物理与游戏)
  const isGamePrompt = /游戏|闯关|飞机|贪吃蛇|射击|俄罗斯|消除|对战|迷宫|得分/.test(prompt);
  const isDrawShapeIntent =
    !isGamePrompt &&
    (/画|绘制|线|图形|圆|方|三角|五角星|多边形|彩虹|花|树|房子|涂鸦|画板|画笔/.test(prompt));

  if (isDrawShapeIntent) {
    return `学生编程任务需求：“${prompt}”
（注：若学生输入“兰线”/“兰色”等常见同音字，请准确理解为“蓝线”/“蓝色”，使用高对比度的鲜艳蓝色 #38bdf8 或 #3b82f6 绘制。）

【${modelLabel} 极简健壮图形绘制构建铁律（开箱即显，绝不黑屏，自适应重绘）】：
你正在实现一个精准简洁的图形绘制页面，请保持代码简单、稳健、零报错，严格遵守以下标准：

1. 【开箱即见第一铁律（加载即刻清晰绘制）】：
   - 页面加载后，必须【立刻在画布中央清晰绘制出学生要求的图形】（严禁留空黑屏等待点击才画，也严禁强行添加无关的游戏敌人或弹窗）！
   - 必须先在 \`<body>\` 中放置 \`<canvas id="canvas"></canvas>\`，再在 \`<script>\` 中编写绘制函数 \`draw()\`：
     * 设置全屏背景色（如深邃夜空 \`#090d16\`），再使用高亮鲜明颜色（如荧光蓝 \`#38bdf8\`、线宽 \`4~6px\`、搭配柔和 \`shadowColor / shadowBlur\` 发光效果）绘制主体线条或图形；
     * 立即调用 \`draw()\`，并监听 \`window.addEventListener('resize', draw)\` 确保窗口大小变化时图形自动居中重绘、不会消失！
     * 顶部或底部用精简半透明标签展示作品名称与简单交互提示（例如支持点击/拖拽自定义绘制或调节样式）。

2. 【Restart 按钮必须 100% 灵敏响应】：
   - 定义全局 \`window.restart = function() { draw(); };\` 确保重置按钮有效。

3. 【单一完整 HTML 代码块输出】：
   - 必须且只能输出一个从 \`<!DOCTYPE html>\` 到 \`</html>\` 的完整代码块，所有样式写在 \`<style>\`，所有脚本写在 \`<script>\`，零外部依赖，零报错！

请直接输出完整可运行的 HTML 代码。${contextSuffix}`;
  }

  // 5. 通用需求自动分解引擎 (Task Decomposer)
  return `学生编程任务需求：“${prompt}”

【${modelLabel} 任务分解与高品质构建指南（确保功能饱满、体验惊艳、100% 零报错开箱即用）】：
你正在指导高中生进行“氛围编程（Vibe Coding）”，请将上述需求实现为一个视觉美观、交互丝滑、开箱即用的完整 Web 工程应用。
沙箱已预装关键运行库与超能力，请严格遵循以下架构指导：

步骤一【严格尊重需求主体与数量】：
- 严禁擅自篡改或过度复杂化学生指定的主题与数量。学生要什么就精准实现什么。
- 页面加载后【主循环与动画立即自启动运行】，严禁黑屏等待未知按键！
- 【Canvas 帧刷新第一铁律】：在 requestAnimationFrame 动画循环函数内部，每一帧第一行代码必须清屏重绘背景：
  \`ctx.fillStyle = '#090d16'; ctx.fillRect(0, 0, canvas.width, canvas.height);\` 或 \`ctx.clearRect(0, 0, canvas.width, canvas.height);\`！
  严禁漏写清屏！杜绝残影拉丝。
- Canvas 自适应：\`canvas.width = window.innerWidth; canvas.height = window.innerHeight;\` 并监听 window resize。

步骤二【像素级精准交互（鼠标 + 手机触屏全面支持）】：
- 画布交互获取坐标必须使用沙箱内置的：\`const pos = window.getCanvasCoords(canvas, e);\`（返回 \`{ x, y }\` 真实物理像素坐标），严禁直接使用 \`e.clientX\` 防止点击偏移！
- 无论鼠标移动（mousemove）、点击（click/mousedown）还是移动端触摸（touchstart/touchmove），都给予丝滑响应。

步骤三【声色俱全：沙箱原生音效与粒子超能力】：
- 音效触发：碰撞/打击调用 \`window.playSfx('hit')\`；轻触/消除调用 \`window.playSfx('pop')\`；得分调用 \`window.playSfx('coin')\`；通关或高分调用 \`window.playSfx('win')\` 与 \`window.confetti()\`！
- 沙箱全局已自动解锁 Web Audio 权限，直接调用即可！

步骤四【稳健的闭环与按钮响应铁律】：
- 界面上所有的 Restart / 重新开始按钮所调用的函数，必须明确声明为 \`window.restart = function() { ... }\`，确保点击按钮 100% 触发重置开局！
- 若应用为工具/生成器/识图器（如“教学演示生成器”“手写识别”“看图识字”“出题器”等），右侧/主结果面板加载即展示清晰的示例或引导状态（绝不留大片空白），“一键生成”或“识别”按钮必须直接调用 \`await window.askAI(...)\` 或 \`await window.analyzeImage(canvasOrFile, prompt)\` 并具备加载反馈与完整错误显示（手写/图片识别可直接传 \`canvas\` 或 \`File\`，无需手动拼接 Base64 到文本）。
- 【画布视觉对比度】：Canvas 必须绘制深色或渐变背景（如 #090d16、暗蓝夜空），文本与主体必须高亮显眼，绝不能白底配白字！
- 所有实体在碰撞时若非射击/消除类游戏，严禁销毁导致屏幕空无一物。
- 所有函数与变量先声明再调用，严禁调用未定义函数，确保 JavaScript 零报错！

步骤五【多文件工程解耦与精简完整输出标准】：
- 项目将在前台自动分解为现代前端多文件工程（index.html、style.css、game.js、README.md）并打包为 ZIP 供学生下载，请保持 <style> 样式与 <script> 逻辑的清晰解耦！
- 代码务必简洁凝练、避免冗长的装饰性分割线注释或冗余重复文本，直接输出唯一一个从 <!DOCTYPE html> 到 </html> 的完整代码块，并在结尾附上不超过 3 行的简明操作提示。

请直接输出完整可运行的前端代码。${contextSuffix}`;
}

