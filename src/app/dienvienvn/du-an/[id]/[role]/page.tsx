import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ProjectDetail } from '@/components/dienvienvn/project-detail';
import { projectMetadata } from '@/lib/projects/project-meta';
import { localizeMetadata } from '@/lib/dienvienvn/i18n/server';
import { getPublicProjectServer, jobPostingJsonLd } from '@/lib/projects/public-server';
import { jsonLdHtml } from '@/lib/seo/json-ld';

export const dynamic = 'force-dynamic';

// Link riêng của từng vai: /du-an/ten-du-an/ten-vai → trang dự án, cuộn tới và làm nổi vai đó.
async function baseMetadata({ params }: { params: Promise<{ id: string; role: string }> }): Promise<Metadata> {
  const { id, role } = await params;
  return projectMetadata(id, role);
}

export default async function ProjectRolePage({ params }: { params: Promise<{ id: string; role: string }> }) {
  const { id, role } = await params;
  const loaded = await getPublicProjectServer(id);
  if (loaded === null) notFound();
  const jsonLd = loaded ? jobPostingJsonLd(loaded.project, loaded.createdAt, role) : null;
  return (
    <>
      {jsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={jsonLdHtml(jsonLd)} />}
      <ProjectDetail projectId={id} roleParam={role} initialProject={loaded?.project} />
    </>
  );
}

/** Tiêu đề / mô tả theo ngôn ngữ trang (bản /en dịch sang tiếng Anh). */
export const generateMetadata = async (...a: Parameters<typeof baseMetadata>) => localizeMetadata(await baseMetadata(...a));
