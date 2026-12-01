'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Share2 } from 'lucide-react';
import { toast } from 'sonner';
import { authedFetch } from '@/lib/supabase/authed-fetch';

type Option = { id: string; code: string; name: string };

/** Super Admin: gán / đổi / bỏ người giới thiệu cho các hồ sơ đang chọn. */
export function AssignReferrerButton({ ids, onDone }: { ids: string[]; onDone: () => void | Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Option[] | null>(null);
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || options) return;
    authedFetch('/api/admin/referrals?only=referrers', { cache: 'no-store' })
      .then(r => r.json())
      .then(d => setOptions(d.referrers || []))
      .catch(() => setOptions([]));
  }, [open, options]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await authedFetch('/api/admin/referrals', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ talent_ids: ids, code: code === '__none' ? null : code })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(d.error || 'Không lưu được.');
        return;
      }
      const who = options?.find(o => o.code === code)?.name;
      toast.success(code === '__none' ? `Đã bỏ người giới thiệu của ${ids.length} hồ sơ` : `Đã gán ${ids.length} hồ sơ cho ${who}`);
      setOpen(false);
      setCode('');
      await onDone();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button onClick={() => setOpen(v => !v)} className="flex items-center gap-1 px-3 py-1.5 rounded-lg border hover:bg-muted font-semibold">
        <Share2 className="w-3.5 h-3.5" /> Người giới thiệu
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-72 space-y-3 rounded-xl border bg-card p-4 shadow-xl">
          <div className="text-sm font-semibold">Gán người giới thiệu cho {ids.length} hồ sơ</div>
          {options === null ? (
            <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
          ) : (
            <select value={code} onChange={e => setCode(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border bg-background text-sm outline-none">
              <option value="">Chọn người giới thiệu…</option>
              {options.map(o => (
                <option key={o.id} value={o.code}>
                  {o.name} (?ref={o.code})
                </option>
              ))}
              <option value="__none">Bỏ người giới thiệu</option>
            </select>
          )}
          <p className="text-[11px] text-muted-foreground">Hồ sơ đã có người giới thiệu sẽ được đổi sang người mới.</p>
          <div className="flex justify-end gap-2">
            <button onClick={() => setOpen(false)} className="px-3 py-1.5 rounded-lg border text-xs font-semibold">
              Huỷ
            </button>
            <button onClick={save} disabled={!code || saving} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-foreground text-background text-xs font-semibold disabled:opacity-50">
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Lưu
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
