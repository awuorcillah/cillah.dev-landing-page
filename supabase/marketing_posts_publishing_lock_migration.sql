-- ==============================================================================
-- ATOMIC 'publishing' CLAIM LOCK FOR SCHEDULED MARKETING POSTS
-- Prevents overlapping cron runs from double-posting to LinkedIn/Facebook/etc.
-- ==============================================================================

ALTER TABLE public.marketing_posts
  DROP CONSTRAINT IF EXISTS marketing_posts_status_check;

ALTER TABLE public.marketing_posts
  ADD CONSTRAINT marketing_posts_status_check
  CHECK (status IN ('draft', 'pending_approval', 'scheduled', 'publishing', 'published', 'failed'));
