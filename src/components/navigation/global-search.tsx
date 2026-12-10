'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, Sparkles, UserRound, X } from 'lucide-react';
import { useCRM } from '@/lib/store/crm-context';
import { isOldStudent, leadSearchExtra } from '@/lib/leads/old-students';
import { matchesPerson } from '@/lib/person-search';
import { talentPath } from '@/lib/talent-path';
import { formatPhoneNumber } from '@/lib/utils';

const LIMIT = 8;

/** Ô "Tìm kiếm nhanh" trên thanh đầu trang: tìm diễn viên và học viên (lead) theo tên, email, số điện thoại. */
export function GlobalSearch() {
  const { talents, leads, can } = useCRM();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const results = useMemo(() => {
    if (!q.trim()) return [];
    const out: { key: string; kind: 'talent' | 'lead'; name: string; sub: string; href: string }[] = [];
    if (can('talents:read')) {
      talents
        .filter(t => matchesPerson(t, q))
        .slice(0, LIMIT)
        .forEach(t => out.push({ key: `t${t.id}`, kind: 'talent', name: t.full_name, sub: [formatPhoneNumber(t.phone || ''), t.email].filter(Boolean).join(' · '), href: talentPath(t) }));
    }
    if (can('leads:read')) {
      leads
        .filter(l => matchesPerson(l, q, leadSearchExtra(l)))
        .slice(0, LIMIT)
        .forEach(l =>
          out.push({
            key: `l${l.id}`,
            kind: 'lead',
            name: l.full_name,
            sub: [isOldStudent(l) ? 'Học viên cũ ACT' : '', formatPhoneNumber(l.phone || ''), l.email].filter(Boolean).join(' · '),
            href: `/leads?${isOldStudent(l) ? 'nhom=hv-cu&' : ''}q=${encodeURIComponent(l.phone || l.email || l.full_name)}`
          })
        );
    }
    return out;
  }, [q, talents, leads, can]);

  const go = (href: string) => {
    setOpen(false);
    setQ('');
    // Đang ở trang Tuyển sinh: tải lại để áp từ khoá mới
    if (href.startsWith('/leads') && window.location.pathname === '/leads') window.location.assign(href);
    else router.push(href);
  };

  return (
    <div ref={box} className="relative w-full">
      <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
      <input
        type="text"
        value={q}
        onChange={e => {
          setQ(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={e => {
          if (e.key === 'Escape') setOpen(false);
          if (!results.length) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive(a => (a + 1) % results.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive(a => (a - 1 + results.length) % results.length);
          } else if (e.key === 'Enter') go(results[active].href);
        }}
        placeholder="Tìm diễn viên, học viên theo tên, email, số điện thoại..."
        className="w-full bg-muted/60 hover:bg-muted text-sm rounded-lg pl-9 pr-8 py-2 border border-transparent focus:border-brand-500 focus:bg-background outline-none transition-all"
      />
      {q && (
        <button type="button" onClick={() => setQ('')} aria-label="Xoá" className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground">
          <X className="w-3.5 h-3.5" />
        </button>
      )}
      {open && q.trim() && (
        <div className="absolute left-0 right-0 top-full mt-1.5 max-h-[70vh] overflow-y-auto rounded-xl border bg-card shadow-xl z-50 py-1">
          {results.length === 0 ? (
            <p className="px-4 py-3 text-xs text-muted-foreground">Không tìm thấy ai khớp “{q.trim()}”.</p>
          ) : (
            results.map((r, i) => (
              <button
                key={r.key}
                type="button"
                onMouseEnter={() => setActive(i)}
                onClick={() => go(r.href)}
                className={`w-full flex items-center gap-3 px-4 py-2 text-left ${i === active ? 'bg-muted' : ''}`}
              >
                {r.kind === 'talent' ? <Sparkles className="w-4 h-4 shrink-0 text-[#8c5f2a]" /> : <UserRound className="w-4 h-4 shrink-0 text-muted-foreground" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{r.name}</span>
                  {r.sub && <span className="block truncate text-[11px] text-muted-foreground">{r.sub}</span>}
                </span>
                <span className="shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{r.kind === 'talent' ? 'Diễn viên' : 'Học viên'}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
