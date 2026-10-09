---
name: myreparecss
description: 修复"教师机 Docker 应用在学生机上打开有内容但无样式"的问题。三层排查（浏览器兼容 / 网络传输 / 资源依赖）+ 对应修复方案（Tailwind v4→v3 降级、WSL mirrored→NAT、MTU1400 桥接、CDN 自托管），含诊断脚本模板与 bat 陷阱清单。
---

# myreparecss — 学生机样式丢失修复技能

本技能沉淀自 vibe-coding11 项目的实战排障（2026-09 ~ 2026-10，最终确认修复）。适用于"教师机部署 Docker/Node Web 应用后，教师机自己打开一切正常，但局域网内学生机访问时页面只有内容、没有样式"的场景。

## 适用场景与触发词

当用户提及以下情况时，应触发并执行此技能：

- "学生机打开没有样式 / CSS 加载不出来 / 页面很难看"
- "学生机访问教师机的应用样式丢失"
- "127.0.0.1 能打开但 192.168.x.x 打不开"
- "局域网访问 Docker 应用样式不显示"
- 直接说 "myreparecss"

**核心经验：这种症状几乎从来不是"CSS 文件写错了"，而是三层问题之一（或叠加）。必须按决策树逐层排除，不要一上来就改代码。**

---

## 第一步：症状分型（决定走哪条排查线）

先在**教师机浏览器**和**一台学生机**上分别收集以下 4 个事实，再对照分型：

| # | 事实 | 采集方法 |
|---|------|----------|
| F1 | 教师机用 `http://<教师机局域网IP>:端口` 能否打开（不是 127.0.0.1） | 教师机浏览器直接访问 |
| F2 | 学生机页面上 **F12 → Network**，CSS/JS 请求状态 | 状态码 200？挂起 pending？还是根本没请求 |
| F3 | 学生机能否正常打开**同教师机上另一个应用**（如另一个 Docker 端口） | 用同一浏览器对比 |
| F4 | 学生机浏览器版本（关于对话框，或访问应用内置的 `/compat-test.html` 自检页） | 记录内核与版本号 |

### 分型对照表

| 症状组合 | 指向层 | 跳转 |
|----------|--------|------|
| F1 教师机自己开 LAN IP 都失败 | 网络层（服务器侧） | 方案 B / C |
| F1 正常，F2 显示 CSS 请求挂起(pending)/000 | 网络层（大传输被吞） | 方案 B / C |
| F1 正常，F2 显示 CSS 200 但页面仍无样式，或 F4 内核 < Chrome/Edge 111 | **浏览器兼容层（最常见真凶）** | 方案 A |
| 页面部分样式丢失，且 CSS 引用了 `cdn.tailwindcss.com` 等外网域名，机房不能上外网 | 资源依赖层 | 方案 D |
| F3 中另一个应用样式正常、唯独本应用丢失 | 应用自身（兼容性/CDN），而非网络 | 方案 A / D |
| 所有应用都无样式 | 网络层 | 方案 B / C |

**黄金判据：同一台学生机上，另一个老应用有样式、本应用没样式 ⇒ 网络是通的，问题在应用的 CSS 兼容性（八成是 Tailwind v4）。**

---

## 第二步：按层执行修复方案

### 方案 A：Tailwind v4 → v3 降级【最终真凶，机房场景首选检查】

**原理**：Tailwind CSS v4 生成的样式深度依赖 `oklch()`、`color-mix()`、`@layer` 等 2023 年才进浏览器的新 CSS 特性（需 Chrome/Edge ≥ 111）。机房电脑系统常被还原卡冻结在老内核，会**整块丢弃**这些规则 → 内容全在、样式全无。v3 产物是全兼容写法（rgb + var），2018 年后内核都能渲染。

**判定**：构建产物 CSS 中出现 `oklch` / `color-mix` / `@layer` 即中招。学生机可访问应用内置 `/compat-test.html` 自检页直接确认（检测页模板见附录）。

**降级步骤**（四件套，缺一不可）：

1. `package.json`：
   - devDependencies 删除 `"@tailwindcss/postcss"` 和 `"tw-animate-css"`
   - `"tailwindcss"` 改为 `"^3.4.17"`
   - 新增 `"tailwindcss-animate": "^1.0.7"`
2. `postcss.config.mjs`：插件从 `'@tailwindcss/postcss': {}` 改为 `tailwindcss: {}`（保留 `autoprefixer: {}`）
3. `app/globals.css`：首行 `@import "tailwindcss";` 改为三行指令：
   ```css
   @tailwind base;
   @tailwind components;
   @tailwind utilities;
   ```
4. 新建 `tailwind.config.ts`（v3 必需）：
   ```ts
   import type { Config } from 'tailwindcss';
   import tailwindcssAnimate from 'tailwindcss-animate';

   const config: Config = {
     content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './hooks/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
     theme: { extend: {} },
     plugins: [tailwindcssAnimate],
   };
   export default config;
   ```

**降级前先扫描代码**确认没有 v4 专属写法：全局搜索 `bg-linear-`、`@theme`、`outline-hidden`、`@sm:`/`@md:` 容器查询、命名 group（`group/`）。本项目实测只有 `animate-in fade-in slide-in-from-*`（tailwindcss-animate 提供，v3 无缝兼容）。

**降级后必须验证构建产物**（这是验收标准，不是可选步骤）：
```bash
npm run build
CSS=$(ls .next/static/css/*.css)
for f in oklch color-mix "@layer" "@property"; do echo "$f: $(grep -o -- "$f" $CSS | wc -l)"; done
# 全部必须为 0；同时抽查 .flex、.animate-in、slide-in-from-top 等工具类必须存在（>0）
```

---

### 方案 B：WSL 镜像网络 → NAT【教师机自己都打不开 LAN IP 时】

**原理**：`C:\Users\<用户>\.wslconfig` 中 `networkingMode=mirrored`（WSL2 镜像网络）存在"发夹"缺陷：回环正常，但 Windows 访问自身物理 IP 直接超时；端口监听藏在镜像层（netstat 不可见）；大传输不稳定。

**三联征判据（同时满足基本可确诊）**：
1. `docker port <容器>` 显示 `0.0.0.0:端口`，但 `netstat -ano | findstr :端口` 查不到任何 LISTENING 行
2. 教师机 `curl --noproxy "*" http://127.0.0.1:端口/` 返回 200
3. 教师机 `curl --noproxy "*" http://<自身局域网IP>:端口/` 超时（000），换本机其他网卡 IP（VirtualBox 192.168.56.1 等）也一样

**修复步骤**（脚本化，见 `fix-wsl-nat.bat` 模板）：
1. 备份：`copy /Y "%USERPROFILE%\.wslconfig" "%USERPROFILE%\.wslconfig.bak-mirrored"`
2. 移除 mirrored 行：`findstr /v /i /c:"networkingMode" "%USERPROFILE%\.wslconfig.bak-mirrored" > "%TEMP%\wslconfig.new"` 后 `move /Y` 覆盖回去
3. `wsl --shutdown`，等 10 秒
4. 启动 Docker Desktop，**轮询 `docker info` 直到引擎回来（冷启动需 1~4 分钟，轮询循环务必每 5 秒打印进度点，否则用户会以为卡死）**
5. `docker start <容器名>`，curl 复测 + `netstat` 验证监听行出现

**回滚**：把 `.bak-mirrored` 复制回 `.wslconfig`，`wsl --shutdown`，重启 Docker Desktop。

**注意**：防火墙全 OFF 时，改网络类型（Public→Private）、加放行规则全部无效——先看 `netsh advfirewall show allprofiles state`，别在防火墙上浪费步骤。

---

### 方案 C：MTU 1400 专用桥接网络【学生机 HTML 能到、CSS/JS 大文件挂起时】

**原理**：Docker Desktop(WSL2) 默认 1500 MTU 转发路径对局域网方向可能存在 PMTUD 黑洞——小包通（Next.js 流式 HTML 先渲染出来）、大包丢（CSS/JS 是大块连续传输，永远 pending）。这正是"有内容没样式"的经典网络侧成因。127.0.0.1 走回环（MTU 65536）永远不受影响。

**诊断**（在学生机跑）：
```
ping <教师机IP> -l 1472 -f    :: 全尺寸帧，超时说明路径吞大包
ping <教师机IP> -l 1392 -f    :: 阶梯下降，第一个能通的档位 ≈ 路径可用 MTU-28
```
同时用 curl 在学生机直接测大文件：`curl -s --noproxy "*" -m 40 -o NUL -w "%{http_code} %{size_download}B" http://<教师机IP>:端口/vendor/tailwind-play.js`（预期 451131 字节，不足/超时即传输挂起）。

**修复**（redeploy.bat 中）：
```batch
docker network create --driver bridge --opt com.docker.network.driver.mtu=1400 vibecode-net
docker run -d --name <容器名> --network vibecode-net -p 0.0.0.0:7847:3000 --restart unless-stopped <镜像名>
```
仍不通则把 1400 降到 1200 再试。`-p` 必须显式写 `0.0.0.0:`（不要依赖默认绑定行为）。

---

### 方案 D：外网 CDN 自托管【机房不能上外网时】

**原理**：AI 生成的学生项目常注入 `<script src="https://cdn.tailwindcss.com"></script>`（Cloudflare CDN，校内网络经常不可达）→ 生成的应用没样式。**平台自身页面**不受影响，所以特征是"平台正常、AI 生成的应用没样式"。

**修复**：
1. 下载 Play CDN 运行时存入 `public/vendor/tailwind-play.js`（约 451KB）
2. 注入逻辑改为相对路径 `/vendor/tailwind-play.js`。srcdoc iframe 会继承父页 base URL，所以无论用 127.0.0.1 还是局域网 IP 打开都能解析
3. 防重复注入判断同步更新：`html.includes('tailwindcss.com') || html.includes('tailwind-play')`

---

## 第三步：排除缓存与收尾验证

1. 学生机浏览器 **Ctrl+F5 强制刷新**（旧坏页面被缓存是高频干扰项），或开无痕窗口
2. 教师机浏览器若开系统代理（Clash 等），访问自身 LAN IP 可能被代理劫持——查 `reg query "HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings" /v ProxyOverride`，确认例外列表含 `192.168.*`；**但注意：ProxyOverride 含 192.168.* 时代理即被排除嫌疑，别误判**
3. 最终验收以**学生机真实访问**为准（教师机自测走回环捷径，不过物理网卡，与学生机路径不等价）
4. `docker cp` 抢救旧容器内 `config.json` 到宿主机再挂载，避免重新部署丢 API Key

---

## 附：诊断工具模板（本项目已落地的四个）

放在应用 `public/` 或项目根目录，随应用分发：

- **`compat-test.html`**：纯本地检测浏览器 CSS 能力（oklch/color-mix/@layer/@property/:has() 五项 + UA 显示），红/绿判定直接告诉用户"是浏览器问题还是网络问题"。学生机访问 `http://<教师机IP>:端口/compat-test.html` 即可自检
- **`check-lan.bat`**（教师机跑）：本机 IP / docker port / 原始 netstat / 防火墙 profile 状态 / `.wslconfig` 网络模式 / ProxyOverride / curl 直连对比多本机 IP
- **`check-student.bat`**（学生机跑）：curl 无缓存测小文件(19KB)与大文件(451KB 完整性) / 阶梯 MTU ping / 本机接口 MTU
- **`fix-wsl-nat.bat`**：方案 B 的一键执行（自备份、可安全重跑——检测到已修复即跳过切换直接测试）

## 附：bat 脚本陷阱清单（写部署/诊断脚本前必读）

1. **必须 CRLF 行尾**：`sed -i 's/\r\?$/\r/' x.bat` 后用 `file` 验证；LF 会毁掉 `if (...)` / `for /f ... (...)` 块
2. **`%~dp0` 尾反斜杠陷阱**：`set "P=%~dp0"` 后必须 `if "%P:~-1%"=="\" set "P=%P:~0,-1%"`，否则 `"%P%"` 的收尾引号被转义，docker 报 `path "D:\...\" not found`
3. **echo 文本里禁用 `>` 和 `->`**：会被当重定向符（报 The system cannot find the path specified）
4. **带引号 PowerShell 命令内管道符不写 `^|`**：双引号内是字面量，写 `|` 即可
5. **中文 bat 用 GBK 编码 + `chcp 936`**，禁 UTF-8+65001（会把中文行劈开当命令）；或干脆全 ASCII
6. **长等待循环必须打印进度**（`<nul set /p=.`），否则用户以为死机
7. curl 的 `-w` 里写 `%%{http_code}`（bat 中 `%` 要翻倍）

## 附：经验教训（决策顺序）

排障时走过的弯路，引以为戒：

1. **不要先怀疑代码**：本项目 CSS 是相对路径、代码无硬编码 IP，构建产物实测任何 Host 都 200——代码层最后才被排除
2. **不要过早归因代理**：ProxyOverride 里已有 `192.168.*` 时代理劫持论不成立（实测教训）
3. **防火墙全 OFF 时跳过一切防火墙修复**（先 `netsh advfirewall show allprofiles state`）
4. **"127 通、LAN 不通、netstat 无监听"三联征 ⇒ 先查 `.wslconfig` 是否 mirrored**
5. **同机器"别的应用有样式、就这个应用没有" ⇒ 丢掉网络假设，直接查 CSS 兼容性（方案 A）**——这是本案最终真凶
6. **面向机房/公共电脑部署的 Web 应用，慎用 Tailwind v4**；必须用时先确认目标浏览器 ≥ Chrome 111
