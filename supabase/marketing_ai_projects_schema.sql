-- Voiceflow-style AI Agent Projects & Visual Workflows (multi-tenant)
-- Applied via Supabase migration: marketing_ai_projects_workflow_studio

CREATE TABLE IF NOT EXISTS public.marketing_ai_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_slug text NOT NULL,
  name text NOT NULL,
  type text NOT NULL DEFAULT 'chat',
  objective text NOT NULL DEFAULT 'conversion',
  status text NOT NULL DEFAULT 'draft',
  published_channels jsonb NOT NULL DEFAULT '[]'::jsonb,
  agent_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  workflows jsonb NOT NULL DEFAULT '[]'::jsonb,
  tools_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  knowledge_base jsonb NOT NULL DEFAULT '{}'::jsonb,
  variables jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by text,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_marketing_ai_projects_org
  ON public.marketing_ai_projects (organization_slug, updated_at DESC);

ALTER TABLE public.marketing_ai_projects ENABLE ROW LEVEL SECURITY;
