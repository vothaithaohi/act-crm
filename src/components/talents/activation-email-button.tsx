'use client';

import React, { useState } from 'react';
import { Loader2, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { sendActivationEmail } from '@/lib/talents/activation-email';

/** Nút "Gửi email kích hoạt": diễn viên nhận email tạo mật khẩu (hoặc đặt lại mật khẩu nếu đã có tài khoản). */
export function ActivationEmailButton({ talentId, email }: { talentId: string; email?: string | null }) {
  const [busy, setBusy] = useState(false);
  const target = (email || '').trim();
  const send = async () => {
    if (!target) return toast.error('Hồ sơ chưa có email, không gửi được.');
    if (!window.confirm(`Gửi email kích hoạt tài khoản DienVienVN tới ${target}?`)) return;
    setBusy(true);
    const r = await sendActivationEmail(talentId);
    setBusy(false);
    if (r.ok) toast.success(r.message);
    else toast.error(r.message);
  };
  return (
    <button
      type="button"
      onClick={send}
      disabled={busy}
      title={target ? `Gửi email kích hoạt tới ${target}` : 'Hồ sơ chưa có email'}
      className="flex items-center gap-1.5 whitespace-nowrap px-3.5 py-2 rounded-lg border bg-card text-xs font-semibold hover:bg-muted disabled:opacity-60"
    >
      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <MailCheck className="w-3.5 h-3.5" />}
      <span>Gửi email kích hoạt</span>
    </button>
  );
}
