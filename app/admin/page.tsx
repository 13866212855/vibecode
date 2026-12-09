'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Key,
  Globe,
  Sliders,
  FileText,
  Wifi,
  QrCode,
  Copy,
  Check,
  Save,
  Lock,
  LogOut,
  AlertTriangle,
  CheckCircle2,
  Package,
  Terminal,
  ShieldCheck,
  Server,
  Zap,
  Layers,
  User,
  Eye,
  EyeOff,
  Loader2,
  Shield,
  RefreshCw,
  Cpu,
  Sparkles,
  CheckCheck,
  FileArchive,
} from 'lucide-react';
import { useSession } from '@/components/session-provider';
import AdminProjectsTab from '@/components/AdminProjectsTab';
import AdminSkillManager from '@/components/AdminSkillManager';
import PlatformAdminPanel from '@/components/PlatformAdminPanel';

interface ModelCandidate {
  name: string;
  label: string;
  provider: 'agnes' | 'coding_plan' | 'glm_free' | 'deepseek' | 'siliconflow' | 'ollama';
  channelName: string;
  recommendedBaseUrl: string;
  recommendedImageModel?: string;
  tag: string;
  tagStyle: string;
  description: string;
  features: string[];
}

const MODEL_CANDIDATES: ModelCandidate[] = [
  {
    name: 'agnes-2.5-flash',
    label: 'Agnes-2.5-Flash (系统默认)',
    provider: 'agnes',
    channelName: 'Agnes AI Hub (系统默认开箱通道)',
    recommendedBaseUrl: 'https://apihub.agnes-ai.com/v1/',
    recommendedImageModel: 'agnes-image-2.1-flash',
    tag: '⭐ 默认开箱即用',
    tagStyle: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    description: '系统默认内置通道（文本+视觉识别 agnes-2.5-flash + 文生图 agnes-image-2.1-flash），开箱即支持代码生成、手写/图片识别与生图。',
    features: ['免配置开箱即用', '文本+视觉识别+生图', '响应稳定'],
  },
  {
    name: 'glm-5.3-flash',
    label: 'GLM-5.3-Flash',
    provider: 'coding_plan',
    channelName: '智谱 Coding Plan (包季/包月专属)',
    recommendedBaseUrl: 'https://open.bigmodel.cn/api/coding/paas/v4/',
    tag: '⚡ 编程首选极速版',
    tagStyle: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    description: '智谱 Coding Plan 季度/月度套餐专供。毫秒级低延迟响应，高并发生成稳定，极适合高中社团课堂 50 人实时交互。',
    features: ['极速秒级出代码', '50人高并发支持', '季度套餐免Token费'],
  },
  {
    name: 'glm-5.3',
    label: 'GLM-5.3 (旗舰版)',
    provider: 'coding_plan',
    channelName: '智谱 Coding Plan (包季/包月专属)',
    recommendedBaseUrl: 'https://open.bigmodel.cn/api/coding/paas/v4/',
    tag: '🧠 深度思考旗舰版',
    tagStyle: 'bg-purple-500/20 text-purple-300 border-purple-500/40',
    description: '满血长链思考模型。擅长处理多轮重构、复杂物理碰撞模拟、Canvas 高阶数学算法与多文件工程化解耦。',
    features: ['长链深度逻辑推理', '复杂物理碰撞算法', '架构设计最强'],
  },
  {
    name: 'glm-5.2',
    label: 'GLM-5.2 (经典版)',
    provider: 'coding_plan',
    channelName: '智谱 Coding Plan (包季/包月专属)',
    recommendedBaseUrl: 'https://open.bigmodel.cn/api/coding/paas/v4/',
    tag: '💻 稳定标准版',
    tagStyle: 'bg-blue-500/20 text-blue-300 border-blue-500/40',
    description: '成熟可靠的代码主力模型，格式保真度高，适合常规 HTML5 网页与轻量小游戏编写。',
    features: ['高稳定性输出', '代码兼容性极佳', '季度套餐免Token费'],
  },
  {
    name: 'glm-4-flash',
    label: 'GLM-4-Flash (免费版)',
    provider: 'glm_free',
    channelName: '智谱开放平台 (普通按量/免费)',
    recommendedBaseUrl: 'https://open.bigmodel.cn/api/paas/v4/',
    tag: '🆓 官方永久免费',
    tagStyle: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    description: '智谱开放平台官方永久免费模型，无需充值任何费用。当包季额度临时受限时，可一键切换为该模型无缝保底。',
    features: ['永久零费用', '无需购买套餐', '普通开放平台端点'],
  },
  {
    name: 'glm-4-plus',
    label: 'GLM-4-Plus (旗舰版)',
    provider: 'glm_free',
    channelName: '智谱开放平台 (普通按量/免费)',
    recommendedBaseUrl: 'https://open.bigmodel.cn/api/paas/v4/',
    tag: '💎 开放平台旗舰',
    tagStyle: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    description: '智谱开放平台全能力旗舰模型，代码生成与文字理解综合水准高（按量计费，需单独账户余额）。',
    features: ['通用能力拔群', '按量计费扣费', '普通开放平台端点'],
  },
  {
    name: 'deepseek-chat',
    label: 'DeepSeek-V3',
    provider: 'deepseek',
    channelName: 'DeepSeek 官方 API',
    recommendedBaseUrl: 'https://api.deepseek.com/v1/',
    tag: '🚀 开源顶流基座',
    tagStyle: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
    description: '开源编程顶尖水准，代码现代规范，工程化结构清晰，具备原生 OpenAI 兼容协议。',
    features: ['超高代码质量', '原生 OpenAI 协议', '极致性价比'],
  },
  {
    name: 'deepseek-reasoner',
    label: 'DeepSeek-R1 (推理版)',
    provider: 'deepseek',
    channelName: 'DeepSeek 官方 API',
    recommendedBaseUrl: 'https://api.deepseek.com/v1/',
    tag: '🧩 R1 满血深度推理',
    tagStyle: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
    description: '深度推理模型，先输出详细思考链，攻克算法难题与数学物理建模精准严密。',
    features: ['思维链透明可溯', '数学与算法拔群', '深度逻辑求解'],
  },
  {
    name: 'THUDM/glm-4-9b-chat',
    label: 'GLM-4-9B (硅基免费)',
    provider: 'siliconflow',
    channelName: '硅基流动 SiliconFlow (免费)',
    recommendedBaseUrl: 'https://api.siliconflow.cn/v1/',
    tag: '🆓 硅基免费 GLM',
    tagStyle: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
    description: '硅基流动免费托管的智谱开源 GLM-4-9B 模型（使用硅基流动 sk- 开头的 API Key 即可免费调用）。',
    features: ['支持 sk- 密钥', '免费开源底座', '响应稳定'],
  },
  {
    name: 'Qwen/Qwen2.5-Coder-7B-Instruct',
    label: 'Qwen2.5-Coder-7B',
    provider: 'siliconflow',
    channelName: '硅基流动 SiliconFlow',
    recommendedBaseUrl: 'https://api.siliconflow.cn/v1/',
    tag: '⚡ 通义代码特化',
    tagStyle: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    description: '阿里通义千问专为编程训练的开源代码特化小钢炮，托管在硅基流动算力集群上（支持 sk- 密钥）。',
    features: ['代码特化训练', '开源免费/低费', '响应迅速'],
  },
  {
    name: 'qwen2.5-coder',
    label: '本地 Ollama 离线版',
    provider: 'ollama',
    channelName: '本地私有化 (局域网)',
    recommendedBaseUrl: 'http://localhost:11434/v1/',
    tag: '🏠 纯离线断网运行',
    tagStyle: 'bg-slate-500/20 text-slate-300 border-slate-500/40',
    description: '直接跑在教师机本地 GPU 显卡上，不需要连接外网，适合无外网机房或封闭网络授课。',
    features: ['纯局域网脱网', '无 API 费用', '数据不出机房'],
  },
];

export default function AdminPage() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [activeTab, setActiveTab] = useState<'config' | 'skills' | 'lan' | 'docker' | 'projects' | 'platform'>('config');
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (tabParam === 'skills' || tabParam === 'lan' || tabParam === 'docker' || tabParam === 'projects' || tabParam === 'platform') {
      const timer = window.setTimeout(() => setActiveTab(tabParam), 0);
      return () => window.clearTimeout(timer);
    }
  }, []);
  const {
    config: authConfig,
    loading: sessionLoading,
    refresh: refreshSession,
    logout: logoutSession,
  } = useSession();
  const [confirmPassword, setConfirmPassword] = useState('');
  const [config, setConfig] = useState({
    base_url: 'https://apihub.agnes-ai.com/v1/',
    api_key: '',
    model_name: 'agnes-2.5-flash',
    vision_model_name: 'agnes-2.5-flash',
    image_model_name: 'agnes-image-2.1-flash',
    system_prompt: '',
  });

  // Currently saved & active model in the running backend
  const [savedModel, setSavedModel] = useState<string>('agnes-2.5-flash');
  const [savedImageModel, setSavedImageModel] = useState<string>('agnes-image-2.1-flash');
  const [savedBaseUrl, setSavedBaseUrl] = useState<string>('https://apihub.agnes-ai.com/v1/');
  const [modelCategoryFilter, setModelCategoryFilter] = useState<'all' | 'agnes' | 'coding_plan' | 'glm_free' | 'deepseek' | 'other'>('all');

  const [showApiKey, setShowApiKey] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isTestingImage, setIsTestingImage] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    imageUrl?: string;
    detectedProvider?: { name: string; base_url: string; model_name: string };
    needsCustomBaseUrl?: boolean;
  } | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'unknown' | 'checking' | 'ok' | 'missing_key' | 'error'>('unknown');
  const [isLoadingConfig, setIsLoadingConfig] = useState(false);
  const [configLoadError, setConfigLoadError] = useState<string | null>(null);

  // LAN Settings
  const [teacherIp, setTeacherIp] = useState<string>(() => {
    if (typeof window !== 'undefined' && window.location.hostname && window.location.hostname !== 'localhost') {
      return window.location.hostname;
    }
    return '192.168.1.108';
  });
  const [serverPort, setServerPort] = useState<string>(() => {
    if (typeof window !== 'undefined' && window.location.port) {
      return window.location.port;
    }
    return '7847';
  });
  const [copiedUrl, setCopiedUrl] = useState(false);

  const qrCanvasRef = useRef<HTMLCanvasElement>(null);

  const studentAccessUrl =
    authConfig?.mode === 'platform' && authConfig.ssoEnabled
      ? authConfig.ssoEntryUrl
      : `http://${teacherIp.trim() || '192.168.1.108'}:${serverPort.trim() || '8000'}/`;

  const runConnectionCheck = useCallback(
    async (
      targetCfg: { base_url: string; api_key: string; model_name: string }
    ): Promise<{ success: boolean; message: string }> => {
      if (!targetCfg.api_key || !targetCfg.api_key.trim()) {
        const resObj = {
          success: false,
          message:
            '当前未配置有效的 API Key。即使是免费的 glm-4-flash 模型，也需要在智谱开放平台免费创建个人 API Key 并填入下方。',
        };
        setConnectionStatus('missing_key');
        setTestResult(resObj);
        return resObj;
      }

      setConnectionStatus('checking');
      try {
        const res = await fetch('/api/admin/test-connection', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            base_url: targetCfg.base_url,
            api_key: targetCfg.api_key,
            model_name: targetCfg.model_name,
          }),
        });
        const data = await res.json();
        if (data.success) {
          setConnectionStatus('ok');
        } else {
          setConnectionStatus('error');
        }
        setTestResult(data);
        return data;
      } catch (err: any) {
        const resObj = { success: false, message: '测试异常: ' + (err?.message || '网络异常') };
        setConnectionStatus('error');
        setTestResult(resObj);
        return resObj;
      }
    },
    []
  );

  const loadConfig = useCallback(async (): Promise<boolean> => {
    setIsLoadingConfig(true);
    for (let retry = 0; retry < 3; retry++) {
      try {
        const res = await fetch('/api/admin/config', {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = await res.json();
          if (data && typeof data === 'object') {
            setConfig((prev) => ({
              ...prev,
              ...data,
            }));
            if (data.model_name) {
              setSavedModel(data.model_name);
            }
            if (data.image_model_name) {
              setSavedImageModel(data.image_model_name);
            }
            if (data.base_url) {
              setSavedBaseUrl(data.base_url);
            }
            setConfigLoadError(null);
            setIsLoadingConfig(false);

            if (!data.api_key || !String(data.api_key).trim() || data.is_expired_demo_key) {
              setConnectionStatus('missing_key');
              setTestResult({
                success: false,
                message: data.is_expired_demo_key
                  ? '检测到系统仍为已失效的内置示例 API Key（触发 401 / Code 1000: 身份验证失败）。请替换为您的有效 API Key 并点击保存。'
                  : '尚未配置 API Key。请填写有效的 API Key。',
              });
            } else {
              runConnectionCheck({
                base_url: data.base_url || 'https://apihub.agnes-ai.com/v1/',
                api_key: data.api_key,
                model_name: data.model_name || 'agnes-2.5-flash',
              });
            }
            return true;
          }
        } else if (res.status === 401) {
          setIsLoggedIn(false);
          setIsLoadingConfig(false);
          return false;
        } else {
          const errData = await res.json().catch(() => ({}));
          setConfigLoadError(errData.detail || '读取配置失败');
          setIsLoadingConfig(false);
          return false;
        }
      } catch {
        if (retry < 2) {
          await new Promise((r) => setTimeout(r, 600 * (retry + 1)));
          continue;
        }
        setConfigLoadError('配置网络读取异常，请点击重试');
      }
    }
    setIsLoadingConfig(false);
    return false;
  }, [runConnectionCheck]);

  // Check login state on initial mount (cookie-based session)
  useEffect(() => {
    let ignore = false;
    fetch('/api/admin/verify', { cache: 'no-store' })
      .then((r) => {
        if (ignore) return;
        if (r.ok) {
          setIsLoggedIn(true);
          loadConfig();
        } else {
          setIsLoggedIn(false);
        }
      })
      .catch(() => {
        if (!ignore) setIsLoggedIn(false);
      });
    return () => {
      ignore = true;
    };
  }, [loadConfig]);

  // Update QR code whenever URL changes or tab changes to 'lan'
  useEffect(() => {
    if (qrCanvasRef.current && activeTab === 'lan') {
      QRCode.toCanvas(
        qrCanvasRef.current,
        studentAccessUrl,
        {
          width: 220,
          margin: 1,
          color: {
            dark: '#0f172a',
            light: '#ffffff',
          },
        },
        (error) => {
          if (error) console.error(error);
        }
      );
    }
  }, [studentAccessUrl, activeTab]);

  const handleLogin = async (e?: React.FormEvent | React.MouseEvent) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    if (loginLoading) return;

    const needsSetup = Boolean(authConfig?.superadminNeedsSetup);
    const trimmedUser = (needsSetup ? authConfig?.superadminUsername || username : username).trim();
    const trimmedPass = password;

    if (!trimmedUser || !trimmedPass.trim()) {
      setLoginError('请输入管理员账号和密码');
      return;
    }

    if (needsSetup) {
      if (trimmedPass.length < 6) {
        setLoginError('管理员密码长度至少为 6 位');
        return;
      }
      if (trimmedPass !== confirmPassword) {
        setLoginError('两次输入的密码不一致');
        return;
      }
    }

    setLoginLoading(true);
    setLoginError('');

    try {
      const endpoint = needsSetup ? '/api/auth/setup-superadmin' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: trimmedUser, password: trimmedPass }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setLoginSuccess(true);
        await refreshSession();
        setTimeout(() => {
          setIsLoggedIn(true);
          setLoginSuccess(false);
          loadConfig();
        }, 300);
      } else {
        setLoginError(data.detail || '账号或密码错误，请核对后重试');
      }
    } catch (err: any) {
      setLoginError('登录服务连接异常: ' + (err?.message || '请检查网络'));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    await logoutSession();
    await refreshSession();
    setIsLoggedIn(false);
    setPassword('');
    setConfirmPassword('');
    setLoginError('');
  };

  const handleSaveConfig = async (overrideConfig?: typeof config) => {
    setIsSaving(true);
    setTestResult(null);
    const targetConfig = overrideConfig || config;
    try {
      const res = await fetch('/api/admin/config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(targetConfig),
      });
      const data = await res.json();
      if (res.ok) {
        const savedCfg = data.config || targetConfig;
        setConfig((prev) => ({ ...prev, ...savedCfg }));
        setSavedModel(savedCfg.model_name);
        setSavedImageModel(savedCfg.image_model_name || 'agnes-image-2.1-flash');
        setSavedBaseUrl(savedCfg.base_url);
        const checkRes = await runConnectionCheck(savedCfg);
        if (checkRes.success) {
          setTestResult({
            success: true,
            message: `配置已保存并连通测试通过！当前生效文本模型【${savedCfg.model_name}】、图片模型【${savedCfg.image_model_name || 'agnes-image-2.1-flash'}】，全班学生端可立即使用。`,
          });
        }
      } else {
        setTestResult({ success: false, message: data.detail || '保存失败' });
      }
    } catch (err: any) {
      setTestResult({ success: false, message: '请求失败: ' + err.message });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSelectModel = async (candidate: ModelCandidate, immediateSave: boolean = false) => {
    const nextConfig = {
      ...config,
      model_name: candidate.name,
      vision_model_name: candidate.provider === 'agnes' ? 'agnes-2.5-flash' : '',
      base_url: candidate.recommendedBaseUrl || config.base_url,
      image_model_name: candidate.recommendedImageModel || config.image_model_name,
      ...(candidate.provider === 'ollama' && !config.api_key ? { api_key: 'ollama' } : {}),
    };
    setConfig(nextConfig);
    if (immediateSave) {
      await handleSaveConfig(nextConfig);
    }
  };

  const getChannelInfo = (url: string) => {
    if (!url) return { name: '默认通道', isCodingPlan: false, badge: '通用' };
    if (url.includes('apihub.agnes-ai.com')) {
      return { name: 'Agnes AI Hub (系统默认开箱通道)', isCodingPlan: false, badge: '⭐ Agnes AI 默认' };
    }
    if (url.includes('coding/paas')) {
      return { name: '智谱 GLM Coding Plan (包季/包月专属套餐通道)', isCodingPlan: true, badge: '⚡ Coding Plan 专属' };
    }
    if (url.includes('bigmodel.cn/api/paas')) {
      return { name: '智谱开放平台 (普通按量/免费通道)', isCodingPlan: false, badge: '智谱普通平台' };
    }
    if (url.includes('deepseek.com')) {
      return { name: 'DeepSeek 官方 API 通道', isCodingPlan: false, badge: 'DeepSeek 官方' };
    }
    if (url.includes('siliconflow.cn')) {
      return { name: '硅基流动 SiliconFlow 算力通道', isCodingPlan: false, badge: '硅基流动' };
    }
    if (url.includes('11434')) {
      return { name: '本地私有化 Ollama 离线通道', isCodingPlan: false, badge: '本地离线' };
    }
    return { name: '自定义 OpenAI 兼容端点', isCodingPlan: false, badge: '自定义协议' };
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    await runConnectionCheck(config);
    setIsTesting(false);
  };

  const handleTestImageConnection = async () => {
    setIsTestingImage(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/admin/test-connection', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          base_url: config.base_url,
          api_key: config.api_key,
          model_name: config.model_name,
          image_model_name: config.image_model_name,
          test_image: true,
        }),
      });
      const data = await res.json();
      setTestResult(data);
    } catch (err: any) {
      setTestResult({ success: false, message: '图片模型测试异常: ' + (err?.message || '网络异常') });
    } finally {
      setIsTestingImage(false);
    }
  };

  const handleResetPrompt = () => {
    setConfig((prev) => ({
      ...prev,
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
   - 物理模拟与动画演示：若为小球碰撞、弹性碰撞、摆锤或运动轨迹，碰撞是动量守恒的弹性反弹，【严禁把物体从数组删除或销毁】！必须做好防除零与防粘连纠偏（Math.hypot(dx, dy) || 0.001），且四壁必须做刚性夹紧约束（ball.x = Math.max(ball.r, Math.min(canvas.width - ball.r, ball.x))），严防物体飞出屏幕导致画面变空！
   - 无尽生成类小游戏（如气球升起、敌机下落）：实体才使用计数器节流生成（同屏保持适中数量），戳破消除时伴随爆裂粒子。
   - 交互工具类（如时钟、画板、计算器）：聚焦核心交互，严禁无故强加不相关的敌人或游戏结算弹窗。
4. 【全局函数与按钮响应铁律】：
   所有由 HTML 元素点击触发的函数（特别是 \`restart()\`, \`reset()\`, \`startGame()\`），必须明确绑定至全局作用域：
   \`window.restart = function() { ... };\`
   严禁将 restart 仅声明在局部闭包内，确保点击“重新开始 / Restart”按钮 100% 灵敏生效！
5. 【自启动与视觉对比度】：
   - 页面加载后主循环必须立即自启动（气球生成飘升、粒子流动），严禁白屏或黑屏静止！
   - 画布背景必须设置具有氛围感的高级背景（如深邃宇宙 #090d16、暗蓝渐变、或有明暗对比的清新色调），得分文字必须高亮显眼（如高光亮白 #ffffff 或亮黄 #facc15，带 text-shadow），绝不可白底配白字！
6. 【全触控与操作手感】：
   同时支持鼠标移动/点击与手指触屏拖拽，交互丝滑灵敏。
7. 【多轮迭代修改与单块完整输出铁律（严防代码缺失与页面留空）】：
   - 当学生提出增量修改需求（如“要红色”、“换成蓝色”、“变大一点”、“加个按钮”等）时，必须在上一轮已有完整代码的基础上精准修改，并且【必须输出唯一的一个包含完整 <!DOCTYPE html> ... </html> 的单一 HTML 代码块】！
   - 绝对严禁只输出局部代码片段、CSS补丁或将代码拆分为多个独立代码块！所有样式写在 <style> 中，所有逻辑写在 <script> 中！
   - 修改后的主体元素（如红色的圆）必须在页面加载后【立即在屏幕中心清晰绘制呈现】（高光亮红 #ef4444 或耀眼红 #f43f5e），严禁黑屏留空等待用户点击才画！
   - 在 <script> 顶部第一行必须初始化画布尺寸：\`const canvas = document.getElementById('canvas'); canvas.width = window.innerWidth; canvas.height = window.innerHeight;\` 并立即执行绘制或启动主循环！
8. 【代码完整健壮】：
   所有变量与函数必须先定义再调用，严禁调用未定义函数，确保 JavaScript 零报错！
9. 在输出中，务必用标准 Markdown 代码块包裹唯一的完整 HTML 代码：
\`\`\`html
<!DOCTYPE html>
...
</html>
\`\`\`
并在代码块前后附上鼓励性的简明说明（按键/鼠标玩法提示与设计亮点）。`,
    }));
  };

  const handleCopyUrl = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(studentAccessUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans antialiased selection:bg-emerald-500 selection:text-white">
      {/* Background radial highlight */}
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(16,185,129,0.12),rgba(255,255,255,0))]" />

      {/* Top Header */}
      <header className="sticky top-0 z-30 h-16 bg-slate-950/80 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-8 flex items-center justify-between shrink-0 shadow-sm">
        <div className="flex items-center space-x-3.5">
          <Link
            href="/"
            className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-bold shadow-md shadow-emerald-500/20 hover:scale-105 transition active:scale-95"
            title="返回主页"
          >
            <Zap className="w-5 h-5" />
          </Link>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-sm sm:text-base font-bold text-white tracking-tight">
                Vibe Coding 教师控制台
              </h1>
              <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                /admin
              </span>
            </div>
            <p className="text-xs text-slate-400 hidden sm:flex items-center space-x-2 mt-0.5">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>50人高并发架构 · 参数热更新 · 局域网广播</span>
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {isLoggedIn && (
            <div className="hidden md:flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-800 text-xs shadow-inner">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-slate-400">当前生效模型:</span>
              <span className="font-mono font-bold text-emerald-400 tracking-wide">
                {savedModel || config.model_name || '未设置'}
              </span>
            </div>
          )}

          <Link
            href="/"
            className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-900/90 hover:bg-slate-800 rounded-xl border border-slate-800 transition shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>返回学生工作台</span>
          </Link>

          {isLoggedIn && (
            <button
              onClick={handleLogout}
              className="inline-flex items-center space-x-1.5 px-3.5 py-1.5 text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 rounded-xl transition shadow-sm"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">安全退出</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto p-4 sm:p-8 space-y-6">
        {!isLoggedIn ? (
          /* Polished Login Screen */
          <div className="max-w-md mx-auto my-12">
            <div className="relative rounded-3xl bg-slate-900/80 backdrop-blur-xl border border-slate-800/90 p-7 sm:p-9 shadow-2xl shadow-black/80 space-y-6 overflow-hidden">
              {/* Card top ambient accent */}
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />

              {/* Title & Badge */}
              <div className="text-center space-y-2 pt-1">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shadow-inner">
                  <ShieldCheck className="w-7 h-7 text-emerald-400" />
                </div>
                <h2 className="text-xl font-bold text-white tracking-tight">
                  {authConfig?.superadminNeedsSetup ? '首次初始化超级管理员密码' : '超级管理员 / 教师控制台登录'}
                </h2>
                <p className="text-xs text-slate-400">
                  {authConfig?.superadminNeedsSetup
                    ? '当前环境尚未设置超级管理员密码，请先设置初始密码以启用并锁定控制台'
                    : '超级管理员仅限通过此 /admin 页面验证登录'}
                </p>
              </div>

              {sessionLoading && !authConfig ? (
                <div className="py-10 flex flex-col items-center justify-center space-y-3 text-xs text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
                  <span>正在加载管理员配置...</span>
                </div>
              ) : (
              /* Login / First-run Setup Form */
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">
                    管理员账号
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                      <User className="w-4 h-4" />
                    </div>
                    <input
                      type="text"
                      value={authConfig?.superadminNeedsSetup ? authConfig.superadminUsername || 'admin' : username}
                      onChange={(e) => setUsername(e.target.value)}
                      readOnly={Boolean(authConfig?.superadminNeedsSetup)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleLogin(e);
                      }}
                      required
                      placeholder="请输入管理员账号"
                      autoComplete="username"
                      className="w-full bg-slate-950/90 border border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-300">
                    {authConfig?.superadminNeedsSetup ? '设置初始密码（至少 6 位）' : '管理员密码'}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                      <Lock className="w-4 h-4" />
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleLogin(e);
                      }}
                      required
                      placeholder={authConfig?.superadminNeedsSetup ? '请输入至少 6 位初始密码' : '请输入管理员密码'}
                      autoComplete={authConfig?.superadminNeedsSetup ? 'new-password' : 'current-password'}
                      className="w-full bg-slate-950/90 border border-slate-800 rounded-xl pl-10 pr-11 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-500 hover:text-slate-300 transition"
                      tabIndex={-1}
                      title={showPassword ? '隐藏密码' : '显示密码'}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {authConfig?.superadminNeedsSetup && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-slate-300">
                      确认初始密码
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-500">
                        <Lock className="w-4 h-4" />
                      </div>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        placeholder="再次输入密码"
                        autoComplete="new-password"
                        className="w-full bg-slate-950/90 border border-slate-800 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition"
                      />
                    </div>
                  </div>
                )}

                {/* Error Banner */}
                {loginError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs rounded-xl flex items-center space-x-2 animate-in fade-in slide-in-from-top-1 duration-200">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span className="flex-1">{loginError}</span>
                  </div>
                )}

                {/* Success Banner */}
                {loginSuccess && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-xs rounded-xl flex items-center space-x-2 animate-in fade-in duration-200">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                    <span>身份验证成功，正在进入教师控制台...</span>
                  </div>
                )}

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={loginLoading || loginSuccess}
                  className="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-50 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-emerald-950 flex items-center justify-center space-x-2 active:scale-[0.99] cursor-pointer"
                >
                  {loginLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{authConfig?.superadminNeedsSetup ? '正在初始化...' : '正在验证凭据...'}</span>
                    </>
                  ) : loginSuccess ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>验证通过</span>
                    </>
                  ) : (
                    <span>{authConfig?.superadminNeedsSetup ? '完成初始化并进入控制台' : '登 录 管 理 后 台'}</span>
                  )}
                </button>
              </form>
              )}

              {/* Security Privacy Notice */}
              <div className="pt-3 border-t border-slate-800/80 text-[11px] text-slate-400 flex items-center justify-between gap-2">
                <div className="flex items-center space-x-1.5">
                  <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>受保护的管理通道</span>
                </div>
                <Link href="/login" className="text-emerald-400 hover:text-emerald-300 hover:underline whitespace-nowrap">
                  学生 / 教师登录入口 →
                </Link>
              </div>
            </div>
          </div>
        ) : (
          /* Authenticated Dashboard */
          <div className="space-y-6">
            {/* Top Navigation Tabs */}
            <div className="bg-slate-900/60 p-1.5 rounded-2xl border border-slate-800 flex flex-wrap gap-1.5">
              <button
                onClick={() => setActiveTab('config')}
                className={`flex-1 min-w-[140px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition flex items-center justify-center space-x-2 ${
                  activeTab === 'config'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950 font-semibold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Sliders className="w-4 h-4" />
                <span>大模型动态热配置</span>
              </button>

              <button
                onClick={() => setActiveTab('lan')}
                className={`flex-1 min-w-[140px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition flex items-center justify-center space-x-2 ${
                  activeTab === 'lan'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950 font-semibold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Wifi className="w-4 h-4" />
                <span>局域网学生接入 (扫码)</span>
              </button>

              <button
                onClick={() => setActiveTab('docker')}
                className={`flex-1 min-w-[140px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition flex items-center justify-center space-x-2 ${
                  activeTab === 'docker'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950 font-semibold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Package className="w-4 h-4" />
                <span>Docker 部署包与运维</span>
              </button>

              <button
                onClick={() => setActiveTab('projects')}
                className={`flex-1 min-w-[140px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition flex items-center justify-center space-x-2 ${
                  activeTab === 'projects'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950 font-semibold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span>社团学生作品归档</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-mono font-bold">
                  管理
                </span>
              </button>

              <button
                onClick={() => setActiveTab('skills')}
                className={`flex-1 min-w-[140px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition flex items-center justify-center space-x-2 ${
                  activeTab === 'skills'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950 font-semibold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <FileArchive className="w-4 h-4" />
                <span>技能包管理</span>
              </button>

              <button
                onClick={() => setActiveTab('platform')}
                className={`flex-1 min-w-[140px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition flex items-center justify-center space-x-2 ${
                  activeTab === 'platform'
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-950 font-semibold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                <span>平台对接与成员管理</span>
              </button>
            </div>

            {/* Tab 1: Model Config */}
            {activeTab === 'config' && (
              <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white flex items-center space-x-2.5">
                      <span>大模型服务参数 (热更新生效)</span>
                      <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2.5 py-0.5 rounded-full font-mono">
                        持久化至 config.json
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      修改后无需重启 Docker 容器，实时写入内存并无缝下发给全班学生
                    </p>
                  </div>
                  <div className="flex items-center space-x-3 shrink-0">
                    <button
                      onClick={() => loadConfig()}
                      disabled={isLoadingConfig}
                      title="从服务器重新获取最新配置"
                      className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-medium rounded-xl border border-slate-700 transition flex items-center space-x-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 text-slate-300 ${isLoadingConfig ? 'animate-spin' : ''}`} />
                      <span>{isLoadingConfig ? '读取中...' : '刷新'}</span>
                    </button>
                    <button
                      onClick={handleTestConnection}
                      disabled={isTesting}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 text-xs font-medium rounded-xl border border-slate-700 transition flex items-center space-x-2 cursor-pointer"
                    >
                      {isTesting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                      ) : (
                        <Zap className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span>{isTesting ? '正在测试连接...' : '测试大模型连通性'}</span>
                    </button>
                    <button
                      onClick={() => handleSaveConfig()}
                      disabled={isSaving}
                      className="px-5 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition shadow-md shadow-emerald-950 flex items-center space-x-2 cursor-pointer"
                    >
                      {isSaving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      <span>{isSaving ? '保存中...' : '保存并下发生效'}</span>
                    </button>
                  </div>
                </div>

                {/* 🌟 核心看版：系统当前实时生效模型状态 (清楚知道系统在用哪个模型) */}
                <div className="relative overflow-hidden bg-gradient-to-br from-slate-900 via-emerald-950/40 to-slate-900 border-2 border-emerald-500/40 rounded-2xl p-5 sm:p-6 shadow-xl">
                  <div className="absolute top-0 right-0 transform translate-x-4 -translate-y-4 w-40 h-40 bg-emerald-500/10 rounded-full blur-2xl pointer-events-none" />
                  <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                          </span>
                          <span>系统当前生效模型 (全班运行中)</span>
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-mono bg-slate-800/90 text-slate-300 border border-slate-700">
                          {getChannelInfo(savedBaseUrl).badge}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-baseline gap-3">
                        <span className="text-2xl sm:text-3xl font-black text-white font-mono tracking-tight drop-shadow-sm">
                          {savedModel || config.model_name || '未配置'}
                        </span>
                        <span className="text-xs px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-700 text-teal-300 font-mono">
                          图片模型: {savedImageModel || config.image_model_name || 'agnes-image-2.1-flash'}
                        </span>
                        <span className="text-xs sm:text-sm text-slate-300 font-medium">
                          通道：{getChannelInfo(savedBaseUrl).name}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400 flex items-center space-x-1.5">
                        <CheckCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>学生在工作台输入自然语言指令时，系统将直接由上述模型驱动并生成 Web 应用代码与按需图像。</span>
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row md:flex-col items-start md:items-end gap-2.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-slate-800">
                      {config.model_name !== savedModel || config.image_model_name !== savedImageModel ? (
                        <div className="flex flex-col items-start md:items-end gap-1.5">
                          <span className="px-3 py-1 bg-amber-500/20 text-amber-300 border border-amber-500/40 rounded-xl text-xs font-medium flex items-center space-x-1.5">
                            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                            <span>已选新配置：<strong className="font-mono text-white">{config.model_name}</strong> (未下发)</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSaveConfig()}
                            disabled={isSaving}
                            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-950 transition flex items-center space-x-1 cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>立即下发并应用此模型</span>
                          </button>
                        </div>
                      ) : (
                        <div className="text-right">
                          {connectionStatus === 'ok' ? (
                            <>
                              <div className="inline-flex items-center space-x-1 text-xs text-emerald-400 font-medium">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                <span>接口已验证连通 · 同步至 config.json</span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">50人并发热就绪</div>
                            </>
                          ) : connectionStatus === 'checking' ? (
                            <div className="inline-flex items-center space-x-1.5 text-xs text-amber-300 font-medium">
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>正在验证 API Key 连通性...</span>
                            </div>
                          ) : (
                            <>
                              <div className="inline-flex items-center space-x-1 text-xs text-rose-400 font-semibold">
                                <AlertTriangle className="w-4 h-4 text-rose-400" />
                                <span>
                                  {connectionStatus === 'missing_key'
                                    ? '未配置有效 API Key（待填写）'
                                    : '模型鉴权或连接异常（不可用）'}
                                </span>
                              </div>
                              <div className="text-[11px] text-rose-300/80 mt-0.5">
                                请在下方填写有效 Key 后保存测试
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick API Key Setup Banner when missing or failing auth */}
                {(connectionStatus === 'missing_key' || connectionStatus === 'error') && (
                  <div className="p-4 sm:p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="flex items-center space-x-2 text-xs font-bold text-amber-300">
                        <Key className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>快速填写 / 更新 API Key（即使是免费模型 glm-4-flash 也需要对应平台的有效 Key）</span>
                      </div>
                      {config.base_url.includes('bigmodel.cn') && (
                        <a
                          href="https://open.bigmodel.cn/usercenter/apikeys"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs text-emerald-400 hover:text-emerald-300 hover:underline font-medium shrink-0"
                        >
                          免费申请智谱官方 Key (ID.Secret格式) ↗
                        </a>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        value={config.api_key}
                        onChange={(e) => setConfig({ ...config, api_key: e.target.value })}
                        placeholder="智谱 Key 形如 xxxxxxxx.yyyyyyyy；硅基/中转站 Key 形如 sk-xxxxxx"
                        className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey(!showApiKey)}
                        className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-medium border border-slate-700 transition cursor-pointer shrink-0"
                      >
                        {showApiKey ? '隐藏' : '显示'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSaveConfig()}
                        disabled={isSaving}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition shadow cursor-pointer shrink-0 flex items-center justify-center space-x-1.5"
                      >
                        {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                        <span>保存并测试连通</span>
                      </button>
                    </div>

                    {/* Live format mismatch warning + inline Base URL / Model editor for sk- keys */}
                    {config.api_key.trim().startsWith('sk-') && config.base_url.includes('bigmodel.cn') && (
                      <div className="p-3 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 space-y-2">
                        <div className="font-semibold text-rose-300 flex items-center space-x-1.5">
                          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                          <span>
                            格式提醒：智谱官方端点 (open.bigmodel.cn) 不支持 <code className="font-mono text-white">sk-</code> 开头的 Key！
                          </span>
                        </div>
                        <p className="text-[11px] text-rose-200/90 leading-relaxed">
                          智谱官方 Key 中间带有一个英文句号 <code className="font-mono text-white">.</code>。如果您的 <code className="font-mono text-white">sk-</code> Key 来自第三方中转站（OneAPI/NewAPI）或硅基流动，请在下方同步填入该平台对应的 Base URL 和模型名称：
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                          <input
                            type="text"
                            value={config.base_url}
                            onChange={(e) => setConfig({ ...config, base_url: e.target.value })}
                            placeholder="中转站/服务商 Base URL，如 https://api.siliconflow.cn/v1/"
                            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                          />
                          <input
                            type="text"
                            value={config.model_name}
                            onChange={(e) => setConfig({ ...config, model_name: e.target.value })}
                            placeholder="模型名称，如 glm-4-flash 或 THUDM/glm-4-9b-chat"
                            className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Config Load Error Banner */}
                {configLoadError && (
                  <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs flex items-center justify-between gap-3">
                    <div className="flex items-center space-x-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                      <span>{configLoadError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => loadConfig()}
                      disabled={isLoadingConfig}
                      className="px-3 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/30 text-amber-200 rounded-lg text-xs font-medium transition flex items-center space-x-1 cursor-pointer shrink-0"
                    >
                      <RefreshCw className={`w-3 h-3 ${isLoadingConfig ? 'animate-spin' : ''}`} />
                      <span>点击重试</span>
                    </button>
                  </div>
                )}

                {/* Test Result Callout */}
                {testResult && (
                  <div
                    className={`p-4 rounded-2xl border text-xs flex flex-col space-y-2 ${
                      testResult.success
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                    }`}
                  >
                    <div className="flex items-start space-x-3">
                      {testResult.success ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
                      ) : (
                        <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                      )}
                      <div className="flex-1 whitespace-pre-wrap break-all leading-relaxed">
                        {testResult.message}
                      </div>
                    </div>
                    {testResult.imageUrl && (
                      <div className="pt-2 border-t border-emerald-500/20 flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={testResult.imageUrl}
                          alt="测试生图结果"
                          className="w-16 h-16 rounded-xl object-cover border border-emerald-500/40 bg-slate-950"
                        />
                        <span className="text-xs text-emerald-200">
                          图片模型生成预览成功，学生创作中调用 <code className="font-mono text-white">window.generateImage()</code> 可直接使用。
                        </span>
                      </div>
                    )}
                    {testResult.detectedProvider && (
                      <div className="pt-2 border-t border-rose-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <span className="text-emerald-200 text-xs">
                          ✨ 自动探测到该 Key 可直接用于 <strong>{testResult.detectedProvider.name}</strong>：
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            const next = {
                              ...config,
                              base_url: testResult.detectedProvider!.base_url,
                              model_name: testResult.detectedProvider!.model_name,
                            };
                            setConfig(next);
                            handleSaveConfig(next);
                          }}
                          className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 flex items-center space-x-1.5 shadow"
                        >
                          <Zap className="w-3.5 h-3.5" />
                          <span>一键切换为 {testResult.detectedProvider.name} 并保存</span>
                        </button>
                      </div>
                    )}
                    {(testResult.message.includes('身份验证失败') || testResult.message.includes('令牌已过期')) && (
                      <div className="pt-2 border-t border-rose-500/20 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-rose-200 text-xs">
                          当前 API Key 在对应平台未通过鉴权，如需使用智谱免费 glm-4-flash 请前往获取带点号(.)的智谱 Key：
                        </span>
                        <a
                          href="https://open.bigmodel.cn/usercenter/apikeys"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1 bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40 rounded-lg text-xs font-medium transition shrink-0"
                        >
                          前往智谱开放平台管理 Key ↗
                        </a>
                      </div>
                    )}
                    {(testResult.message.includes('余额不足或无可用资源包') || testResult.message.includes('1113')) && (
                      <div className="pt-2 border-t border-rose-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="text-amber-200 text-xs leading-relaxed">
                          💡 <strong>检测到 Coding Plan 套餐通道不匹配</strong>：包季/包月套餐须使用专用的 <code className="text-amber-300 font-mono bg-amber-950/60 px-1 py-0.5 rounded">/coding/</code> 接口端点。
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = {
                              ...config,
                              base_url: 'https://open.bigmodel.cn/api/coding/paas/v4/',
                              model_name: 'glm-5.3-flash',
                            };
                            setConfig(next);
                            handleSaveConfig(next);
                          }}
                          className="px-3 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 flex items-center space-x-1"
                        >
                          <Zap className="w-3.5 h-3.5 text-amber-400" />
                          <span>一键切换为 Coding Plan 专属端点并保存</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* 🎯 可用大模型候选库与一键设置矩阵 */}
                <div className="space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-bold text-white flex items-center space-x-2">
                        <Cpu className="w-4 h-4 text-emerald-400" />
                        <span>大模型候选库 (点击任意模型直接设置当前使用)</span>
                      </h4>
                      <p className="text-xs text-slate-400">
                        点击卡片上的【设为当前使用模型】将自动匹配对应服务商的 Base URL，避免通道不匹配报错
                      </p>
                    </div>

                    {/* Filter Pills */}
                    <div className="flex flex-wrap items-center gap-1.5 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
                      <button
                        type="button"
                        onClick={() => setModelCategoryFilter('all')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                          modelCategoryFilter === 'all'
                            ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        全部 ({MODEL_CANDIDATES.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setModelCategoryFilter('agnes')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                          modelCategoryFilter === 'agnes'
                            ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        ⭐ Agnes AI (默认)
                      </button>
                      <button
                        type="button"
                        onClick={() => setModelCategoryFilter('coding_plan')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer flex items-center space-x-1 ${
                          modelCategoryFilter === 'coding_plan'
                            ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        <span>⚡ 智谱 Coding Plan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setModelCategoryFilter('glm_free')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                          modelCategoryFilter === 'glm_free'
                            ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        🆓 智谱开放平台
                      </button>
                      <button
                        type="button"
                        onClick={() => setModelCategoryFilter('deepseek')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                          modelCategoryFilter === 'deepseek'
                            ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        🚀 DeepSeek
                      </button>
                      <button
                        type="button"
                        onClick={() => setModelCategoryFilter('other')}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition cursor-pointer ${
                          modelCategoryFilter === 'other'
                            ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        其它 (硅基/Ollama)
                      </button>
                    </div>
                  </div>

                  {/* Model Cards Grid */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {MODEL_CANDIDATES.filter((m) => {
                      if (modelCategoryFilter === 'all') return true;
                      if (modelCategoryFilter === 'agnes') return m.provider === 'agnes';
                      if (modelCategoryFilter === 'coding_plan') return m.provider === 'coding_plan';
                      if (modelCategoryFilter === 'glm_free') return m.provider === 'glm_free';
                      if (modelCategoryFilter === 'deepseek') return m.provider === 'deepseek';
                      if (modelCategoryFilter === 'other') return m.provider === 'siliconflow' || m.provider === 'ollama';
                      return true;
                    }).map((candidate) => {
                      const isSystemActive = savedModel === candidate.name;
                      const isCurrentSelected = config.model_name === candidate.name;

                      return (
                        <div
                          key={candidate.name}
                          className={`relative rounded-2xl p-4 transition-all flex flex-col justify-between border ${
                            isSystemActive && isCurrentSelected
                              ? 'bg-slate-900/90 border-emerald-500 shadow-lg shadow-emerald-950/50 ring-1 ring-emerald-500/40'
                              : isCurrentSelected
                              ? 'bg-slate-900/90 border-amber-500/60 ring-1 ring-amber-500/30'
                              : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700 hover:bg-slate-900/60'
                          }`}
                        >
                          {/* Active Pill Badge on Top Right */}
                          <div className="flex items-start justify-between gap-2 mb-2">
                            <div className="space-y-0.5">
                              <span className="font-mono font-bold text-sm text-white tracking-tight flex items-center space-x-1.5">
                                <span>{candidate.label}</span>
                              </span>
                              <div className="text-[11px] text-slate-400 font-mono truncate max-w-[190px]">
                                {candidate.name}
                              </div>
                            </div>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border shrink-0 ${candidate.tagStyle}`}>
                              {candidate.tag}
                            </span>
                          </div>

                          <p className="text-xs text-slate-400 leading-relaxed mb-3 line-clamp-2">
                            {candidate.description}
                          </p>

                          {/* Features Pills */}
                          <div className="flex flex-wrap gap-1.5 mb-3.5">
                            {candidate.features.map((feat, idx) => (
                              <span
                                key={idx}
                                className="text-[10px] px-2 py-0.5 bg-slate-900 border border-slate-800 text-slate-300 rounded-md"
                              >
                                {feat}
                              </span>
                            ))}
                          </div>

                          {/* Action Footer */}
                          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                            {isSystemActive && isCurrentSelected ? (
                              <div className="w-full py-1.5 px-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center justify-center space-x-1.5 shadow-sm">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                <span>✔ 当前全校生效使用中</span>
                              </div>
                            ) : isCurrentSelected ? (
                              <div className="w-full flex items-center gap-2">
                                <span className="flex-1 text-center py-1.5 text-xs text-amber-300 font-medium bg-amber-500/10 border border-amber-500/30 rounded-xl">
                                  已选定 (未保存)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleSaveConfig()}
                                  disabled={isSaving}
                                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold transition cursor-pointer shrink-0"
                                >
                                  保存生效
                                </button>
                              </div>
                            ) : (
                              <div className="w-full flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleSelectModel(candidate, false)}
                                  className="flex-1 py-1.5 px-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 rounded-xl text-xs font-medium transition cursor-pointer truncate"
                                  title={`选择 ${candidate.label} 作为编辑模型`}
                                >
                                  设为使用模型
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleSelectModel(candidate, true)}
                                  disabled={isSaving}
                                  className="py-1.5 px-2.5 bg-emerald-600/30 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-emerald-500/40 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 flex items-center space-x-1"
                                  title="立即选定并保存到系统，全班实时生效"
                                >
                                  <Zap className="w-3 h-3" />
                                  <span>一键生效</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* 底层连接参数配置 (Base URL 与 Model Name) */}
                <div className="p-4 sm:p-5 bg-slate-950/60 border border-slate-800 rounded-2xl space-y-4">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-800/80">
                    <span className="text-xs font-bold text-slate-300 flex items-center space-x-1.5">
                      <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                      <span>底层 API 协议与模型参数细项</span>
                    </span>
                    <span className="text-[11px] text-slate-500">
                      可在上方直接点击模型卡片，也可在下方手动微调
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-1.5">
                      <label className="block text-xs font-medium text-slate-300 flex items-center space-x-1.5">
                        <Globe className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Base URL (OpenAI 兼容协议端点)</span>
                      </label>
                      <input
                        type="text"
                        value={config.base_url}
                        onChange={(e) => setConfig({ ...config, base_url: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                      />
                      <div className="text-[11px] text-slate-500 space-y-0.5">
                        <div>智谱包季/包月 Coding Plan：<code className="text-emerald-400 font-semibold">https://open.bigmodel.cn/api/coding/paas/v4/</code></div>
                        <div>智谱开放平台普通按量计费：<code className="text-slate-400">https://open.bigmodel.cn/api/paas/v4/</code></div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs font-medium text-slate-300 flex items-center space-x-1.5">
                          <Sliders className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Model Name (模型名称)</span>
                        </label>
                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                          config.model_name === savedModel
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}>
                          {config.model_name === savedModel ? '🟢 当前生效中' : '🟠 待保存下发'}
                        </span>
                      </div>

                      {/* Dropdown Quick Select */}
                      <div className="space-y-2">
                        <select
                          value={MODEL_CANDIDATES.some((m) => m.name === config.model_name) ? config.model_name : 'custom'}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (val !== 'custom') {
                              const found = MODEL_CANDIDATES.find((m) => m.name === val);
                              if (found) {
                                handleSelectModel(found, false);
                              }
                            }
                          }}
                          className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500 cursor-pointer"
                        >
                          <optgroup label="⭐ Agnes AI Hub (系统默认开箱通道)">
                            <option value="agnes-2.5-flash">Agnes-2.5-Flash (系统默认 · 文本/代码)</option>
                          </optgroup>
                          <optgroup label="⚡ 智谱 Coding Plan (包季/包月专属)">
                            <option value="glm-5.3-flash">GLM-5.3-Flash (推荐首选 · 极速出代码)</option>
                            <option value="glm-5.3">GLM-5.3 (旗舰思考版 · 深度长链逻辑)</option>
                            <option value="glm-5.2">GLM-5.2 (稳定经典版)</option>
                          </optgroup>
                          <optgroup label="🆓 智谱开放平台 (普通按量/免费)">
                            <option value="glm-4-flash">GLM-4-Flash (官方永久免费)</option>
                            <option value="glm-4-plus">GLM-4-Plus (开放平台旗舰)</option>
                          </optgroup>
                          <optgroup label="🚀 DeepSeek 官方">
                            <option value="deepseek-chat">DeepSeek-V3 (开源顶流)</option>
                            <option value="deepseek-reasoner">DeepSeek-R1 (推理思考)</option>
                          </optgroup>
                          <optgroup label="其它主流提供商">
                            <option value="THUDM/glm-4-9b-chat">硅基流动 GLM-4-9B (免费 · 支持 sk- Key)</option>
                            <option value="Qwen/Qwen2.5-Coder-7B-Instruct">硅基流动 Qwen2.5-Coder-7B</option>
                            <option value="qwen2.5-coder">本地 Ollama (完全离线)</option>
                          </optgroup>
                          <option value="custom">✏️ 自定义输入其他模型名称...</option>
                        </select>

                        <input
                          type="text"
                          value={config.model_name}
                          onChange={(e) => setConfig({ ...config, model_name: e.target.value })}
                          placeholder="可直接在此修改或输入文本模型代号"
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                        />

                        <div className="pt-2 space-y-1.5">
                          <label className="block text-xs font-medium text-slate-300 flex items-center justify-between">
                            <span className="flex items-center space-x-1.5">
                              <Eye className="w-3.5 h-3.5 text-sky-400" />
                              <span>Vision Model Name (图像/手写识别模型 · 可选)</span>
                            </span>
                            <span className="text-[11px] text-slate-500">留空则沿用主模型</span>
                          </label>
                          <input
                            type="text"
                            value={config.vision_model_name}
                            onChange={(e) => setConfig({ ...config, vision_model_name: e.target.value })}
                            placeholder="默认 agnes-2.5-flash（支持看图、OCR、手写识别）"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-sky-500 focus:ring-1 focus:ring-sky-500"
                          />
                        </div>

                        <div className="pt-2 space-y-1.5">
                          <label className="block text-xs font-medium text-slate-300 flex items-center justify-between">
                            <span className="flex items-center space-x-1.5">
                              <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                              <span>Image Model Name (文生图模型)</span>
                            </span>
                            <button
                              type="button"
                              onClick={handleTestImageConnection}
                              disabled={isTestingImage}
                              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-teal-300 rounded-lg text-[11px] font-medium border border-slate-700 transition flex items-center space-x-1 cursor-pointer"
                            >
                              {isTestingImage ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                              <span>{isTestingImage ? '生图测试中...' : '测试图片模型'}</span>
                            </button>
                          </label>
                          <input
                            type="text"
                            value={config.image_model_name}
                            onChange={(e) => setConfig({ ...config, image_model_name: e.target.value })}
                            placeholder="例如 agnes-image-2.1-flash"
                            className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500"
                          />
                        </div>
                      </div>

                      <p className="text-[11px] text-slate-500">
                        系统默认配置：文本/视觉识别 <span className="text-emerald-400 font-mono font-semibold">agnes-2.5-flash</span> · 文生图 <span className="text-teal-400 font-mono font-semibold">agnes-image-2.1-flash</span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-slate-300 flex items-center space-x-1.5">
                      <Key className="w-3.5 h-3.5 text-emerald-400" />
                      <span>API Key (教师机端存储与安全物理隔离)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowApiKey(!showApiKey)}
                      className="text-[11px] text-emerald-400 hover:text-emerald-300 transition flex items-center space-x-1 cursor-pointer"
                    >
                      {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showApiKey ? '隐藏 Key' : '查看完整 Key'}</span>
                    </button>
                  </div>
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={config.api_key}
                    onChange={(e) => setConfig({ ...config, api_key: e.target.value })}
                    placeholder="请输入大模型 API Key（例如智谱平台的 xxxxxxxx.yyyyyyyy）"
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl px-4 py-2.5 text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                  />
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-slate-500 pt-0.5">
                    <span>🔒 API Key 仅保存在教师机后台，学生端浏览器无法查看或窃取。</span>
                    {config.base_url.includes('bigmodel.cn') && (
                      <a
                        href="https://open.bigmodel.cn/usercenter/apikeys"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-400 hover:text-emerald-300 hover:underline flex items-center space-x-1 shrink-0"
                      >
                        <span>获取智谱开放平台 API Key ↗</span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-slate-300 flex items-center space-x-1.5">
                      <FileText className="w-3.5 h-3.5 text-emerald-400" />
                      <span>System Prompt 系统预设词（驱动学生生成高完成度多文件 Web 应用）</span>
                    </label>
                    <button
                      type="button"
                      onClick={handleResetPrompt}
                      className="text-[11px] text-slate-400 hover:text-emerald-400 transition flex items-center space-x-1"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>恢复默认社团高保真预设</span>
                    </button>
                  </div>
                  <textarea
                    value={config.system_prompt}
                    onChange={(e) => setConfig({ ...config, system_prompt: e.target.value })}
                    rows={9}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-4 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 leading-relaxed"
                  />
                  <p className="text-[11px] text-slate-500">
                    预设词内置了 Web Audio 免编译音效引擎、Canvas 防重影清屏铁律、全触屏纠偏映射与单块完整输出规范。
                  </p>
                </div>
              </div>
            )}

            {/* Tab 2: LAN Access */}
            {activeTab === 'lan' && (
              <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl">
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-white flex items-center space-x-2">
                    <Wifi className="w-5 h-5 text-emerald-400" />
                    <span>社团局域网学生接入指南 (约50人并发)</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    教师机部署在机房或个人电脑，学生通过机房局域网或教室 Wi-Fi 即可即时打开工作台
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                  <div className="space-y-4 text-xs text-slate-300">
                    <div className="bg-slate-950 border border-slate-800/80 rounded-2xl p-5 space-y-3">
                      <div className="font-bold text-emerald-400 flex items-center space-x-2">
                        <div className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center text-[11px] font-bold">
                          1
                        </div>
                        <span>在教师机查询本机局域网 IP</span>
                      </div>
                      <ol className="list-decimal list-inside space-y-2 text-slate-400 leading-relaxed pl-1">
                        <li>
                          按下快捷键{' '}
                          <kbd className="px-2 py-0.5 bg-slate-800 text-white rounded text-[11px] font-mono border border-slate-700">
                            Win + R
                          </kbd>
                          ，输入 <code className="text-emerald-300 font-mono">cmd</code> 并回车打开终端。
                        </li>
                        <li>
                          在命令窗口中输入：
                          <code className="text-emerald-300 font-mono font-bold ml-1.5 px-1.5 py-0.5 bg-slate-900 rounded">
                            ipconfig
                          </code>
                        </li>
                        <li>
                          找到“以太网”或“无线局域网 WLAN”下的{' '}
                          <strong className="text-white">IPv4 地址</strong>（例如{' '}
                          <code className="text-amber-300 font-mono">192.168.1.108</code>）。
                        </li>
                      </ol>
                    </div>

                    <div className="bg-slate-950 border border-slate-800/80 rounded-2xl p-5 space-y-3">
                      <div className="font-bold text-emerald-400 flex items-center space-x-2">
                        <div className="w-5 h-5 rounded-full bg-emerald-500/20 flex items-center justify-center text-[11px] font-bold">
                          2
                        </div>
                        <span>配置当前学生访问地址</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <input
                          type="text"
                          value={teacherIp}
                          onChange={(e) => setTeacherIp(e.target.value)}
                          placeholder="例如: 192.168.1.108"
                          className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-white font-mono focus:outline-none focus:border-emerald-500"
                        />
                        <input
                          type="text"
                          value={serverPort}
                          onChange={(e) => setServerPort(e.target.value)}
                          placeholder="8000"
                          className="w-20 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-white font-mono text-center focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <div className="text-[11px] text-slate-400 flex items-center justify-between pt-1">
                        <span>电脑浏览器直接访问该链接</span>
                        <button
                          onClick={handleCopyUrl}
                          className="text-emerald-400 hover:text-emerald-300 font-medium flex items-center space-x-1 cursor-pointer"
                        >
                          {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedUrl ? '已复制' : '复制地址'}</span>
                        </button>
                      </div>
                    </div>

                    <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4 text-amber-300 space-y-1.5">
                      <div className="font-bold flex items-center space-x-1.5 text-xs">
                        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        <span>防火墙排查常见提示：</span>
                      </div>
                      <p className="text-[11px] leading-relaxed text-amber-200/80">
                        若机房学生无法打开网页，通常是 Windows Defender 防火墙拦截了 8000 端口。
                        教师可在控制面板“Windows Defender 防火墙”的入站规则中放行对应端口，或上课时开启教师机笔记本的“移动热点”让学生直接连接。
                      </p>
                    </div>
                  </div>

                  {/* QR Code Presentation Box */}
                  <div className="bg-slate-950 border border-slate-800/90 rounded-3xl p-7 flex flex-col items-center justify-center text-center space-y-4 shadow-xl">
                    <div className="font-bold text-white text-sm flex items-center space-x-2">
                      <QrCode className="w-4 h-4 text-emerald-400" />
                      <span>学生端扫码即用（免输入链接）</span>
                    </div>

                    <div className="p-3 bg-white rounded-2xl shadow-xl">
                      <canvas ref={qrCanvasRef} className="w-52 h-52 block" />
                    </div>

                    <div className="space-y-1">
                      <div className="text-xs text-slate-400">手机相机或微信扫一扫即可直接进入平台</div>
                      <div className="text-emerald-400 font-mono text-sm font-semibold select-all pt-0.5">
                        {studentAccessUrl}
                      </div>
                    </div>

                    <button
                      onClick={handleCopyUrl}
                      className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-medium rounded-xl border border-slate-800 transition flex items-center space-x-2 cursor-pointer"
                    >
                      {copiedUrl ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                      <span>{copiedUrl ? '已成功复制链接' : '一键复制学生访问链接'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 3: Docker Deployment & Package */}
            {activeTab === 'docker' && (
              <div className="bg-slate-900/70 border border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-800">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-white flex items-center space-x-2">
                      <Package className="w-5 h-5 text-sky-400" />
                      <span>Docker 部署包与运维控制</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      教师机 Windows 10 安装 Docker Desktop 后，一条命令即可启动全异步高并发服务
                    </p>
                  </div>
                  <a
                    href="/api/admin/download-bundle"
                    download="vibe-coding-club-deployment.zip"
                    className="inline-flex items-center space-x-2 px-5 py-2.5 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white text-xs font-semibold rounded-xl shadow-md transition"
                  >
                    <Package className="w-4 h-4" />
                    <span>下载 Docker 离线部署包 (ZIP)</span>
                  </a>
                </div>

                {/* Terminal Commands Card */}
                <div className="bg-slate-950 border border-slate-800 rounded-2xl p-5 text-xs font-mono space-y-2.5 text-slate-300 shadow-inner">
                  <div className="text-emerald-400 font-bold flex items-center space-x-2 pb-1 border-b border-slate-800/80">
                    <Terminal className="w-4 h-4" />
                    <span># 教师机 Windows 10 PowerShell / CMD 常用运维命令</span>
                  </div>
                  <div className="text-slate-500 pt-1">
                    # 1. 在解压后的部署目录打开终端，后台一键启动服务
                  </div>
                  <div className="p-2.5 bg-slate-900 rounded-xl text-emerald-300 font-bold select-all">
                    docker-compose up -d
                  </div>
                  <div className="text-slate-500 pt-1"># 2. 检查容器健康状态与端口监听</div>
                  <div className="p-2.5 bg-slate-900 rounded-xl text-emerald-300 select-all">
                    docker-compose ps
                  </div>
                  <div className="text-slate-500 pt-1"># 3. 跟踪全班学生的模型调用与实时流式输出</div>
                  <div className="p-2.5 bg-slate-900 rounded-xl text-emerald-300 select-all">
                    docker-compose logs -f
                  </div>
                  <div className="text-slate-500 pt-1"># 4. 停止并释放容器资源</div>
                  <div className="p-2.5 bg-slate-900 rounded-xl text-emerald-300 select-all">
                    docker-compose down
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 text-xs">
                  <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800/80 space-y-2">
                    <div className="font-bold text-white flex items-center space-x-2">
                      <Zap className="w-4 h-4 text-emerald-400" />
                      <span>50人全异步协程</span>
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      基于 FastAPI + httpx 异步流式处理，请求无阻塞排队，保障高中全班同学同时生成代码不卡顿。
                    </p>
                  </div>
                  <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800/80 space-y-2">
                    <div className="font-bold text-white flex items-center space-x-2">
                      <ShieldCheck className="w-4 h-4 text-amber-400" />
                      <span>API Key 物理隔离</span>
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      Key 仅在教师机容器内流转，学生端浏览器无法嗅探或提取真实凭据，彻底杜绝公用额度泄露。
                    </p>
                  </div>
                  <div className="bg-slate-950 p-5 rounded-2xl border border-slate-800/80 space-y-2">
                    <div className="font-bold text-white flex items-center space-x-2">
                      <Server className="w-4 h-4 text-sky-400" />
                      <span>数据卷持久挂载</span>
                    </div>
                    <p className="text-slate-400 leading-relaxed">
                      配置文件 <code>config.json</code> 通过 Docker Volume 实时双向挂载，容器即使重启或升级配置也永不丢失。
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Tab 4: Student Projects Management */}
            {activeTab === 'projects' && <AdminProjectsTab />}
            {activeTab === 'skills' && <AdminSkillManager />}
            {activeTab === 'platform' && <PlatformAdminPanel />}
          </div>
        )}
      </main>
    </div>
  );
}
