// Tên miền công khai của DienVienVN. Khi truy cập qua các host này, toàn bộ đường dẫn được
// phục vụ từ /dienvienvn (VD: dienvienvn.com/nop-ho-so -> /dienvienvn/nop-ho-so).
export const PUBLIC_HOSTS = (process.env.DIENVIENVN_HOSTS || 'dienvienvn.com,www.dienvienvn.com')
  .split(',')
  .map(h => h.trim().toLowerCase())
  .filter(Boolean);

export function requestHost(headers: Headers): string {
  return (headers.get('x-forwarded-host') || headers.get('host') || '').split(',')[0].trim().toLowerCase();
}

/** Đường dẫn gốc của trang DienVienVN theo host đang truy cập (VD: https://dienvienvn.com hoặc https://x.vercel.app/dienvienvn). */
/**
 * Địa chỉ trang công khai dùng trong link email (đặt mật khẩu…).
 * Gửi từ CRM (admin.dienvienvn.com) hay tên miền Vercel vẫn trỏ về tên miền chính,
 * vì Supabase chỉ chấp nhận các địa chỉ đã khai báo trong Redirect URLs.
 */
export function publicSiteUrl(headers: Headers): string {
  const host = requestHost(headers);
  const bare = host.split(':')[0];
  if (bare === 'localhost' || bare === '127.0.0.1') return `http://${host}/dienvienvn`;
  if (PUBLIC_HOSTS.includes(bare)) {
    const proto = headers.get('x-forwarded-proto')?.split(',')[0].trim() || 'https';
    return `${proto}://${host}`;
  }
  return SITE_URL;
}

/** Địa chỉ chính thức (canonical) của DienVienVN. */
// Không bao giờ dùng địa chỉ *.vercel.app làm địa chỉ chính (link chia sẻ, canonical, sitemap)
const CONFIGURED_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;
export const SITE_URL = (
  CONFIGURED_SITE_URL && !/\.vercel\.app/i.test(CONFIGURED_SITE_URL) ? CONFIGURED_SITE_URL : 'https://www.dienvienvn.com'
).replace(/\/$/, '');

export function isPublicHost(headers: Headers): boolean {
  return PUBLIC_HOSTS.includes(requestHost(headers).split(':')[0]);
}

/** Các trang công khai được phép index (đường dẫn trên tên miền dienvienvn.com). */
export const INDEXABLE_PATHS = ['/', '/nop-ho-so', '/dien-vien', '/academy'];

/** Username hợp lệ: chữ thường không dấu, số, "-", "_"; 3–40 ký tự (khớp ràng buộc trong database). */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9_-]{2,39}$/;

/** Đường dẫn của web, không dùng làm username (khớp dvvn_reserved_username trong database). */
export const RESERVED_USERNAMES = new Set([
  'admin', 'api', 'dienvienvn', 'dien-vien', 'dienvien', 'nop-ho-so', 'du-an', 'nsx', 'dang-nhap', 'tai-khoan', 'tao-mat-khau',
  'doi-tac', 'doitac', 'login', 'leads', 'talents', 'projects', 'casting', 'settings', 'robots', 'sitemap', 'llms', 'favicon', 'www', 'mail', 'support',
  'help', 'about', 'privacy', 'terms', 'static', 'assets', 'images', 'img', 'r', 'send', 'guests', 'khach-moi', 'tuyen-dung', 'ekip', 'crew-jobs', 'kho', 'talent-links', 'tai-sao-chon-dienvienvn', 'gia-lap', 'en', 'vi', 'trang-chu-moi-01', 'trang-chu-moi-02', 'academy', 'gioi-thieu', 'recap'
]);

/** Tên miền riêng của CRM; dienvienvn.com/admin chuyển hướng tới đây. */
export const CRM_HOST = (process.env.CRM_HOST || 'admin.dienvienvn.com').trim().toLowerCase();

/** Tên miền Recap cuộc họp nội bộ (recap.dienvienvn.com → các trang /recap). */
export const RECAP_HOSTS = (process.env.RECAP_HOSTS || 'recap.dienvienvn.com')
  .split(',')
  .map(h => h.trim().toLowerCase())
  .filter(Boolean);
