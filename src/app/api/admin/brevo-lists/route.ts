import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { guardPartnerAdmin } from '@/lib/dienvienvn/partner-admin';
import { ensureFilterList, importListContacts } from '@/lib/dienvienvn/brevo';
import { EmailFilter, FilterTalent, describeFilter, filterByEmail } from '@/lib/talents/email-filter';

// CRM: tạo danh sách trên Brevo từ bộ lọc diễn viên (tuổi, giới tính, tỉnh thành, học ACT, trạng thái).
// Máy chủ tự lọc lại từ database (không nhận danh sách email từ trình duyệt).
export const maxDuration = 120;

const Filter = z.object({
  ageMin: z.number().int().min(0).max(120).nullable().optional(),
  ageMax: z.number().int().min(0).max(120).nullable().optional(),
  gender: z.enum(['all', 'male', 'female']).optional(),
  province: z.string().max(100).optional(),
  act: z.enum(['all', 'yes', 'no']).optional(),
  status: z.enum(['approved', 'active']).optional()
});
const Body = z.object({ filter: Filter, name: z.string().trim().max(150).optional() });

const COLUMNS = 'id, email, full_name, phone, dob, gender, city, province, academic_profile, review_status, username';

export async function POST(req: NextRequest) {
  const g = await guardPartnerAdmin(req, ['super_admin', 'admin', 'casting']);
  if ('res' in g) return g.res;
  const db = g.db;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Bộ lọc không hợp lệ.' }, { status: 400 });
  const filter = parsed.data.filter as EmailFilter;

  const rows: FilterTalent[] = [];
  // Có cột merged_into (sau SQL gộp hồ sơ trùng) thì loại hồ sơ đã gộp
  const { error: noMerged } = await db.from('talent_profiles').select('merged_into').limit(1);
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await db
      .from('talent_profiles')
      .select(COLUMNS + (noMerged ? '' : ', merged_into'))
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, from + 999);
    if (error) return NextResponse.json({ error: 'Không tải được hồ sơ diễn viên.' }, { status: 500 });
    rows.push(...((data || []) as unknown as FilterTalent[]));
    if (!data || data.length < 1000) break;
  }
  const matched = filterByEmail(rows, filter);
  if (!matched.length) return NextResponse.json({ error: 'Không có diễn viên nào khớp bộ lọc.' }, { status: 400 });

  const name = parsed.data.name || describeFilter(filter);
  const list = await ensureFilterList(name);
  if (!list.id) return NextResponse.json({ error: list.error || 'Chưa tạo được danh sách trên Brevo.' }, { status: 502 });
  const r = await importListContacts(list.id, matched.map(t => ({ email: t.email as string, name: t.full_name })));
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: 502 });
  return NextResponse.json({ ok: true, count: matched.length, name, listId: list.id });
}
