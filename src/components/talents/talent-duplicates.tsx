'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Copy, Loader2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { authedFetch } from '@/lib/supabase/authed-fetch';
import { useCRM } from '@/lib/store/crm-context';
import { DuplicateMember } from '@/lib/talents/duplicates';
import { talentPath } from '@/lib/talent-path';
import { calculateAge, formatDate, formatPhoneNumber } from '@/lib/utils';

const STATUS: Record<string, string> = { pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối' };

/** Nhóm hồ sơ diễn viên bị tạo trùng: chọn hồ sơ giữ lại rồi gộp, hoặc đánh dấu không phải trùng. */
export function TalentDuplicates() {
  const { refreshTalents } = useCRM();
  const [groups, setGroups] = useState<DuplicateMember[][] | null>(null);
  const [error, setError] = useState('');
  const [demo, setDemo] = useState(false);

  const load = useCallback(async () => {
    setError('');
    const res = await authedFetch('/api/admin/talents/duplicates');
    const j = await res.json().catch(() => ({}));
    if (j.mode === 'demo') {
      setDemo(true);
      setGroups([]);
    } else if (!res.ok) {
      setError(j.error || 'Không tải được danh sách.');
      setGroups([]);
    } else setGroups(j.groups || []);
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const done = (ids: string[]) => setGroups(g => (g || []).filter(x => !x.some(m => ids.includes(m.id))));

  return (
    <div className="space-y-6 pb-20">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
            <Copy className="w-6 h-6 text-brand-600" />
            <span>Hồ Sơ Trùng{groups && groups.length ? ` (${groups.length})` : ''}</span>
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Cùng email, hoặc cùng số điện thoại và tên gần giống. Chọn hồ sơ giữ lại rồi bấm Gộp: lượt ứng tuyển và tài khoản chuyển sang hồ sơ giữ lại, hồ sơ còn lại bị ẩn (không xoá).
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link href="/talents/submissions" className="whitespace-nowrap px-3.5 py-2.5 rounded-xl border bg-card hover:bg-muted text-xs font-semibold">
            Hồ sơ DienVienVN
          </Link>
          <button onClick={() => { setGroups(null); load(); }} className="flex items-center gap-2 whitespace-nowrap px-3.5 py-2.5 rounded-xl border bg-card hover:bg-muted text-xs font-semibold">
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {error && <div className="p-3.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs">{error}</div>}
      {demo && <div className="p-3.5 rounded-xl border bg-muted/40 text-xs">Bản demo chưa kết nối Supabase nên không có dữ liệu hồ sơ trùng.</div>}
      {groups === null && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" />Đang tìm hồ sơ trùng...</div>
      )}
      {groups && !groups.length && !error && !demo && <div className="p-6 rounded-xl border bg-card text-sm text-center text-muted-foreground">Không còn hồ sơ trùng.</div>}

      {(groups || []).map(g => (
        <DuplicateGroup key={g.map(m => m.id).join('|')} members={g} onDone={ids => { done(ids); refreshTalents(); }} />
      ))}
    </div>
  );
}

function DuplicateGroup({ members, onDone }: { members: DuplicateMember[]; onDone: (ids: string[]) => void }) {
  // Mặc định giữ hồ sơ có nhiều lượt ứng tuyển, có tài khoản, đã duyệt, rồi mới nhất
  const best = [...members].sort(
    (a, b) =>
      b.applications - a.applications ||
      Number(b.has_account) - Number(a.has_account) ||
      Number(b.review_status === 'approved') - Number(a.review_status === 'approved') ||
      b.created_at.localeCompare(a.created_at)
  )[0];
  const [keep, setKeep] = useState(best.id);
  const [busy, setBusy] = useState<'' | 'merge' | 'dismiss'>('');
  const reason = members.some(m => m.reason === 'email') ? 'Trùng email' : 'Trùng số điện thoại, tên gần giống';
  const ids = members.map(m => m.id);

  const post = async (body: unknown) => {
    const res = await authedFetch('/api/admin/talents/duplicates', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    return res.json().catch(() => ({ error: 'Lỗi máy chủ.' }));
  };
  const merge = async () => {
    const k = members.find(m => m.id === keep)!;
    const others = members.filter(m => m.id !== keep);
    const lostAccount = others.filter(m => m.has_account).length > (k.has_account ? 0 : 1);
    const msg =
      `Giữ hồ sơ ${k.full_name}${k.username ? ` (@${k.username})` : ''} và gộp ${others.length} hồ sơ còn lại vào?` +
      (lostAccount ? '\n\nLưu ý: hồ sơ bị gộp có tài khoản đăng nhập riêng, tài khoản đó sẽ không còn hồ sơ công khai.' : '');
    if (!window.confirm(msg)) return;
    setBusy('merge');
    const j = await post({ action: 'merge', keep_id: keep, merge_ids: others.map(m => m.id) });
    setBusy('');
    if (j.ok) {
      toast.success(`Đã gộp ${j.merged} hồ sơ vào ${k.full_name}.`);
      onDone(ids);
    } else toast.error(j.error || 'Gộp không thành công.');
  };
  const dismiss = async () => {
    if (!window.confirm('Đánh dấu các hồ sơ này là người khác nhau (không phải trùng)?')) return;
    setBusy('dismiss');
    const j = await post({ action: 'dismiss', ids });
    setBusy('');
    if (j.ok) {
      toast.success('Đã đánh dấu không phải trùng.');
      onDone(ids);
    } else toast.error(j.error || 'Không lưu được.');
  };

  return (
    <div className="rounded-xl border bg-card shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b">
        <span className="text-xs font-semibold text-muted-foreground">{reason} · {members.length} hồ sơ</span>
        <div className="flex items-center gap-2">
          <button onClick={dismiss} disabled={!!busy} className="px-3 py-1.5 rounded-lg border text-xs font-semibold hover:bg-muted disabled:opacity-50">
            {busy === 'dismiss' ? 'Đang lưu...' : 'Không phải trùng'}
          </button>
          <button onClick={merge} disabled={!!busy} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50">
            {busy === 'merge' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Gộp vào hồ sơ đã chọn
          </button>
        </div>
      </div>
      <div className="grid gap-3 p-3 sm:grid-cols-2 lg:grid-cols-3">
        {members.map(m => {
          const age = m.dob ? calculateAge(m.dob) : null;
          const on = keep === m.id;
          return (
            <label
              key={m.id}
              className={`flex gap-3 rounded-lg border p-3 cursor-pointer transition-colors ${on ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/20' : 'hover:bg-muted/40'}`}
            >
              <input type="radio" name={`keep-${ids.join('')}`} checked={on} onChange={() => setKeep(m.id)} className="mt-1 accent-[var(--color-brand-500,#000)]" />
              {m.headshot_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={m.headshot_url} alt="" className="w-16 h-20 rounded-md object-cover bg-muted shrink-0" />
              ) : (
                <div className="w-16 h-20 rounded-md bg-muted shrink-0" />
              )}
              <div className="min-w-0 text-xs space-y-0.5">
                <div className="font-bold text-sm truncate">{m.full_name}</div>
                <Link href={talentPath(m)} target="_blank" onClick={e => e.stopPropagation()} className="block text-brand-600 hover:underline truncate">
                  {m.username ? `@${m.username}` : 'Xem hồ sơ'}
                </Link>
                <div>{m.phone ? formatPhoneNumber(m.phone) : '—'}</div>
                <div className="truncate">{m.email || '—'}</div>
                <div className="text-muted-foreground">
                  {[age !== null ? `${age} tuổi` : null, m.height_cm ? `${m.height_cm} cm` : null].filter(Boolean).join(' · ') || '—'}
                </div>
                <div className="text-muted-foreground">
                  {STATUS[m.review_status || 'approved'] || m.review_status}
                  {m.public_profile === false ? ' · Đang ẩn' : ''} · {m.applications} lượt ứng tuyển
                </div>
                <div className="text-muted-foreground">
                  {m.has_account ? 'Có tài khoản' : 'Chưa có tài khoản'} · Tạo {formatDate(m.created_at)}
                </div>
                {on && <div className="font-semibold text-brand-600 pt-0.5">Giữ lại</div>}
              </div>
            </label>
          );
        })}
      </div>
    </div>
  );
}
