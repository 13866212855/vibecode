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

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html lang="zh-CN">
      <body suppressHydrationWarning>
        <SessionProvider>{children}</SessionProvider>
      </body>
    </html>
  );
}
