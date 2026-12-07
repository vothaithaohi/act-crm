'use client';

// Truy cập dữ liệu dự án từ trang công khai. Chế độ demo (chưa cấu hình Supabase) dùng localStorage
// của cùng trình duyệt với CRM để chạy thử trọn luồng.
import { TalentProfile } from '@/lib/types/crm';
import { AuthRequiredError, actorFetch } from '@/lib/dienvienvn/actor-auth';
import { ProducerView, buildProducerView } from './producer';
import {
  CastingProject,
  LOCAL_APPLICATIONS_KEY,
  LOCAL_PROJECTS_KEY,
  LOCAL_TALENTS_KEYS,
  NEW_APPLICATION_STATUS,
  ProducerDecision,
  ProjectApplication,
  PublicProject,
  SelftapeItem,
  matchesProjectSlug,
  producerTokenFromParam,
  readLocal,
  toPublicProject,
  writeLocal
} from './types';
import { applicationProblem, collectTapes } from './application-tapes';

function localTalents(): TalentProfile[] {
  const map = new Map<string, TalentProfile>();
  LOCAL_TALENTS_KEYS.forEach(k => readLocal<TalentProfile>(k).forEach(t => t?.id && map.set(t.id, t)));
  return Array.from(map.values());
}

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

export async function fetchPublicProjects(): Promise<PublicProject[]> {
  const res = await actorFetch('/api/dienvienvn/projects');
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new AuthRequiredError(data.error);
  if (data.mode === 'demo') {
    return readLocal<CastingProject>(LOCAL_PROJECTS_KEY)
      .filter(p => p.status === 'open')
      .map(toPublicProject);
  }
  if (!res.ok) throw new Error(data.error || 'Không tải được danh sách dự án.');
  return data.projects || [];
}

export async function fetchPublicProject(id: string): Promise<PublicProject | null> {
  const res = await actorFetch(`/api/dienvienvn/projects?id=${encodeURIComponent(id)}`);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new AuthRequiredError(data.error);
  if (data.mode === 'demo') {
    const p = readLocal<CastingProject>(LOCAL_PROJECTS_KEY).find(x => (x.id === id || matchesProjectSlug(id, x)) && x.status !== 'draft');
    return p ? toPublicProject(p) : null;
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(data.error || 'Không tải được dự án.');
  return data.project || null;
}

export interface ApplyInput {
  project_id: string;
  role_id: string;
  selftape_url: string;
  selftape_urls?: string[];
  /** Self-tape theo từng yêu cầu của vai */
  selftape_items?: { request_id: string; url: string }[];
  note: string;
}

export type ApplyResult = { ok: true; full_name: string } | { ok: false; error: string; authRequired?: boolean };

/** Diễn viên đã đăng nhập ứng tuyển một vai bằng hồ sơ của mình. */
export async function applyToRole(input: ApplyInput): Promise<ApplyResult> {
  const res = await actorFetch('/api/dienvienvn/apply', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input)
  });
  const data = await res.json().catch(() => ({}));
  if (data.mode === 'demo') return { ok: false, error: 'Chế độ demo: hãy ứng tuyển bằng cách điền hồ sơ mới.' };
  if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Không gửi được đơn ứng tuyển.', authRequired: res.status === 401 };
  return { ok: true, full_name: data.full_name || '' };
}

/** Lưu đơn ứng tuyển vào kho tạm (chế độ demo). */
export function saveLocalApplication(a: Pick<ProjectApplication, 'project_id' | 'role_id' | 'talent_id' | 'selftape_url' | 'note'>) {
  const now = new Date().toISOString();
  const apps = readLocal<ProjectApplication>(LOCAL_APPLICATIONS_KEY);
  writeLocal(LOCAL_APPLICATIONS_KEY, [{ ...a, id: newId(), status: NEW_APPLICATION_STATUS, created_at: now, updated_at: now }, ...apps]);
}

/** Kiểm tra đơn ứng tuyển kèm hồ sơ mới ở chế độ demo (server không đọc được localStorage). */
export function checkLocalApplication(projectId: string, roleId: string, selftape: string, items: SelftapeItem[] = []): string | null {
  const project = readLocal<CastingProject>(LOCAL_PROJECTS_KEY).find(p => p.id === projectId);
  if (!project) return 'Dự án ứng tuyển không còn tồn tại.';
  const t = collectTapes(project.roles?.find(r => r.id === roleId), items, [selftape]);
  return t.error || applicationProblem(project, roleId, t);
}

export async function fetchProducerView(token: string): Promise<ProducerView | null> {
  // Gửi kèm phiên đăng nhập (nếu có): đối tác được gắn với dự án sẽ xem được đầy đủ thông tin
  const res = await actorFetch(`/api/dienvienvn/producer/${encodeURIComponent(token)}`);
  const data = await res.json().catch(() => ({}));
  if (data.mode === 'demo') {
    const secret = producerTokenFromParam(token);
    const project = readLocal<CastingProject>(LOCAL_PROJECTS_KEY).find(p => p.share_token === secret);
    if (!project) return null;
    return buildProducerView(project, readLocal<ProjectApplication>(LOCAL_APPLICATIONS_KEY), localTalents());
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(data.error || 'Không tải được danh sách ứng viên.');
  return { project: data.project, applicants: data.applicants, limited: !!data.limited };
}

/**
 * NSX đánh dấu 1 ứng viên (Chọn / Cân nhắc / Loại; null = bỏ đánh dấu).
 * `target`: link shortlist ({ token }) hoặc dự án trong cổng đối tác ({ projectId }).
 */
export async function saveProducerDecision(
  target: { token: string } | { projectId: string },
  applicationId: string,
  decision: ProducerDecision | null
): Promise<{ ok: true } | { ok: false; error: string }> {
  const url =
    'token' in target
      ? `/api/dienvienvn/producer/${encodeURIComponent(target.token)}/decision`
      : `/api/dienvienvn/partner/projects/${encodeURIComponent(target.projectId)}/decision`;
  const res = await actorFetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ application_id: applicationId, decision })
  }).catch(() => null);
  if (!res) return { ok: false, error: 'Mất kết nối mạng. Vui lòng thử lại.' };
  const data = await res.json().catch(() => ({}));
  if (data.mode === 'demo') {
    const apps = readLocal<ProjectApplication>(LOCAL_APPLICATIONS_KEY);
    writeLocal(LOCAL_APPLICATIONS_KEY, apps.map(a => (a.id === applicationId ? { ...a, producer_decision: decision } : a)));
    return { ok: true };
  }
  if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Không lưu được lựa chọn. Vui lòng thử lại.' };
  return { ok: true };
}
