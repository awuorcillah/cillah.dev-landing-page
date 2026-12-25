import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'

export async function GET(
  request: NextRequest,
  routeContext: { params: Promise<{ threadId: string }> }
) {
  const { threadId } = await routeContext.params
  const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'

  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase

  const [{ data: thread, error: threadErr }, { data: messages, error: msgErr }] = await Promise.all([
    db
      .from('marketing_inbox_threads')
      .select('*')
      .eq('id', threadId)
      .eq('organization_slug', orgSlug)
      .maybeSingle(),
    db
      .from('marketing_inbox_messages')
      .select('*')
      .eq('thread_id', threadId)
      .eq('organization_slug', orgSlug)
      .order('sent_at', { ascending: true }),
  ])

  if (threadErr || msgErr) {
    return NextResponse.json(
      { error: threadErr?.message || msgErr?.message || 'Failed to load messages' },
      { status: 500 }
    )
  }

  if (!thread) {
    return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
  }

  // Mark thread as read on open
  if (Number(thread.unread_count || 0) > 0) {
    await db
      .from('marketing_inbox_threads')
      .update({ unread_count: 0, updated_at: new Date().toISOString() })
      .eq('id', threadId)
      .eq('organization_slug', orgSlug)
  }

  return NextResponse.json({
    thread: { ...thread, unread_count: 0 },
    messages: messages || [],
  })
}

const ALLOWED_LABEL_COLORS = new Set([
  'emerald',
  'red',
  'blue',
  'orange',
  'amber',
  'purple',
  'pink',
  'teal',
])

export async function PATCH(
  request: NextRequest,
  routeContext: { params: Promise<{ threadId: string }> }
) {
  const { threadId } = await routeContext.params
  const body = await request.json().catch(() => ({}))
  const orgSlug = String(body.organization_slug || 'cillah-dev')
  const nextStatus = body.status
  const nextHandlerMode = body.handler_mode as 'ai' | 'request_human' | 'human' | undefined
  const nextPinned = typeof body.pinned === 'boolean' ? body.pinned : undefined
  const nextStarred = typeof body.starred === 'boolean' ? body.starred : undefined
  let nextChatLabels: Array<{ id: string; name: string; color: string }> | undefined = undefined
  if (Array.isArray(body.chat_labels)) {
    const seen = new Set<string>()
    nextChatLabels = []
    for (const raw of body.chat_labels) {
      if (!raw || typeof raw !== 'object') continue
      const name = String((raw as any).name || '').trim().slice(0, 40)
      if (!name) continue
      const rawId = String((raw as any).id || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, '_')
        .slice(0, 64)
      const id = rawId || name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 64)
      if (!id || seen.has(id)) continue
      seen.add(id)
      const rawColor = String((raw as any).color || 'blue').toLowerCase().trim()
      const color = ALLOWED_LABEL_COLORS.has(rawColor) ? rawColor : 'blue'
      nextChatLabels.push({ id, name, color })
    }
  }

  if (nextStatus && !['open', 'resolved', 'archived'].includes(nextStatus)) {
    return NextResponse.json({ error: 'Invalid status value' }, { status: 400 })
  }
  if (nextHandlerMode && !['ai', 'request_human', 'human'].includes(nextHandlerMode)) {
    return NextResponse.json({ error: 'Invalid handler_mode value' }, { status: 400 })
  }
  if (
    !nextStatus &&
    !nextHandlerMode &&
    nextPinned === undefined &&
    nextStarred === undefined &&
    nextChatLabels === undefined
  ) {
    return NextResponse.json(
      { error: 'Provide status, handler_mode, pinned, starred, or chat_labels to update' },
      { status: 400 }
    )
  }

  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase
  const { data: existing } = await db
    .from('marketing_inbox_threads')
    .select('*')
    .eq('id', threadId)
    .eq('organization_slug', orgSlug)
    .maybeSingle()

  if (!existing) {
    return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
  }

  const nowIso = new Date().toISOString()
  const updatePayload: Record<string, any> = {
    updated_at: nowIso,
  }

  if (nextStatus) {
    updatePayload.status = nextStatus
  }

  const mergedMeta: Record<string, any> = {
    ...((existing.metadata || {}) as Record<string, any>),
  }
  let metaChanged = false

  if (nextHandlerMode) {
    const actorName = context.fullName || context.email.split('@')[0]
    metaChanged = true

    if (nextHandlerMode === 'ai') {
      // Hand back to AI Bot symbol while preserving last_handled_by audit trail
      const { data: latestInboundRow } = await db
        .from('marketing_inbox_messages')
        .select('id')
        .eq('thread_id', threadId)
        .eq('organization_slug', orgSlug)
        .eq('direction', 'inbound')
        .order('sent_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      updatePayload.assigned_to_email = null
      mergedMeta.handler_mode = 'ai'
      mergedMeta.assigned_to_name = null
      mergedMeta.human_requested_reason = null
      mergedMeta.handed_back_to_ai_by = context.email
      mergedMeta.handed_back_to_ai_at = nowIso
      mergedMeta.handed_back_to_ai_last_inbound_id = latestInboundRow?.id || null
      mergedMeta.ai_stopped_spam = false
      if (mergedMeta.ai_workflow_state && typeof mergedMeta.ai_workflow_state === 'object') {
        mergedMeta.ai_workflow_state = {
          ...mergedMeta.ai_workflow_state,
          stoppedAsSpam: false,
        }
      }
      if (Array.isArray(mergedMeta.chat_labels)) {
        mergedMeta.chat_labels = mergedMeta.chat_labels.filter(
          (l: any) => String(l?.id || '').toLowerCase() !== 'spam'
        )
      }
    } else if (nextHandlerMode === 'request_human') {
      updatePayload.assigned_to_email = null
      mergedMeta.handler_mode = 'request_human'
      mergedMeta.assigned_to_name = null
      mergedMeta.human_requested_reason =
        String(body.reason || '').trim() || 'Escalated for human attention.'
    } else if (nextHandlerMode === 'human') {
      updatePayload.assigned_to_email = context.email
      mergedMeta.handler_mode = 'human'
      mergedMeta.assigned_to_name = actorName
      mergedMeta.last_handled_by_email = context.email
      mergedMeta.last_handled_by_name = actorName
      mergedMeta.human_requested_reason = null
    }
  }

  if (nextPinned !== undefined) {
    metaChanged = true
    mergedMeta.pinned = nextPinned
    mergedMeta.pinned_at = nextPinned ? nowIso : null
    mergedMeta.pinned_by = nextPinned ? context.email : null
  }

  if (nextStarred !== undefined) {
    metaChanged = true
    mergedMeta.email_is_starred = nextStarred
    const existingLabels = Array.isArray(mergedMeta.gmail_labels)
      ? mergedMeta.gmail_labels.map((l: any) => String(l))
      : []
    const labelSet = new Set<string>(existingLabels)
    if (nextStarred) labelSet.add('STARRED')
    else labelSet.delete('STARRED')
    mergedMeta.gmail_labels = Array.from(labelSet)
  }

  if (nextChatLabels !== undefined) {
    metaChanged = true
    mergedMeta.chat_labels = nextChatLabels

    if (!nextStatus) {
      const hasResolved = nextChatLabels.some((l) => l.id === 'resolved')
      if (hasResolved) {
        updatePayload.status = 'resolved'
      } else if (existing.status === 'resolved') {
        updatePayload.status = 'open'
      }
    }

    if (!nextHandlerMode) {
      const hasRequestHuman = nextChatLabels.some((l) => l.id === 'request_human')
      if (hasRequestHuman) {
        updatePayload.assigned_to_email = null
        mergedMeta.handler_mode = 'request_human'
        mergedMeta.assigned_to_name = null
        mergedMeta.human_requested_reason =
          mergedMeta.human_requested_reason || 'Labeled as Request Human.'
      } else if (String((existing.metadata as any)?.handler_mode || '') === 'request_human') {
        const actorName = context.fullName || context.email.split('@')[0]
        updatePayload.assigned_to_email = context.email
        mergedMeta.handler_mode = 'human'
        mergedMeta.assigned_to_name = actorName
        mergedMeta.last_handled_by_email = context.email
        mergedMeta.last_handled_by_name = actorName
        mergedMeta.human_requested_reason = null
      }
    }
  }

  if (metaChanged) {
    updatePayload.metadata = mergedMeta
  }

  const { data, error: updateErr } = await db
    .from('marketing_inbox_threads')
    .update(updatePayload)
    .eq('id', threadId)
    .eq('organization_slug', orgSlug)
    .select('*')
    .single()

  if (updateErr) {
    return NextResponse.json({ error: updateErr.message }, { status: 500 })
  }

  return NextResponse.json({ thread: data })
}
