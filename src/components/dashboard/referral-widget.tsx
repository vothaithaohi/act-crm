'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { authedFetch } from '@/lib/supabase/authed-fetch';
import { useProjects } from '@/lib/projects/use-projects';
import { ReferredTalent, Referrer, groupReferrals, pickMetric, projectApplied } from '@/lib/dienvienvn/referral-stats';

/** Khối "Giới thiệu (Referral)" trên trang Tổng quan: số liệu theo người giới thiệu, lọc theo dự án. */
export function ReferralWidget() {
  const { projects } = useProjects();
  const [data, setData] = useState<{ referrers: Referrer[]; talents: ReferredTalent[] } | null>(null);
  const [problem, setProblem] = useState('');
  const [projectId, setProjectId] = useState('');

  useEffect(() => {
    authedFetch('/api/admin/referrals', { cache: 'no-store' })
      .then(r => r.json())
      .then(d => {
        if (d.mode === 'demo') setProblem('Chế độ demo chưa kết nối Supabase.');
        else if (d.error) setProblem(d.error);
        setData({ referrers: d.referrers || [], talents: d.talents || [] });
      })
      .catch(() => setProblem('Không tải được số liệu giới thiệu.'));
  }, []);

  const groups = useMemo(() => (data ? groupReferrals(data.referrers, data.talents) : []), [data]);
  const list = useMemo(() => {
    const withCount = groups.map(g => ({ g, n: projectId ? projectApplied(g.rows, projectId).people : g.rows.length }));
    return withCount.sort((a, b) => b.n - a.n);
  }, [groups, projectId]);
  const projectOptions = projects.filter(p => p.status !== 'draft').sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));

  return (
    <div className="bg-card rounded-2xl border p-6 shadow-xs space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b">
        <h3 className="font-bold text-base text-foreground">Giới thiệu (Referral)</h3>
        <div className="flex items-center gap-3">
          <select value={projectId} onChange={e => setProjectId(e.target.value)} className="h-8 max-w-[260px] px-2 rounded-lg border bg-background text-xs outline-none" aria-label="Lọc theo dự án">
            <option value="">Tất cả dự án</option>
            {projectOptions.map(p => (
              <option key={p.id} value={p.id}>
                {p.code} · {p.title}
              </option>
            ))}
          </select>
          <Link href="/referrals" className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1">
            Xem tất cả <ArrowRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
      {problem && <p className="text-xs text-amber-700">{problem}</p>}
      {!data ? (
        <p className="py-6 text-center text-xs text-muted-foreground">Đang tải…</p>
      ) : list.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted-foreground">Chưa có người giới thiệu.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] text-muted-foreground">
                <th className="py-2 pr-3 font-semibold">Người giới thiệu</th>
                {projectId ? (
                  <>
                    <th className="py-2 px-3 font-semibold text-right">Diễn viên ứng tuyển dự án</th>
                    <th className="py-2 pl-3 font-semibold text-right">Số vai ứng tuyển</th>
                  </>
                ) : (
                  <>
                    <th className="py-2 px-3 font-semibold text-right">Đã nộp hồ sơ</th>
                    <th className="py-2 px-3 font-semibold text-right">Đã duyệt</th>
                    <th className="py-2 pl-3 font-semibold text-right">Đã ứng tuyển</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {list.map(({ g }) => {
                const pa = projectId ? projectApplied(g.rows, projectId) : null;
                return (
                  <tr key={g.key} className="border-t">
                    <td className="py-2.5 pr-3 font-semibold">{g.title}</td>
                    {pa ? (
                      <>
                        <td className="py-2.5 px-3 text-right font-bold">{pa.people}</td>
                        <td className="py-2.5 pl-3 text-right">{pa.roles}</td>
                      </>
                    ) : (
                      <>
                        <td className="py-2.5 px-3 text-right font-bold">{g.rows.length}</td>
                        <td className="py-2.5 px-3 text-right">{pickMetric(g.rows, 'approved').length}</td>
                        <td className="py-2.5 pl-3 text-right">{pickMetric(g.rows, 'applied').length}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
