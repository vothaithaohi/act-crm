import { authedFetch } from '@/lib/supabase/authed-fetch';

/** Gửi email kích hoạt tài khoản DienVienVN cho diễn viên của hồ sơ. Trả câu thông báo để hiện cho nhân sự. */
export async function sendActivationEmail(talentId: string): Promise<{ ok: boolean; message: string }> {
  try {
    const res = await authedFetch(`/api/admin/talents/${encodeURIComponent(talentId)}/account-email`, { method: 'POST' });
    const d = await res.json().catch(() => ({}));
    if (d.mode === 'demo') return { ok: false, message: 'Chế độ demo chưa gửi được email.' };
    if (!res.ok) return { ok: false, message: d.error || 'Không gửi được email.' };
    return { ok: true, message: d.message || 'Đã gửi email.' };
  } catch {
    return { ok: false, message: 'Mất kết nối mạng, chưa gửi được email.' };
  }
}
