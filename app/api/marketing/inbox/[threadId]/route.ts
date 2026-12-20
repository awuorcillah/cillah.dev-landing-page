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

  if (nextStatus && !['open', 'resolved', 'archived'].includes(nextStatus)) {
    return NextResponse.json({ error: 'Invalid status value' }, { status: 400 })
  }
  if (nextHandlerMode && !['ai', 'request_human', 'human'].includes(nextHandlerMode)) {
    return NextResponse.json({ error: 'Invalid handler_mode value' }, { status: 400 })
  }
  if (!nextStatus && !nextHandlerMode && nextPinned === undefined && nextStarred === undefined) {
    return NextResponse.json(
      { error: 'Provide status, handler_mode, pinned, or starred to update' },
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
      updatePayload.assigned_to_email = null
      mergedMeta.handler_mode = 'ai'
      mergedMeta.assigned_to_name = null
      mergedMeta.human_requested_reason = null
      mergedMeta.handed_back_to_ai_by = context.email
      mergedMeta.handed_back_to_ai_at = nowIso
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
