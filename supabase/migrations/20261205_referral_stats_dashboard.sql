-- 1) Link riêng để người giới thiệu tự xem số liệu (dienvienvn.com/gioi-thieu/<mã bí mật>), không cần đăng nhập.
ALTER TABLE public.referrers ADD COLUMN IF NOT EXISTS stats_token TEXT;
UPDATE public.referrers SET stats_token = substr(md5(random()::text || id::text || clock_timestamp()::text), 1, 24) WHERE stats_token IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_referrers_stats_token ON public.referrers (stats_token);

-- 2) Trang Tổng quan CRM: mỗi người tự chọn các khối hiển thị
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS dashboard_widgets JSONB;

-- 3) "gioi-thieu" là đường dẫn của web, không dùng làm username diễn viên
CREATE OR REPLACE FUNCTION public.dvvn_reserved_username(u TEXT) RETURNS BOOLEAN
LANGUAGE sql IMMUTABLE AS $$
  SELECT u = ANY (ARRAY[
    'admin','api','dienvienvn','dien-vien','dienvien','nop-ho-so','du-an','nsx','dang-nhap','tai-khoan','tao-mat-khau',
    'doi-tac','doitac','login','leads','talents','projects','casting','settings','robots','sitemap','llms','favicon','www',
    'mail','support','help','about','privacy','terms','static','assets','images','img','r','send','guests','khach-moi',
    'tuyen-dung','crew-jobs','kho','talent-links','academy','en','vi','ekip','tai-sao-chon-dienvienvn','gia-lap',
    'trang-chu-moi-01','trang-chu-moi-02','gioi-thieu','recap'
  ])
$$;

NOTIFY pgrst, 'reload schema';
