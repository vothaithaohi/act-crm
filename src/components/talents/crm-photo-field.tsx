'use client';

import React, { useRef, useState } from 'react';
import { ImagePlus, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import { uploadPublicImage } from '@/components/dienvienvn/form-fields';

/** Ô ảnh trong form CRM: bấm chọn hoặc kéo thả ảnh để tải lên, hoặc dán link ảnh có sẵn. */
export function CrmPhotoField({
  kind,
  label,
  value,
  onChange
}: {
  kind: 'headshot' | 'fullbody' | 'compcard';
  label: string;
  value: string;
  onChange: (url: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState('');

  const handleFile = async (file?: File | null) => {
    if (!file || busy) return;
    setError('');
    setBusy(true);
    setProgress(0);
    try {
      onChange(await uploadPublicImage(file, kind, setProgress));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được ảnh lên.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div>
      <label className="block text-xs font-semibold uppercase text-muted-foreground mb-1">{label}</label>
      <div
        onDragOver={e => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => {
          e.preventDefault();
          setDrag(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`group relative aspect-[3/4] w-full overflow-hidden rounded-lg border transition-colors ${
          error ? 'border-rose-400 bg-rose-50/40' : drag ? 'border-brand-500 bg-brand-50/40' : value ? 'bg-muted' : 'border-dashed bg-muted/30 hover:border-foreground/40'
        }`}
      >
        {value ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={value} alt={label} className="h-full w-full object-cover object-top" />
            {!busy && (
              <div className="absolute inset-x-2 bottom-2 flex gap-2">
                <button type="button" onClick={() => inputRef.current?.click()} className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-white/90 py-1.5 text-xs font-semibold shadow-sm hover:bg-white">
                  <RefreshCw className="h-3.5 w-3.5" /> Đổi ảnh
                </button>
                <button type="button" onClick={() => onChange('')} title="Xoá ảnh" className="inline-flex items-center justify-center rounded-md bg-white/90 px-2.5 text-rose-600 shadow-sm hover:bg-white">
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
          </>
        ) : (
          <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-3 text-center">
            <ImagePlus className="h-7 w-7 text-muted-foreground" strokeWidth={1.5} />
            <span className="text-sm font-semibold">Chọn ảnh hoặc kéo thả vào đây</span>
            <span className="text-[11px] text-muted-foreground">JPG, PNG, WEBP, HEIC · tối đa 25MB</span>
          </button>
        )}
        {busy && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/85">
            <Loader2 className="h-5 w-5 animate-spin" />
            <span className="text-xs text-muted-foreground">Đang tải lên… {progress}%</span>
            <div className="h-1 w-2/3 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-foreground transition-all" style={{ width: `${progress}%` }} />
            </div>
          </div>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
      <input
        type="url"
        placeholder="hoặc dán link ảnh"
        value={value}
        onChange={e => onChange(e.target.value)}
        className="mt-2 w-full px-3 py-1.5 rounded-lg border bg-background text-xs outline-none focus:border-brand-500"
      />
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" className="hidden" onChange={e => handleFile(e.target.files?.[0])} />
    </div>
  );
}
