import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getServiceDb } from '@/lib/projects/server';
import { ReferrerStats, ReferrerStatsData } from '@/components/dienvienvn/referrer-stats';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Số liệu giới thiệu — DienVienVN', robots: { index: false, follow: false } };

/** Trang riêng của người giới thiệu: link bí mật dienvienvn.com/gioi-thieu/<mã>, không cần đăng nhập. */
export default async function ReferrerStatsPage({ params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token;
  if (!/^[a-f0-9]{16,64}$/i.test(token)) notFound();
  const { db } = getServiceDb();
  if (!db) notFound();
  const { data: ref } = await db.from('referrers').select('name, code').eq('stats_token', token).maybeSingle();
  if (!ref) notFound();

  const talents: { id: string; full_name: string; review_status: string | null; submitted_at: string | null; created_at: string }[] = [];
  for (let from = 0; from < 20_000; from += 1000) {
    const { data } = await db
      .from('talent_profiles')
      .select('id, full_name, review_status, submitted_at, created_at')
      .eq('referral_code', ref.code)
      .order('created_at', { ascending: false })
      .range(from, from + 999);
    talents.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  const apps: { talent_id: string; project_id: string }[] = [];
  const ids = talents.map(t => t.id);
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await db.from('project_applications').select('talent_id, project_id').in('talent_id', ids.slice(i, i + 200));
    apps.push(...(data || []));
  }
  const projectIds = Array.from(new Set(apps.map(a => a.project_id)));
  const { data: projects } = projectIds.length
    ? await db.from('casting_projects').select('id, code, title, status').in('id', projectIds).neq('status', 'draft')
    : { data: [] };
  const shown = new Map((projects || []).map(p => [p.id as string, p]));

  const data: ReferrerStatsData = {
    name: ref.name,
    code: ref.code,
    talents: talents.map(t => {
      const mine = apps.filter(a => a.talent_id === t.id && shown.has(a.project_id));
      return {
        name: t.full_name,
        date: t.submitted_at || t.created_at,
        approved: t.review_status === 'approved',
        pending: !t.review_status || t.review_status === 'pending',
        projects: Array.from(new Set(mine.map(a => a.project_id))).length,
        applied: apps.some(a => a.talent_id === t.id)
      };
    }),
    projects: Array.from(shown.values())
      .map(p => {
        const rows = apps.filter(a => a.project_id === p.id);
        return { code: p.code as string, title: p.title as string, people: new Set(rows.map(r => r.talent_id)).size, roles: rows.length };
      })
      .sort((a, b) => b.people - a.people)
  };
  return <ReferrerStats data={data} />;
}
