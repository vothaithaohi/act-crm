import { normalizeLink } from '@/lib/dienvienvn/social-link';
import { CastingProject, ProjectRole, SelftapeItem, checkApplication, missingRequiredSelftape, roleSelftapeRequests } from './types';

// Kiểm tra self-tape của một đơn ứng tuyển, dùng chung cho diễn viên đã có tài khoản và diễn viên mới nộp hồ sơ.

const isUrl = (u: string) => /^https?:\/\/\S+$/i.test(u);

/** Self-tape theo yêu cầu của vai (bỏ yêu cầu không có / link trống) + các link khác; trả lỗi nếu link sai. */
export function collectTapes(role: Pick<ProjectRole, 'selftape_requests'> | null | undefined, items: SelftapeItem[], extra: string[]): { items: SelftapeItem[]; urls: string[]; error?: string } {
  const ids = new Set(roleSelftapeRequests(role || undefined).map(q => q.id));
  const clean = items.map(i => ({ request_id: i.request_id, url: normalizeLink(i.url) ?? (i.url || '').trim() })).filter(i => ids.has(i.request_id) && i.url);
  extra = extra.map(u => normalizeLink(u) ?? (u || '').trim());
  const bad = [...clean.map(i => i.url), ...extra].find(u => u && !isUrl(u));
  if (bad) return { items: [], urls: [], error: 'Link self-tape không hợp lệ (cần bắt đầu bằng http:// hoặc https://).' };
  const urls = Array.from(new Set([...clean.map(i => i.url), ...extra.filter(Boolean)]));
  return { items: clean, urls };
}

/** Lỗi của đơn (dự án đóng, vai không còn, thiếu self-tape bắt buộc của dự án hoặc của vai), không lỗi thì null. */
export function applicationProblem(project: CastingProject, roleId: string, t: { items: SelftapeItem[]; urls: string[] }): string | null {
  const role = project.roles?.find(r => r.id === roleId);
  return checkApplication(project, roleId, t.urls[0] || '') || (role ? missingRequiredSelftape(role, t.items) : null);
}

/** Ghi đơn; chưa chạy migration selftape_items / selftape_updated_at / selftape_urls thì bỏ các cột đó. */
export async function writeApplication(
  run: (row: Record<string, unknown>) => PromiseLike<{ error: { message: string; code?: string } | null }>,
  row: Record<string, unknown>
) {
  let r = await run(row);
  for (const col of ['selftape_items', 'selftape_updated_at', 'selftape_urls']) {
    if (r.error && new RegExp(col, 'i').test(r.error.message) && col in row) {
      delete row[col];
      r = await run(row);
    }
  }
  return r;
}

/** Đơn đang thiếu self-tape mà dự án / vai bắt buộc (để CRM gắn nhãn "Thiếu self-tape"). */
export function missingSelftape(
  project: Pick<CastingProject, 'selftape_required' | 'roles'> | null | undefined,
  app: { role_id: string; selftape_url?: string | null; selftape_urls?: string[] | null; selftape_items?: SelftapeItem[] | null }
): boolean {
  if (!project) return false;
  const urls = [...(app.selftape_urls || []), app.selftape_url || ''].filter(u => (u || '').trim());
  if (project.selftape_required && !urls.length) return true;
  const role = project.roles?.find(r => r.id === app.role_id);
  return !!role && !!missingRequiredSelftape(role, Array.isArray(app.selftape_items) ? app.selftape_items : []);
}
