import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaffRole } from '@/lib/supabase/auth-guard';
import { getServiceDb, MISCONFIGURED_MESSAGE } from '@/lib/projects/server';
import { DuplicateMember, duplicateGroups, duplicateReason, pairKey } from '@/lib/talents/duplicates';

// Hồ sơ trùng: GET liệt kê các nhóm; POST gộp (giữ 1 hồ sơ) hoặc đánh dấu "Không phải trùng".
const ROLES = ['super_admin', 'admin', 'casting'];
const MIGRATION_MISSING = 'Chưa chạy SQL gộp hồ sơ trùng trên Supabase (migration 20261211_talent_duplicates.sql).';
const COLUMNS = 'id, full_name, username, phone, email, headshot_url, review_status, public_profile, auth_user_id, merged_into, created_at, submission_source, height_cm, dob';


export async function GET(req: NextRequest) {
  const staff = await requireStaffRole(req, ROLES);
  if (staff instanceof NextResponse) return staff;
  const { mode, db } = getServiceDb();
  if (mode === 'demo' || !staff) return NextResponse.json({ mode: 'demo' });
  if (!db) return NextResponse.json({ error: MISCONFIGURED_MESSAGE }, { status: 500 });

  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('talent_profiles').select(COLUMNS).order('created_at').order('id').range(from, from + 999);
    if (error) return NextResponse.json({ error: /merged_into/.test(error.message) ? MIGRATION_MISSING : 'Không tải được hồ sơ.' }, { status: 500 });
    rows.push(...((data || []) as unknown as Record<string, unknown>[]));
    if (!data || data.length < 1000) break;
  }
  const { data: dismissedRows, error: dErr } = await db.from('talent_not_duplicates').select('id_a, id_b');
  if (dErr) return NextResponse.json({ error: MIGRATION_MISSING }, { status: 500 });
  const dismissed = new Set((dismissedRows || []).map(r => pairKey(r.id_a, r.id_b)));

  type Row = { id: string; full_name: string; phone: string | null; email: string | null; merged_into: string | null };
  const groups = duplicateGroups(rows as unknown as Row[], dismissed);
  const ids = groups.flat().map(t => t.id);
  const apps = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from('project_applications').select('talent_id').in('talent_id', ids.slice(i, i + 200));
    for (const a of data || []) apps.set(a.talent_id, (apps.get(a.talent_id) || 0) + 1);
  }
  const out = groups
    .map(g =>
      g.map(raw => {
        const t = raw as unknown as Record<string, unknown> & Row;
        const other = g.find(o => o.id !== t.id && duplicateReason(t, o));
        return {
          id: t.id,
          full_name: t.full_name,
          username: (t.username as string) || null,
          phone: t.phone,
          email: t.email,
          headshot_url: (t.headshot_url as string) || null,
          review_status: (t.review_status as string) || null,
          public_profile: (t.public_profile as boolean) ?? null,
          has_account: !!t.auth_user_id,
          created_at: t.created_at as string,
          submission_source: (t.submission_source as string) || null,
          height_cm: (t.height_cm as number) || null,
          dob: (t.dob as string) || null,
          applications: apps.get(t.id) || 0,
          reason: other ? duplicateReason(t, other) : null
        } satisfies DuplicateMember;
      })
    )
    // Nhóm mới phát sinh lên đầu
    .sort((a, b) => Math.max(...b.map(x => +new Date(x.created_at))) - Math.max(...a.map(x => +new Date(x.created_at))));
  return NextResponse.json({ groups: out });
}

const Body = z.discriminatedUnion('action', [
  z.object({ action: z.literal('merge'), keep_id: z.string().uuid(), merge_ids: z.array(z.string().uuid()).min(1).max(10) }),
  z.object({ action: z.literal('dismiss'), ids: z.array(z.string().uuid()).min(2).max(10) })
]);

export async function POST(req: NextRequest) {
  const staff = await requireStaffRole(req, ROLES);
  if (staff instanceof NextResponse) return staff;
  const { mode, db } = getServiceDb();
  if (mode === 'demo' || !staff) return NextResponse.json({ mode: 'demo' });
  if (!db) return NextResponse.json({ error: MISCONFIGURED_MESSAGE }, { status: 500 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  const body = parsed.data;

  if (body.action === 'dismiss') {
    const rows: { id_a: string; id_b: string; created_by: string }[] = [];
    for (let i = 0; i < body.ids.length; i++)
      for (let j = i + 1; j < body.ids.length; j++) {
        const [a, b] = pairKey(body.ids[i], body.ids[j]).split('|');
        rows.push({ id_a: a, id_b: b, created_by: staff.email });
      }
    const { error } = await db.from('talent_not_duplicates').upsert(rows, { onConflict: 'id_a,id_b', ignoreDuplicates: true });
    if (error) return NextResponse.json({ error: MIGRATION_MISSING }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (body.merge_ids.includes(body.keep_id)) return NextResponse.json({ error: 'Hồ sơ giữ lại không được nằm trong danh sách gộp.' }, { status: 400 });
  const { data: keep } = await db.from('talent_profiles').select('id, full_name, username').eq('id', body.keep_id).maybeSingle();
  if (!keep) return NextResponse.json({ error: 'Không tìm thấy hồ sơ giữ lại.' }, { status: 404 });
  const note = `Hồ sơ trùng, đã gộp vào ${keep.full_name}${keep.username ? ` (@${keep.username})` : ''} bởi ${staff.email}`;
  let merged = 0;
  for (const dup of body.merge_ids) {
    const { error } = await db.rpc('dvvn_merge_talent', { keep_id: body.keep_id, dup_id: dup, note });
    if (error) {
      console.error('[talents/duplicates] merge', error.message);
      const msg = /dvvn_merge_talent|function/i.test(error.message) ? MIGRATION_MISSING : error.message;
      return NextResponse.json({ error: merged ? `Đã gộp ${merged} hồ sơ, lỗi ở hồ sơ tiếp theo: ${msg}` : msg }, { status: 500 });
    }
    merged++;
  }
  return NextResponse.json({ ok: true, merged });
}
