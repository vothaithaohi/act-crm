import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaffRole } from '@/lib/supabase/auth-guard';
import { getServiceDb } from '@/lib/projects/server';
import { USER_ROLES } from '@/lib/types/crm';

// Trang Tổng quan CRM: các khối mỗi người tự chọn hiển thị (lưu theo tài khoản, dùng được trên mọi máy).
const prefsSchema = z.object({
  order: z.array(z.string().max(40)).max(50),
  hidden: z.array(z.string().max(40)).max(50)
});
const esc = (e: string) => e.replace(/[\\%_]/g, m => `\\${m}`);

async function guard(req: NextRequest) {
  const staff = await requireStaffRole(req, [...USER_ROLES, 'admin']);
  if (staff instanceof NextResponse) return { res: staff };
  const { db } = getServiceDb();
  if (!staff || !db) return { res: NextResponse.json({ mode: 'demo' }) };
  return { staff, db };
}

export async function GET(req: NextRequest) {
  const g = await guard(req);
  if ('res' in g) return g.res;
  const { data, error } = await g.db.from('profiles').select('dashboard_widgets').ilike('email', esc(g.staff.email)).limit(1);
  if (error) return NextResponse.json({ widgets: null, error: 'missing' });
  const parsed = prefsSchema.safeParse(data?.[0]?.dashboard_widgets);
  return NextResponse.json({ widgets: parsed.success ? parsed.data : null }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(req: NextRequest) {
  const g = await guard(req);
  if ('res' in g) return g.res;
  const parsed = prefsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });
  const { error } = await g.db.from('profiles').update({ dashboard_widgets: parsed.data }).ilike('email', esc(g.staff.email));
  if (error) return NextResponse.json({ error: 'Chưa lưu được (cần chạy migration 20261205_referral_stats_dashboard.sql).' }, { status: 500 });
  return NextResponse.json({ ok: true });
}
