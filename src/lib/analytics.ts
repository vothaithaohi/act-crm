// Sự kiện GA4 (Key Events) của dienvienvn.com. Chỉ bắn sau khi máy chủ báo thành công.
// GA chỉ được nạp trên tên miền dienvienvn.com (xem app/dienvienvn/layout.tsx); nơi khác các hàm này không làm gì.
import { getSavedAttribution } from './utm-persistence';

/** Mã đo lường GA4 của DienVienVN */
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID || 'G-HSCCK5DSHP';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    dataLayer?: unknown[];
  }
}

type GAEventParams = Record<string, string | number | boolean | undefined>;

export type GAUserRole = 'actor' | 'producer' | 'crew';

export function trackGAEvent(eventName: string, params?: GAEventParams): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  // Bỏ tham số rỗng; chuỗi tối đa 100 ký tự (giới hạn của GA4)
  const clean: GAEventParams = {};
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v === undefined || v === '') return;
    clean[k] = typeof v === 'string' ? v.slice(0, 100) : v;
  });
  try {
    window.gtag('event', eventName, clean);
  } catch {
    /* bị trình chặn quảng cáo can thiệp: bỏ qua */
  }
}

/** Đăng ký thành công: kèm nguồn truy cập ban đầu của phiên (UTM / trang giới thiệu). */
export function trackSignUp(role: GAUserRole, method: 'email' | 'google' = 'email'): void {
  trackGAEvent('sign_up', { method, user_role: role, ...getSavedAttribution() });
}

/** Gắn user_id (mã tài khoản nội bộ, không phải email / SĐT) để GA nối hành trình nhiều thiết bị. */
export function identifyGAUser(userId: string, role?: GAUserRole): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  try {
    window.gtag('config', GA_ID, { user_id: userId, send_page_view: false });
    if (role) window.gtag('set', 'user_properties', { account_type: role });
  } catch {
    /* bỏ qua */
  }
}
