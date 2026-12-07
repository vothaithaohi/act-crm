import { createClient } from '@/lib/supabase/client';
import { previewGuardedFetch } from '@/lib/supabase/preview-lock';

let expiring = false;

/** Phiên không còn dùng được: thoát trên thiết bị này rồi về trang đăng nhập (trang Recap tự hiện ô đăng nhập). */
async function sessionExpired(supabase: NonNullable<ReturnType<typeof createClient>>) {
  if (expiring) return;
  expiring = true;
  await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined);
  const recap = window.location.pathname.startsWith('/recap') || /^recap\./i.test(window.location.hostname);
  if (!recap && !window.location.pathname.startsWith('/login')) window.location.href = '/login?expired=1';
  else expiring = false;
}

/**
 * fetch kèm access token Supabase của nhân sự đang đăng nhập (dùng cho API nội bộ CRM).
 * Máy chủ báo phiên không hợp lệ (401) → làm mới phiên rồi thử lại 1 lần; vẫn không được thì đưa về trang đăng nhập.
 */
export async function authedFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const supabase = createClient();
  const headers = new Headers(init.headers);
  if (!supabase) return previewGuardedFetch(input, { ...init, headers });

  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await previewGuardedFetch(input, { ...init, headers });
  if (res.status !== 401 || !token || typeof window === 'undefined') return res;

  const { data: fresh, error } = await supabase.auth.refreshSession();
  const next = fresh.session?.access_token;
  if (error || !next) {
    await sessionExpired(supabase);
    return res;
  }
  headers.set('Authorization', `Bearer ${next}`);
  const retry = await previewGuardedFetch(input, { ...init, headers });
  if (retry.status === 401) await sessionExpired(supabase);
  return retry;
}
