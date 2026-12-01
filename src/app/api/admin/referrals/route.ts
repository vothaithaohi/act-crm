import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { guardPartnerAdmin, PARTNER_MANAGER_ROLES } from '@/lib/dienvienvn/partner-admin';
import { REFERRAL_MISSING, cleanRefCode } from '@/lib/dienvienvn/referral';
import { newStatsToken } from '@/lib/dienvienvn/referral-stats';

// Mục "Giới thiệu (Referral)" trong CRM: người giới thiệu + hồ sơ diễn viên mỗi người mang về.
const missing = (m?: string) => /referrers|referral_code|schema cache|does not exist/i.test(m || '');

export async function GET(req: NextRequest) {
  const g = await guardPartnerAdmin(req, PARTNER_MANAGER_ROLES);
  if ('res' in g) return g.res;
  const { data: referrers, error } = await g.db.from('referrers').select('*').order('created_at', { ascending: false });
  // ?only=referrers: chỉ danh sách người giới thiệu (ô chọn khi gán tay)
  if (req.nextUrl.searchParams.get('only') === 'referrers') {
    return NextResponse.json({ referrers: (referrers || []).map(r => ({ id: r.id, code: r.code, name: r.name })), error: error ? REFERRAL_MISSING : undefined });
  }
  if (error) return NextResponse.json({ referrers: [], talents: [], error: missing(error.message) ? REFERRAL_MISSING : 'Không tải được danh sách.' });

  // Hồ sơ có nguồn giới thiệu (mã link, tự khai hoặc utm quảng cáo)
  const talents: Record<string, unknown>[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error: e } = await g.db
      .from('talent_profiles')
      .select('id, full_name, email, phone, review_status, submitted_at, created_at, referral_code, referral_note, utm_source, utm_medium, utm_campaign, referred_at')
      .or('referral_code.not.is.null,referral_note.not.is.null,utm_source.not.is.null')
      .order('created_at', { ascending: false })
      .range(from, from + 999);
    if (e) return NextResponse.json({ referrers, talents: [], error: missing(e.message) ? REFERRAL_MISSING : 'Không tải được hồ sơ.' });
    talents.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  // Các vai đã ứng tuyển của từng hồ sơ (để lọc theo dự án)
  const apps = new Map<string, { project_id: string; role_id: string }[]>();
  const ids = talents.map(t => t.id as string);
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await g.db.from('project_applications').select('talent_id, project_id, role_id').in('talent_id', ids.slice(i, i + 200));
    for (const a of data || []) {
      const list = apps.get(a.talent_id as string) || [];
      list.push({ project_id: a.project_id as string, role_id: a.role_id as string });
      apps.set(a.talent_id as string, list);
    }
  }
  // Người giới thiệu chưa có link xem số liệu → tạo
  for (const r of referrers || []) {
    if (r.stats_token !== null) continue;
    r.stats_token = newStatsToken();
    await g.db.from('referrers').update({ stats_token: r.stats_token }).eq('id', r.id);
  }
  return NextResponse.json(
    { referrers, talents: talents.map(t => ({ ...t, applied: apps.has(t.id as string), apps: apps.get(t.id as string) || [] })) },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}

const inputSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'Vui lòng nhập tên người giới thiệu.').max(120),
  code: z.string().trim().max(60),
  note: z.string().trim().max(300).optional().default('')
});

export async function POST(req: NextRequest) {
  const g = await guardPartnerAdmin(req, PARTNER_MANAGER_ROLES);
  if ('res' in g) return g.res;
  const parsed = inputSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Thông tin chưa hợp lệ.' }, { status: 400 });
  const code = cleanRefCode(parsed.data.code || parsed.data.name);
  if (!code) return NextResponse.json({ error: 'Mã giới thiệu 2–40 ký tự: chữ thường không dấu, số, "-" hoặc "_".' }, { status: 400 });
  const row = { name: parsed.data.name, code, note: parsed.data.note || null };
  const q = parsed.data.id
    ? g.db.from('referrers').update(row).eq('id', parsed.data.id).select('*').maybeSingle()
    : g.db.from('referrers').insert({ ...row, created_by: g.staff.email, stats_token: newStatsToken() }).select('*').maybeSingle();
  let { data, error } = await q;
  // Chưa chạy migration 20261205 (chưa có cột stats_token): tạo không kèm link số liệu
  if (error && !parsed.data.id && /stats_token/i.test(error.message)) {
    ({ data, error } = await g.db.from('referrers').insert({ ...row, created_by: g.staff.email }).select('*').maybeSingle());
  }
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: `Mã "${code}" đã có người dùng, chọn mã khác.` }, { status: 409 });
    return NextResponse.json({ error: missing(error.message) ? REFERRAL_MISSING : 'Không lưu được.' }, { status: 500 });
  }
  return NextResponse.json({ referrer: data });
}

export async function DELETE(req: NextRequest) {
  const g = await guardPartnerAdmin(req, PARTNER_MANAGER_ROLES);
  if ('res' in g) return g.res;
  const id = req.nextUrl.searchParams.get('id') || '';
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: 'Thiếu mã.' }, { status: 400 });
  const { error } = await g.db.from('referrers').delete().eq('id', id);
  if (error) return NextResponse.json({ error: 'Không xoá được.' }, { status: 500 });
  return NextResponse.json({ ok: true });
}

const assignSchema = z.object({
  talent_ids: z.array(z.string().uuid()).min(1).max(2000),
  code: z.string().trim().max(60).nullable()
});

/** Super Admin gán tay / đổi / bỏ người giới thiệu cho các hồ sơ đã chọn. */
export async function PATCH(req: NextRequest) {
  const g = await guardPartnerAdmin(req, ['super_admin']);
  if ('res' in g) return g.res;
  const parsed = assignSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Thông tin chưa hợp lệ.' }, { status: 400 });
  const code = parsed.data.code ? cleanRefCode(parsed.data.code) : null;
  if (parsed.data.code && !code) return NextResponse.json({ error: 'Mã giới thiệu không hợp lệ.' }, { status: 400 });
  if (code) {
    const { data } = await g.db.from('referrers').select('id').eq('code', code).maybeSingle();
    if (!data) return NextResponse.json({ error: `Chưa có người giới thiệu mã "${code}".` }, { status: 400 });
  }
  const ids = parsed.data.talent_ids;
  for (let i = 0; i < ids.length; i += 200) {
    const { error } = await g.db.from('talent_profiles').update({ referral_code: code }).in('id', ids.slice(i, i + 200));
    if (error) return NextResponse.json({ error: missing(error.message) ? REFERRAL_MISSING : 'Không lưu được.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true, updated: ids.length });
}
