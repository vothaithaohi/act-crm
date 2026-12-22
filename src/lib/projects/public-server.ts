import 'server-only';
import { findProjectByParam, getServiceDb } from './server';
import {
  CastingProject,
  PublicProject,
  ProjectRole,
  findRoleBySlug,
  isAcceptingApplications,
  isDeadlinePassed,
  projectPathName,
  projectTypeLabel,
  roleSlug,
  roleSummary,
  toPublicProject
} from './types';
import { SITE_URL } from '@/lib/dienvienvn/hosts';
import { provinceLabel } from '@/lib/dienvienvn/provinces';

/** Dự án đang casting, chưa quá hạn (null: chế độ demo / lỗi → trang tự tải phía trình duyệt). */
export async function listOpenPublicProjects(): Promise<PublicProject[] | null> {
  const { db } = getServiceDb();
  if (!db) return null;
  const { data, error } = await db.from('casting_projects').select('*').eq('status', 'open').order('created_at', { ascending: false });
  if (error) return null;
  return (data as CastingProject[]).map(toPublicProject).filter(p => !isDeadlinePassed(p.deadline));
}

/** 1 dự án công khai theo đường dẫn. undefined: không tải được trên máy chủ (demo / lỗi); null: không có. */
export async function getPublicProjectServer(param: string): Promise<{ project: PublicProject; createdAt: string | null } | null | undefined> {
  const { db } = getServiceDb();
  if (!db) return undefined;
  const p = await findProjectByParam(db, param).catch(() => 'error' as const);
  if (p === 'error') return undefined;
  if (!p) return null;
  return { project: toPublicProject(p), createdAt: p.created_at || null };
}

export const projectUrl = (p: Pick<PublicProject, 'display_name' | 'code' | 'id'>) => `${SITE_URL}/du-an/${projectPathName(p.display_name, p.code) || p.id}`;
export const roleUrl = (p: PublicProject, r: ProjectRole) => `${projectUrl(p)}/${roleSlug(r, p.roles)}`;

const roleLine = (r: ProjectRole) => [r.name, roleSummary(r), r.description?.trim()].filter(Boolean).join(' · ');

/**
 * Schema JobPosting cho trang dự án / trang vai (chỉ khi dự án đang nhận hồ sơ).
 * Trang dự án: 1 tin cho cả dự án (liệt kê các vai); trang vai: tin riêng của vai.
 */
export function jobPostingJsonLd(p: PublicProject, createdAt: string | null, roleParam?: string): Record<string, unknown> | null {
  if (!isAcceptingApplications(p) || !p.roles.length) return null;
  const role = roleParam ? findRoleBySlug(p.roles, roleParam) : null;
  if (roleParam && !role) return null;
  const type = projectTypeLabel(p.project_type);
  const facts = [
    p.location ? `Địa điểm: ${provinceLabel(p.location)}` : '',
    p.shooting_time ? `Thời gian quay: ${p.shooting_time}` : '',
    p.compensation ? `Thù lao: ${p.compensation}` : '',
    p.deadline ? `Hạn nộp hồ sơ: ${p.deadline.split('-').reverse().join('/')}` : ''
  ].filter(Boolean);
  const description = [
    role ? `Tuyển diễn viên vai ${roleLine(role)}.` : `${type} ${p.display_name} đang tuyển diễn viên.`,
    p.description?.trim() || '',
    role ? '' : `Các vai: ${p.roles.map(roleLine).join('; ')}.`,
    facts.join('. '),
    'Ứng tuyển trực tiếp trên DienVienVN.'
  ]
    .filter(Boolean)
    .join('\n\n');
  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: role ? `Diễn viên vai ${role.name} – ${p.display_name}` : `Tuyển diễn viên ${type} – ${p.display_name}`,
    description,
    datePosted: (createdAt || new Date().toISOString()).slice(0, 10),
    ...(p.deadline ? { validThrough: `${p.deadline}T23:59:59+07:00` } : {}),
    employmentType: ['CONTRACTOR', 'TEMPORARY'],
    hiringOrganization: p.production_company
      ? { '@type': 'Organization', name: p.production_company }
      : { '@type': 'Organization', name: 'DienVienVN', sameAs: `${SITE_URL}/`, logo: `${SITE_URL}/dienvienvn/apple-icon.png` },
    jobLocation: {
      '@type': 'Place',
      address: { '@type': 'PostalAddress', ...(p.location ? { addressRegion: provinceLabel(p.location) } : {}), addressCountry: 'VN' }
    },
    occupationalCategory: 'Diễn viên',
    directApply: true,
    url: role ? roleUrl(p, role) : projectUrl(p)
  };
}
