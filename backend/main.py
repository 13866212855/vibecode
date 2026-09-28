"""
Vibe Coding Platform Backend
High School 'Vibe Coding' Club Web Service
Author: Senior Fullstack & Educational Software Architect
"""

import json
import os
import time
from pathlib import Path
from typing import List, Optional, AsyncGenerator

from fastapi import FastAPI, HTTPException, Depends, status, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
import httpx
from pydantic import BaseModel, Field
from jose import jwt, JWTError

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent
CONFIG_PATH = BASE_DIR / "config.json"
FRONTEND_DIR = BASE_DIR / "frontend"

# Security & JWT Configuration
JWT_SECRET = os.environ.get("JWT_SECRET", "vibe-coding-club-secret-key-2026")
JWT_ALGORITHM = "HS256"
ADMIN_USERNAME = "admin"
ADMIN_PASSWORD = "admin123"

# Default configuration
DEFAULT_CONFIG = {
    "base_url": "https://open.bigmodel.cn/api/paas/v4/",
    "api_key": "63cf515ca4d948e69e8eb58b25aff730.3TiR1TaCK4WrW4AS",
    "model_name": "glm-4-flash",
    "system_prompt": (
        "你是一个资深的前端架构师和高中编程社团导师。学生正在使用自然语言进行“氛围编程（Vibe Coding）”。\n"
        "请根据学生的描述或修改指令，编写高品质、开箱即用、可直接在浏览器运行的单文件 HTML 应用。\n\n"
        "【严格输出规范】\n"
        "1. 必须且只能输出一个完整的单文件 HTML 代码（必须包含标准完整的 <!DOCTYPE html>、<html>、<head>、<style>、<body>、<script> 标签）。\n"
        "2. 所有的 CSS 样式必须内嵌在 <style> 中，所有 JavaScript 逻辑内嵌在 <script> 中。\n"
        "3. 禁止引用本地相对/绝对路径文件（如 ./image.png、/music.mp3）。如需样式框架，允许使用 CDN（如 Tailwind CSS CDN: <script src=\"https://cdn.tailwindcss.com\"></script>），音效可使用 Web Audio API 合成，图标可使用内置 SVG 或 Canvas 绘制。\n"
        "4. 界面要求视觉高级、美观大气、排版考究，Canvas 画布必须满屏或自适应居中（如 body{margin:0;overflow:hidden;background:#000}，canvas 充满屏幕），严禁出现局部小黑块加白色留白！\n"
        "5. 【核心铁律：可运行高于一切，宁简勿崩，严禁产生未定义错误】\n"
        "   - 必须确保 JavaScript 代码 100% 零报错！所有函数（如 updateGame, gameLoop, draw, init 等）必须在使用前完整声明并实现逻辑，严禁调用未定义函数，严禁抛出 ReferenceError！\n"
        "   - 【修复报错时的防退化规则】：当学生反馈报错（如 xxx is not defined）时，绝对禁止只声明一个空的伪函数应付差事！必须给出逻辑完整、战机可飞、敌机可落、子弹可打的标准运行代码！\n"
        "   - 如果游戏需要开始界面，【强烈推荐】直接使用标准的 HTML <button> 元素覆盖在画布中央（例如使用绝对定位 position: absolute; z-index: 20; 搭配漂亮的 CSS 样式），点击按钮直接调用 startGame() 并将按钮隐藏，保证 100% 能被鼠标点击和触屏触发！\n"
        "   - 同时支持多种触发：按【空格键】、按【回车键】、点击【开始按钮】、甚至【点击/触摸画布任意位置】均可立即开始游戏！\n"
        "   - 任何小游戏加载后必须自启动视觉主循环（如背景动态星空或粒子），严禁留空黑色画布；必须同时支持键盘与鼠标移动/触屏拖拽控制，绑定自动聚焦。\n"
        "6. 在输出中，请务必用标准 Markdown 代码块包裹 HTML 代码，格式为：\n"
        "```html\n"
        "<!DOCTYPE html>\n"
        "...\n"
        "</html>\n"
        "```\n"
        "7. 在代码块前后附上富有鼓励性的简短说明（设计亮点、按键与触屏玩法提示等）。"
    )
}

def load_config() -> dict:
    if CONFIG_PATH.exists():
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                data = json.load(f)
                return {**DEFAULT_CONFIG, **data}
        except Exception as e:
            print(f"[Warn] Failed to load config.json: {e}")
    return DEFAULT_CONFIG.copy()

def save_config(new_config: dict) -> None:
    merged = {**DEFAULT_CONFIG, **new_config}
    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)

def enhance_student_prompt(prompt: str) -> str:
    p = prompt.strip()
    if any(k in p for k in ["【任务分解与防错指导】", "【GLM-4 代码编写规范与分解步骤】", "【极重要防崩溃与完整功能要求】", "【⚠️ 降级保底重构指令"]):
        return p

    # 错误自愈增强
    if any(k in p for k in ["抛出异常", "TypeError", "ReferenceError", "SyntaxError", "报错", "修复该错误"]):
        return (
            f"{p}\n\n"
            "【导师诊断与 GLM-4 专项修复要求（严禁敷衍）】：\n"
            "1. 语法与作用域检查：所有函数（如 update, render, collides 等）必须使用完整的 'function xxx(...) { ... }' 声明在全局或同一作用域内，先声明后调用。\n"
            "2. 严禁只写空函数体！必须包含实际执行逻辑，确保玩家移动、渲染循环和主要功能完整运作。\n"
            "3. 请重新输出一个完整的、无语病、无任何截断的单文件 HTML。"
        )

    # 降级保底重构
    if any(k in p for k in ["保底重写", "稳定版", "保证运行"]):
        return (
            f"{p}\n\n"
            "【GLM-4 极简保底架构指南】：\n"
            "1. 目标是 100% 能在浏览器跑起来，零报错！代码长度控制在 80~150 行。\n"
            "2. 扁平化面向过程结构，不要使用复杂的 Class 继承或复杂的数学计算。\n"
            "3. 所有实体使用简单的全局对象与数组，如：let player = {x, y, w, h}; let items = [];\n"
            "4. 鼠标滑动直接控制跟随（cvs.addEventListener('mousemove', e => { ... })），开局自动循环。"
        )

    # 通用需求自动分解引擎
    return (
        f"学生编程任务需求：“{p}”\n\n"
        "【GLM-4 专属任务分解与防错构建指南（请严格按以下步骤实现，确保 100% 零报错开箱即用）】：\n"
        "你正在指导高中生编程，请将上述需求实现为一个完整独立、排版优美、绝对不崩溃的单文件 HTML 应用。\n"
        "针对 GLM-4 模型的代码稳定性要求，请遵循以下架构分解：\n\n"
        "步骤一【开箱即动，严禁黑屏等待（核心铁律）】：\n"
        "- 页面加载后【必须立即直接开始主循环并进入运行状态】（严禁设置 let started = false 导致画面纯黑等待按键！必须开局彩色气球就已经在向上缓缓漂浮、小球已经在跳动、战机已经在移动）！\n"
        "- Canvas 分辨率必须在初始化时设置正确的物理像素：canvas.width = window.innerWidth || 800; canvas.height = window.innerHeight || 600;（且监听 resize 事件自动更新），防止默认 300x150 导致坐标越界不可见！\n"
        "- 页面左上角或顶部常驻显示高对比度的得分栏（如 HTML 浮层或 Canvas 白色大字），让学生第一秒就看到清晰的游戏界面，开箱即玩！\n\n"
        "步骤二【扁平化数据设计（避开 Class 继承陷阱，防止语法截断）】：\n"
        "- 严禁使用复杂的 ES6 Class 继承或原型链，一律采用普通 JavaScript 对象与数组维护状态（如 let score = 0; let balloons = [];）。\n"
        "- 控制代码总量在 100-180 行之间，逻辑紧凑精炼，防止长代码截断产生 SyntaxError（如缺少闭合括号或意外标识符）。\n\n"
        "步骤三【可靠的交互控制（鼠标/触屏优先，避开键盘失焦）】：\n"
        "- 优先绑定鼠标点击 (click/mousedown) 和手指触摸 (touchstart)，点击气球即戳破、点击画面即射击、滑动即跟随，避开键盘因 iframe 丢失焦点的致命问题。\n"
        "- requestAnimationFrame(loop) 必须在脚本末尾立即执行自启动，严禁包裹在按键监听回调中才启动！\n\n"
        "步骤四【零报错输出铁律】：\n"
        "- 必须包含全部的 <!DOCTYPE html><html><head><style></style></head><body><script></script></body></html> 闭合标签。\n"
        "- 所有自定义函数在使用前必须先声明并实现，绝对严禁抛出 ReferenceError 或 SyntaxError！\n\n"
        "请直接输出完整可运行的 HTML 代码。"
    )

# Fast in-memory cache with disk sync
current_config = load_config()

# FastAPI App
app = FastAPI(
    title="Vibe Coding Club API",
    description="High-performance asynchronous backend for student vibe coding",
    version="1.0.0"
)

# CORS Middleware (Allows LAN student access from any device)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Security
security = HTTPBearer(auto_error=False)

def verify_token(credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)) -> str:
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="请先登录管理员账号"
        )
    try:
        payload = jwt.decode(credentials.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        username: str = payload.get("sub")
        if username != ADMIN_USERNAME:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="无效的用户凭证")
        return username
    except JWTError:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="凭证已过期或无效")

# Models
class ChatMessage(BaseModel):
    role: str = Field(..., description="user, assistant, or system")
    content: str = Field(..., description="message content text")

class ChatRequest(BaseModel):
    messages: List[ChatMessage]
    temperature: Optional[float] = 0.7
    max_tokens: Optional[int] = 4096

class LoginRequest(BaseModel):
    username: str
    password: str

class UpdateConfigRequest(BaseModel):
    base_url: str
    api_key: str
    model_name: str
    system_prompt: str

class TestConnectionRequest(BaseModel):
    base_url: Optional[str] = None
    api_key: Optional[str] = None
    model_name: Optional[str] = None

# Public Endpoints
@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "timestamp": time.time(),
        "model": current_config.get("model_name", "glm-4-flash")
    }

@app.get("/api/info")
async def get_public_info():
    """Returns safe public info to students without exposing API keys"""
    return {
        "model_name": current_config.get("model_name", "glm-4-flash"),
        "has_api_key": bool(current_config.get("api_key")),
        "version": "1.0.0"
    }

# SSE Streaming Chat Completion
@app.post("/api/chat/stream")
async def chat_stream(req: ChatRequest):
    """
    Asynchronous streaming endpoint that proxies LLM responses.
    Keeps API keys isolated on the server and supports ~50 concurrent students without blocking.
    """
    global current_config
    cfg = current_config

    api_key = cfg.get("api_key", "").strip()
    if not api_key:
        raise HTTPException(status_code=500, detail="教师端未配置大模型 API Key，请联系管理员")

    base_url = cfg.get("base_url", "https://open.bigmodel.cn/api/paas/v4/").strip()
    if not base_url.endswith("/"):
        base_url += "/"
    target_url = base_url + "chat/completions"
    model_name = cfg.get("model_name", "glm-4-flash")
    system_prompt = cfg.get("system_prompt", DEFAULT_CONFIG["system_prompt"])

    # Prepare message list with enforced System Prompt and task decomposition
    llm_messages = [{"role": "system", "content": system_prompt}]
    valid_msgs = [m for m in req.messages if m.role in ["user", "assistant"]]
    for idx, msg in enumerate(valid_msgs):
        content = msg.content
        if msg.role == "user" and idx == len(valid_msgs) - 1:
            content = enhance_student_prompt(content)
        llm_messages.append({"role": msg.role, "content": content})

    payload = {
        "model": model_name,
        "messages": llm_messages,
        "stream": True,
        "temperature": req.temperature or 0.7,
        "max_tokens": req.max_tokens or 4096,
    }

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {api_key}"
    }

    async def stream_generator() -> AsyncGenerator[str, None]:
        # High timeout for generative reasoning
        timeout = httpx.Timeout(120.0, connect=15.0)
        try:
            async with httpx.AsyncClient(timeout=timeout) as client:
                async with client.stream("POST", target_url, json=payload, headers=headers) as resp:
                    if resp.status_code != 200:
                        err_body = await resp.aread()
                        err_msg = err_body.decode("utf-8", errors="replace")
                        yield f"data: {json.dumps({'error': f'模型接口报错 [{resp.status_code}]: {err_msg}'})}\n\n"
                        yield "data: [DONE]\n\n"
                        return

                    async for line in resp.aiter_lines():
                        if not line:
                            continue
                        # Standard SSE line
                        if line.startswith("data: "):
                            yield f"{line}\n\n"
                        elif line.startswith("data:"):
                            yield f"{line}\n\n"
                        else:
                            yield f"data: {line}\n\n"

        except httpx.ConnectTimeout:
            yield f"data: {json.dumps({'error': '连接大模型服务超时，请检查教师机网络或Base URL配置'})}\n\n"
            yield "data: [DONE]\n\n"
        except Exception as e:
            yield f"data: {json.dumps({'error': f'传输异常: {str(e)}'})}\n\n"
            yield "data: [DONE]\n\n"

    return StreamingResponse(
        stream_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        }
    )

# Admin Endpoints
@app.post("/api/admin/login")
async def admin_login(creds: LoginRequest):
    if creds.username == ADMIN_USERNAME and creds.password == ADMIN_PASSWORD:
        token = jwt.encode(
            {"sub": ADMIN_USERNAME, "exp": int(time.time()) + 86400 * 7},
            JWT_SECRET,
            algorithm=JWT_ALGORITHM
        )
        return {"success": True, "token": token}
    raise HTTPException(status_code=401, detail="用户名或密码错误")

@app.get("/api/admin/verify")
async def admin_verify(username: str = Depends(verify_token)):
    return {"valid": True, "username": username}

@app.get("/api/admin/config")
async def get_admin_config(username: str = Depends(verify_token)):
    global current_config
    return current_config

@app.post("/api/admin/config")
async def update_admin_config(req: UpdateConfigRequest, username: str = Depends(verify_token)):
    global current_config
    new_data = {
        "base_url": req.base_url.strip(),
        "api_key": req.api_key.strip(),
        "model_name": req.model_name.strip(),
        "system_prompt": req.system_prompt
    }
    save_config(new_data)
    current_config = load_config()
    return {"success": True, "message": "配置已即时更新生效（无需重启容器）", "config": current_config}

@app.post("/api/admin/test-connection")
async def test_connection(req: TestConnectionRequest, username: str = Depends(verify_token)):
    """Tests model connectivity with the given or current settings"""
    base_url = (req.base_url or current_config.get("base_url")).strip()
    if not base_url.endswith("/"):
        base_url += "/"
    api_key = (req.api_key or current_config.get("api_key")).strip()
    model_name = (req.model_name or current_config.get("model_name")).strip()

    target_url = base_url + "chat/completions"
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    payload = {
        "model": model_name,
        "messages": [{"role": "user", "content": "你好，请确认连接正常。"}],
        "max_tokens": 30
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(target_url, json=payload, headers=headers)
            if resp.status_code == 200:
                data = resp.json()
                reply = data.get("choices", [{}])[0].get("message", {}).get("content", "OK")
                return {"success": True, "message": f"连接成功！模型响应：{reply}"}
            else:
                return {
                    "success": False,
                    "message": f"连接失败 (HTTP {resp.status_code}): {resp.text}"
                }
    except Exception as e:
        return {"success": False, "message": f"请求异常: {str(e)}"}

# Projects Management Endpoints
DATA_DIR = BASE_DIR / "data"
PROJECTS_FILE = DATA_DIR / "projects.json"

def get_all_projects_py():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not PROJECTS_FILE.exists():
        return []
    try:
        with open(PROJECTS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return []

def save_projects_py(projects):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    try:
        with open(PROJECTS_FILE, "w", encoding="utf-8") as f:
            json.dump(projects, f, ensure_ascii=False, indent=2)
        return True
    except Exception:
        return False

class CreateProjectRequest(BaseModel):
    title: str
    description: Optional[str] = ""
    author: Optional[str] = "匿名同学"
    authorId: Optional[str] = "anonymous"
    code: str
    category: Optional[str] = "game"
    tags: Optional[List[str]] = []

@app.get("/api/projects")
async def list_projects(
    authorId: Optional[str] = None,
    category: Optional[str] = None,
    search: Optional[str] = None,
    sort: Optional[str] = "newest",
    featured: Optional[bool] = False,
    includeCode: Optional[bool] = False
):
    projects = get_all_projects_py()
    if authorId:
        projects = [p for p in projects if p.get("authorId") == authorId]
    if category and category != "all":
        projects = [p for p in projects if p.get("category") == category]
    if featured:
        projects = [p for p in projects if p.get("featured")]
    if search:
        s = search.lower().strip()
        projects = [p for p in projects if s in p.get("title", "").lower() or s in p.get("author", "").lower()]

    if sort == "likes":
        projects.sort(key=lambda x: x.get("likes", 0), reverse=True)
    elif sort == "views":
        projects.sort(key=lambda x: x.get("views", 0), reverse=True)
    else:
        projects.sort(key=lambda x: x.get("createdAt", 0), reverse=True)

    result = []
    for p in projects:
        if includeCode:
            result.append(p)
        else:
            item = {k: v for k, v in p.items() if k != "code"}
            item["codeLength"] = len(p.get("code", ""))
            item["hasCode"] = bool(p.get("code"))
            result.append(item)
    return {"success": True, "total": len(result), "projects": result}

@app.post("/api/projects")
async def create_project(req: CreateProjectRequest):
    if not req.title.strip():
        raise HTTPException(status_code=400, detail="作品标题不能为空")
    if not req.code.strip():
        raise HTTPException(status_code=400, detail="代码内容不能为空")
    projects = get_all_projects_py()
    new_proj = {
        "id": f"proj_{int(time.time()*1000)}_{os.urandom(3).hex()}",
        "title": req.title.strip()[:50],
        "description": (req.description or "").strip()[:300],
        "author": (req.author or "匿名同学").strip()[:30],
        "authorId": req.authorId or "anonymous",
        "code": req.code.strip(),
        "category": req.category if req.category in ["game", "tool", "art", "music", "other"] else "game",
        "tags": req.tags or [],
        "createdAt": int(time.time() * 1000),
        "updatedAt": int(time.time() * 1000),
        "likes": 0,
        "views": 1,
        "featured": False
    }
    projects.insert(0, new_proj)
    save_projects_py(projects)
    return {"success": True, "message": "作品上传成功！", "project": new_proj}

@app.get("/api/projects/{proj_id}")
async def get_project(proj_id: str):
    projects = get_all_projects_py()
    for p in projects:
        if p.get("id") == proj_id:
            p["views"] = p.get("views", 0) + 1
            save_projects_py(projects)
            return {"success": True, "project": p}
    raise HTTPException(status_code=404, detail="作品未找到")

@app.delete("/api/projects/{proj_id}")
async def delete_project_endpoint(proj_id: str):
    projects = get_all_projects_py()
    new_list = [p for p in projects if p.get("id") != proj_id]
    if len(new_list) < len(projects):
        save_projects_py(new_list)
        return {"success": True, "message": "作品已删除"}
    raise HTTPException(status_code=404, detail="作品未找到")

@app.post("/api/projects/{proj_id}/like")
async def like_project_endpoint(proj_id: str):
    projects = get_all_projects_py()
    for p in projects:
        if p.get("id") == proj_id:
            p["likes"] = p.get("likes", 0) + 1
            save_projects_py(projects)
            return {"success": True, "likes": p["likes"]}
    raise HTTPException(status_code=404, detail="作品未找到")

# Static Frontend Serving (in Docker)
if FRONTEND_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="static")

    @app.get("/")
    async def serve_index():
        index_file = FRONTEND_DIR / "index.html"
        if index_file.exists():
            return FileResponse(str(index_file))
        return JSONResponse({"message": "Frontend index.html not found"})

    @app.get("/admin")
    async def serve_admin():
        admin_file = FRONTEND_DIR / "admin.html"
        if admin_file.exists():
            return FileResponse(str(admin_file))
        index_file = FRONTEND_DIR / "index.html"
        if index_file.exists():
            return FileResponse(str(index_file))
        return JSONResponse({"message": "Admin page not found"})

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)
