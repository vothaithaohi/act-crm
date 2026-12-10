import { findExistingDuplicate } from '@/lib/talents/duplicates';
import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { TalentProfile } from '@/lib/types/crm';
import { publicSiteUrl } from './hosts';
import { requestUser } from './impersonation';

/** Trang đặt mật khẩu mà email mời / quên mật khẩu trỏ tới. */
export const SET_PASSWORD_PATH = '/tao-mat-khau';

export type ActorContext = { user: User; talent: TalentProfile | null; impersonated?: boolean };

/**
 * Tài khoản tự đặt mật khẩu khi nộp hồ sơ / đăng ký đối tác: email CHƯA được chứng minh là của người đó.
 * Không bao giờ gắn hồ sơ / quyền đối tác có sẵn vào tài khoản này chỉ vì trùng email.
 */
export const isSelfSignup = (u: Pick<User, 'app_metadata'> | null | undefined) => !!u?.app_metadata?.self_signup;

/** Tạo tài khoản đăng nhập ngay bằng mật khẩu người dùng đặt (không cần mở email). */
export async function createPasswordAccount(
  db: SupabaseClient,
  input: { email: string; password: string; kind: 'dienvienvn_actor' | 'dienvienvn_partner'; full_name: string }
): Promise<{ user: User } | { exists: true } | { error: string }> {
  const { data, error } = await db.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: { kind: input.kind, full_name: input.full_name },
    app_metadata: { self_signup: true }
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return { exists: true };
    console.error('[dienvienvn] Không tạo được tài khoản:', error.message);
    return { error: error.message };
  }
  return { user: data.user };
}

/**
 * Lấy lại một tài khoản tự tạo (chưa chứng minh email) trước khi gắn thêm hồ sơ / quyền đối tác vào email đó:
 * xoá tài khoản (mọi phiên đăng nhập cũ bị huỷ), mời lại qua email — chỉ chủ hộp thư mới vào được —
 * rồi chuyển hồ sơ / đối tác đang gắn với tài khoản cũ sang tài khoản mới.
 */
export async function reclaimSelfSignup(db: SupabaseClient, user: User, redirectTo: string): Promise<string | null> {
  const email = (user.email || '').trim().toLowerCase();
  const { error: delError } = await db.auth.admin.deleteUser(user.id);
  if (delError) {
    console.error('[dienvienvn] Không xoá được tài khoản tự tạo:', delError.message);
    return null;
  }
  const { data, error } = await db.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: { kind: user.user_metadata?.kind || 'dienvienvn_actor', full_name: user.user_metadata?.full_name || '' }
  });
  if (error || !data?.user) {
    console.error('[dienvienvn] Không mời lại được tài khoản:', error?.message);
    return null;
  }
  await db.from('talent_profiles').update({ auth_user_id: data.user.id }).eq('auth_user_id', user.id);
  await db.from('partner_accounts').update({ auth_user_id: data.user.id }).eq('auth_user_id', user.id);
  // Hồ sơ ekip (bảng có thể chưa có nếu chưa chạy migration — bỏ qua lỗi)
  await db.from('crew_profiles').update({ auth_user_id: data.user.id }).eq('auth_user_id', user.id).then(() => undefined, () => undefined);
  return data.user.id;
}

/**
 * Xác minh diễn viên qua header "Authorization: Bearer <access token>" và tìm hồ sơ gắn với tài khoản.
 * Trả NextResponse lỗi nếu chưa đăng nhập / phiên hết hạn.
 */
export async function getActor(req: NextRequest, db: SupabaseClient): Promise<ActorContext | NextResponse> {
  // Đang giả lập (Super Admin) → tài khoản được giả lập; không → tài khoản đăng nhập
  const who = await requestUser(req, db);
  if (who instanceof NextResponse) return who;
  const data = { user: who.user };

  const { data: rows } = await db
    .from('talent_profiles')
    .select('*')
    .eq('auth_user_id', data.user.id)
    .order('created_at', { ascending: false })
    .limit(1);
  let talent: TalentProfile | null = (rows?.[0] as TalentProfile) || null;
  // Super Admin test luồng diễn viên: dùng hồ sơ nộp bằng chính email của mình (email nhân sự không được gắn tài khoản)
  if (!talent && data.user.email && (await isSuperAdminUser(db, data.user))) talent = await findTalentByEmail(db, data.user.email);
  return { user: data.user, talent, impersonated: !!who.impersonation };
}

/** Tìm hồ sơ theo email (không phân biệt hoa thường, so khớp chính xác). */
export async function findTalentByEmail(db: SupabaseClient, email: string): Promise<TalentProfile | null> {
  const clean = email.trim().toLowerCase();
  if (!clean) return null;
  const { data } = await db
    .from('talent_profiles')
    .select('*')
    .ilike('email', clean.replace(/[\\%_]/g, m => `\\${m}`))
    .order('created_at', { ascending: false })
    .limit(5);
  return ((data as TalentProfile[]) || []).find(t => (t.email || '').trim().toLowerCase() === clean) || null;
}

/** Che bớt email (VD ng***@gmail.com) để diễn viên nhận ra email đã dùng mà không lộ toàn bộ. */
export function maskEmail(email: string): string {
  const [local, domain] = email.trim().split('@');
  if (!domain) return '';
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
}

/** Hồ sơ đã có của cùng một người: cùng số điện thoại + tên gần giống, hoặc cùng email (kể cả email gõ sai đuôi). */
export async function findDuplicateTalent(db: SupabaseClient, d: { full_name: string; phone: string; email: string }): Promise<TalentProfile | null> {
  const digits = d.phone.replace(/\D/g, '');
  const queries = [];
  // Lọc thô theo 3 số cuối (SĐT cũ có thể lưu kèm dấu cách), so chính xác ở bước sau
  if (digits.length >= 9) queries.push(db.from('talent_profiles').select('*').ilike('phone', `%${digits.slice(-3)}%`).limit(500));
  // Cùng phần trước @ (bắt cả email cũ gõ sai đuôi, VD ten@gmail.con)
  const local = d.email.trim().toLowerCase().split('@')[0];
  if (local) queries.push(db.from('talent_profiles').select('*').ilike('email', `${local.replace(/[\\%_]/g, m => `\\${m}`)}@%`).limit(50));
  const rows = (await Promise.all(queries)).flatMap(r => (r.data || []) as TalentProfile[]);
  return findExistingDuplicate({ id: '', full_name: d.full_name, phone: d.phone, email: d.email }, rows);
}

export type AccountEmailResult = 'invited' | 'reset' | 'exists' | 'failed';

/**
 * Gửi email tài khoản cho chủ hồ sơ:
 * - chưa có tài khoản / chưa từng kích hoạt → email mời xác nhận & tạo mật khẩu;
 * - đã kích hoạt → email đặt lại mật khẩu.
 * Email do Supabase Auth gửi (cần cấu hình SMTP riêng trong Supabase).
 */
export async function sendAccountEmail(db: SupabaseClient, talent: TalentProfile, headers: Headers): Promise<AccountEmailResult> {
  const email = (talent.email || '').trim().toLowerCase();
  if (!email) return 'failed';
  // Email của nhân sự CRM: không gắn hồ sơ diễn viên và không gửi email đặt mật khẩu,
  // để luồng diễn viên không bao giờ đổi được mật khẩu đăng nhập CRM.
  if (await isStaffEmail(db, email)) return 'exists';
  const redirectTo = `${publicSiteUrl(headers)}${SET_PASSWORD_PATH}`;

  if (talent.auth_user_id) {
    const { data } = await db.auth.admin.getUserById(talent.auth_user_id);
    const user = data?.user;
    if (user && (user.last_sign_in_at || user.email_confirmed_at)) {
      const { error } = await db.auth.resetPasswordForEmail(user.email || email, { redirectTo });
      if (error) console.error('[dienvienvn] Không gửi được email đặt lại mật khẩu:', error.message);
      return error ? 'failed' : 'reset';
    }
  }

  const { data, error } = await db.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: { kind: 'dienvienvn_actor', full_name: talent.full_name }
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) {
      // Email đã có tài khoản Supabase (VD: dùng chung email đăng nhập CRM, hoặc lần mời trước chưa gắn được
      // vào hồ sơ): gắn hồ sơ vào tài khoản đó và gửi email đặt mật khẩu. Chỉ chủ hộp thư mới mở được link.
      const existing = await findAuthUserByEmail(db, email);
      if (!existing) return 'exists';
      if (isSelfSignup(existing)) {
        // Tài khoản tự tạo bằng email này (chưa chứng minh là chủ email): lấy lại rồi mới gắn hồ sơ
        const newId = await reclaimSelfSignup(db, existing, redirectTo);
        if (!newId) return 'failed';
        await db.from('talent_profiles').update({ auth_user_id: newId }).eq('id', talent.id);
        return 'invited';
      }
      if (existing.id !== talent.auth_user_id) {
        const { error: linkError } = await db.from('talent_profiles').update({ auth_user_id: existing.id }).eq('id', talent.id);
        if (linkError) {
          console.error('[dienvienvn] Email đã có tài khoản nhưng không gắn được vào hồ sơ:', linkError.message);
          return 'exists';
        }
      }
      const { error: resetError } = await db.auth.resetPasswordForEmail(email, { redirectTo });
      if (resetError) console.error('[dienvienvn] Không gửi được email đặt mật khẩu:', resetError.message);
      return resetError ? 'failed' : 'reset';
    }
    console.error('[dienvienvn] Không gửi được email mời tạo tài khoản:', error.message);
    return 'failed';
  }

  if (data?.user?.id && data.user.id !== talent.auth_user_id) {
    const { error: linkError } = await db.from('talent_profiles').update({ auth_user_id: data.user.id }).eq('id', talent.id);
    if (linkError) {
      console.error('[dienvienvn] Không gắn được tài khoản vào hồ sơ — hãy chạy migration 20261015_actor_accounts.sql:', linkError.message);
      return 'failed';
    }
  }
  return 'invited';
}

/** Email thuộc bảng profiles (nhân sự CRM)? */
export async function isStaffEmail(db: SupabaseClient, email: string): Promise<boolean> {
  const { data } = await db.from('profiles').select('id').ilike('email', email.replace(/[\\%_]/g, m => `\\${m}`)).limit(1);
  return !!data?.length;
}

/** Tìm tài khoản Supabase Auth theo email (duyệt danh sách người dùng — đủ nhanh với vài nghìn tài khoản). */
export async function findAuthUserByEmail(db: SupabaseClient, email: string): Promise<User | null> {
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error || !data?.users?.length) return null;
    const found = data.users.find(u => (u.email || '').toLowerCase() === email);
    if (found) return found;
    if (data.users.length < 200) return null;
  }
  return null;
}

/** Cột mà PostgREST báo không tồn tại (PGRST204: "Could not find the 'x' column of 'y' in the schema cache"). */
export function missingColumn(error: { code?: string; message?: string } | null): string | null {
  if (!error?.message) return null;
  if (error.code !== 'PGRST204' && error.code !== '42703' && !/column/i.test(error.message)) return null;
  return error.message.match(/'([a-z_]+)' column/i)?.[1] ?? error.message.match(/column "?([a-z_]+)"? of relation/i)?.[1] ?? null;
}

/** Ghi talent_profiles; nếu database thiếu cột (chưa chạy đủ migration) thì bỏ cột đó và thử lại. */
export async function writeTalent(
  run: (row: Record<string, unknown>) => PromiseLike<{ error: { code?: string; message?: string } | null }>,
  record: Record<string, unknown>
) {
  const row: Record<string, unknown> = { ...record };
  let { error } = await run(row);
  for (let attempt = 0; error && attempt < 8; attempt++) {
    const col = missingColumn(error);
    if (!col || !(col in row) || col === 'id') break;
    console.error(`[dienvienvn] Bảng talent_profiles thiếu cột "${col}" — hãy chạy các migration mới nhất.`);
    delete row[col];
    ({ error } = await run(row));
  }
  return { error };
}

/**
 * Tài khoản Super Admin của CRM (bảng profiles, role super_admin, đang hoạt động):
 * được vào mọi trang cần đăng nhập trên DienVienVN và bỏ qua các bước khoá / chờ duyệt để test luồng.
 */
export async function isSuperAdminUser(db: SupabaseClient, user: Pick<User, 'email'> | null | undefined): Promise<boolean> {
  const email = (user?.email || '').trim().toLowerCase();
  if (!email) return false;
  const { data } = await db.from('profiles').select('role, status').ilike('email', email.replace(/[\\%_]/g, m => `\\${m}`)).limit(1);
  return data?.[0]?.role === 'super_admin' && data?.[0]?.status === 'active';
}
