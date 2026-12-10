-- Gộp hồ sơ diễn viên trùng (một người nộp 2–3 lần).
-- Hồ sơ bị gộp không xoá: ẩn công khai, chuyển "Từ chối", ghi merged_into = hồ sơ giữ lại.
ALTER TABLE public.talent_profiles ADD COLUMN IF NOT EXISTS merged_into UUID REFERENCES public.talent_profiles(id) ON DELETE SET NULL;

-- Các cặp nhân sự đã xác nhận "Không phải trùng" (VD anh chị em dùng chung số phụ huynh)
CREATE TABLE IF NOT EXISTS public.talent_not_duplicates (
  id_a UUID NOT NULL REFERENCES public.talent_profiles(id) ON DELETE CASCADE,
  id_b UUID NOT NULL REFERENCES public.talent_profiles(id) ON DELETE CASCADE,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (id_a, id_b)
);
ALTER TABLE public.talent_not_duplicates ENABLE ROW LEVEL SECURITY;

-- Gộp dup_id vào keep_id: chuyển lượt ứng tuyển (trùng vai thì giữ bản của hồ sơ giữ lại),
-- lượt xem của đối tác, tài khoản đăng nhập (nếu hồ sơ giữ lại chưa có), rồi ẩn hồ sơ trùng.
CREATE OR REPLACE FUNCTION public.dvvn_merge_talent(keep_id UUID, dup_id UUID, note TEXT DEFAULT NULL)
RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  dup_user UUID;
BEGIN
  IF keep_id = dup_id THEN RAISE EXCEPTION 'Không gộp một hồ sơ vào chính nó'; END IF;
  IF NOT EXISTS (SELECT 1 FROM talent_profiles WHERE id = keep_id AND merged_into IS NULL) THEN
    RAISE EXCEPTION 'Hồ sơ giữ lại không tồn tại hoặc đã bị gộp';
  END IF;

  DELETE FROM project_applications d
   WHERE d.talent_id = dup_id
     AND EXISTS (SELECT 1 FROM project_applications k WHERE k.talent_id = keep_id AND k.project_id = d.project_id AND k.role_id = d.role_id);
  UPDATE project_applications SET talent_id = keep_id, updated_at = now() WHERE talent_id = dup_id;

  IF to_regclass('public.partner_views') IS NOT NULL THEN
    EXECUTE 'UPDATE public.partner_views SET talent_id = $1 WHERE talent_id = $2' USING keep_id, dup_id;
  END IF;
  IF to_regclass('public.ai_profile_jobs') IS NOT NULL THEN
    EXECUTE 'UPDATE public.ai_profile_jobs SET talent_id = $1 WHERE talent_id = $2' USING keep_id, dup_id;
  END IF;

  SELECT auth_user_id INTO dup_user FROM talent_profiles WHERE id = dup_id;
  IF dup_user IS NOT NULL AND (SELECT auth_user_id FROM talent_profiles WHERE id = keep_id) IS NULL THEN
    UPDATE talent_profiles SET auth_user_id = NULL WHERE id = dup_id;
    UPDATE talent_profiles SET auth_user_id = dup_user, updated_at = now() WHERE id = keep_id;
  END IF;

  UPDATE talent_profiles
     SET merged_into = keep_id, public_profile = false, review_status = 'rejected',
         review_notes = COALESCE(note, 'Hồ sơ trùng, đã gộp'), updated_at = now()
   WHERE id = dup_id;
  UPDATE talent_profiles SET merged_into = keep_id WHERE merged_into = dup_id;
END $$;
REVOKE ALL ON FUNCTION public.dvvn_merge_talent(UUID, UUID, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dvvn_merge_talent(UUID, UUID, TEXT) TO service_role;
