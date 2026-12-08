import type {Metadata} from 'next';
import './globals.css'; // Global styles
import { SessionProvider } from '@/components/session-provider';

export const metadata: Metadata = {
  title: 'Vibe Coding Platform',
  description: '高中氛围编程社团自然语言驱动代码生成与沙箱运行系统，支持多文件工程解耦、ZIP打包导出、免编译音效合成与像素级精准交互。',
  openGraph: {
    title: 'Vibe Coding Platform',
    description: '高中氛围编程社团自然语言驱动代码生成与沙箱运行系统，支持多文件工程解耦、ZIP打包导出、免编译音效合成与像素级精准交互。',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Vibe Coding Platform',
    description: '高中氛围编程社团自然语言驱动代码生成与沙箱运行系统，支持多文件工程解耦、ZIP打包导出、免编译音效合成与像素级精准交互。',
  },
};

const CHUNK_RECOVERY_SCRIPT = `
(function() {
  var STORAGE_KEY = 'vibe_chunk_reload_' + window.location.pathname;
  function tryReload() {
    try {
      var raw = sessionStorage.getItem(STORAGE_KEY);
      var state = raw ? JSON.parse(raw) : { count: 0, ts: 0 };
      var now = Date.now();
      if (now - (state.ts || 0) > 30000) {
        state = { count: 0, ts: now };
      }
      if (state.count < 2 && now - (state.ts || 0) > 2500) {
        state.count += 1;
        state.ts = now;
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        window.location.reload();
      }
    } catch (e) {}
  }
  function recover(msg, name) {
    var isChunk = name === 'ChunkLoadError' || (typeof msg === 'string' && (msg.indexOf('ChunkLoadError') !== -1 || msg.indexOf('Loading chunk') !== -1));
    if (isChunk) tryReload();
  }
  window.addEventListener('error', function(ev) {
    var target = ev && ev.target;
    if (target && target.tagName === 'SCRIPT' && target.src && target.src.indexOf('/_next/static/') !== -1) {
      target.setAttribute('data-vibe-err', '1');
      if (target.parentNode) target.parentNode.removeChild(target);
      if (target.src.indexOf('webpack.js') !== -1 || target.src.indexOf('main-app.js') !== -1) {
        tryReload();
      }
      return;
    }
    recover(ev && ev.message, ev && ev.error && ev.error.name);
  }, true);
  window.addEventListener('unhandledrejection', function(ev) {
    var r = ev && ev.reason;
    recover(r && r.message, r && r.name);
  });
  window.addEventListener('load', function() {
    setTimeout(function() {
      try { sessionStorage.removeItem(STORAGE_KEY); } catch (e) {}
    }, 8000);
  });
})();
`;

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="zh-CN">
      <head>
        <script dangerouslySetInnerHTML={{ __html: CHUNK_RECOVERY_SCRIPT }} />
      </head>
      <body suppressHydrationWarning>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
