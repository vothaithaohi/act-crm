'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BarChart3, Check, Clapperboard, Copy, Link2, Loader2, Megaphone, Pencil, Plus, QrCode, Search, Share2, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { createPortal } from 'react-dom';
import { authedFetch } from '@/lib/supabase/authed-fetch';
import { cleanRefCode } from '@/lib/dienvienvn/referral';
import { Metric, ReferralGroup, ReferredTalent, Referrer, groupReferrals, pickMetric } from '@/lib/dienvienvn/referral-stats';
import { useProjects } from '@/lib/projects/use-projects';
import { isAcceptingApplications, projectPathName, publicProjectName, roleSlug, visibleRoles } from '@/lib/projects/types';

const SITE = 'https://www.dienvienvn.com';
const refLink = (code: string) => `${SITE}/?ref=${code}`;
const statsLink = (token: string) => `${SITE}/gioi-thieu/${token}`;
const qrSrc = (code: string) => `https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=16&data=${encodeURIComponent(refLink(code))}`;

const inputCls = 'w-full h-10 px-3 rounded-lg border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-black/10';
const labelCls = 'block text-xs font-semibold text-muted-foreground mb-1.5';
const iconBtn = 'inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground transition-colors';
const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
const STATUS: Record<string, { label: string; cls: string }> = {
  approved: { label: 'Đã duyệt', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  rejected: { label: 'Từ chối', cls: 'bg-rose-50 text-rose-700 border-rose-200' },
  pending: { label: 'Chờ duyệt', cls: 'bg-amber-50 text-amber-800 border-amber-200' }
};
const METRICS: { id: Metric; label: string }[] = [
  { id: 'all', label: 'Đã nộp hồ sơ' },
  { id: 'approved', label: 'Đã duyệt' },
  { id: 'applied', label: 'Đã ứng tuyển' }
];
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map(w => w[0])
    .join('')
    .toUpperCase();

async function copy(text: string, what = 'link') {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`Đã sao chép ${what}`);
  } catch {
    window.prompt('Sao chép:', text);
  }
}

/** Hộp thoại / ngăn kéo gắn thẳng vào body để luôn phủ kín màn hình. */
function Overlay({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? createPortal(children, document.body) : null;
}

type FormState = { id?: string; name: string; code: string; note: string };

export function ReferralAdmin() {
  const [referrers, setReferrers] = useState<Referrer[] | null>(null);
  const [rows, setRows] = useState<ReferredTalent[]>([]);
  const [problem, setProblem] = useState('');
  const [form, setForm] = useState<FormState | null>(null);
  const [qr, setQr] = useState<Referrer | null>(null);
  const [projLink, setProjLink] = useState<Referrer | null>(null);
  const [open, setOpen] = useState<{ key: string; metric: Metric } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await authedFetch('/api/admin/referrals');
      const d = await res.json().catch(() => ({}));
      if (d.mode === 'demo') {
        setProblem('Chế độ demo chưa kết nối Supabase.');
        setReferrers([]);
        return;
      }
      setProblem(d.error || '');
      setReferrers(d.referrers || []);
      setRows(d.talents || []);
    } catch {
      setProblem('Mất kết nối mạng.');
      setReferrers([]);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const groups = useMemo(() => groupReferrals(referrers || [], rows), [referrers, rows]);
  // Người giới thiệu: nhiều hồ sơ nhất lên đầu; các nguồn khác (tự khai, quảng cáo, mã lạ) để riêng bên dưới
  const people = groups.filter(g => g.referrer).sort((a, b) => b.rows.length - a.rows.length || a.title.localeCompare(b.title));
  const others = groups.filter(g => !g.referrer);
  const opened = open ? groups.find(g => g.key === open.key) || null : null;

  const remove = async (r: Referrer) => {
    if (!window.confirm(`Xoá người giới thiệu “${r.name}”? Hồ sơ đã ghi mã “${r.code}” vẫn giữ nguyên mã.`)) return;
    const res = await authedFetch(`/api/admin/referrals?id=${r.id}`, { method: 'DELETE' });
    if (!res.ok) toast.error('Không xoá được.');
    else {
      toast.success('Đã xoá');
      load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Share2 className="w-6 h-6" /> Giới thiệu (Referral)
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Thêm <code className="rounded bg-muted px-1 py-0.5 text-[12px]">?ref=mã</code> vào cuối link bất kỳ trên dienvienvn.com. Web nhớ 30 ngày, tính cho người giới thiệu đầu tiên.
          </p>
        </div>
        <button
          onClick={() => setForm({ name: '', code: '', note: '' })}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-foreground text-background text-sm font-semibold"
        >
          <Plus className="w-4 h-4" /> Thêm người giới thiệu
        </button>
      </div>

      {problem && <div className="rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-sm px-4 py-3">{problem}</div>}

      <div className="rounded-2xl border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/30 text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-semibold">Người giới thiệu</th>
                {METRICS.map(m => (
                  <th key={m.id} className="px-3 py-3 font-semibold text-right w-[130px]">
                    {m.label}
                  </th>
                ))}
                <th className="px-5 py-3 w-[220px]" />
              </tr>
            </thead>
            <tbody>
              {referrers === null && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-muted-foreground">
                    <Loader2 className="w-4 h-4 animate-spin inline" />
                  </td>
                </tr>
              )}
              {referrers !== null && people.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-muted-foreground">
                    Chưa có người giới thiệu. Bấm “Thêm người giới thiệu” để tạo link đầu tiên.
                  </td>
                </tr>
              )}
              {people.map(g => (
                <GroupRow key={g.key} g={g} open={open} setOpen={setOpen}>
                  <div className="flex items-center justify-end gap-0.5">
                    <button title="Sao chép link giới thiệu" onClick={() => copy(refLink(g.code!))} className={iconBtn}>
                      <Link2 className="w-4 h-4" />
                    </button>
                    <button title="Link dự án (gắn mã giới thiệu)" onClick={() => setProjLink(g.referrer!)} className={iconBtn}>
                      <Clapperboard className="w-4 h-4" />
                    </button>
                    <button title="Mã QR" onClick={() => setQr(g.referrer!)} className={iconBtn}>
                      <QrCode className="w-4 h-4" />
                    </button>
                    {g.referrer!.stats_token && (
                      <button
                        title="Sao chép link trang số liệu (gửi riêng cho người giới thiệu)"
                        onClick={() => copy(statsLink(g.referrer!.stats_token!), 'link số liệu')}
                        className={iconBtn}
                      >
                        <BarChart3 className="w-4 h-4" />
                      </button>
                    )}
                    <span className="mx-1 h-5 w-px bg-border" />
                    <button
                      title="Sửa"
                      onClick={() => setForm({ id: g.referrer!.id, name: g.referrer!.name, code: g.referrer!.code, note: g.referrer!.note || '' })}
                      className={iconBtn}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button title="Xoá" onClick={() => remove(g.referrer!)} className={`${iconBtn} hover:text-rose-600`}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </GroupRow>
              ))}
              {others.length > 0 && (
                <tr className="border-t bg-muted/30">
                  <td colSpan={5} className="px-5 py-2 text-xs font-semibold text-muted-foreground">
                    Nguồn khác
                  </td>
                </tr>
              )}
              {others.map(g => (
                <GroupRow key={g.key} g={g} open={open} setOpen={setOpen} muted />
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Overlay>
        {form && <ReferrerForm form={form} setForm={setForm} onSaved={load} />}
        {qr && <QrDialog r={qr} onClose={() => setQr(null)} />}
        {projLink && <ProjectLinkDialog r={projLink} onClose={() => setProjLink(null)} />}
        {opened && open && <TalentDrawer g={opened} metric={open.metric} setMetric={m => setOpen({ key: opened.key, metric: m })} onClose={() => setOpen(null)} />}
      </Overlay>
    </div>
  );
}

/** 1 dòng: tên + mã, 3 con số bấm được để mở danh sách. */
function GroupRow({
  g,
  open,
  setOpen,
  muted,
  children
}: {
  g: ReferralGroup;
  open: { key: string; metric: Metric } | null;
  setOpen: (v: { key: string; metric: Metric } | null) => void;
  muted?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <tr className="group border-t hover:bg-muted/20">
      <td className="px-5 py-3">
        <div className="flex items-center gap-3">
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${muted ? 'bg-muted text-muted-foreground' : 'bg-foreground text-background'}`}>
            {muted ? <Megaphone className="h-4 w-4" /> : initials(g.title)}
          </div>
          <div className="min-w-0">
            <div className={`font-semibold truncate ${muted ? 'text-muted-foreground' : ''}`}>{g.title}</div>
            {g.code && g.referrer && (
              <button onClick={() => copy(refLink(g.code!))} className="font-mono text-xs text-muted-foreground hover:text-foreground" title="Sao chép link">
                ?ref={g.code}
              </button>
            )}
            {g.referrer?.note && <div className="text-xs text-muted-foreground truncate">{g.referrer.note}</div>}
          </div>
        </div>
      </td>
      {METRICS.map(m => {
        const n = pickMetric(g.rows, m.id).length;
        const active = open?.key === g.key && open.metric === m.id;
        return (
          <td key={m.id} className="px-3 py-3 text-right">
            {n ? (
              <button
                onClick={() => setOpen(active ? null : { key: g.key, metric: m.id })}
                className={`min-w-11 h-8 px-2.5 rounded-lg font-semibold tabular-nums transition-colors ${active ? 'bg-foreground text-background' : 'hover:bg-muted'}`}
                title={`Xem danh sách ${m.label.toLowerCase()}`}
              >
                {n}
              </button>
            ) : (
              <span className="inline-block min-w-11 px-2.5 tabular-nums text-muted-foreground/60">0</span>
            )}
          </td>
        );
      })}
      <td className="px-5 py-3">{children}</td>
    </tr>
  );
}

/** Danh sách diễn viên mở từ bên phải; đổi được giữa Đã nộp / Đã duyệt / Đã ứng tuyển, có ô tìm. */
function TalentDrawer({ g, metric, setMetric, onClose }: { g: ReferralGroup; metric: Metric; setMetric: (m: Metric) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const term = q.trim().toLowerCase();
  const list = pickMetric(g.rows, metric).filter(t => !term || [t.full_name, t.phone, t.email].some(v => (v || '').toLowerCase().includes(term)));
  return (
    <div className="fixed inset-0 z-[100] flex justify-end bg-black/30" onClick={onClose}>
      <aside className="flex h-full w-full max-w-[560px] flex-col bg-card shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3 border-b px-5 py-4">
          <div className="min-w-0">
            <div className="font-bold text-lg truncate">{g.title}</div>
            {g.code && g.referrer && <div className="font-mono text-xs text-muted-foreground">?ref={g.code}</div>}
          </div>
          <button onClick={onClose} className={iconBtn} aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="space-y-3 border-b px-5 py-3">
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
            {METRICS.map(m => (
              <button
                key={m.id}
                onClick={() => setMetric(m.id)}
                className={`rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${metric === m.id ? 'bg-card shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {m.label} <span className="tabular-nums">{pickMetric(g.rows, m.id).length}</span>
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm tên, SĐT, email" className={`${inputCls} pl-9`} />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {list.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-muted-foreground">Không có diễn viên nào.</p>
          ) : (
            <ul className="divide-y">
              {list.map(t => {
                const st = STATUS[t.review_status || 'pending'] || STATUS.pending;
                const extra = [t.referral_note && `Tự khai “${t.referral_note}”`, t.utm_source && `Quảng cáo ${[t.utm_source, t.utm_campaign].filter(Boolean).join(' / ')}`].filter(Boolean).join(' · ');
                return (
                  <li key={t.id}>
                    <Link href={`/talents/${t.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-muted/40">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold truncate">{t.full_name}</div>
                        <div className="text-xs text-muted-foreground truncate">{[t.phone, t.email].filter(Boolean).join(' · ') || '—'}</div>
                        {extra && <div className="text-xs text-muted-foreground truncate">{extra}</div>}
                      </div>
                      <div className="shrink-0 text-right space-y-1">
                        <span className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${st.cls}`}>{st.label}</span>
                        <div className="text-[11px] text-muted-foreground">
                          {fmt(t.submitted_at || t.created_at)}
                          {t.applied ? ` · ${(t.apps || []).length} vai` : ''}
                        </div>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}

function ReferrerForm({ form, setForm, onSaved }: { form: FormState; setForm: (f: FormState | null) => void; onSaved: () => void }) {
  const [saving, setSaving] = useState(false);
  const codePreview = cleanRefCode(form.code || form.name);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authedFetch('/api/admin/referrals', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(d.error || 'Không lưu được.');
        return;
      }
      toast.success(form.id ? 'Đã lưu' : `Đã tạo link cho ${d.referrer?.name}`);
      setForm(null);
      onSaved();
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" onClick={() => setForm(null)}>
      <form onSubmit={save} className="w-full max-w-md space-y-4 rounded-2xl bg-card p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">{form.id ? 'Sửa người giới thiệu' : 'Thêm người giới thiệu'}</h2>
          <button type="button" onClick={() => setForm(null)} className={iconBtn} aria-label="Đóng">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div>
          <label className={labelCls}>Tên</label>
          <input autoFocus className={inputCls} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="VD: Jake Le, Nhóm FB Diễn viên" />
        </div>
        <div>
          <label className={labelCls}>Mã trên link</label>
          <input className={`${inputCls} font-mono`} value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} placeholder={cleanRefCode(form.name) || 'jake-le'} />
        </div>
        <div>
          <label className={labelCls}>Ghi chú</label>
          <input className={inputCls} value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} placeholder="Không bắt buộc" />
        </div>
        <div className="rounded-lg bg-muted px-3 py-2 font-mono text-xs break-all">{codePreview ? refLink(codePreview) : 'Nhập tên để tạo link'}</div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setForm(null)} className="h-10 px-4 rounded-lg border text-sm font-semibold">
            Huỷ
          </button>
          <button
            disabled={saving || !form.name.trim() || !codePreview}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-foreground text-background text-sm font-semibold disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />} Lưu
          </button>
        </div>
      </form>
    </div>
  );
}

function QrDialog({ r, onClose }: { r: Referrer; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-sm space-y-4 rounded-2xl bg-card p-6 text-center shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="text-lg font-bold">{r.name}</div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={qrSrc(r.code)} alt={`QR ${refLink(r.code)}`} className="w-full aspect-square rounded-xl border" />
        <button onClick={() => copy(refLink(r.code))} className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground hover:text-foreground break-all">
          <Copy className="w-3.5 h-3.5 shrink-0" /> {refLink(r.code)}
        </button>
        <div className="flex justify-center gap-2">
          <a href={qrSrc(r.code)} target="_blank" rel="noopener noreferrer" className="h-10 px-4 inline-flex items-center rounded-lg border text-sm font-semibold">
            Mở ảnh QR để lưu
          </a>
          <button onClick={onClose} className="h-10 px-4 rounded-lg bg-foreground text-background text-sm font-semibold">
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

/** Link trang dự án / vai có gắn ?ref= của người giới thiệu, chọn tiếng Việt hoặc tiếng Anh. */
function ProjectLinkDialog({ r, onClose }: { r: Referrer; onClose: () => void }) {
  const { projects, loading } = useProjects();
  const [projectId, setProjectId] = useState('');
  const [roleId, setRoleId] = useState('');
  const [lang, setLang] = useState<'vi' | 'en'>('vi');
  const list = useMemo(
    () => projects.filter(p => isAcceptingApplications(p)).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')),
    [projects]
  );
  const project = list.find(p => p.id === projectId) || null;
  const roles = project ? visibleRoles(project.roles) : [];
  const role = roles.find(x => x.id === roleId) || null;
  const link = project
    ? `${SITE}${lang === 'en' ? '/en' : ''}/du-an/${projectPathName(publicProjectName(project), project.code) || project.id}${role ? `/${roleSlug(role, project.roles)}` : ''}?ref=${r.code}`
    : '';
  const field = 'h-10 w-full px-3 rounded-lg border bg-background text-sm outline-none focus:ring-2 focus:ring-brand-500/20';
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-lg space-y-4 rounded-2xl bg-card p-6 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <div className="text-lg font-bold">Link dự án · {r.name}</div>
          <button onClick={onClose} className="rounded-md p-1.5 text-muted-foreground hover:bg-muted" aria-label="Đóng">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-muted-foreground">Dự án</label>
          <select
            value={projectId}
            onChange={e => {
              setProjectId(e.target.value);
              setRoleId('');
            }}
            className={field}
          >
            <option value="">{loading ? 'Đang tải…' : list.length ? 'Chọn dự án đang nhận hồ sơ' : 'Chưa có dự án đang nhận hồ sơ'}</option>
            {list.map(p => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.title}
              </option>
            ))}
          </select>
        </div>
        {project && (
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground">Vai</label>
            <select value={roleId} onChange={e => setRoleId(e.target.value)} className={field}>
              <option value="">Cả dự án ({roles.length} vai)</option>
              {roles.map(x => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="flex gap-2">
          {(['vi', 'en'] as const).map(l => (
            <button
              key={l}
              onClick={() => setLang(l)}
              className={`h-9 flex-1 rounded-lg border text-sm font-semibold ${lang === l ? 'bg-foreground text-background border-foreground' : 'hover:bg-muted'}`}
            >
              {l === 'vi' ? 'Tiếng Việt' : 'Tiếng Anh'}
            </button>
          ))}
        </div>
        {link && <div className="rounded-lg border bg-muted/40 px-3 py-2.5 font-mono text-xs break-all">{link}</div>}
        <button
          disabled={!link}
          onClick={() => copy(link)}
          className="h-10 w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-foreground text-background text-sm font-semibold disabled:opacity-40"
        >
          <Copy className="w-4 h-4" /> Sao chép link
        </button>
      </div>
    </div>
  );
}
