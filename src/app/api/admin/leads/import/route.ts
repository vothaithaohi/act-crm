import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireStaffRole } from '@/lib/supabase/auth-guard';
import { getServiceDb, MISCONFIGURED_MESSAGE } from '@/lib/projects/server';
import { foldText } from '@/lib/person-search';
import { OLD_STUDENT_TAG } from '@/lib/leads/import-students';

// Super admin nhập danh sách học viên cũ (đã đọc & gộp ở trình duyệt) vào Quản trị Tuyển sinh.
// Bỏ qua người đã có trong CRM: trùng số điện thoại, hoặc (khi không có số) trùng tên.
// dryRun = true → chỉ đếm, không ghi.
const Student = z.object({
  full_name: z.string().trim().min(1).max(200),
  phone: z.string().max(30),
  email: z.string().max(200).nullable(),
  course_interest: z.string().max(200).nullable(),
  notes: z.string().max(5000),
  academic_profile: z.record(z.any())
});
const Body = z.object({ students: z.array(Student).max(5000), dryRun: z.boolean().optional() });

const digits = (s: unknown) => String(s || '').replace(/\D/g, '');

export async function POST(req: NextRequest) {
  const staff = await requireStaffRole(req, ['super_admin']);
  if (staff instanceof NextResponse) return staff;
  const { mode, db } = getServiceDb();
  if (mode === 'demo' || !staff) return NextResponse.json({ mode: 'demo' });
  if (!db) return NextResponse.json({ error: MISCONFIGURED_MESSAGE }, { status: 500 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Dữ liệu không hợp lệ.' }, { status: 400 });

  const phones = new Set<string>();
  const names = new Set<string>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('leads').select('full_name, phone').range(from, from + 999);
    if (error) return NextResponse.json({ error: 'Không đọc được danh sách hiện có.' }, { status: 500 });
    for (const l of data || []) {
      const d = digits(l.phone);
      if (d.length >= 8) phones.add(d.slice(-9));
      names.add(foldText(l.full_name || ''));
    }
    if (!data || data.length < 1000) break;
  }

  const fresh = parsed.data.students.filter(s => {
    const d = digits(s.phone);
    const dup = d.length >= 8 ? phones.has(d.slice(-9)) : names.has(foldText(s.full_name));
    if (!dup) {
      if (d.length >= 8) phones.add(d.slice(-9));
      else names.add(foldText(s.full_name));
    }
    return !dup;
  });
  const duplicates = parsed.data.students.length - fresh.length;
  if (parsed.data.dryRun) return NextResponse.json({ ok: true, toInsert: fresh.length, duplicates });

  const now = new Date().toISOString();
  let inserted = 0;
  for (let i = 0; i < fresh.length; i += 200) {
    const rows = fresh.slice(i, i + 200).map(s => ({
      full_name: s.full_name,
      phone: s.phone,
      email: s.email,
      source: 'manual',
      status: 'converted',
      campaign_name: OLD_STUDENT_TAG,
      course_interest: s.course_interest,
      notes: s.notes,
      academic_profile: s.academic_profile,
      created_at: now,
      updated_at: now
    }));
    const { error } = await db.from('leads').insert(rows);
    if (error) {
      console.error('[leads/import]', error.message);
      return NextResponse.json({ error: `Đã nhập ${inserted} người, lỗi ở phần còn lại: ${error.message}`, inserted, duplicates }, { status: 500 });
    }
    inserted += rows.length;
  }
  return NextResponse.json({ ok: true, inserted, duplicates });
}
