// Tìm người (diễn viên, học viên, lead) theo tên, email, số điện thoại — dùng chung cho mọi ô tìm kiếm trong CRM.

/** Bỏ dấu tiếng Việt, chữ thường, gộp khoảng trắng. */
export const foldText = (v: string) =>
  v
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** Chỉ giữ số; +84 / 84 ở đầu số di động → 0. */
export const phoneDigits = (v: string) => v.replace(/\D/g, '').replace(/^84(?=\d{9}$)/, '0');

/**
 * Khớp khi: tên / email / các trường chữ khác chứa từ khoá (không dấu cũng được, bỏ khoảng trắng thừa),
 * hoặc số điện thoại chứa dãy số gõ vào (bỏ dấu cách, dấu chấm, +84).
 */
export function matchesPerson(
  p: { full_name?: string | null; email?: string | null; phone?: string | null; home_phone?: string | null } | null | undefined,
  query: string,
  extra: (string | null | undefined)[] = []
): boolean {
  const q = foldText(query);
  if (!q) return true;
  if (!p) return false;
  // Email: so cả bản bỏ hết khoảng trắng (dán từ bảng tính hay dính dấu cách)
  const qEmail = q.replace(/\s/g, '');
  if ([p.full_name, ...extra].some(v => !!v && foldText(v).includes(q))) return true;
  if (p.email && foldText(p.email).replace(/\s/g, '').includes(qEmail)) return true;
  const qd = phoneDigits(query);
  // Chỉ coi là tìm số điện thoại khi từ khoá chủ yếu là số
  if (qd.length >= 3 && /^[\d\s.+()-]+$/.test(query.trim())) {
    return [p.phone, p.home_phone].some(v => !!v && phoneDigits(v).includes(qd));
  }
  return false;
}
