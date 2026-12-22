import 'server-only';
import { SITE_URL } from '@/lib/dienvienvn/hosts';
import { provinceLabel } from '@/lib/dienvienvn/provinces';
import { listPublicTalents } from '@/lib/dienvienvn/public-talents';
import { listOpenPublicProjects, projectUrl, roleUrl } from '@/lib/projects/public-server';
import { projectTypeLabel, roleSummary } from '@/lib/projects/types';

/** /llms.txt: tóm tắt nền tảng bằng Markdown cho các mô hình AI (link thật trên dienvienvn.com). */
export function llmsSummary(): string {
  const u = (p: string) => `${SITE_URL}${p}`;
  return `# DienVienVN (dienvienvn.com)

> DienVienVN là nền tảng hồ sơ diễn viên và kết nối casting trực tuyến tại Việt Nam. Diễn viên tạo hồ sơ (ảnh, số đo, kỹ năng, kinh nghiệm, self-tape) và ứng tuyển các dự án đang casting; đạo diễn, nhà sản xuất, casting director và agency tìm diễn viên, đăng dự án casting và tuyển ekip. Có bản tiếng Anh tại ${u('/en')}.

Diễn viên nộp hồ sơ 7 bước (thông tin cá nhân, số đo, kinh nghiệm, kỹ năng, mức độ sẵn sàng vai, hình ảnh, đào tạo diễn xuất), xác nhận email để tạo tài khoản, sau đó đăng nhập để chỉnh sửa hồ sơ và ứng tuyển các dự án đang casting. Hồ sơ được đội ngũ casting duyệt trước khi giới thiệu tới nhà sản xuất. Đơn vị đào tạo liên kết: ACT Academy.

## Dành cho diễn viên
- [Nộp hồ sơ diễn viên](${u('/nop-ho-so')}): Tạo hồ sơ gồm ảnh chân dung, toàn thân, chiều cao, cân nặng, giọng vùng miền, ngoại ngữ, kỹ năng (võ thuật, nhảy, nhạc cụ, thể thao), kinh nghiệm diễn xuất và self-tape. Hồ sơ được duyệt và đồng ý công khai sẽ có trang riêng dạng dienvienvn.com/<tên-diễn-viên>.
- [Dự án đang casting](${u('/du-an')}): Danh sách phim điện ảnh, phim truyền hình, web drama, phim ngắn, quảng cáo (TVC) và MV đang tuyển diễn viên, kèm yêu cầu từng vai (giới tính, độ tuổi), địa điểm, thời gian quay, thù lao và hạn nộp. Ứng tuyển trực tiếp trên web.
- [Academy](${u('/academy')}): Bài viết, kiến thức và kinh nghiệm cho diễn viên.

## Dành cho nhà sản xuất, đạo diễn và agency
- [Hồ sơ diễn viên](${u('/dien-vien')}): Thư viện hồ sơ diễn viên đã duyệt, lọc theo giới tính, độ tuổi, chiều cao, giọng vùng miền, ngoại ngữ, kỹ năng và nơi nhận quay.
- [Đăng ký đối tác](${u('/doi-tac/dang-ky')}): Đối tác đã duyệt xem được liên hệ của diễn viên, tải comp card và đăng dự án casting.
- [Đăng dự án casting](${u('/doi-tac/du-an/moi')}): Đăng casting call cho các vai và nhận hồ sơ ứng tuyển, self-tape trực tuyến.
- [Tuyển dụng ekip](${u('/tuyen-dung')}): Đăng và xem tin tuyển ekip (audition, trường quay, hậu kỳ).

## Dành cho ekip
- [Việc làm ekip](${u('/ekip')}): Tin tuyển ekip điện ảnh, quảng cáo; ekip đăng ký hồ sơ để ứng tuyển.

## Thông tin nền tảng
- [Tại sao chọn DienVienVN](${u('/tai-sao-chon-dienvienvn')}): Quy trình làm việc và quyền lợi của đối tác.
- [Danh sách đầy đủ (dự án đang mở, nhóm hồ sơ diễn viên)](${u('/llms-full.txt')})

## Quyền riêng tư
Trang hồ sơ công khai chỉ hiện ảnh, tên, tuổi, tỉnh nơi ở, chiều cao, cân nặng, kỹ năng, kinh nghiệm và đào tạo. Số điện thoại, email, địa chỉ chi tiết và ngày sinh không công khai.
`;
}

const dmy = (d: string) => d.split('-').reverse().join('/');

/** /llms-full.txt: dự án đang casting (từng vai) + nhóm hồ sơ diễn viên, sinh từ dữ liệu thật. */
export async function llmsFull(): Promise<string> {
  const [projects, talents] = await Promise.all([listOpenPublicProjects(), listPublicTalents()]);
  const lines: string[] = [
    '# DienVienVN — Danh sách đầy đủ',
    '',
    `> Cập nhật: ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} (giờ Việt Nam). Tóm tắt nền tảng: ${SITE_URL}/llms.txt`,
    '',
    '## Dự án đang casting',
    ''
  ];
  const open = projects || [];
  if (!open.length) lines.push(`Hiện chưa có dự án đang mở. Xem cập nhật tại ${SITE_URL}/du-an`, '');
  for (const p of open) {
    lines.push(`### [${p.display_name}](${projectUrl(p)})`);
    const facts = [
      `Loại: ${projectTypeLabel(p.project_type)}`,
      p.production_company ? `Đơn vị sản xuất: ${p.production_company}` : '',
      p.location ? `Địa điểm: ${provinceLabel(p.location)}` : '',
      p.shooting_time ? `Thời gian quay: ${p.shooting_time}` : '',
      p.compensation ? `Thù lao: ${p.compensation}` : '',
      p.deadline ? `Hạn nộp: ${dmy(p.deadline)}` : ''
    ].filter(Boolean);
    facts.forEach(f => lines.push(`- ${f}`));
    const desc = (p.description || '').replace(/\s+/g, ' ').trim();
    if (desc) lines.push(`- Mô tả: ${desc.length > 400 ? `${desc.slice(0, 400)}…` : desc}`);
    lines.push('- Các vai:');
    for (const r of p.roles) {
      const summary = roleSummary(r);
      lines.push(`  - [${r.name || 'Vai'}](${roleUrl(p, r)})${summary ? `: ${summary}` : ''}`);
    }
    lines.push('');
  }

  const total = talents.length;
  const count = (f: (t: (typeof talents)[number]) => boolean) => talents.filter(f).length;
  const ageIn = (a: number, b: number) => (t: (typeof talents)[number]) => t.age != null && t.age >= a && t.age <= b;
  lines.push(
    '## Hồ sơ diễn viên',
    '',
    `Thư viện có ${total.toLocaleString('vi-VN')} hồ sơ diễn viên công khai đã duyệt. Tìm và lọc tại ${SITE_URL}/dien-vien`,
    '',
    `- Diễn viên nữ: ${count(t => t.gender === 'female')}`,
    `- Diễn viên nam: ${count(t => t.gender === 'male')}`,
    `- Diễn viên nhí (dưới 16 tuổi): ${count(ageIn(0, 15))}`,
    `- 16–25 tuổi: ${count(ageIn(16, 25))}`,
    `- 26–40 tuổi: ${count(ageIn(26, 40))}`,
    `- Trên 40 tuổi: ${count(t => t.age != null && t.age > 40)}`,
    `- Học viên ACT Academy: ${count(t => t.trainings.some(x => /ACT Academy/i.test(x)))}`,
    ''
  );
  const cities = new Map<string, number>();
  talents.forEach(t => t.home_city && cities.set(t.home_city, (cities.get(t.home_city) || 0) + 1));
  const top = [...cities.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
  if (top.length) lines.push(`Nơi ở nhiều diễn viên nhất: ${top.map(([c, n]) => `${c} (${n})`).join(', ')}.`, '');
  return lines.join('\n');
}
