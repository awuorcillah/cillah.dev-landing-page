import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import {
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
    const action = body.action as 'hide' | 'unhide' | 'delete'

    if (!messageId || !['hide', 'unhide', 'delete'].includes(action)) {
      return NextResponse.json(
        { error: 'Provide message_id and valid action (hide, unhide, delete).' },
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
      thread.thread_type !== 'comment' ||
      !['instagram', 'facebook'].includes(String(thread.channel))
    ) {
      return NextResponse.json(
        { error: 'Comment moderation is only available on Instagram and Facebook comment threads.' },
        { status: 400 }
      )
    }

    const modResult = await moderateSocialComment(
      db,
      thread as InboxThreadRecord,
      message as InboxMessageRecord,
      action
    )
    if (!modResult.ok) {
      return NextResponse.json(
        { error: modResult.errorMessage || 'Could not moderate comment.' },
        { status: 400 }
      )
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
          updated_at: new Date().toISOString(),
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
        updated_at: new Date().toISOString(),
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
