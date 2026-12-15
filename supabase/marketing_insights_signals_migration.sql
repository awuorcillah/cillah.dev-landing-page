-- ==============================================================================
-- MARKETING INSIGHTS: CHANNEL-SPECIFIC HIGH-SIGNAL METRICS & EXPERIMENT TIMELINE
-- Idempotent migration for public.marketing_channel_metrics & public.marketing_experiments
-- ==============================================================================

-- 1. Extend marketing_channel_metrics with signal_metrics JSONB and source
ALTER TABLE public.marketing_channel_metrics
  ADD COLUMN IF NOT EXISTS signal_metrics JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'manual';

-- Backfill existing auto-synced rows once (post_id IS NULL and empty signal_metrics)
UPDATE public.marketing_channel_metrics
SET source = 'api_sync'
WHERE post_id IS NULL
  AND signal_metrics = '{}'::jsonb
  AND source = 'manual';

ALTER TABLE public.marketing_channel_metrics
  DROP CONSTRAINT IF EXISTS marketing_channel_metrics_source_check;

ALTER TABLE public.marketing_channel_metrics
  ADD CONSTRAINT marketing_channel_metrics_source_check
  CHECK (source IN ('manual', 'api_sync', 'webhook'));

CREATE INDEX IF NOT EXISTS idx_marketing_metrics_org_channel_date
  ON public.marketing_channel_metrics (organization_slug, channel, metric_date DESC);

-- 2. Create marketing_experiments for Tier 4 Feedback Loop & Experiment Gantt Strip
CREATE TABLE IF NOT EXISTS public.marketing_experiments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_slug TEXT NOT NULL DEFAULT 'cillah-dev',
  channel TEXT NOT NULL,
  title TEXT NOT NULL,
  experiment_type TEXT NOT NULL DEFAULT 'format_test'
    CHECK (experiment_type IN ('format_test', 'delayed_wave', 'outreach_checkpoint', 'campaign_window')),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'checkpoint_due', 'won', 'iterating', 'archived')),
  start_date DATE NOT NULL DEFAULT CURRENT_DATE,
  end_date DATE NOT NULL DEFAULT (CURRENT_DATE + 21),
  checkpoint_date DATE,
  hypothesis TEXT,
  outcome_note TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_marketing_experiments_org_dates
  ON public.marketing_experiments (organization_slug, start_date DESC, end_date DESC);

ALTER TABLE public.marketing_experiments ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketing_experiments TO authenticated;

DROP POLICY IF EXISTS "marketing_experiments_authenticated_read" ON public.marketing_experiments;
CREATE POLICY "marketing_experiments_authenticated_read"
  ON public.marketing_experiments
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid()) AND lower(p.role::text) = 'admin'
    )
    OR EXISTS (
      SELECT 1 FROM public.staff_members s
      WHERE lower(s.email::text) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))
        AND s.is_active = true
    )
  );

DROP POLICY IF EXISTS "marketing_experiments_authenticated_write" ON public.marketing_experiments;
DROP POLICY IF EXISTS "marketing_experiments_authenticated_insert" ON public.marketing_experiments;
DROP POLICY IF EXISTS "marketing_experiments_authenticated_update" ON public.marketing_experiments;
DROP POLICY IF EXISTS "marketing_experiments_authenticated_delete" ON public.marketing_experiments;

CREATE POLICY "marketing_experiments_authenticated_insert"
  ON public.marketing_experiments
  FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid()) AND lower(p.role::text) = 'admin'
    )
    OR EXISTS (
      SELECT 1 FROM public.marketing_role_assignments mra
      WHERE lower(mra.user_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))
        AND mra.marketing_role IN ('marketing_admin', 'publisher')
        AND mra.is_active = true
    )
  );

CREATE POLICY "marketing_experiments_authenticated_update"
  ON public.marketing_experiments
  FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid()) AND lower(p.role::text) = 'admin'
    )
    OR EXISTS (
      SELECT 1 FROM public.marketing_role_assignments mra
      WHERE lower(mra.user_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))
        AND mra.marketing_role IN ('marketing_admin', 'publisher')
        AND mra.is_active = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid()) AND lower(p.role::text) = 'admin'
    )
    OR EXISTS (
      SELECT 1 FROM public.marketing_role_assignments mra
      WHERE lower(mra.user_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))
        AND mra.marketing_role IN ('marketing_admin', 'publisher')
        AND mra.is_active = true
    )
  );

CREATE POLICY "marketing_experiments_authenticated_delete"
  ON public.marketing_experiments
  FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (select auth.uid()) AND lower(p.role::text) = 'admin'
    )
    OR EXISTS (
      SELECT 1 FROM public.marketing_role_assignments mra
      WHERE lower(mra.user_email) = lower(coalesce(((select auth.jwt()) ->> 'email'), ''))
        AND mra.marketing_role IN ('marketing_admin', 'publisher')
        AND mra.is_active = true
    )
  );
