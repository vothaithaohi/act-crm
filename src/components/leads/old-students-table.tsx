'use client';

import React, { useMemo, useState } from 'react';
import { useCRM } from '@/lib/store/crm-context';
import { matchesPerson } from '@/lib/person-search';
import { isOldStudent, leadSearchExtra } from '@/lib/leads/old-students';
import { ACT_LEVEL_DETAILS, ACTCourseLevel, Lead } from '@/lib/types/crm';
import { formatPhoneNumber } from '@/lib/utils';

const LEVELS: ACTCourseLevel[] = ['ACT1', 'ACT2', 'ACT3', 'ACT4', 'SSC'];
const PAGE_SIZES = [20, 50, 100, 0]; // 0 = tất cả
const GENERATED = /^(Học viên cũ ACT|Lớp đã học:|Mục đích học:)/;

const classCodes = (l: Lead) => (l.academic_profile?.enrollments || []).map(e => e.class_code);
const purposeOf = (l: Lead) => (l.notes || '').split('\n').find(x => x.startsWith('Mục đích học:'))?.replace('Mục đích học:', '').trim() || '';
const otherNotes = (l: Lead) => (l.notes || '').split('\n').filter(x => x.trim() && !GENERATED.test(x)).join(' · ');

/** Danh sách học viên cũ ACT (nhập từ file): tra cứu theo tên, SĐT, lớp, mục đích học, ghi chú. */
export function OldStudentsTable({ search, onSelectLead }: { search: string; onSelectLead: (lead: Lead) => void }) {
  const { leads } = useCRM();
  const [level, setLevel] = useState<'all' | ACTCourseLevel>('all');
  const [klass, setKlass] = useState('all');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(50);

  const students = useMemo(() => leads.filter(isOldStudent).sort((a, b) => a.full_name.localeCompare(b.full_name, 'vi')), [leads]);
  const allClasses = useMemo(
    () => Array.from(new Set(students.flatMap(classCodes))).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })),
    [students]
  );
  const rows = students.filter(
    l =>
      matchesPerson(l, search, leadSearchExtra(l)) &&
      (level === 'all' || (l.academic_profile?.enrollments || []).some(e => e.level === level)) &&
      (klass === 'all' || classCodes(l).includes(klass))
  );
  const size = perPage || rows.length || 1;
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const cur = Math.min(page, pages);
  const shown = rows.slice((cur - 1) * size, cur * size);
  const sel = 'text-xs font-medium px-3 py-1.5 rounded-lg border bg-background outline-none cursor-pointer';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select value={level} onChange={e => { setLevel(e.target.value as typeof level); setPage(1); }} className={sel}>
          <option value="all">Tất cả cấp</option>
          {LEVELS.map(lv => (
            <option key={lv} value={lv}>
              {lv} ({students.filter(l => (l.academic_profile?.enrollments || []).some(e => e.level === lv)).length})
            </option>
          ))}
        </select>
        <select value={klass} onChange={e => { setKlass(e.target.value); setPage(1); }} className={sel}>
          <option value="all">Tất cả lớp</option>
          {allClasses.map(c => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <span className="text-muted-foreground">{rows.length} học viên</span>
      </div>

      <div className="rounded-xl border bg-card overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 border-b text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              <tr>
                <th className="py-3 px-4">Họ và tên</th>
                <th className="py-3 px-4">Số điện thoại</th>
                <th className="py-3 px-4">Lớp đã học</th>
                <th className="py-3 px-4">Cấp cao nhất</th>
                <th className="py-3 px-4">Mục đích học</th>
                <th className="py-3 px-4">Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {shown.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-muted-foreground text-sm">
                    {students.length ? 'Không tìm thấy học viên phù hợp.' : 'Chưa có học viên cũ. Bấm "Nhập từ file" để nhập danh sách.'}
                  </td>
                </tr>
              ) : (
                shown.map(l => {
                  const top = l.academic_profile?.highest_act_level;
                  return (
                    <tr key={l.id} onClick={() => onSelectLead(l)} className="hover:bg-muted/30 cursor-pointer align-top">
                      <td className="py-3 px-4 font-semibold">{l.full_name}</td>
                      <td className="py-3 px-4 whitespace-nowrap">{l.phone ? formatPhoneNumber(l.phone) : <span className="text-muted-foreground">—</span>}</td>
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap gap-1">
                          {classCodes(l).map(c => (
                            <span key={c} className="text-[11px] font-medium px-1.5 py-0.5 rounded border bg-muted/50 whitespace-nowrap">{c}</span>
                          ))}
                          {!classCodes(l).length && <span className="text-muted-foreground">—</span>}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {top ? (
                          <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${ACT_LEVEL_DETAILS[top]?.badgeClass || ''}`}>{top}</span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs">{purposeOf(l) || <span className="text-muted-foreground">—</span>}</td>
                      <td className="py-3 px-4 text-xs text-muted-foreground max-w-[320px]">
                        <div className="line-clamp-2">{otherNotes(l) || '—'}</div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
          <span className="text-muted-foreground">Hiển thị</span>
          <select value={perPage} onChange={e => { setPerPage(Number(e.target.value)); setPage(1); }} className={sel}>
            {PAGE_SIZES.map(n => (
              <option key={n} value={n}>{n ? `${n} / trang` : 'Tất cả'}</option>
            ))}
          </select>
          {pages > 1 && (
            <>
              <button disabled={cur <= 1} onClick={() => setPage(cur - 1)} className="px-3 py-1.5 rounded-lg border disabled:opacity-40">Trước</button>
              <span>Trang {cur}/{pages}</span>
              <button disabled={cur >= pages} onClick={() => setPage(cur + 1)} className="px-3 py-1.5 rounded-lg border disabled:opacity-40">Sau</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
