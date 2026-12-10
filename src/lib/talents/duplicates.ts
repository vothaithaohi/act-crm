// Nhận diện hồ sơ diễn viên bị tạo trùng (một người nộp 2–3 lần, thường do gõ sai email lần đầu).
// Trùng = cùng email (đã sửa lỗi gõ đuôi email), hoặc cùng số điện thoại + tên gần giống.
// Cùng số mà khác tên (anh chị em dùng số của phụ huynh) KHÔNG tính là trùng.
import { foldText } from '@/lib/person-search';

// Đuôi email hay gõ sai → đuôi đúng
const DOMAIN_FIXES: Record<string, string> = {
  'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com', 'gmail.comm': 'gmail.com',
  'gmail.ccom': 'gmail.com', 'gmail.vn': 'gmail.com', 'gmai.com': 'gmail.com', 'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gnmail.com': 'gmail.com', 'hmail.com': 'gmail.com', 'gmaill.com': 'gmail.com',
  'gmali.com': 'gmail.com', 'gmeil.com': 'gmail.com', 'gimail.com': 'gmail.com', 'gmail.cpm': 'gmail.com', 'gmail.xom': 'gmail.com',
  'yahoo.con': 'yahoo.com', 'yahoo.ccom': 'yahoo.com', 'yahoo.comm': 'yahoo.com', 'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com',
  'yahoo.com.vm': 'yahoo.com.vn', 'hotmail.con': 'hotmail.com', 'hotmial.com': 'hotmail.com', 'hotmai.com': 'hotmail.com',
  'icloud.con': 'icloud.com', 'icoud.com': 'icloud.com', 'outlook.con': 'outlook.com', 'outlok.com': 'outlook.com'
};

/** Email gõ sai đuôi (VD ten@gmail.con) → email đúng (ten@gmail.com). Không sai → null. */
export function emailTypoFix(email: string): string | null {
  const v = (email || '').trim().toLowerCase();
  const at = v.lastIndexOf('@');
  if (at < 1) return null;
  const local = v.slice(0, at);
  const domain = v.slice(at + 1).replace(/\.{2,}/g, '.').replace(/\.$/, '');
  const fixed = DOMAIN_FIXES[domain] || domain;
  const out = `${local}@${fixed}`;
  return out !== v ? out : null;
}

const normEmail = (e?: string | null) => {
  const v = (e || '').trim().toLowerCase();
  return v.includes('@') ? emailTypoFix(v) || v : '';
};
const phoneKey = (p?: string | null) => {
  const d = (p || '').replace(/\D/g, '');
  return d.length >= 9 ? d.slice(-9) : '';
};
const tokens = (name?: string | null) => foldText(name || '').split(/[^a-z0-9]+/).filter(Boolean);

function closeToken(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  // Sai đúng 1 ký tự (thêm / bớt / đổi)
  let i = 0;
  let j = 0;
  let diff = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
      continue;
    }
    if (++diff > 1) return false;
    if (a.length > b.length) i++;
    else if (b.length > a.length) j++;
    else {
      i++;
      j++;
    }
  }
  return diff + (a.length - i) + (b.length - j) <= 1;
}

/** Tên gần giống: giống hệt, thứ tự khác (Trần Anh Tú / Anh Tú Trần), tên này nằm trong tên kia (Phương Nhã Đan / Nguyễn Phương Nhã Đan), hoặc sai 1 ký tự (phước / phuocs). */
export function similarNames(a?: string | null, b?: string | null): boolean {
  const A = tokens(a);
  const B = tokens(b);
  if (!A.length || !B.length) return false;
  if (A.join(' ') === B.join(' ')) return true;
  const [small, big] = A.length <= B.length ? [A, B] : [B, A];
  if (small.length >= 2 && small.every(t => big.includes(t))) return true;
  if (A.length === B.length && A.every(t => B.some(u => closeToken(t, u))) && B.every(t => A.some(u => closeToken(t, u)))) return true;
  return false;
}

export interface DupCandidate {
  id: string;
  full_name?: string | null;
  phone?: string | null;
  email?: string | null;
  merged_into?: string | null;
}

/** Lý do 2 hồ sơ bị coi là trùng (null = không trùng). */
export function duplicateReason(a: DupCandidate, b: DupCandidate): 'email' | 'phone' | null {
  const ea = normEmail(a.email);
  if (ea && ea === normEmail(b.email)) return 'email';
  const pa = phoneKey(a.phone);
  if (pa && pa === phoneKey(b.phone) && similarNames(a.full_name, b.full_name)) return 'phone';
  return null;
}

/** Hồ sơ đã có mà hồ sơ mới trùng với (bỏ qua hồ sơ đã gộp). */
export function findExistingDuplicate<T extends DupCandidate>(candidate: DupCandidate, existing: T[]): T | null {
  return existing.find(t => t.id !== candidate.id && !t.merged_into && duplicateReason(candidate, t)) || null;
}

/** Một hồ sơ trong nhóm trùng (trang Hồ sơ trùng của CRM). */
export interface DuplicateMember {
  id: string;
  full_name: string;
  username: string | null;
  phone: string | null;
  email: string | null;
  headshot_url: string | null;
  review_status: string | null;
  public_profile: boolean | null;
  has_account: boolean;
  created_at: string;
  submission_source: string | null;
  height_cm: number | null;
  dob: string | null;
  applications: number;
  reason: 'email' | 'phone' | null;
}

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Gom các hồ sơ trùng thành nhóm. dismissed: các cặp đã đánh dấu "Không phải trùng". */
export function duplicateGroups<T extends DupCandidate>(list: T[], dismissed: Set<string> = new Set()): T[][] {
  const items = list.filter(t => !t.merged_into);
  const parent = new Map(items.map(t => [t.id, t.id]));
  const find = (x: string): string => {
    while (parent.get(x) !== x) x = parent.get(x)!;
    return x;
  };
  // Chỉ so các hồ sơ cùng email hoặc cùng số điện thoại (không so mọi cặp)
  const buckets = new Map<string, T[]>();
  for (const t of items) {
    for (const k of [normEmail(t.email) && `e:${normEmail(t.email)}`, phoneKey(t.phone) && `p:${phoneKey(t.phone)}`]) {
      if (k) buckets.set(k, [...(buckets.get(k) || []), t]);
    }
  }
  for (const group of Array.from(buckets.values())) {
    for (let i = 0; i < group.length; i++)
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i];
        const b = group[j];
        if (dismissed.has(pairKey(a.id, b.id)) || !duplicateReason(a, b)) continue;
        parent.set(find(a.id), find(b.id));
      }
  }
  const groups = new Map<string, T[]>();
  for (const t of items) {
    const r = find(t.id);
    groups.set(r, [...(groups.get(r) || []), t]);
  }
  return Array.from(groups.values()).filter(g => g.length > 1);
}
