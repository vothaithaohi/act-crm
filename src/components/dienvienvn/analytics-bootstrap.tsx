'use client';

import { useEffect } from 'react';
import { GAUserRole, identifyGAUser } from '@/lib/analytics';
import { captureInitialAttribution } from '@/lib/utm-persistence';
import { getImpersonation, useActorSession } from '@/lib/dienvienvn/actor-auth';

const ROLE_BY_KIND: Record<string, GAUserRole> = { dienvienvn_actor: 'actor', dienvienvn_partner: 'producer', dienvienvn_crew: 'crew' };

/** Chạy 1 lần ở layout dienvienvn.com: nhớ nguồn truy cập đầu phiên; gắn user_id khi đã đăng nhập. */
export function AnalyticsBootstrap() {
  const session = useActorSession();
  useEffect(() => {
    captureInitialAttribution();
  }, []);
  const user = session.status === 'signed-in' ? session.session.user : null;
  useEffect(() => {
    // Quản trị viên đang xem thay diễn viên: không gắn danh tính
    if (!user || getImpersonation()) return;
    // Chờ gtag nạp xong (script GA chạy sau khi trang tương tác được)
    let tries = 0;
    const timer = setInterval(() => {
      if (typeof window.gtag === 'function' || ++tries > 20) {
        clearInterval(timer);
        identifyGAUser(user.id, ROLE_BY_KIND[String(user.user_metadata?.kind || '')]);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [user]);
  return null;
}
