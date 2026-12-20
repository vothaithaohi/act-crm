'use client';

import React, { useMemo, useState } from 'react';
import { Download, Loader2, Mail, Send } from 'lucide-react';
import { toast } from 'sonner';
import { useCRM } from '@/lib/store/crm-context';
import { authedFetch } from '@/lib/supabase/authed-fetch';
import { REVIEW_STATUS_DETAILS, getReviewStatus } from '@/lib/types/crm';
import { EmailFilter, ageOf, describeFilter, filterByEmail, placeOf } from '@/lib/talents/email-filter';
import { formatPhoneNumber } from '@/lib/utils';
import { foldText } from '@/lib/person-search';

const GENDER: Record<string, string> = { male: 'Nam', female: 'Nữ', other: 'Khác' };
const sel = 'text-xs font-medium px-3 py-2 rounded-lg border bg-background outline-none cursor-pointer';
const num = (v: string) => (v.trim() === '' ? null : Math.max(0, Math.min(120, Math.round(Number(v)) || 0)));

/** Lọc diễn viên theo tuổi, giới tính, tỉnh thành, học ACT → tải CSV hoặc tạo danh sách trên Brevo để gửi mail. */
export function EmailLists() {
  const { talents } = useCRM();
  const [ageMin, setAgeMin] = useState('18');
  const [ageMax, setAgeMax] = useState('25');
  const [gender, setGender] = useState<EmailFilter['gender']>('all');
  const [province, setProvince] = useState('');
  const [act, setAct] = useState<EmailFilter['act']>('all');
  const [status, setStatus] = useState<EmailFilter['status']>('active');
  const [busy, setBusy] = useState(false);

  const filter: EmailFilter = { ageMin: num(ageMin), ageMax: num(ageMax), gender, province, act, status };
  const provinces = useMemo(
    () => Array.from(new Set(talents.map(placeOf).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi')),
    [talents]
  );
  const matched = filterByEmail(talents, filter);
  const name = describeFilter(filter);

  const downloadCsv = () => {
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['Họ tên', 'Email', 'SĐT', 'Tuổi', 'Giới tính', 'Tỉnh thành', 'Học ACT', 'Trạng thái hồ sơ'];
    const lines = matched.map(t =>
      [
        t.full_name,
        (t.email || '').trim(),
        t.phone || '',
        ageOf(t.dob) ?? '',
        GENDER[t.gender] || '',
        placeOf(t),
        t.academic_profile?.highest_act_level || (t.academic_profile?.enrollments?.length ? 'Có' : 'Chưa'),
        REVIEW_STATUS_DETAILS[getReviewStatus(t)]?.label || ''
      ]
        .map(esc)
        .join(',')
    );
    const blob = new Blob(['\uFEFF' + [head.map(esc).join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    // Tên file không dấu (trình duyệt có thể bỏ tên có dấu): dien-vien-18-25-tuoi-20-12-2026.csv
    a.download = `${foldText(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const toBrevo = async () => {
    if (!window.confirm(`Tạo danh sách "${name}" trên Brevo với ${matched.length} email?`)) return;
    setBusy(true);
    const res = await authedFetch('/api/admin/brevo-lists', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filter, name })
    });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (j.mode === 'demo') return void toast.info('Bản demo không kết nối Brevo.');
    if (!j.ok) return void toast.error(j.error || 'Chưa tạo được danh sách trên Brevo.');
    toast.success(`Đã đưa ${j.count} email vào danh sách "${j.name}" trên Brevo.`, {
      description: 'Brevo nhập ngầm, vài phút sau danh sách đủ số lượng. Khi tạo chiến dịch, chọn danh sách này ở mục người nhận.'
    });
  };

  return (
    <div className="space-y-6 pb-20">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
          <Mail className="w-6 h-6 text-brand-600" />
          <span>Danh Sách Email Diễn Viên</span>
        </h1>
      </div>

      <div className="p-4 bg-card rounded-xl border shadow-xs flex flex-wrap items-end gap-3 text-xs">
        <label className="space-y-1">
          <span className="block font-semibold text-muted-foreground">Tuổi</span>
          <span className="flex items-center gap-1.5">
            <input value={ageMin} onChange={e => setAgeMin(e.target.value)} inputMode="numeric" placeholder="Từ" className="w-16 px-3 py-2 rounded-lg border bg-background outline-none" />
            <span>–</span>
            <input value={ageMax} onChange={e => setAgeMax(e.target.value)} inputMode="numeric" placeholder="Đến" className="w-16 px-3 py-2 rounded-lg border bg-background outline-none" />
          </span>
        </label>
        <label className="space-y-1">
          <span className="block font-semibold text-muted-foreground">Giới tính</span>
          <select value={gender} onChange={e => setGender(e.target.value as EmailFilter['gender'])} className={sel}>
            <option value="all">Tất cả</option>
            <option value="male">Nam</option>
            <option value="female">Nữ</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="block font-semibold text-muted-foreground">Tỉnh thành</span>
          <select value={province} onChange={e => setProvince(e.target.value)} className={sel}>
            <option value="">Tất cả</option>
            {provinces.map(p => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block font-semibold text-muted-foreground">Học ACT</span>
          <select value={act} onChange={e => setAct(e.target.value as EmailFilter['act'])} className={sel}>
            <option value="all">Tất cả</option>
            <option value="yes">Đã học ACT</option>
            <option value="no">Chưa học ACT</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="block font-semibold text-muted-foreground">Hồ sơ</span>
          <select value={status} onChange={e => setStatus(e.target.value as EmailFilter['status'])} className={sel}>
            <option value="active">Đã duyệt + chờ duyệt</option>
            <option value="approved">Chỉ đã duyệt</option>
          </select>
        </label>
      </div>

      <div className="p-4 bg-card rounded-xl border shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          <span className="text-2xl font-bold">{matched.length}</span> <span className="text-muted-foreground">email khớp</span>
          <div className="text-xs text-muted-foreground mt-0.5">Tên danh sách: {name}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={downloadCsv} disabled={!matched.length} className="flex items-center gap-2 px-4 py-2 rounded-lg border bg-card hover:bg-muted text-xs font-semibold disabled:opacity-50">
            <Download className="w-4 h-4" />
            Tải CSV
          </button>
          <button onClick={toBrevo} disabled={!matched.length || busy} className="flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Tạo danh sách trên Brevo
          </button>
        </div>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 border-b text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              <tr>
                <th className="py-3 px-4">Họ tên</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">SĐT</th>
                <th className="py-3 px-4">Tuổi</th>
                <th className="py-3 px-4">Giới tính</th>
                <th className="py-3 px-4">Tỉnh thành</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {matched.slice(0, 100).map(t => (
                <tr key={t.id}>
                  <td className="py-2.5 px-4 font-medium">{t.full_name}</td>
                  <td className="py-2.5 px-4">{t.email}</td>
                  <td className="py-2.5 px-4 whitespace-nowrap">{t.phone ? formatPhoneNumber(t.phone) : '—'}</td>
                  <td className="py-2.5 px-4">{ageOf(t.dob) ?? '—'}</td>
                  <td className="py-2.5 px-4">{GENDER[t.gender] || '—'}</td>
                  <td className="py-2.5 px-4">{placeOf(t) || '—'}</td>
                </tr>
              ))}
              {!matched.length && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-muted-foreground">Không có diễn viên nào khớp bộ lọc.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {matched.length > 100 && <div className="p-3 border-t text-xs text-muted-foreground">Đang xem 100 / {matched.length} người. Tải CSV để có đủ danh sách.</div>}
      </div>
    </div>
  );
}
