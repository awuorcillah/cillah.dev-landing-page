-- Enable Gmail & Outlook (Microsoft 365) email channels inside Unified Chats & Inbox
-- Safe to run multiple times (idempotent).

-- 1. Allow 'gmail' and 'outlook' in marketing_social_connections
ALTER TABLE public.marketing_social_connections
  DROP CONSTRAINT IF EXISTS marketing_social_connections_channel_check;

ALTER TABLE public.marketing_social_connections
  ADD CONSTRAINT marketing_social_connections_channel_check
  CHECK (channel IN (
    'instagram',
    'facebook',
    'linkedin',
    'youtube',
    'tiktok',
    'whatsapp_status',
    'gmail',
    'outlook'
  ));

ALTER TABLE public.marketing_social_connections
  DROP CONSTRAINT IF EXISTS marketing_social_connections_provider_check;

ALTER TABLE public.marketing_social_connections
  ADD CONSTRAINT marketing_social_connections_provider_check
  CHECK (provider IN (
    'meta',
    'linkedin',
    'youtube',
    'tiktok',
    'whatsapp',
    'gmail',
    'outlook'
  ));

-- 2. Allow 'gmail', 'outlook', and thread_type 'email' in marketing_inbox_threads
ALTER TABLE public.marketing_inbox_threads
  DROP CONSTRAINT IF EXISTS marketing_inbox_threads_channel_check;

ALTER TABLE public.marketing_inbox_threads
  ADD CONSTRAINT marketing_inbox_threads_channel_check
  CHECK (channel IN (
    'instagram',
    'facebook',
    'whatsapp',
    'youtube',
    'tiktok',
    'linkedin',
    'gmail',
    'outlook'
  ));

ALTER TABLE public.marketing_inbox_threads
  DROP CONSTRAINT IF EXISTS marketing_inbox_threads_thread_type_check;

ALTER TABLE public.marketing_inbox_threads
  ADD CONSTRAINT marketing_inbox_threads_thread_type_check
  CHECK (thread_type IN ('dm', 'comment', 'email'));
