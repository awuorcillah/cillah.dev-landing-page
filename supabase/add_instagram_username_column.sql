-- Add instagram_username column to sales_leads for Instagram DM lead capture
ALTER TABLE public.sales_leads
  ADD COLUMN IF NOT EXISTS instagram_username TEXT;

CREATE INDEX IF NOT EXISTS idx_sales_leads_instagram_username_lower
  ON public.sales_leads (lower(instagram_username))
  WHERE instagram_username IS NOT NULL;
