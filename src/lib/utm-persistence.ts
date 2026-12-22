// Nguồn truy cập ban đầu (UTM + trang giới thiệu) của phiên, lưu ngay lần vào đầu tiên để không bị mất
// sau các bước chuyển trang / đăng nhập; gửi kèm vào sự kiện sign_up trên GA4.
const STORAGE_KEY = 'dv_initial_attribution';

export interface AttributionData {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  initial_referrer?: string;
}

/** Gom các tên miền con về 1 nguồn (l.facebook.com, m.facebook.com → facebook.com). Trang nội bộ → 'direct'. */
export function normalizeReferrer(referrerUrl: string, ownHost = ''): string {
  if (!referrerUrl) return 'direct';
  try {
    const host = new URL(referrerUrl).hostname.toLowerCase().replace(/^www\./, '');
    if (!host || (ownHost && host === ownHost.toLowerCase().replace(/^www\./, ''))) return 'direct';
    if (host === 'fb.me' || host.endsWith('facebook.com')) return 'facebook.com';
    if (host.endsWith('instagram.com')) return 'instagram.com';
    if (host.endsWith('tiktok.com')) return 'tiktok.com';
    if (host === 'youtu.be' || host.endsWith('youtube.com')) return 'youtube.com';
    if (host.endsWith('chatgpt.com') || host.endsWith('openai.com')) return 'chatgpt.com';
    if (host.endsWith('perplexity.ai')) return 'perplexity.ai';
    if (host.endsWith('gemini.google.com')) return 'gemini.google.com';
    if (host.endsWith('claude.ai')) return 'claude.ai';
    if (host.endsWith('zalo.me') || host.endsWith('zaloapp.com')) return 'zalo';
    if (/(^|\.)google\.[a-z.]+$/.test(host)) return 'google';
    return host;
  } catch {
    return 'direct';
  }
}

function read(): AttributionData | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AttributionData) : null;
  } catch {
    return null;
  }
}

/** Gọi 1 lần ở lớp layout: đã có thì giữ nguyên (tính cho nguồn đầu tiên của phiên). */
export function captureInitialAttribution(): AttributionData | null {
  if (typeof window === 'undefined') return null;
  const existing = read();
  if (existing) return existing;
  const params = new URLSearchParams(window.location.search);
  const clip = (v: string | null) => (v ? v.slice(0, 100) : undefined);
  const data: AttributionData = {
    utm_source: clip(params.get('utm_source')),
    utm_medium: clip(params.get('utm_medium')),
    utm_campaign: clip(params.get('utm_campaign')),
    initial_referrer: normalizeReferrer(document.referrer, window.location.hostname)
  };
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    /* trình duyệt chặn lưu trữ: bỏ qua */
  }
  return data;
}

export function getSavedAttribution(): AttributionData {
  if (typeof window === 'undefined') return {};
  return read() || {};
}
