-- Multi-tenant AI Marketing Studio (BYO OpenAI Key + Private Per-User Conversation History)
-- Run safely multiple times (idempotent).

-- 1. Organization-level OpenAI key & brand system prompt (encrypted at rest; server-side access only)
create table if not exists public.marketing_org_ai_settings (
  organization_slug text primary key,
  openai_api_key_enc text,
  openai_key_last4 text,
  model_name text not null default 'gpt-4o-mini',
  image_model text not null default 'gpt-image-1',
  brand_system_prompt text not null default '',
  updated_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.marketing_org_ai_settings enable row level security;

-- 2. Strictly private per-user AI conversation threads scoped to organization + auth.uid()
create table if not exists public.marketing_ai_conversations (
  id uuid primary key default gen_random_uuid(),
  organization_slug text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  user_email text not null,
  title text not null default 'New Marketing Idea',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_marketing_ai_conv_org_user_updated
  on public.marketing_ai_conversations (organization_slug, user_id, updated_at desc);

alter table public.marketing_ai_conversations enable row level security;

drop policy if exists "Users read own marketing AI conversations" on public.marketing_ai_conversations;
create policy "Users read own marketing AI conversations"
  on public.marketing_ai_conversations
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users insert own marketing AI conversations" on public.marketing_ai_conversations;
create policy "Users insert own marketing AI conversations"
  on public.marketing_ai_conversations
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users update own marketing AI conversations" on public.marketing_ai_conversations;
create policy "Users update own marketing AI conversations"
  on public.marketing_ai_conversations
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete own marketing AI conversations" on public.marketing_ai_conversations;
create policy "Users delete own marketing AI conversations"
  on public.marketing_ai_conversations
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Private per-user chat messages & structured draft payloads
create table if not exists public.marketing_ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.marketing_ai_conversations(id) on delete cascade,
  organization_slug text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  draft_payload jsonb,
  applied_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_marketing_ai_msg_conv_created
  on public.marketing_ai_messages (conversation_id, created_at asc);

create index if not exists idx_marketing_ai_msg_user
  on public.marketing_ai_messages (user_id);

alter table public.marketing_ai_messages enable row level security;

drop policy if exists "Users read own marketing AI messages" on public.marketing_ai_messages;
create policy "Users read own marketing AI messages"
  on public.marketing_ai_messages
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users insert own marketing AI messages" on public.marketing_ai_messages;
create policy "Users insert own marketing AI messages"
  on public.marketing_ai_messages
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users update own marketing AI messages" on public.marketing_ai_messages;
create policy "Users update own marketing AI messages"
  on public.marketing_ai_messages
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users delete own marketing AI messages" on public.marketing_ai_messages;
create policy "Users delete own marketing AI messages"
  on public.marketing_ai_messages
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
