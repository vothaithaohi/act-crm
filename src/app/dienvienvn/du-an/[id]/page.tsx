import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProjectDetail } from '@/components/dienvienvn/project-detail';
import { projectMetadata } from '@/lib/projects/project-meta';
import { localizeMetadata } from '@/lib/dienvienvn/i18n/server';
import { getPublicProjectServer, jobPostingJsonLd } from '@/lib/projects/public-server';
import { jsonLdHtml } from '@/lib/seo/json-ld';

export const dynamic = 'force-dynamic';

async function baseMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  return projectMetadata((await params).id);
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Tải sẵn trên máy chủ (bot đọc được ngay); chế độ demo / lỗi → trang tự tải phía trình duyệt như cũ
  const loaded = await getPublicProjectServer(id);
  if (loaded === null) notFound();
  const jsonLd = loaded ? jobPostingJsonLd(loaded.project, loaded.createdAt) : null;
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />}
      <ProjectDetail projectId={id} initialProject={loaded?.project} />
    </>
  );
}

/** Tiêu đề / mô tả theo ngôn ngữ trang (bản /en dịch sang tiếng Anh). */
export const generateMetadata = async (...a: Parameters<typeof baseMetadata>) => localizeMetadata(await baseMetadata(...a));
