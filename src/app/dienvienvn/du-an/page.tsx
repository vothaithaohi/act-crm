import type { Metadata } from 'next';
import { CastingCalls } from '@/components/dienvienvn/casting-calls';
import { GlobalNav, SiteFooter } from '@/components/dienvienvn/site-chrome';
import { localizeMetadata } from '@/lib/dienvienvn/i18n/server';
import { listOpenPublicProjects } from '@/lib/projects/public-server';

export const dynamic = 'force-dynamic';

const META: Metadata = {
  title: 'Dự án đang casting — DienVienVN',
  description: 'Các dự án phim, quảng cáo, MV đang tìm diễn viên trên DienVienVN. Chọn vai phù hợp và ứng tuyển.'
};

export default async function ProjectsPage() {
  // Tải sẵn trên máy chủ để công cụ tìm kiếm / AI đọc được danh sách mà không cần chạy JavaScript
  const projects = await listOpenPublicProjects();
  return (
    <>
      <GlobalNav />
      <main className="min-h-[70vh]">
        <CastingCalls initialProjects={projects} />
      </main>
      <SiteFooter />
    </>
  );
}

/** Tiêu đề / mô tả theo ngôn ngữ trang (bản /en dịch sang tiếng Anh). */
export const generateMetadata = () => localizeMetadata(META);
