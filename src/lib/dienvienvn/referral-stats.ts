// Gom số liệu giới thiệu theo người giới thiệu (dùng cho mục Giới thiệu, trang Tổng quan CRM).

export type Referrer = { id: string; code: string; name: string; note: string | null; stats_token?: string | null; created_at: string };
export type ReferredTalent = {
  id: string;
  full_name: string;
  email?: string | null;
  phone?: string | null;
  review_status: string | null;
  submitted_at: string | null;
  created_at: string;
  referral_code: string | null;
  referral_note: string | null;
  utm_source: string | null;
  utm_campaign?: string | null;
  applied: boolean;
  /** Các vai đã ứng tuyển */
  apps?: { project_id: string; role_id: string }[];
};
export type ReferralGroup = { key: string; title: string; code?: string; referrer?: Referrer; rows: ReferredTalent[] };
export type Metric = 'all' | 'approved' | 'applied';

export const pickMetric = (rows: ReferredTalent[], m: Metric) =>
  m === 'approved' ? rows.filter(r => r.review_status === 'approved') : m === 'applied' ? rows.filter(r => r.applied) : rows;

export function groupReferrals(referrers: Referrer[], rows: ReferredTalent[]): ReferralGroup[] {
  const known = new Set(referrers.map(r => r.code));
  const out: ReferralGroup[] = referrers.map(r => ({ key: r.code, title: r.name, code: r.code, referrer: r, rows: rows.filter(t => t.referral_code === r.code) }));
  // Mã có trong hồ sơ nhưng chưa tạo người giới thiệu
  const orphan = Array.from(new Set(rows.map(t => t.referral_code).filter((c): c is string => !!c && !known.has(c))));
  for (const c of orphan) out.push({ key: c, title: `Mã “${c}” (chưa có trong danh sách)`, code: c, rows: rows.filter(t => t.referral_code === c) });
  const self = rows.filter(t => !t.referral_code && t.referral_note);
  if (self.length) out.push({ key: '__note', title: 'Tự khai trong form (không qua link)', rows: self });
  const ads = rows.filter(t => !t.referral_code && !t.referral_note && t.utm_source);
  if (ads.length) out.push({ key: '__utm', title: 'Quảng cáo (utm, không có mã giới thiệu)', rows: ads });
  return out;
}

/** Ứng tuyển của nhóm vào 1 dự án: số người và số vai. */
export function projectApplied(rows: ReferredTalent[], projectId: string) {
  let people = 0;
  let roles = 0;
  for (const r of rows) {
    const n = (r.apps || []).filter(a => a.project_id === projectId).length;
    if (n) {
      people++;
      roles += n;
    }
  }
  return { people, roles };
}

export const newStatsToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
