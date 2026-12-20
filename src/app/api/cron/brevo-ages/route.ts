import { NextRequest, NextResponse } from 'next/server';
import { getServiceDb } from '@/lib/projects/server';
import { brevoReady, importBrevoContacts } from '@/lib/dienvienvn/brevo';
import { isTestAccount } from '@/lib/dienvienvn/test-accounts';
import { ageOf } from '@/lib/talents/email-filter';

// Vercel Cron (vercel.json) gọi mỗi ngày lúc 0h07 giờ Việt Nam: cập nhật lại TUOI / NAM_SINH của mọi diễn viên trên Brevo,
// để segment "TUOI từ 18 đến 25" luôn đúng (người vừa qua sinh nhật được tăng tuổi). Chỉ cập nhật 2 trường này + tên.
// Bảo vệ bằng CRON_SECRET (Vercel tự gửi "Authorization: Bearer <CRON_SECRET>" khi biến này được đặt trên Vercel).
export const maxDuration = 300;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Không có quyền.' }, { status: 401 });
  }
  if (!brevoReady()) return NextResponse.json({ ok: false, error: 'Chưa cấu hình BREVO_API_KEY.' });
  const { db } = getServiceDb();
  if (!db) return NextResponse.json({ ok: false, error: 'Chưa cấu hình Supabase.' }, { status: 500 });

  const rows: { email: string | null; full_name: string | null; dob: string | null; username: string | null }[] = [];
  for (let from = 0; from < 50_000; from += 1000) {
    const { data, error } = await db.from('talent_profiles').select('email, full_name, dob, username').not('dob', 'is', null).order('id').range(from, from + 999);
    if (error) return NextResponse.json({ ok: false, error: error.message }, { status: 500 });
    rows.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const contacts = rows.flatMap(t => {
    const email = (t.email || '').trim();
    const age = ageOf(t.dob);
    if (!email || age === null || /\+dvvn-test-/i.test(email) || isTestAccount({ full_name: t.full_name, email, username: t.username })) return [];
    return [{ email, name: t.full_name, extra: { TUOI: age, NAM_SINH: Number((t.dob as string).slice(0, 4)) } }];
  });
  const r = await importBrevoContacts('actor', contacts);
  if (!r.ok) console.error('[cron/brevo-ages]', r.error);
  return NextResponse.json({ ok: r.ok, count: r.count, error: r.error });
}
