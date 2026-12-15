-- Optional persistent column for per-organization customizable Insights goals
-- Run safely in Supabase SQL Editor (idempotent).

ALTER TABLE public.marketing_org_ai_settings
  ADD COLUMN IF NOT EXISTS insights_goals JSONB;
