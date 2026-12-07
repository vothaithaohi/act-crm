import { NextRequest, NextResponse } from 'next/server';
import { requireStaffRole } from '@/lib/supabase/auth-guard';
import { getServiceDb, MISCONFIGURED_MESSAGE } from '@/lib/projects/server';
import { sendAccountEmail } from '@/lib/dienvienvn/actor-server';
import { TalentProfile } from '@/lib/types/crm';

// Nhân sự (quyền sửa hồ sơ) gửi email kích hoạt tài khoản DienVienVN cho diễn viên của một hồ sơ.
// Chưa có tài khoản → email mời tạo mật khẩu; đã có → email đặt lại mật khẩu.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const staff = await requireStaffRole(req, ['super_admin', 'admin', 'casting']);
  if (staff instanceof NextResponse) return staff;
  const { mode, db } = getServiceDb();
  if (mode === 'demo' || !staff) return NextResponse.json({ mode: 'demo' });
  if (!db) return NextResponse.json({ error: MISCONFIGURED_MESSAGE }, { status: 500 });
  const { id } = await params;
  if (!/^[0-9a-z-]{1,64}$/i.test(id)) return NextResponse.json({ error: 'Không tìm thấy hồ sơ.' }, { status: 404 });

  const { data: talent } = await db.from('talent_profiles').select('*').eq('id', id).maybeSingle();
  if (!talent) return NextResponse.json({ error: 'Không tìm thấy hồ sơ.' }, { status: 404 });
  const email = String(talent.email || '').trim();
  if (!email) return NextResponse.json({ error: 'Hồ sơ chưa có email, không gửi được.' }, { status: 400 });

  const result = await sendAccountEmail(db, talent as TalentProfile, req.headers);
  if (result === 'invited') return NextResponse.json({ ok: true, result, message: `Đã gửi email kích hoạt tài khoản tới ${email}.` });
  if (result === 'reset') return NextResponse.json({ ok: true, result, message: `Diễn viên đã có tài khoản. Đã gửi email đặt lại mật khẩu tới ${email}.` });
  if (result === 'exists')
    return NextResponse.json({ error: `Không gửi: ${email} là email nhân sự CRM hoặc đang gắn với tài khoản khác.` }, { status: 409 });
  return NextResponse.json({ error: 'Không gửi được email. Vui lòng thử lại sau ít phút.' }, { status: 502 });
}
