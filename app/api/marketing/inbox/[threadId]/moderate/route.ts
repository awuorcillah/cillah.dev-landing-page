import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import {
  isSocialCommentMessage,
  moderateSocialComment,
  type InboxMessageRecord,
  type InboxThreadRecord,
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
    const action = body.action as 'reply' | 'edit' | 'hide' | 'unhide' | 'delete'
    const text = String(body.text || '').trim()

    if (!messageId || !['reply', 'edit', 'hide', 'unhide', 'delete'].includes(action)) {
      return NextResponse.json(
        { error: 'Provide message_id and valid action (reply, edit, hide, unhide, delete).' },
        { status: 400 }
      )
    }

    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    if (!context.permissions.canUploadAndDraft) {
      return NextResponse.json(
        { error: 'Read-only Analysts cannot moderate social comments.' },
        { status: 403 }
      )
    }

    const db = getServiceRoleClient() || supabase
    const [{ data: thread, error: threadErr }, { data: message, error: msgErr }] = await Promise.all([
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
    if (msgErr || !message) {
      return NextResponse.json({ error: 'Comment message not found.' }, { status: 404 })
    }

    if (
      !isSocialCommentMessage(
        String(thread.channel),
        message.external_message_id,
        thread.thread_type,
        thread.metadata
      )
    ) {
      return NextResponse.json(
        { error: 'Comment moderation is only available on Instagram and Facebook comment messages.' },
        { status: 400 }
      )
    }

    const modResult = await moderateSocialComment(
      db,
      thread as InboxThreadRecord,
      message as InboxMessageRecord,
      action,
      text
    )
    if (!modResult.ok) {
      return NextResponse.json(
        { error: modResult.errorMessage || 'Could not moderate comment.' },
        { status: 400 }
      )
    }

    const nowIso = new Date().toISOString()

    if (action === 'reply') {
      const senderDisplayName = context.fullName || context.email.split('@')[0]
      const externalCommentId =
        modResult.externalCommentId || `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      const { data: savedReply, error: insertErr } = await db
        .from('marketing_inbox_messages')
        .insert({
          thread_id: thread.id,
          organization_slug: orgSlug,
          channel: thread.channel,
          external_message_id: externalCommentId,
          direction: 'outbound',
          sender_name: senderDisplayName,
          sender_id: context.userId,
          body: text,
          sent_at: nowIso,
          sent_by_email: context.email,
          delivery_status: 'sent',
          error_message: null,
        })
        .select('*')
        .single()

      if (insertErr) {
        return NextResponse.json({ error: insertErr.message }, { status: 500 })
      }

      const nextMetadata = {
        ...(thread.metadata || {}),
        handler_mode: 'human',
        assigned_to_name: senderDisplayName,
        last_handled_by_email: context.email,
        last_handled_by_name: senderDisplayName,
      }
      const { data: updatedThread } = await db
        .from('marketing_inbox_threads')
        .update({
          assigned_to_email: context.email,
          last_message_preview: text.slice(0, 280),
          last_message_at: nowIso,
          metadata: nextMetadata,
          updated_at: nowIso,
        })
        .eq('id', thread.id)
        .select('*')
        .single()

      return NextResponse.json({
        ok: true,
        action: 'reply',
        message: savedReply,
        thread: updatedThread || { ...thread, metadata: nextMetadata },
      })
    }

    if (action === 'edit') {
      const { data: updatedMsg, error: updErr } = await db
        .from('marketing_inbox_messages')
        .update({ body: text })
        .eq('id', message.id)
        .eq('organization_slug', orgSlug)
        .select('*')
        .single()

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 })
      }

      return NextResponse.json({
        ok: true,
        action: 'edit',
        message: updatedMsg,
      })
    }

    const existingHidden: string[] = Array.isArray(thread.metadata?.hidden_comment_ids)
      ? thread.metadata.hidden_comment_ids.map(String)
      : []
    const extId = String(message.external_message_id || '')

    if (action === 'delete') {
      await db
        .from('marketing_inbox_messages')
        .delete()
        .eq('id', message.id)
        .eq('organization_slug', orgSlug)

      const nextHidden = existingHidden.filter((id) => id !== extId)
      const nextMetadata = {
        ...(thread.metadata || {}),
        hidden_comment_ids: nextHidden,
      }
      const { data: updatedThread } = await db
        .from('marketing_inbox_threads')
        .update({
          metadata: nextMetadata,
          updated_at: nowIso,
        })
        .eq('id', thread.id)
        .select('*')
        .single()

      return NextResponse.json({
        ok: true,
        action: 'delete',
        deletedMessageId: message.id,
        thread: updatedThread || { ...thread, metadata: nextMetadata },
      })
    }

    const nextHidden =
      action === 'hide'
        ? Array.from(new Set([...existingHidden, extId]))
        : existingHidden.filter((id) => id !== extId)

    const nextMetadata = {
      ...(thread.metadata || {}),
      hidden_comment_ids: nextHidden,
    }
    const { data: updatedThread } = await db
      .from('marketing_inbox_threads')
      .update({
        metadata: nextMetadata,
        updated_at: nowIso,
      })
      .eq('id', thread.id)
      .select('*')
      .single()

    return NextResponse.json({
      ok: true,
      action,
      hiddenCommentIds: nextHidden,
      thread: updatedThread || { ...thread, metadata: nextMetadata },
    })
  } catch (err: any) {
    console.error('[Marketing Inbox Moderate Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to moderate comment.' },
      { status: 500 }
    )
  }
}
