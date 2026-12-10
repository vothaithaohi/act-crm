-- Bản dịch tiếng Anh (AI) của nội dung do người dùng nhập: mô tả dự án, mô tả vai.
-- Dịch 1 lần rồi dùng lại; chỉ máy chủ (service role) đọc / ghi.
CREATE TABLE IF NOT EXISTS public.content_translations (
  hash TEXT PRIMARY KEY,
  vi TEXT NOT NULL,
  en TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.content_translations ENABLE ROW LEVEL SECURITY;
