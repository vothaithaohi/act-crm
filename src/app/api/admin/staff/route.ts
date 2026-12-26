import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { findAuthUserId, guardStaffAdmin, MIN_STAFF_PASSWORD, STAFF_ROLES } from '@/lib/supabase/staff-admin';

const schema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(160),
  password: z.string().min(MIN_STAFF_PASSWORD).max(72),
  phone: z.string().trim().max(30).optional().default(''),
  department: z.string().trim().max(120).optional().default(''),
  role: z.enum(STAFF_ROLES),
  status: z.enum(['active', 'inactive']).default('active')
});

// Tạo nhân sự CRM: tài khoản đăng nhập (Supabase Auth, đã xác nhận email) + dòng trong bảng profiles.
// Mật khẩu chỉ lưu trong Supabase Auth (đã mã hoá), không lưu vào bảng profiles.
export async function POST(req: NextRequest) {
  const g = await guardStaffAdmin(req);
  if ('res' in g) return g.res;
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: `Vui lòng nhập họ tên, email hợp lệ và mật khẩu ít nhất ${MIN_STAFF_PASSWORD} ký tự.` }, { status: 400 });
  }
  const { password, ...input } = parsed.data;

  const { data: existingProfile } = await g.db.from('profiles').select('id').ilike('email', input.email.replace(/[\\%_]/g, m => `\\${m}`)).limit(1);
  if (existingProfile?.length) return NextResponse.json({ error: 'Email này đã có trong danh sách nhân sự.' }, { status: 409 });

  let authId: string | null = null;
  let passwordSet = true;
  // Email đã có tài khoản DienVienVN (diễn viên / đối tác / ekip): vẫn đặt mật khẩu vừa nhập để đăng nhập CRM được ngay
  let existingAccount = false;
  const { data: created, error: createError } = await g.db.auth.admin.createUser({
    email: input.email,
    password,
    email_confirm: true,
    user_metadata: { kind: 'crm_staff', full_name: input.full_name }
  });
  if (createError) {
    if (!/already|registered|exists/i.test(createError.message)) {
      console.error('[crm] Không tạo được tài khoản đăng nhập:', createError.message);
      return NextResponse.json({ error: 'Không tạo được tài khoản đăng nhập. Vui lòng thử lại.' }, { status: 500 });
    }
    // Email đã có tài khoản (VD: từng nộp hồ sơ diễn viên): đặt mật khẩu vừa nhập + xác nhận email
    // (tài khoản tạo bằng email mời chưa xác nhận thì Supabase chặn đăng nhập dù đúng mật khẩu)
    authId = await findAuthUserId(g.db, input.email);
    if (!authId) return NextResponse.json({ error: 'Email này đã có tài khoản nhưng không tìm thấy để cập nhật. Vui lòng thử lại.' }, { status: 500 });
    const { error: pwError } = await g.db.auth.admin.updateUserById(authId, { password, email_confirm: true });
    if (pwError) {
      console.error('[crm] Không đặt được mật khẩu cho tài khoản có sẵn:', pwError.message);
      return NextResponse.json({ error: 'Email này đã có tài khoản nhưng không đặt được mật khẩu. Vui lòng thử lại.' }, { status: 500 });
    }
    existingAccount = true;
  } else {
    authId = created.user?.id || null;
  }

  const now = new Date().toISOString();
  const row = {
    ...(authId ? { id: authId } : {}),
    ...input,
    phone: input.phone || null,
    department: input.department || null,
    last_login: now,
    created_at: now,
    updated_at: now
  };
  const { data: profile, error } = await g.db.from('profiles').insert(row).select('*').single();
  // Trùng mã: cùng người vừa được tạo bởi một yêu cầu khác gửi cùng lúc (VD: bấm nút nhiều lần) → coi như thành công
  if (error && error.code === '23505' && authId) {
    const { data: same } = await g.db.from('profiles').select('*').eq('id', authId).maybeSingle();
    if (same && String(same.email || '').trim().toLowerCase() === input.email.trim().toLowerCase()) {
      return NextResponse.json({ profile: same, passwordSet: true });
    }
  }
  if (error) {
    console.error('[crm] Không lưu được hồ sơ nhân sự:', error.message);
    return NextResponse.json({ error: 'Đã tạo tài khoản đăng nhập nhưng không lưu được hồ sơ nhân sự.' }, { status: 500 });
  }
  return NextResponse.json({ profile, passwordSet, existingAccount });
}
