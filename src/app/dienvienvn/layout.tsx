import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import Script from 'next/script';
import { BasePathProvider } from '@/components/dienvienvn/base-path';
import { LangProvider } from '@/components/dienvienvn/i18n';
import { dictFor, getLang } from '@/lib/dienvienvn/i18n/server';
import { SITE_URL } from '@/lib/dienvienvn/hosts';
import { TalentDrawerProvider } from '@/components/dienvienvn/talent-drawer';
import { ImpersonationBar } from '@/components/dienvienvn/impersonation-bar';
import { CommunityPrompt } from '@/components/dienvienvn/community-prompt';
import { ClientGuard } from '@/components/dienvienvn/client-guard';
import './dienvienvn.css';
import { localizeMetadata } from '@/lib/dienvienvn/i18n/server';

/** Google Analytics 4 của DienVienVN (chỉ chạy trên tên miền dienvienvn.com). */
import { GA_ID } from '@/lib/analytics';
import { AnalyticsBootstrap } from '@/components/dienvienvn/analytics-bootstrap';

const TITLE = 'DienVienVN — Đúng người. Đúng vai.';
const DESCRIPTION =
  'DienVienVN kết nối diễn viên Việt với đạo diễn và nhà sản xuất đang casting. Chính thức ra mắt 11.11.2026 — cổng nộp hồ sơ diễn viên đã mở.';

const META: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: 'DienVienVN',
  // Google Search Console: dán mã xác minh (thẻ HTML) vào biến môi trường GOOGLE_SITE_VERIFICATION trên Vercel
  ...(process.env.GOOGLE_SITE_VERIFICATION ? { verification: { google: process.env.GOOGLE_SITE_VERIFICATION } } : {}),
  openGraph: {
    title: TITLE,
    description: 'Chính thức ra mắt 11.11.2026. Nộp hồ sơ diễn viên ngay hôm nay.',
    url: `${SITE_URL}/`,
    siteName: 'DienVienVN',
    locale: 'vi_VN',
    type: 'website'
  },
  twitter: {
    card: 'summary_large_image',
    title: TITLE,
    description: 'Chính thức ra mắt 11.11.2026. Nộp hồ sơ diễn viên ngay hôm nay.'
  }
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#000000'
};

export default async function DienVienVNLayout({ children }: { children: React.ReactNode }) {
  const h = await headers();
  const base = h.get('x-dienvienvn-base') ?? '/dienvienvn';
  const onPublicDomain = base === '' || base === '/en';
  const lang = await getLang();
  return (
    <LangProvider lang={lang} dict={dictFor(lang)}>
    <BasePathProvider base={base}>
      {/* Bản tóm tắt cho AI (React tự đưa thẻ <link> lên <head>) */}
      {onPublicDomain && (
        <>
          <link rel="alternate" type="text/plain" href="/llms.txt" title="LLM Summary" />
          <link rel="alternate" type="text/plain" href="/llms-full.txt" title="LLM Full Directory" />
        </>
      )}
      <div className="dv-root">
        <TalentDrawerProvider>{children}</TalentDrawerProvider>
        <ImpersonationBar />
        <CommunityPrompt />
        <ClientGuard />
      </div>
      {onPublicDomain && GA_ID && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="afterInteractive" />
          <Script id="dvvn-gtag" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}');`}
          </Script>
          <AnalyticsBootstrap />
        </>
      )}
    </BasePathProvider>
    </LangProvider>
  );
}

/** Tiêu đề / mô tả theo ngôn ngữ trang (bản /en dịch sang tiếng Anh). */
export const generateMetadata = () => localizeMetadata(META);
