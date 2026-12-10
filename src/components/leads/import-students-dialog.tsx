'use client';

import React, { useState } from 'react';
import { FileUp, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { authedFetch } from '@/lib/supabase/authed-fetch';
import { parseStudentCsv, StudentImportResult } from '@/lib/leads/import-students';

/** Super Admin nhập danh sách học viên cũ (file CSV xuất từ Excel / Google Sheet) vào Quản trị Tuyển sinh. */
export function ImportStudentsDialog({ onClose }: { onClose: () => void }) {
  const [fileName, setFileName] = useState('');
  const [parsed, setParsed] = useState<StudentImportResult | null>(null);
  const [check, setCheck] = useState<{ toInsert: number; duplicates: number } | null>(null);
  const [busy, setBusy] = useState(false);

  const post = async (students: StudentImportResult['students'], dryRun: boolean) => {
    const res = await authedFetch('/api/admin/leads/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ students, dryRun })
    });
    return res.json().catch(() => ({ error: 'Lỗi máy chủ.' }));
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) return toast.error('Chọn file .csv (trong Excel / Google Sheet: Tải xuống → CSV).');
    setFileName(file.name);
    setCheck(null);
    const r = parseStudentCsv(await file.text());
    setParsed(r);
    if (r.error || !r.students.length) return;
    setBusy(true);
    const j = await post(r.students, true);
    setBusy(false);
    if (j.mode === 'demo') setCheck({ toInsert: r.students.length, duplicates: 0 });
    else if (j.ok) setCheck({ toInsert: j.toInsert, duplicates: j.duplicates });
    else toast.error(j.error || 'Không kiểm tra được trùng lặp.');
  };

  const run = async () => {
    if (!parsed || !check?.toInsert) return;
    setBusy(true);
    const j = await post(parsed.students, false);
    setBusy(false);
    if (j.mode === 'demo') return toast.info('Bản demo không lưu dữ liệu.');
    if (!j.ok) return toast.error(j.error || 'Nhập không thành công.');
    toast.success(`Đã nhập ${j.inserted} học viên cũ${j.duplicates ? `, bỏ qua ${j.duplicates} người đã có` : ''}.`);
    setTimeout(() => window.location.reload(), 800);
  };

  const s = parsed?.students || [];
  const withPhone = s.filter(x => x.phone).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-card rounded-xl border shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b">
          <h2 className="font-bold text-base">Nhập học viên cũ từ file</h2>
          <button onClick={onClose} className="p-1 rounded hover:bg-muted"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto">
          <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-lg p-6 cursor-pointer hover:bg-muted/50 text-sm">
            <FileUp className="w-6 h-6 text-muted-foreground" />
            <span className="font-semibold">{fileName || 'Chọn file CSV'}</span>
            <span className="text-xs text-muted-foreground">Cột: Họ tên, Số ĐT, Email, Mục đích học, Ghi chú, Trạng thái, Lớp</span>
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={e => pick(e.target.files?.[0])} />
          </label>

          {parsed?.error && <div className="text-sm text-red-600">{parsed.error}</div>}

          {parsed && !parsed.error && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <Stat label="Dòng trong file" value={parsed.sourceRows} />
                <Stat label="Học viên (đã gộp)" value={s.length} />
                <Stat label="Có số ĐT" value={withPhone} />
                <Stat label="Không có số ĐT" value={s.length - withPhone} />
              </div>
              {busy && !check && <div className="flex items-center gap-2 text-sm"><Loader2 className="w-4 h-4 animate-spin" />Đang kiểm tra trùng với CRM...</div>}
              {check && (
                <div className="text-sm">
                  Sẽ nhập <b>{check.toInsert}</b> người, bỏ qua <b>{check.duplicates}</b> người đã có trong CRM (trùng số ĐT, hoặc trùng tên khi không có số). Trạng thái: Đã chuyển đổi, chiến dịch &quot;Học viên cũ ACT&quot;.
                </div>
              )}
              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted text-left">
                    <tr><th className="p-2">Họ tên</th><th className="p-2">Số ĐT</th><th className="p-2">Lớp</th></tr>
                  </thead>
                  <tbody>
                    {s.slice(0, 8).map((x, i) => (
                      <tr key={i} className="border-t">
                        <td className="p-2">{x.full_name}</td>
                        <td className="p-2">{x.phone || '—'}</td>
                        <td className="p-2">{x.academic_profile.enrollments.map(e => e.class_code).join(', ') || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {s.length > 8 && <div className="p-2 text-xs text-muted-foreground border-t">và {s.length - 8} người khác</div>}
              </div>
            </>
          )}
        </div>
        <div className="flex justify-end gap-2 px-5 py-4 border-t">
          <button onClick={onClose} className="px-4 py-2 rounded-lg border text-xs font-semibold hover:bg-muted">Đóng</button>
          <button
            onClick={run}
            disabled={busy || !check?.toInsert}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold disabled:opacity-50"
          >
            {busy && check && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            Nhập {check?.toInsert || ''} học viên
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="border rounded-lg p-2">
      <div className="text-lg font-bold">{value}</div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
    </div>
  );
}
