import { NextRequest, NextResponse, after } from 'next/server';
import { syncActorToBrevo } from '@/lib/dienvienvn/brevo-actor';
import { z } from 'zod';
import { normalizeLink } from '@/lib/dienvienvn/social-link';
import { referralColumns } from '@/lib/dienvienvn/referral';
import { castingDraftSchema, describeDraftIssue } from '@/lib/dienvienvn/draft-schema';
import { CASTING_STEPS, CastingDraft, draftToTalentProfile, validateStep } from '@/lib/dienvienvn/casting-form';
import { clientIp, isRateLimited } from '@/lib/dienvienvn/rate-limit';
import { getServiceDb, MISCONFIGURED_MESSAGE } from '@/lib/projects/server';
import { findDuplicateTalent, findTalentByEmail, maskEmail, sendAccountEmail, writeTalent } from '@/lib/dienvienvn/actor-server';
import { TalentProfile } from '@/lib/types/crm';
import { CastingProject, NEW_APPLICATION_STATUS } from '@/lib/projects/types';
import { applicationProblem, collectTapes, writeApplication } from '@/lib/projects/application-tapes';

/** Đơn ứng tuyển dự án đi kèm hồ sơ (khi diễn viên vào form từ trang dự án). */
const applicationSchema = z
  .object({
    project_id: z.string().uuid(),
    role_id: z.string().min(1).max(64),
    // Tự thêm https:// khi thiếu
    selftape_url: z.string().trim().max(500).optional().default('').transform(v => normalizeLink(v) ?? v),
    // Self-tape theo từng yêu cầu của vai
    selftape_items: z.array(z.object({ request_id: z.string().min(1).max(64), url: z.string().trim().max(500) })).max(10).optional().default([])
  })
  .optional()
  .nullable();

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 });
  }

  // Honeypot: trường ẩn mà người thật không bao giờ điền.
  if (body && typeof body === 'object' && (body as Record<string, unknown>).website) {
    return NextResponse.json({ ok: true, id: crypto.randomUUID(), stored: 'supabase' });
  }

  if (isRateLimited(`submit:${clientIp(req.headers)}`, 5, 10 * 60 * 1000)) {
    return NextResponse.json({ error: 'Bạn đã gửi quá nhiều lần. Vui lòng thử lại sau ít phút.' }, { status: 429 });
  }

  const parsed = castingDraftSchema.safeParse((body as Record<string, unknown>)?.draft);
  if (!parsed.success) {
    // Câu báo lỗi tiếng Việt chỉ đúng bước / ô cần sửa; form tự chuyển về bước đó
    const issue = describeDraftIssue(parsed.error.issues[0], (body as Record<string, unknown>)?.draft);
    return NextResponse.json({ error: issue.message, step: issue.step, focusId: issue.focusId }, { status: 400 });
  }

  const draft = parsed.data as CastingDraft;
  if (!draft.consent) {
    return NextResponse.json({ error: 'Vui lòng đồng ý với điều khoản sử dụng thông tin trước khi nộp.' }, { status: 400 });
  }

  for (const step of CASTING_STEPS) {
    const errors = validateStep(step.id, draft, { checkEmailTypo: true });
    const firstError = Object.values(errors)[0];
    if (firstError) {
      return NextResponse.json({ error: `Bước ${step.id} (${step.title}): ${firstError}`, step: step.id }, { status: 400 });
    }
  }

  const appParsed = applicationSchema.safeParse((body as Record<string, unknown>)?.application);
  if (!appParsed.success) {
    return NextResponse.json({ error: 'Thông tin dự án ứng tuyển không hợp lệ.' }, { status: 400 });
  }
  const application = appParsed.data;

  // Mật khẩu đặt ngay ở bước cuối (không cần mở email). Không có → luồng cũ: gửi email tạo mật khẩu.

  const now = new Date().toISOString();
  const record = {
    ...draftToTalentProfile(draft),
    // Hồ sơ mới luôn công khai sau khi được duyệt (bản nháp cũ trên máy có thể còn giá trị false)
    public_profile: true,
    id: crypto.randomUUID(),
    submission_source: 'dienvienvn' as const,
    // Nguồn giới thiệu: mã từ link ?ref= (nhớ 30 ngày) + ô "Ai giới thiệu bạn" + utm quảng cáo
    ...referralColumns(req.cookies, (body as Record<string, unknown>)?.referral_note),
    review_status: 'pending' as const,
    review_notes: null,
    submitted_at: now,
    created_at: now,
    updated_at: now
  };

  const { mode, db: supabase } = getServiceDb();
  if (mode === 'demo') {
    // Chế độ demo chưa cấu hình Supabase: trả bản ghi để trình duyệt lưu vào kho dữ liệu cục bộ của CRM.
    return NextResponse.json({ ok: true, id: record.id, stored: 'local', profile: record });
  }
  if (!supabase) return NextResponse.json({ error: MISCONFIGURED_MESSAGE }, { status: 500 });

  // Mỗi email một hồ sơ: đã có thì đăng nhập để cập nhật thay vì nộp mới
  const existing = await findTalentByEmail(supabase, draft.email);
  if (existing) {
    return NextResponse.json(
      {
        error: 'Email này đã có hồ sơ trên DienVienVN. Vui lòng đăng nhập để chỉnh sửa hồ sơ hoặc ứng tuyển dự án.',
        step: 1,
        emailExists: true
      },
      { status: 409 }
    );
  }
  // Cùng số điện thoại + tên gần giống (hoặc email cũ gõ sai đuôi): đã có hồ sơ, không tạo thêm hồ sơ trùng.
  // Cùng số mà khác tên (anh chị em dùng số phụ huynh) vẫn nộp được.
  const dup = await findDuplicateTalent(supabase, { full_name: draft.full_name, phone: draft.phone, email: draft.email });
  if (dup) {
    const masked = dup.email ? maskEmail(dup.email) : '';
    return NextResponse.json(
      {
        error: masked
          ? `Bạn đã có hồ sơ trên DienVienVN với email ${masked}. Vui lòng đăng nhập bằng email đó để cập nhật hồ sơ hoặc ứng tuyển. Nếu email cũ bị nhập sai, vui lòng liên hệ đội ngũ DienVienVN để được hỗ trợ.`
          : 'Bạn đã có hồ sơ trên DienVienVN. Vui lòng liên hệ đội ngũ DienVienVN để được hỗ trợ cập nhật hồ sơ.',
        step: 1,
        emailExists: !!masked
      },
      { status: 409 }
    );
  }

  let tapes: ReturnType<typeof collectTapes> = { items: [], urls: [] };
  if (application) {
    const { data: project } = await supabase.from('casting_projects').select('*').eq('id', application.project_id).maybeSingle();
    if (!project || project.status === 'draft') {
      return NextResponse.json({ error: 'Dự án ứng tuyển không còn tồn tại.' }, { status: 400 });
    }
    const role = (project as CastingProject).roles?.find(r => r.id === application.role_id);
    tapes = collectTapes(role, application.selftape_items, [application.selftape_url]);
    const problem = tapes.error || applicationProblem(project as CastingProject, application.role_id, tapes);
    if (problem) return NextResponse.json({ error: problem, step: 6 }, { status: 400 });
  }

  const { error } = await writeTalent(row => supabase.from('talent_profiles').insert(row), record);

  if (error) {
    console.error('[dienvienvn] Không lưu được hồ sơ diễn viên:', error);
    return NextResponse.json(
      { error: 'Hệ thống đang bận, hồ sơ chưa được lưu. Vui lòng thử lại sau ít phút.' },
      { status: 500 }
    );
  }

  // Tài khoản đăng nhập: có mật khẩu → tạo ngay, đăng nhập luôn; email đã có tài khoản / không có mật khẩu
  // → gửi email (chỉ chủ hộp thư mới vào được tài khoản đó)
  // Diễn viên nhận email xác thực và tự tạo mật khẩu qua link (không đặt mật khẩu khi nộp hồ sơ)
  const accountCreated = false; // giữ trường trả về cho giao diện cũ
  // Đưa sang danh bạ Brevo (danh sách Diễn viên, kèm trường lọc + dự án ứng tuyển) sau khi đã trả lời
  after(() => syncActorToBrevo(supabase, record.id));
  const account = await sendAccountEmail(supabase, record as unknown as TalentProfile, req.headers);
  const emailSent = account === 'invited' || account === 'reset';

  if (application) {
    const { error: appError } = await writeApplication(r => supabase.from('project_applications').insert(r), {
      project_id: application.project_id,
      role_id: application.role_id,
      talent_id: record.id,
      selftape_url: tapes.urls[0] || null,
      selftape_urls: tapes.urls,
      selftape_items: tapes.items,
      status: NEW_APPLICATION_STATUS
    });
    if (appError) {
      // Hồ sơ đã lưu; đơn ứng tuyển lỗi thì CRM vẫn thêm tay được từ kho diễn viên.
      console.error('[dienvienvn] Lưu hồ sơ OK nhưng không lưu được đơn ứng tuyển:', appError);
      return NextResponse.json({ ok: true, id: record.id, stored: 'supabase', applicationSaved: false, emailSent, accountCreated });
    }
  }

  return NextResponse.json({ ok: true, id: record.id, stored: 'supabase', applicationSaved: !!application, emailSent, accountCreated });
}
