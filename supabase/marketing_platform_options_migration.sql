-- Add first_comment and platform_options JSONB to public.marketing_posts
-- Supports per-platform cover images, Instagram collaborators, LinkedIn .srt captions,
-- TikTok cover frame / interaction toggles, and automated first-comment posting.

ALTER TABLE public.marketing_posts
  ADD COLUMN IF NOT EXISTS first_comment text,
  ADD COLUMN IF NOT EXISTS platform_options jsonb NOT NULL DEFAULT '{}'::jsonb;
