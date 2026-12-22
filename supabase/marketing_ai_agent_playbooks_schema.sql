-- Multi-tenant Visual AI Agent Playbooks & WhatsApp Booking/Reminder links
-- Applied via Supabase migration: marketing_ai_agent_playbooks_and_booking_links

CREATE TABLE IF NOT EXISTS public.marketing_ai_playbooks (
  organization_slug text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  channels jsonb NOT NULL DEFAULT '{"whatsapp": true, "instagram": false, "facebook": false, "email": false}'::jsonb,
  template_id text NOT NULL DEFAULT 'cillah_agency',
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.marketing_ai_playbooks ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.consultation_payments
  ADD COLUMN IF NOT EXISTS whatsapp_thread_id uuid;

ALTER TABLE public.consultation_payments
  ADD COLUMN IF NOT EXISTS organization_slug text DEFAULT 'cillah-dev';

CREATE INDEX IF NOT EXISTS idx_consultation_payments_wa_thread
  ON public.consultation_payments (whatsapp_thread_id)
  WHERE whatsapp_thread_id IS NOT NULL;

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS reminder_channel text NOT NULL DEFAULT 'both';

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS whatsapp_thread_id uuid;

CREATE INDEX IF NOT EXISTS idx_appointments_wa_thread
  ON public.appointments (whatsapp_thread_id)
  WHERE whatsapp_thread_id IS NOT NULL;
