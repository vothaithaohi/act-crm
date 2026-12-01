'use client';

import React, { useState } from 'react';
import { GlobalNav } from './site-chrome';

export type ReferrerStatsData = {
  name: string;
  code: string;
  talents: { name: string; date: string; approved: boolean; pending: boolean; projects: number; applied: boolean }[];
  projects: { code: string; title: string; people: number; roles: number }[];
};

const SITE = 'https://www.dienvienvn.com';
const fmt = (iso: string) => new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Số liệu của 1 người giới thiệu: số hồ sơ mang về, đã duyệt, đã ứng tuyển, theo dự án. Không hiện SĐT / email diễn viên. */
export function ReferrerStats({ data }: { data: ReferrerStatsData }) {
  const link = `${SITE}/?ref=${data.code}`;
  const [copied, setCopied] = useState(false);
  const [all, setAll] = useState(false);
  const approved = data.talents.filter(t => t.approved).length;
  const applied = data.talents.filter(t => t.applied).length;
  const list = all ? data.talents : data.talents.slice(0, 50);
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=16&data=${encodeURIComponent(link)}`;

  return (
    <>
      <GlobalNav minimal />
      <main className="mx-auto max-w-[980px] px-4 pb-20 pt-[88px] text-[#1d1d1f] md:px-[22px]">
        <h1 className="text-[32px] font-semibold leading-[1.15] tracking-[-0.01em] md:text-[40px]">Số liệu giới thiệu của {data.name}.</h1>

        <section className="mt-8 grid gap-4 rounded-[20px] bg-white p-5 md:grid-cols-[1fr_auto] md:items-center md:p-6">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold text-[#6e6e73]">Link giới thiệu của bạn</div>
            <div className="mt-1 break-all font-mono text-[15px]">{link}</div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(link);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {
                    window.prompt('Sao chép link:', link);
                  }
                }}
                className="rounded-full bg-[#1d1d1f] px-4 py-2 text-[14px] font-medium text-white"
              >
                {copied ? 'Đã sao chép' : 'Sao chép link'}
              </button>
              <a href={qr} target="_blank" rel="noopener noreferrer" className="rounded-full border border-[#d2d2d7] px-4 py-2 text-[14px] font-medium">
                Mở ảnh QR để lưu
              </a>
            </div>
            <p className="mt-3 text-[13px] leading-[1.5] text-[#6e6e73]">
              Gửi link hoặc mã QR cho diễn viên. Ai bấm link rồi nộp hồ sơ trong 30 ngày (trên cùng máy) sẽ được tính cho bạn. Thêm ?ref={data.code} vào cuối link dự án bất kỳ để giới thiệu dự án đó.
            </p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="Mã QR link giới thiệu" className="h-36 w-36 rounded-xl border border-[#e5e5ea] justify-self-center" />
        </section>

        <section className="mt-4 grid grid-cols-3 gap-3">
          {[
            ['Đã nộp hồ sơ', data.talents.length],
            ['Đã duyệt', approved],
            ['Đã ứng tuyển dự án', applied]
          ].map(([label, n]) => (
            <div key={label} className="rounded-[20px] bg-white p-4 md:p-6">
              <div className="text-[13px] font-semibold text-[#6e6e73]">{label}</div>
              <div className="mt-1 text-[30px] font-semibold md:text-[40px]">{n}</div>
            </div>
          ))}
        </section>

        <section className="mt-8">
          <h2 className="text-[22px] font-semibold">Theo dự án</h2>
          {data.projects.length === 0 ? (
            <p className="mt-3 text-[15px] text-[#6e6e73]">Chưa có diễn viên nào bạn giới thiệu ứng tuyển dự án.</p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-[20px] bg-white">
              <table className="w-full text-[15px]">
                <thead>
                  <tr className="border-b border-[#f0f0f2] text-left text-[13px] text-[#6e6e73]">
                    <th className="px-4 py-3 font-semibold">Dự án</th>
                    <th className="px-4 py-3 text-right font-semibold">Diễn viên ứng tuyển</th>
                    <th className="px-4 py-3 text-right font-semibold">Số vai ứng tuyển</th>
                  </tr>
                </thead>
                <tbody>
                  {data.projects.map(p => (
                    <tr key={p.code} className="border-b border-[#f0f0f2] last:border-0">
                      <td className="px-4 py-3">
                        <span className="mr-2 font-mono text-[13px] text-[#6e6e73]">{p.code}</span>
                        {p.title}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold">{p.people}</td>
                      <td className="px-4 py-3 text-right">{p.roles}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="mt-8">
          <h2 className="text-[22px] font-semibold">Diễn viên bạn đã giới thiệu</h2>
          {data.talents.length === 0 ? (
            <p className="mt-3 text-[15px] text-[#6e6e73]">Chưa có hồ sơ nào. Hãy gửi link giới thiệu cho diễn viên.</p>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-[20px] bg-white">
              <table className="w-full text-[15px]">
                <thead>
                  <tr className="border-b border-[#f0f0f2] text-left text-[13px] text-[#6e6e73]">
                    <th className="px-4 py-3 font-semibold">Diễn viên</th>
                    <th className="px-4 py-3 font-semibold">Ngày nộp</th>
                    <th className="px-4 py-3 font-semibold">Hồ sơ</th>
                    <th className="px-4 py-3 text-right font-semibold">Dự án ứng tuyển</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((t, i) => (
                    <tr key={i} className="border-b border-[#f0f0f2] last:border-0">
                      <td className="px-4 py-3 font-medium">{t.name}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#6e6e73]">{fmt(t.date)}</td>
                      <td className="whitespace-nowrap px-4 py-3">{t.approved ? 'Đã duyệt' : t.pending ? 'Chờ duyệt' : 'Chưa duyệt'}</td>
                      <td className="px-4 py-3 text-right">{t.projects}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!all && data.talents.length > list.length && (
                <button onClick={() => setAll(true)} className="w-full border-t border-[#f0f0f2] py-3 text-[14px] font-medium">
                  Xem tất cả {data.talents.length} diễn viên
                </button>
              )}
            </div>
          )}
        </section>
      </main>
    </>
  );
}
