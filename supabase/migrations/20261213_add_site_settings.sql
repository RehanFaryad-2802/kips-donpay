ALTER TABLE public.campus_fund
ADD COLUMN IF NOT EXISTS site_settings jsonb NOT NULL DEFAULT '{"socialLinks":[]}'::jsonb;
