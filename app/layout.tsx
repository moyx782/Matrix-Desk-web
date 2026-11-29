import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Matrix-Desk Web',
  description:
    '局域网多设备共享与毫秒级实时同步的矩阵暗黑工业风桌面副屏看板系统，内置硬件遥测、共享媒体控制、专注番茄钟与场景编排。',
  openGraph: {
    title: 'Matrix-Desk Web',
    description:
      '局域网多设备共享与毫秒级实时同步的矩阵暗黑工业风桌面副屏看板系统，内置硬件遥测、共享媒体控制、专注番茄钟与场景编排。',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Matrix-Desk Web',
    description:
      '局域网多设备共享与毫秒级实时同步的矩阵暗黑工业风桌面副屏看板系统，内置硬件遥测、共享媒体控制、专注番茄钟与场景编排。',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#09090b',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN" className={`${inter.variable} ${jetbrainsMono.variable} dark`}>
      <body suppressHydrationWarning className="bg-[#09090b] text-[#f4f4f5] selection:bg-cyan-500/30 selection:text-cyan-100">
        {children}
      </body>
    </html>
  );
}
