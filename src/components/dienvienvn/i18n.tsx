'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Dict, LANG_COOKIE, Lang, makeTranslator, switchLangPath } from '@/lib/dienvienvn/i18n/core';

// Ngôn ngữ trang (vi / en) + hàm dịch. Ngoài DienVienVN (CRM) không có provider → luôn tiếng Việt.
type Ctx = { lang: Lang; tr: (s: string) => string; addDict: (d: Dict) => void };
const LangContext = createContext<Ctx>({ lang: 'vi', tr: s => s, addDict: () => {} });

export function LangProvider({ lang, dict, children }: { lang: Lang; dict: Dict | null; children: React.ReactNode }) {
  // Bản dịch nội dung người dùng nhập (mô tả dự án / vai), nạp thêm khi xem trang tiếng Anh
  const [extra, setExtra] = useState<Dict>({});
  const addDict = useCallback((d: Dict) => {
    const add: Dict = {};
    for (const [k, v] of Object.entries(d)) {
      add[k] = v;
      add[k.trim()] = v;
    }
    if (Object.keys(add).length) setExtra(prev => ({ ...prev, ...add }));
  }, []);
  const value = useMemo(
    () => ({ lang, addDict, tr: makeTranslator(lang === 'en' && dict ? (Object.keys(extra).length ? { ...extra, ...dict } : dict) : null) }),
    [lang, dict, extra, addDict]
  );
  return <LangContext.Provider value={value}>{children}</LangContext.Provider>;
}

/** Trang tiếng Anh: nạp bản dịch mô tả dự án / mô tả vai của các dự án đang hiển thị (AI dịch, lưu lại dùng chung). */
export function useProjectTranslations(ids: string[]) {
  const { lang, addDict } = useContext(LangContext);
  const key = ids.filter(id => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 60).join(',');
  useEffect(() => {
    if (lang !== 'en' || !key) return;
    let alive = true;
    fetch('/api/dienvienvn/projects/translations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ids: key.split(',') })
    })
      .then(r => r.json())
      .then(j => alive && j?.translations && addDict(j.translations))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [lang, key, addDict]);
}

export const useLang = () => useContext(LangContext).lang;

/** tx(x): chữ tiếng Việt → bản dịch theo ngôn ngữ trang; giá trị không phải chữ giữ nguyên. */
export function useTx() {
  const { tr } = useContext(LangContext);
  return useMemo(() => <T,>(v: T): T => (typeof v === 'string' ? (tr(v) as unknown as T) : v), [tr]);
}

/** Nút đổi ngôn ngữ VI | EN: chuyển đúng trang đang xem, nhớ lựa chọn. */
export function LangSwitch({ className = '' }: { className?: string }) {
  const lang = useLang();
  const go = (to: Lang) => {
    if (to === lang) return;
    try {
      document.cookie = `${LANG_COOKIE}=${to}; path=/; max-age=31536000; samesite=lax`;
    } catch {
      /* bỏ qua */
    }
    const { pathname, search, hash } = window.location;
    window.location.assign(switchLangPath(pathname, to) + search + hash);
  };
  const btn = (l: Lang, label: string) => (
    <button
      type="button"
      onClick={() => go(l)}
      aria-pressed={lang === l}
      aria-label={l === 'en' ? 'English' : 'Tiếng Việt'}
      className={`px-1.5 py-0.5 rounded-md text-[13px] transition-colors ${lang === l ? 'font-semibold text-black' : 'text-black/50 hover:text-black'}`}
    >
      {label}
    </button>
  );
  return (
    <span className={`inline-flex items-center ${className}`} role="group" aria-label="Language">
      {btn('vi', 'VI')}
      <span className="text-black/25">|</span>
      {btn('en', 'EN')}
    </span>
  );
}
