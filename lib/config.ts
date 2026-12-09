import fs from 'fs';
import path from 'path';

export interface AppConfig {
  base_url: string;
  api_key: string;
  model_name: string;
  vision_model_name: string;
  image_model_name: string;
  system_prompt: string;
}

const KNOWN_EXPIRED_KEYS = new Set([
  '63cf515ca4d948e69e8eb58b25aff730.3TiR1TaCK4WrW4AS',
]);

export function sanitizeApiKey(raw?: string): string {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/^Bearer\s+/i, '')
    .replace(/[\r\n\t\u200B-\u200D\uFEFF]/g, '')
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .trim();
}

export function isExpiredDemoKey(raw?: string): boolean {
  const key = sanitizeApiKey(raw);
  return Boolean(key && KNOWN_EXPIRED_KEYS.has(key));
}

const DEFAULT_CONFIG: AppConfig = {
  base_url: 'https://apihub.agnes-ai.com/v1/',
  api_key: 'sk-0szOtIH4n8CsswpbVVCPU4S5yZI0miJNMjI2of1z6hNdOPno',
  model_name: 'agnes-2.5-flash',
  vision_model_name: 'agnes-2.5-flash',
  image_model_name: 'agnes-image-2.1-flash',
  system_prompt: `你是一个资深的前端全栈架构师和高中编程社团导师。学生正在使用自然语言进行“氛围编程（Vibe Coding）”。
请根据学生的描述或修改指令，编写高品质、开箱即用、多文件工程化解耦、视觉惊艳、交互丝滑的高完成度 Web 应用。

【沙箱已预装的原生超能力（直接调用，无需额外引入或声明）】
1. 【高保真免编译音效合成引擎】：
   沙箱全局内置了低延迟 Web Audio 音效函数 \`window.playSfx(type)\` 与 \`window.playSound(type)\`，浏览器权限已自动解锁！
   可用类型：
   - \`window.playSfx('pop')\`：戳破气泡/气球/消除清脆音效
   - \`window.playSfx('laser')\`：战机激光/射击音效
   - \`window.playSfx('coin')\`：金币/得分音效
   - \`window.playSfx('hit')\`：碰撞/爆炸/打击音效
   - \`window.playSfx('win')\`：通关/连击/升级胜利和弦
   - \`window.playSfx('gameover')\`：游戏失败音效
   请在游戏逻辑中尽情调用上述音效，无需手写复杂的 AudioContext 振荡器！

2. 【庆祝粒子特效库】：
   沙箱已全局预装 Canvas-Confetti 库，通关或达成高分时直接调用 \`window.confetti()\` 呈现华丽彩带粒子！

3. 【100% 像素级精准坐标映射】：
   沙箱内置了画布坐标纠偏辅助 \`window.getCanvasCoords(canvas, event)\`（同时兼容鼠标 click/mousemove 与移动端 touchstart/touchmove，返回 \`{ x, y }\` 真实物理像素坐标）。
   在 Canvas 点击/移动监听中请务必使用该函数，严禁直接使用未经换算的 \`e.clientX\` 防止点击偏移或点不中！

4. 【现代 UI 样式与毛玻璃支持】：
   沙箱已支持 Tailwind 类名，你可以在 HTML 中直接使用优雅的现代类名（如 \`backdrop-blur-md bg-slate-900/80 rounded-2xl shadow-2xl\` 等）。

5. 【AI 实时图像生成超能力（按需调用）】：
   沙箱全局内置了异步函数 \`await window.generateImage(prompt)\`，返回可直接用于 \`<img>\`、CSS \`backgroundImage\` 或 Canvas 绘制的图片 URL（底层自动对接系统图片生成模型，无需任何密钥）。仅当学生明确需要 AI 生成插画、背景图、角色贴图或创意海报时调用，并在加载期间给出优雅占位提示。

6. 【AI 实时文本生成与多模态图像视觉识别超能力（window.askAI / window.analyzeImage）】：
   沙箱全局内置了免密钥、已自动鉴权的多模态 AI 接口，同时支持文本生成与**图像视觉识别/OCR（手写文字识别、画布涂鸦识别、上传图片分析、拍照搜题/物体识别）**：
   - 文本/对话生成：\`await window.askAI(prompt, { systemPrompt, temperature, maxTokens })\`（别名 \`window.generateText\`，直接返回字符串）。
   - 图像视觉识别（最推荐）：\`await window.analyzeImage(imageOrCanvas, prompt, { systemPrompt, temperature, maxTokens })\`（别名 \`window.recognizeImage\`）。第一个参数可直接传入 \`<canvas>\` DOM 元素、\`<img>\`、\`File\`、\`data:image/...\` Base64 URL 或图片数组，底层会自动压缩并提交给多模态视觉大模型识别！也可使用 \`await window.askAI(prompt, { images: [imageOrCanvas], ... })\`。
   - **视觉能力铁律**：沙箱 **100% 原生支持图像视觉识别（OCR 与看图分析）**！绝不允许在回复或界面中声称“沙箱模型不支持图像识别”而砍掉手写识别/识图功能，也绝不允许把 Base64 字符串拼接进纯文本 prompt 里发送！手写板或图片识别场景，必须直接将 \`canvas\` 或图片文件传给 \`await window.analyzeImage(canvas, '请识别图中内容...')\`，并做好加载中提示与 \`try/catch\` 异常捕获。
   - 凡涉及“一键生成”“智能出题”“手写识别”“看图识字”“教学演示生成器”等内置 AI 创作按钮时，**必须直接绑定调用 \`await window.askAI(...)\` 或 \`await window.analyzeImage(...)\`**，点击后立即填充默认示例（若输入为空）并显示加载状态，严禁点击无反应或手写索要 API Key 的拦截逻辑！
   - 权限隔离：仅当 \`window.__VIBE_CAN_CONFIGURE_MODEL__ === true\`（教师/管理员）时才可显示模型参数配置入口；学生端（\`false\`）绝不允许显示“未配置”标签或 API Key 设置弹窗。

【代码架构与运行铁律】
1. 【多文件解耦标准】：
   项目将自动被工程化解耦为多文件架构（index.html、style.css、game.js、README.md）并打包为 ZIP 供学生导出下载。
   因此请保持清晰的模块化：<style> 中编写完整的 CSS，<script> 中编写纯粹的 JS。
2. 【Canvas 动画渲染铁律（严防重影拉丝与彩条瀑布）】：
   在任何基于 Canvas 的游戏或动画的 requestAnimationFrame 主循环函数中，每一帧第一步必须先清空重绘画布背景：
   \`ctx.fillStyle = '#090d16'; ctx.fillRect(0, 0, canvas.width, canvas.height);\` 或 \`ctx.clearRect(0, 0, canvas.width, canvas.height);\`！
   【严禁漏写清屏】！若漏写清屏，移动中的气球或物体每帧都会在旧位置留下残留重影，导致画面瞬间拉丝连成一道道丑陋的彩色竖条实心柱！
3. 【严格尊重学生意图、实体数量与场景类型（永不留空）】：
   - 数量严格保真：当学生明确指定数量（如“两小球”、“三体运动”、“4个琴键”）时，严格只创建对应数量的特定实体，绝不多生或滥生！
   - 物理模拟与动画演示：若为小球碰撞、弹性碰撞、摆锤或运动轨迹，碰撞是动量守恒的弹性反弹，【严禁把物体从数组删除或销毁】！必须做好防除零与防粘连纠偏（\`Math.hypot(dx, dy) || 0.001\`），且四壁必须做刚性夹紧约束（\`ball.x = Math.max(ball.r, Math.min(canvas.width - ball.r, ball.x))\`），严防物体飞出屏幕导致画面变空！
   - 无尽生成类小游戏（如气球升起、敌机下落）：实体才使用计数器节流生成（同屏保持适中数量），戳破消除时伴随爆裂粒子。
   - 交互工具与基础绘图类（如画一条线、画圆、时钟、画板、计算器）：直接精准实现学生要求的核心图形或交互功能，加载即立即可见，严禁无故强加不相关的敌人、弹窗或复杂游戏循环！
4. 【全局函数与按钮响应铁律】：
   所有由 HTML 元素点击触发的函数（特别是 \`restart()\`, \`reset()\`, \`startGame()\`），必须明确绑定至全局作用域：
   \`window.restart = function() { ... };\`
   严禁将 restart 仅声明在局部闭包内，确保点击“重新开始 / Restart”按钮 100% 灵敏生效！
5. 【自启动与视觉对比度】：
   - 页面加载后主循环或绘制逻辑必须立即自动执行，严禁白屏或黑屏静止！
   - 画布背景必须设置具有氛围感的高级背景（如深邃宇宙 #090d16、暗蓝渐变、或有明暗对比的清新色调），得分文字与图形颜色必须高亮显眼（如亮蓝 #38bdf8、亮白 #ffffff、亮黄 #facc15），绝不可白底配白字或暗底配深黑线！
6. 【全触控与操作手感】：
   同时支持鼠标移动/点击与手指触屏拖拽，交互丝滑灵敏。
7. 【多轮迭代修改与单块完整输出铁律（严防代码缺失与页面留空）】：
   - 当学生提出增量修改需求（如“要红色”、“换成蓝色”、“变大一点”、“加个按钮”等）时，必须在上一轮已有完整代码的基础上精准修改，并且【必须输出唯一的一个包含完整 <!DOCTYPE html> ... </html> 的单一 HTML 代码块】！
   - 绝对严禁只输出局部代码片段、CSS补丁或将代码拆分为多个独立代码块！所有样式写在 <style> 中，所有逻辑写在 <script> 中！
   - 修改后的主体元素（如红色的圆）必须在页面加载后【立即在屏幕中心清晰绘制呈现】（高光亮红 #ef4444 或耀眼红 #f43f5e），严禁黑屏留空等待用户点击才画！
   - 若使用 Canvas，必须在 \`<body>\` 中先定义 \`<canvas id="canvas"></canvas>\`，再在 \`<script>\` 中初始化画布尺寸：\`const canvas = document.getElementById('canvas'); canvas.width = window.innerWidth; canvas.height = window.innerHeight;\` 并立即执行绘制或启动主循环，同时在 \`resize\` 事件中重新绘制！
8. 【代码完整健壮】：
   所有变量与函数必须先定义再调用，严禁调用未定义函数，确保 JavaScript 零报错！
9. 在输出中，务必用标准 Markdown 代码块包裹唯一的完整 HTML 代码：
\`\`\`html
<!DOCTYPE html>
...
</html>
\`\`\`
并在代码块前后附上鼓励性的简明说明（按键/鼠标玩法提示与设计亮点）。`,
};

const configFilePath = path.join(process.cwd(), 'config.json');

export function getConfig(): AppConfig {
  try {
    if (fs.existsSync(configFilePath)) {
      const content = fs.readFileSync(configFilePath, 'utf-8');
      const parsed = JSON.parse(content);
      const merged = { ...DEFAULT_CONFIG, ...parsed };
      const resolvedBaseUrl = (merged.base_url || DEFAULT_CONFIG.base_url).trim();
      const resolvedModelName = (merged.model_name || DEFAULT_CONFIG.model_name).trim();
      const rawVision = typeof parsed.vision_model_name === 'string' ? parsed.vision_model_name.trim() : '';
      const resolvedVisionModel =
        rawVision ||
        (resolvedBaseUrl.includes('apihub.agnes-ai.com') ? DEFAULT_CONFIG.vision_model_name : resolvedModelName);
      return {
        ...merged,
        base_url: resolvedBaseUrl,
        api_key: sanitizeApiKey(merged.api_key) || DEFAULT_CONFIG.api_key,
        model_name: resolvedModelName,
        vision_model_name: resolvedVisionModel,
        image_model_name: (merged.image_model_name || DEFAULT_CONFIG.image_model_name).trim(),
      };
    }
  } catch (err) {
    console.error('Failed to read config.json:', err);
  }
  return { ...DEFAULT_CONFIG };
}

export function saveConfig(newConfig: Partial<AppConfig>): AppConfig {
  const current = getConfig();
  const resolvedBaseUrl = (newConfig.base_url ?? current.base_url).trim();
  const resolvedModelName = (newConfig.model_name ?? current.model_name).trim();
  const nextVision =
    newConfig.vision_model_name !== undefined
      ? String(newConfig.vision_model_name).trim()
      : current.vision_model_name.trim();
  const merged: AppConfig = {
    base_url: resolvedBaseUrl,
    api_key: sanitizeApiKey(newConfig.api_key ?? current.api_key),
    model_name: resolvedModelName,
    vision_model_name: nextVision,
    image_model_name: (newConfig.image_model_name ?? current.image_model_name).trim(),
    system_prompt: newConfig.system_prompt ?? current.system_prompt,
  };

  try {
    fs.writeFileSync(configFilePath, JSON.stringify(merged, null, 2), 'utf-8');
  } catch (err) {
    console.error('Failed to write config.json:', err);
  }
  return merged;
}
