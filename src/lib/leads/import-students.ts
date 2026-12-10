// Đọc danh sách học viên cũ (Excel / Google Sheet xuất CSV) → bản ghi Quản trị Tuyển sinh.
//
// Cột nhận theo tên tiêu đề (không phân biệt dấu): Họ tên | Số ĐT | Email | Mục đích học | Ghi chú | Trạng thái | Lớp
// Ô "Lớp" có thể nhiều dòng, mỗi dòng 1 lớp: "ACT2-33B 14/04/2025 - 19/05/2025; Kết thúc" hoặc chỉ "ACT1".
// Một học viên có thể nằm ở nhiều dòng (mỗi lớp 1 dòng) → gộp theo số điện thoại, không có số thì theo tên.
import { parseCsv } from '@/lib/guests/import-csv';
import { foldText } from '@/lib/person-search';
import type { ACTCourseEnrollment, ACTCourseLevel, AcademicProfile, EnrollmentStatus } from '@/lib/types/crm';

export { OLD_STUDENT_CAMPAIGN as OLD_STUDENT_TAG } from './old-students';
import { OLD_STUDENT_CAMPAIGN as OLD_STUDENT_TAG } from './old-students';

export interface StudentImportRow {
  full_name: string;
  phone: string;
  email: string | null;
  course_interest: string | null;
  notes: string;
  academic_profile: AcademicProfile;
}

export interface StudentImportResult {
  students: StudentImportRow[];
  sourceRows: number;
  skippedRows: number;
  error?: string;
}

const LEVEL_RANK: Record<ACTCourseLevel, number> = { SSC: 0, ACT1: 1, ACT2: 2, ACT3: 3, ACT4: 4 };

/** Excel hay làm mất số 0 đầu: 9 số → thêm 0; 84xxxxxxxxx → 0xxxxxxxxx. */
export function fixPhone(raw: string): string {
  const d = (raw || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 9 && /^[1-9]/.test(d)) return `0${d}`;
  if (d.length === 11 && d.startsWith('84')) return `0${d.slice(2)}`;
  return d;
}

// Giữ dạng dd/mm/yyyy như dữ liệu lớp học đang có trong CRM
const vnDate = (dmy: string) => {
  const m = dmy.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return m ? `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}/${m[3]}` : undefined;
};
const sortKey = (d?: string) => (d ? d.split('/').reverse().join('') : '');

function enrollStatus(s: string): EnrollmentStatus {
  const f = foldText(s);
  if (f.includes('dang hoc')) return 'studying';
  if (f.includes('bao luu') || f.includes('cho khai giang')) return 'reserved';
  if (f.includes('huy') || f.includes('chuyen khoa')) return 'cancelled';
  return 'completed';
}

/** Một dòng trong ô "Lớp" → lớp học, hoặc link Facebook (bị nhập nhầm cột). */
function parseClassLine(line: string): { enrollment?: ACTCourseEnrollment; link?: string } {
  const t = line.trim();
  if (!t) return {};
  if (/^https?:\/\//i.test(t)) return { link: t };
  const m = t.match(/^(ACT[1-4]|SSC)(-[^\s;]+)?/i);
  if (!m) return {};
  const level = m[1].toUpperCase() as ACTCourseLevel;
  const code = `${level}${m[2] || ''}`;
  const dates = t.match(/(\d{1,2}\/\d{1,2}\/\d{4})\s*-\s*(\d{1,2}\/\d{1,2}\/\d{4})/);
  const statusText = t.includes(';') ? t.split(';').pop()!.trim() : '';
  return {
    enrollment: {
      id: '',
      level,
      class_code: code,
      term_name: code === level ? `Khoá ${level}` : `Lớp ${code}`,
      start_date: dates ? vnDate(dates[1]) : undefined,
      end_date: dates ? vnDate(dates[2]) : undefined,
      status: statusText ? enrollStatus(statusText) : 'completed',
      evaluation: statusText ? `Trạng thái gốc: ${statusText}` : undefined
    }
  };
}

function findCol(header: string[], keys: string[]): number {
  const h = header.map(c => foldText(c).replace(/\./g, ''));
  for (const k of keys) {
    const i = h.findIndex(c => c === k);
    if (i >= 0) return i;
  }
  for (const k of keys) {
    const i = h.findIndex(c => c.includes(k));
    if (i >= 0) return i;
  }
  return -1;
}

type Group = { names: string[]; phone: string; emails: Set<string>; purposes: Set<string>; notes: Set<string>; statuses: Set<string>; links: Set<string>; enrollments: ACTCourseEnrollment[] };

export function parseStudentCsv(text: string): StudentImportResult {
  const rows = parseCsv(text.replace(/^﻿/, ''));
  const headerAt = rows.findIndex(r => r.some(c => /h[oọ]\s*t[eê]n/i.test(c) || /^t[eê]n$/i.test(c.trim())));
  if (headerAt < 0) return { students: [], sourceRows: 0, skippedRows: 0, error: 'Không thấy cột "Họ tên" trong file.' };
  const header = rows[headerAt];
  const col = {
    name: findCol(header, ['ho ten', 'ho va ten', 'ten']),
    phone: findCol(header, ['so dt', 'sdt', 'so dien thoai', 'dien thoai', 'phone']),
    email: findCol(header, ['email', 'mail']),
    purpose: findCol(header, ['muc dich hoc', 'muc dich']),
    note: findCol(header, ['ghi chu', 'note']),
    status: findCol(header, ['trang thai']),
    klass: findCol(header, ['lop', 'khoa hoc', 'class'])
  };
  const cell = (r: string[], i: number) => (i >= 0 ? (r[i] || '').trim() : '');
  const data = rows.slice(headerAt + 1);

  const byPhone = new Map<string, Group>();
  const byName = new Map<string, Group>();
  const pending: { name: string; g: Group }[] = [];
  let skipped = 0;

  for (const r of data) {
    const name = cell(r, col.name).replace(/\s+/g, ' ');
    if (!name) {
      if (r.some(c => c.trim())) skipped++;
      continue;
    }
    const phone = fixPhone(cell(r, col.phone));
    const g: Group = { names: [name], phone, emails: new Set(), purposes: new Set(), notes: new Set(), statuses: new Set(), links: new Set(), enrollments: [] };
    const email = cell(r, col.email).toLowerCase();
    if (email.includes('@')) g.emails.add(email);
    if (cell(r, col.purpose)) g.purposes.add(cell(r, col.purpose));
    if (cell(r, col.note)) g.notes.add(cell(r, col.note));
    if (cell(r, col.status)) g.statuses.add(cell(r, col.status));
    for (const line of cell(r, col.klass).split(/\r?\n/)) {
      const p = parseClassLine(line);
      if (p.link) g.links.add(p.link);
      if (p.enrollment) g.enrollments.push(p.enrollment);
    }
    if (phone) {
      const hit = byPhone.get(phone);
      if (hit) merge(hit, g);
      else byPhone.set(phone, g);
    } else pending.push({ name, g });
  }

  // Dòng không có số: gộp vào người có số cùng tên (nếu chỉ có đúng 1 người như vậy), không thì gộp theo tên
  const phoneByName = new Map<string, Group[]>();
  for (const g of Array.from(byPhone.values())) {
    const k = foldText(g.names[0]);
    phoneByName.set(k, [...(phoneByName.get(k) || []), g]);
  }
  for (const { name, g } of pending) {
    const k = foldText(name);
    const withPhone = phoneByName.get(k);
    if (withPhone && withPhone.length === 1) merge(withPhone[0], g);
    else if (byName.has(k)) merge(byName.get(k)!, g);
    else byName.set(k, g);
  }

  const students = [...Array.from(byPhone.values()), ...Array.from(byName.values())].map(toRow);
  return { students, sourceRows: data.filter(r => r.some(c => c.trim())).length, skippedRows: skipped };
}

function merge(into: Group, g: Group) {
  into.names.push(...g.names);
  g.emails.forEach(v => into.emails.add(v));
  g.purposes.forEach(v => into.purposes.add(v));
  g.notes.forEach(v => into.notes.add(v));
  g.statuses.forEach(v => into.statuses.add(v));
  g.links.forEach(v => into.links.add(v));
  into.enrollments.push(...g.enrollments);
}

function toRow(g: Group): StudentImportRow {
  // Bỏ lớp trùng; "ACT1" trơn bỏ đi nếu đã có lớp ACT1-xx cụ thể
  // Cùng mã lớp ở nhiều dòng → giữ bản có ngày học
  const byCode = new Map<string, ACTCourseEnrollment>();
  for (const e of g.enrollments) {
    const old = byCode.get(e.class_code);
    if (!old || (!old.start_date && e.start_date)) byCode.set(e.class_code, e);
  }
  let list = Array.from(byCode.values());
  list = list.filter(e => e.class_code !== e.level || !list.some(o => o.level === e.level && o.class_code !== o.level));
  list.sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || sortKey(a.start_date).localeCompare(sortKey(b.start_date)));
  const enrollments = list.map((e, i) => ({ ...e, id: `import-${i + 1}` }));
  const top = [...enrollments].sort((a, b) => LEVEL_RANK[b.level] - LEVEL_RANK[a.level] || sortKey(b.start_date).localeCompare(sortKey(a.start_date)))[0];
  const levels = Array.from(new Set(enrollments.map(e => e.level)));
  // Tên dài nhất thường đầy đủ nhất (VD có thêm nghệ danh trong ngoặc)
  const full_name = [...g.names].sort((a, b) => b.length - a.length)[0];

  const notes = [
    OLD_STUDENT_TAG,
    enrollments.length ? `Lớp đã học: ${enrollments.map(e => e.class_code).join(', ')}` : '',
    g.purposes.size ? `Mục đích học: ${Array.from(g.purposes).join(', ')}` : '',
    g.statuses.size ? `Trạng thái cũ: ${Array.from(g.statuses).join(', ')}` : '',
    g.links.size ? `Facebook: ${Array.from(g.links).join(' ')}` : '',
    ...Array.from(g.notes)
  ].filter(Boolean);

  return {
    full_name,
    phone: g.phone,
    email: Array.from(g.emails)[0] || null,
    course_interest: levels.length ? levels.join(', ') : null,
    notes: notes.join('\n'),
    academic_profile: {
      highest_act_level: top ? top.level : null,
      highest_class_code: top?.class_code,
      highest_level_status: top?.status,
      enrollments,
      total_courses_count: enrollments.length,
      specialization_notes: OLD_STUDENT_TAG
    }
  };
}
