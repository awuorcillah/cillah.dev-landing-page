import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import {
  dispatchInboxReply,
  type InboxReplyAttachment,
  type InboxThreadRecord,
} from '@/lib/social-inbox'

function formatAttachmentFallbackBody(attachment: InboxReplyAttachment): string {
  switch (attachment.type) {
    case 'image':
      return attachment.caption?.trim() || '[Image]'
    case 'video':
      return attachment.caption?.trim() || '[Video]'
    case 'audio':
      return '[Voice note]'
    case 'document':
      return attachment.caption?.trim() || `[Document: ${attachment.filename || 'file'}]`
    case 'sticker':
      return '[Sticker]'
    case 'location':
      return `📍 ${attachment.name || attachment.address || `${attachment.latitude}, ${attachment.longitude}`}`
    case 'contact':
      return `👤 ${attachment.name} — ${attachment.phone}`
    case 'poll':
      return `📊 Poll: ${attachment.question}`
    case 'event':
      return `📅 Event: ${attachment.title}${attachment.date ? ` (${attachment.date}${attachment.time ? ` ${attachment.time}` : ''})` : ''}`
    case 'catalogue':
      return `🛍️ ${attachment.title}${attachment.price ? ` — ${attachment.price}` : ''}`
  }
}

export async function POST(
  request: NextRequest,
  routeContext: { params: Promise<{ threadId: string }> }
) {
  try {
    const { threadId } = await routeContext.params
    const body = await request.json().catch(() => ({}))
    const orgSlug = String(body.organization_slug || 'cillah-dev')
    const rawText = String(body.text || '').trim()
    const attachment = (body.attachment || null) as InboxReplyAttachment | null
    const replyToMessageId = body.reply_to_message_id ? String(body.reply_to_message_id) : null
    const replyToExternalMessageId = body.reply_to_external_message_id
      ? String(body.reply_to_external_message_id)
      : null
    const replyToPreview = body.reply_to_preview
      ? {
          sender_name: String(body.reply_to_preview.sender_name || ''),
          body: String(body.reply_to_preview.body || '').slice(0, 180),
        }
      : null

    if (!rawText && !attachment) {
      return NextResponse.json({ error: 'Message text cannot be empty.' }, { status: 400 })
    }

    const replyText = rawText || (attachment ? formatAttachmentFallbackBody(attachment) : '')

    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    if (!context.permissions.canUploadAndDraft) {
      return NextResponse.json(
        { error: 'Read-only Analysts cannot send social replies.' },
        { status: 403 }
      )
    }

    const db = getServiceRoleClient() || supabase
    const { data: thread, error: threadErr } = await db
      .from('marketing_inbox_threads')
      .select('*')
      .eq('id', threadId)
      .eq('organization_slug', orgSlug)
      .maybeSingle()

    if (threadErr || !thread) {
      return NextResponse.json({ error: 'Conversation not found.' }, { status: 404 })
    }

    const dispatch = await dispatchInboxReply(db, thread as InboxThreadRecord, rawText || replyText, {
      isHumanAgent: true,
      attachment,
      replyToExternalMessageId,
    })
    const nowIso = new Date().toISOString()

    const senderDisplayName = context.fullName || context.email.split('@')[0]
    const mediaUrl =
      attachment &&
      (attachment.type === 'image' ||
        attachment.type === 'video' ||
        attachment.type === 'audio' ||
        attachment.type === 'document' ||
        attachment.type === 'sticker')
        ? attachment.url
        : null

    const { data: savedMsg, error: insertErr } = await db
      .from('marketing_inbox_messages')
      .insert({
        thread_id: thread.id,
        organization_slug: orgSlug,
        channel: thread.channel,
        external_message_id: dispatch.externalMessageId,
        direction: 'outbound',
        sender_name: senderDisplayName,
        sender_id: context.userId,
        body: replyText,
        media_url: mediaUrl,
        sent_at: nowIso,
        sent_by_email: context.email,
        delivery_status: dispatch.deliveryStatus,
        error_message: dispatch.errorMessage || null,
      })
      .select('*')
      .single()

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 })
    }

    const existingMeta = (thread.metadata || {}) as Record<string, any>
    const nextMessageMeta =
      attachment || replyToMessageId || replyToPreview
        ? {
            ...(existingMeta.message_meta || {}),
            [savedMsg.id]: {
              ...(attachment ? { attachment } : {}),
              ...(replyToMessageId ? { reply_to_message_id: replyToMessageId } : {}),
              ...(replyToPreview ? { reply_to_preview: replyToPreview } : {}),
            },
          }
        : existingMeta.message_meta

    // Automatically claim & tag this chat with the exact Marketing user who replied!
    const nextMetadata = {
      ...existingMeta,
      handler_mode: 'human',
      assigned_to_name: senderDisplayName,
      last_handled_by_email: context.email,
      last_handled_by_name: senderDisplayName,
      human_requested_reason: null,
      ...(nextMessageMeta ? { message_meta: nextMessageMeta } : {}),
    }

    const { data: updatedThread } = await db
      .from('marketing_inbox_threads')
      .update({
        assigned_to_email: context.email,
        last_message_preview: replyText.slice(0, 280),
        last_message_at: nowIso,
        unread_count: 0,
        metadata: nextMetadata,
        updated_at: nowIso,
      })
      .eq('id', thread.id)
      .select('*')
      .single()

    return NextResponse.json({
      message: savedMsg,
      thread: updatedThread || { ...thread, assigned_to_email: context.email, metadata: nextMetadata },
      deliveryStatus: dispatch.deliveryStatus,
      usedHumanAgentTag: Boolean(dispatch.usedHumanAgentTag),
      warning: dispatch.errorMessage || null,
    })
  } catch (err: any) {
    console.error('[Marketing Inbox Reply Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to send reply.' },
      { status: 500 }
    )
  }
}
