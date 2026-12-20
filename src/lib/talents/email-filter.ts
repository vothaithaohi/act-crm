// Lọc diễn viên để lấy danh sách email (tải CSV / tạo danh sách Brevo): tuổi, giới tính, tỉnh thành, học ACT, trạng thái hồ sơ.
// Dùng chung cho trang CRM (đếm ngay) và máy chủ (tạo danh sách Brevo) để 2 bên ra cùng kết quả.
import type { TalentProfile } from '@/lib/types/crm';
import { getReviewStatus } from '@/lib/types/crm';
import { provinceLabel } from '@/lib/dienvienvn/provinces';
import { isTestAccount } from '@/lib/dienvienvn/test-accounts';

export interface EmailFilter {
  ageMin?: number | null;
  ageMax?: number | null;
  gender?: 'all' | 'male' | 'female';
  /** Tên tỉnh thành (đã chuẩn hoá bằng provinceLabel); '' = tất cả */
  province?: string;
  act?: 'all' | 'yes' | 'no';
  /** approved: chỉ đã duyệt; active: đã duyệt + chờ duyệt (bỏ từ chối) */
  status?: 'approved' | 'active';
}

export type FilterTalent = Pick<
  TalentProfile,
  'id' | 'email' | 'full_name' | 'phone' | 'dob' | 'gender' | 'city' | 'province' | 'academic_profile' | 'review_status' | 'username' | 'merged_into'
>;

/** Tuổi tròn theo ngày sinh (null nếu không có / sai). */
export function ageOf(dob?: string | null, now = new Date()): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  if (Number.isNaN(+d)) return null;
  let age = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) age--;
  return age >= 0 && age < 120 ? age : null;
}

export const placeOf = (t: Pick<FilterTalent, 'province' | 'city'>) => {
  const v = t.province || t.city;
  return v ? provinceLabel(v) : '';
};

const VALID_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function matchesEmailFilter(t: FilterTalent, f: EmailFilter): boolean {
  if (t.merged_into) return false;
  const email = (t.email || '').trim();
  if (!VALID_EMAIL.test(email) || /\+dvvn-test-/i.test(email) || isTestAccount({ full_name: t.full_name, email, username: t.username })) return false;
  const status = getReviewStatus(t as TalentProfile);
  if (status === 'rejected') return false;
  if (f.status === 'approved' && status !== 'approved') return false;
  if (f.ageMin != null || f.ageMax != null) {
    const age = ageOf(t.dob);
    if (age === null) return false;
    if (f.ageMin != null && age < f.ageMin) return false;
    if (f.ageMax != null && age > f.ageMax) return false;
  }
  if (f.gender && f.gender !== 'all' && t.gender !== f.gender) return false;
  if (f.province && placeOf(t) !== f.province) return false;
  if (f.act && f.act !== 'all') {
    const ac = t.academic_profile;
    const learned = !!(ac?.highest_act_level || ac?.enrollments?.length);
    if ((f.act === 'yes') !== learned) return false;
  }
  return true;
}

/** Diễn viên khớp bộ lọc, mỗi email 1 lần (giữ hồ sơ đứng trước). */
export function filterByEmail<T extends FilterTalent>(list: T[], f: EmailFilter): T[] {
  const seen = new Set<string>();
  return list.filter(t => {
    if (!matchesEmailFilter(t, f)) return false;
    const e = (t.email || '').trim().toLowerCase();
    if (seen.has(e)) return false;
    seen.add(e);
    return true;
  });
}

/** Tên gợi ý cho danh sách Brevo, VD "Diễn viên 18–25 tuổi · Nữ · TP. Hồ Chí Minh (20/12/2026)". */
export function describeFilter(f: EmailFilter, date = new Date()): string {
  const parts: string[] = [];
  if (f.ageMin != null && f.ageMax != null) parts.push(`${f.ageMin}–${f.ageMax} tuổi`);
  else if (f.ageMin != null) parts.push(`từ ${f.ageMin} tuổi`);
  else if (f.ageMax != null) parts.push(`đến ${f.ageMax} tuổi`);
  if (f.gender === 'male') parts.push('Nam');
  if (f.gender === 'female') parts.push('Nữ');
  if (f.province) parts.push(f.province);
  if (f.act === 'yes') parts.push('Đã học ACT');
  if (f.act === 'no') parts.push('Chưa học ACT');
  if (f.status === 'approved') parts.push('Đã duyệt');
  const d = `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}`;
  return `Diễn viên${parts.length ? ` ${parts.join(' · ')}` : ''} (${d})`.slice(0, 150);
}
