// Học viên cũ ACT (nhập từ file): tách khỏi phễu tuyển sinh để không lẫn vào số liệu / báo cáo.
import type { Lead } from '@/lib/types/crm';

export const OLD_STUDENT_CAMPAIGN = 'Học viên cũ ACT';

export const isOldStudent = (l: Pick<Lead, 'campaign_name'>) => l.campaign_name === OLD_STUDENT_CAMPAIGN;

/** Lead thật của phễu tuyển sinh (bỏ học viên cũ). */
export const pipelineLeads = <T extends Pick<Lead, 'campaign_name'>>(leads: T[]): T[] => leads.filter(l => !isOldStudent(l));

/** Chữ phụ để tìm kiếm ngoài tên / SĐT / email: khoá quan tâm, ghi chú (mục đích học…), mã lớp đã học. */
export function leadSearchExtra(l: Lead): (string | null | undefined)[] {
  const ap = l.academic_profile;
  return [l.course_interest, l.notes, ap?.highest_class_code, ...(ap?.enrollments || []).map(e => e.class_code)];
}
