import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import {
  dispatchInboxReaction,
  type InboxMessageRecord,
  type InboxThreadRecord,
  type MessageReactionEntry,
} from '@/lib/social-inbox'

export async function POST(
  request: NextRequest,
  routeContext: { params: Promise<{ threadId: string }> }
) {
  try {
    const { threadId } = await routeContext.params
    const body = await request.json().catch(() => ({}))
    const orgSlug = String(body.organization_slug || 'cillah-dev')
    const messageId = String(body.message_id || '').trim()
    const rawEmoji = String(body.emoji ?? '').trim()

    if (!messageId) {
      return NextResponse.json({ error: 'message_id is required.' }, { status: 400 })
    }

    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    if (!context.permissions.canUploadAndDraft) {
      return NextResponse.json(
        { error: 'Read-only Analysts cannot react to messages.' },
        { status: 403 }
      )
    }

    const db = getServiceRoleClient() || supabase
    const [{ data: thread, error: threadErr }, { data: targetMsg, error: msgErr }] =
      await Promise.all([
        db
          .from('marketing_inbox_threads')
          .select('*')
          .eq('id', threadId)
          .eq('organization_slug', orgSlug)
          .maybeSingle(),
        db
          .from('marketing_inbox_messages')
          .select('*')
          .eq('id', messageId)
          .eq('thread_id', threadId)
          .eq('organization_slug', orgSlug)
          .maybeSingle(),
      ])

    if (threadErr || !thread) {
      return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })
    }
    if (msgErr || !targetMsg) {
      return NextResponse.json({ error: 'Message not found.' }, { status: 404 })
    }

    const existingMeta = (thread.metadata || {}) as Record<string, any>
    const allReactions = { ...(existingMeta.message_reactions || {}) } as Record<
      string,
      MessageReactionEntry[]
    >
    const currentList: MessageReactionEntry[] = Array.isArray(allReactions[messageId])
      ? [...allReactions[messageId]]
      : []

    const actorEmail = context.email.toLowerCase()
    const actorName = context.fullName || context.email.split('@')[0]
    const existingMine = currentList.find((r) => r.actor_email.toLowerCase() === actorEmail)
    const isRemoving = !rawEmoji || (existingMine && existingMine.emoji === rawEmoji)
    const emojiToSend = isRemoving ? '' : rawEmoji

    const dispatch = await dispatchInboxReaction(
      db,
      thread as InboxThreadRecord,
      targetMsg as InboxMessageRecord,
      emojiToSend
    )

    const nextList = currentList.filter((r) => r.actor_email.toLowerCase() !== actorEmail)
    if (!isRemoving) {
      nextList.push({
        emoji: rawEmoji,
        actor_email: actorEmail,
        actor_name: actorName,
        updated_at: new Date().toISOString(),
      })
    }

    if (nextList.length > 0) {
      allReactions[messageId] = nextList
    } else {
      delete allReactions[messageId]
    }

    const nowIso = new Date().toISOString()
    const nextMetadata = {
      ...existingMeta,
      message_reactions: allReactions,
    }

    const { data: updatedThread, error: updErr } = await db
      .from('marketing_inbox_threads')
      .update({
        metadata: nextMetadata,
        updated_at: nowIso,
      })
      .eq('id', threadId)
      .eq('organization_slug', orgSlug)
      .select('*')
      .single()

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 })
    }

    return NextResponse.json({
      thread: updatedThread || { ...thread, metadata: nextMetadata },
      message_id: messageId,
      reactions: nextList,
      deliveryStatus: dispatch.deliveryStatus,
      warning: dispatch.errorMessage || null,
    })
  } catch (err: any) {
    console.error('[Marketing Inbox React Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to save reaction.' },
      { status: 500 }
    )
  }
}
