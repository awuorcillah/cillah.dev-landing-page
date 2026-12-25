import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import {
  evaluateAndHandleInboxWithAI,
  getThreadHandlerInfo,
} from '@/lib/inbox-ai-handler'
import {
  findExistingProfileThread,
  type InboxMessageRecord,
  type InboxThreadRecord,
} from '@/lib/social-inbox'
import { processWhatsAppWebhookPayload } from '@/lib/whatsapp-inbox'

function getServiceSupabase() {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '')
    .replace(/\/rest\/v1\/?$/, '')
    .replace(/\/$/, '')
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  return createClient(supabaseUrl, serviceKey)
}

/**
 * GET: Meta Webhook Verification
 * Callback URL in Meta for Developers: https://www.cillah.dev/api/marketing/webhooks/meta
 * Verify Token: META_WEBHOOK_VERIFY_TOKEN (default: cillah_meta_webhook_2026)
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  const expectedToken =
    process.env.META_WEBHOOK_VERIFY_TOKEN ||
    process.env.WHATSAPP_VERIFY_TOKEN ||
    'cillah_meta_webhook_2026'

  if (mode === 'subscribe' && token === expectedToken) {
    return new Response(challenge || 'OK', { status: 200 })
  }

  return NextResponse.json({ error: 'Meta webhook verification failed' }, { status: 403 })
}

/**
 * POST: Real-Time Multi-Tenant Meta Webhook for Instagram & Facebook DMs, Echoes & Comments.
 * Automatically resolves which organization owns `entry.id` from `marketing_social_connections`!
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const objectType = String(body?.object || '').toLowerCase() // 'instagram' | 'page' | 'whatsapp_business_account'
    const entries: any[] = Array.isArray(body?.entry) ? body.entry : []

    if (entries.length === 0) {
      return NextResponse.json({ received: true })
    }

    const db = getServiceSupabase()

    if (objectType === 'whatsapp_business_account') {
      await processWhatsAppWebhookPayload(db, body)
      return NextResponse.json({ received: true })
    }

    for (const entry of entries) {
      const entryId = String(entry?.id || '').trim()
      if (!entryId) continue

      const channel: 'instagram' | 'facebook' =
        objectType === 'instagram' ? 'instagram' : 'facebook'

      // Look up owning organization dynamically by account_id (works for all organizations!)
      let { data: conn } = await db
        .from('marketing_social_connections')
        .select('organization_slug, account_id, account_name, account_handle, metadata')
        .eq('channel', channel)
        .eq('account_id', entryId)
        .eq('status', 'connected')
        .maybeSingle()

      // Fallback for Direct Instagram Login where webhook entry.id may match metadata.ig_user_id or metadata.app_scoped_id
      if (!conn && channel === 'instagram') {
        const { data: igFallback } = await db
          .from('marketing_social_connections')
          .select('organization_slug, account_id, account_name, account_handle, metadata')
          .eq('channel', 'instagram')
          .eq('status', 'connected')
          .or(`metadata->>ig_user_id.eq.${entryId},metadata->>app_scoped_id.eq.${entryId}`)
          .limit(1)
          .maybeSingle()
        conn = igFallback || null
      }

      const orgSlug = conn?.organization_slug || 'cillah-dev'
      const linkedPageId =
        channel === 'facebook'
          ? entryId
          : String(
              (conn?.metadata as any)?.linked_fb_page_id ||
                (conn?.metadata as any)?.page_id ||
                ''
            )

      // 1. REAL-TIME DIRECT MESSAGES (INCOMING + OUTGOING ECHOES!)
      const messagingEvents: any[] = Array.isArray(entry?.messaging) ? entry.messaging : []
      for (const ev of messagingEvents) {
        const msg = ev?.message
        if (!msg) continue
        const textBody =
          String(msg.text || '').trim() ||
          (Array.isArray(msg.attachments) && msg.attachments.length > 0
            ? `[${msg.attachments[0]?.type || 'media'} attachment]`
            : '')
        if (!textBody) continue

        const isEcho = Boolean(msg.is_echo)
        const senderId = String(ev?.sender?.id || '')
        const recipientId = String(ev?.recipient?.id || '')
        const contactId = isEcho ? recipientId : senderId
        if (!contactId) continue

        const sentAtIso = ev.timestamp
          ? new Date(Number(ev.timestamp)).toISOString()
          : new Date().toISOString()
        const nowIso = new Date().toISOString()
        const extThreadId = `${channel === 'instagram' ? 'ig' : 'fb'}-dm-${entryId}-${contactId}`

        const existingThread = await findExistingProfileThread(db, {
          organization_slug: orgSlug,
          channel,
          thread_type: 'dm',
          external_account_id: entryId,
          external_thread_id: extThreadId,
          contact_id: contactId,
        })

        const existingMeta = ((existingThread?.metadata || {}) as Record<string, any>)
        const isBotCommand = isEcho && textBody.toLowerCase().includes('#bot')

        let metaAiEnabled = Boolean((conn?.metadata as any)?.ai_auto_reply === true)
        if (!metaAiEnabled) {
          const { data: pubRows } = await db
            .from('marketing_ai_projects')
            .select('id, published_channels')
            .eq('organization_slug', orgSlug)
            .eq('status', 'published')
            .limit(10)
          metaAiEnabled = (pubRows || []).some(
            (p: any) =>
              Array.isArray(p.published_channels) &&
              p.published_channels.includes(channel)
          )
        }

        // If owner replies from their phone (echo), pause AI and tag human unless they typed #bot!
        const nextMeta: Record<string, any> = {
          ...existingMeta,
          account_name: conn?.account_handle || conn?.account_name || existingMeta.account_name,
          ...(channel === 'instagram'
            ? { ig_id: entryId, page_id: linkedPageId, linked_fb_page_id: linkedPageId }
            : { page_id: entryId }),
          handler_mode: isBotCommand
            ? 'ai'
            : isEcho
            ? 'human'
            : existingMeta.handler_mode || (metaAiEnabled ? 'ai' : 'human'),
          ...(isEcho && !isBotCommand
            ? {
                assigned_to_name: conn?.account_name || 'Account Owner',
                last_handled_by_name: conn?.account_name || 'Account Owner',
              }
            : {}),
        }

        let savedThread: any = null
        if (existingThread?.id) {
          const { data: updated } = await db
            .from('marketing_inbox_threads')
            .update({
              thread_type: 'dm',
              contact_id: contactId,
              last_message_preview: textBody.slice(0, 280),
              last_message_at: sentAtIso,
              unread_count: isEcho ? 0 : Number(existingThread.unread_count || 0) + 1,
              status: 'open',
              metadata: nextMeta,
              updated_at: nowIso,
            })
            .eq('id', existingThread.id)
            .select('*')
            .single()
          savedThread = updated || existingThread
        } else {
          const { data: inserted } = await db
            .from('marketing_inbox_threads')
            .upsert(
              {
                organization_slug: orgSlug,
                channel,
                thread_type: 'dm',
                external_thread_id: extThreadId,
                external_account_id: entryId,
                contact_id: contactId,
                contact_name: `${channel === 'instagram' ? 'Instagram' : 'Messenger'} User ${contactId.slice(-4)}`,
                last_message_preview: textBody.slice(0, 280),
                last_message_at: sentAtIso,
                unread_count: isEcho ? 0 : 1,
                status: 'open',
                metadata: nextMeta,
                updated_at: nowIso,
              },
              { onConflict: 'organization_slug,channel,external_thread_id' }
            )
            .select('*')
            .single()
          savedThread = inserted
        }

        if (savedThread?.id) {
          await db.from('marketing_inbox_messages').upsert(
            {
              thread_id: savedThread.id,
              organization_slug: orgSlug,
              channel,
              external_message_id: String(msg.mid || `meta-${Date.now()}`),
              direction: isEcho ? 'outbound' : 'inbound',
              sender_name: isEcho
                ? conn?.account_name || 'You'
                : savedThread.contact_name || 'Client',
              sender_id: senderId,
              body: textBody,
              sent_at: sentAtIso,
              delivery_status: 'delivered',
            },
            {
              onConflict: 'organization_slug,channel,external_message_id',
              ignoreDuplicates: true,
            }
          )

          // Auto-AI runs when ai_auto_reply === true or a published project covers this channel
          const hInfo = getThreadHandlerInfo(savedThread as InboxThreadRecord)
          if (metaAiEnabled && !isEcho && hInfo.mode === 'ai') {
            const { data: recentMsgs } = await db
              .from('marketing_inbox_messages')
              .select('*')
              .eq('thread_id', savedThread.id)
              .order('sent_at', { ascending: true })
              .limit(12)

            await evaluateAndHandleInboxWithAI({
              db,
              thread: savedThread as InboxThreadRecord,
              recentMessages: (recentMsgs || []) as InboxMessageRecord[],
              organizationName: conn?.account_name || orgSlug,
            })
          }
        }
      }

      // 2. REAL-TIME COMMENTS (Instagram `comments` & Facebook `feed`)
      const changes: any[] = Array.isArray(entry?.changes) ? entry.changes : []
      for (const change of changes) {
        const field = String(change?.field || '')
        const val = change?.value || {}

        if (field === 'comments' && val?.id && val?.text) {
          const commentId = String(val.id)
          const authorUser = String(val?.from?.username || val?.from?.id || 'instagram_user')
          const ownHandle = (conn?.account_handle || '').replace(/^@/, '').toLowerCase()
          const isSelf = Boolean(ownHandle) && authorUser.toLowerCase() === ownHandle
          const nowIso = new Date().toISOString()

          const existingCommentProfile = await findExistingProfileThread(db, {
            organization_slug: orgSlug,
            channel: 'instagram',
            thread_type: 'comment',
            external_account_id: entryId,
            external_thread_id: `ig-comment-${commentId}`,
            contact_id: authorUser,
            contact_handle: `@${authorUser}`,
            contact_name: `@${authorUser}`,
          })

          let savedThread: { id: string } | null = null
          if (existingCommentProfile?.id) {
            const { data: updated } = await db
              .from('marketing_inbox_threads')
              .update({
                last_message_preview: String(val.text).slice(0, 280),
                last_message_at: nowIso,
                unread_count: isSelf
                  ? Number(existingCommentProfile.unread_count || 0)
                  : Number(existingCommentProfile.unread_count || 0) + 1,
                status: 'open',
                metadata: {
                  ...(existingCommentProfile.metadata || {}),
                  comment_id: commentId,
                  media_id: val?.media?.id || null,
                  ig_id: entryId,
                  account_name: conn?.account_handle || conn?.account_name,
                },
                updated_at: nowIso,
              })
              .eq('id', existingCommentProfile.id)
              .select('id')
              .single()
            savedThread = updated || { id: existingCommentProfile.id }
          } else {
            const { data: inserted } = await db
              .from('marketing_inbox_threads')
              .upsert(
                {
                  organization_slug: orgSlug,
                  channel: 'instagram',
                  thread_type: 'comment',
                  external_thread_id: `ig-comment-${commentId}`,
                  external_account_id: entryId,
                  contact_id: authorUser,
                  contact_name: `@${authorUser}`,
                  contact_handle: `@${authorUser}`,
                  post_reference_title: 'Instagram Post',
                  last_message_preview: String(val.text).slice(0, 280),
                  last_message_at: nowIso,
                  unread_count: isSelf ? 0 : 1,
                  status: 'open',
                  metadata: {
                    comment_id: commentId,
                    media_id: val?.media?.id || null,
                    ig_id: entryId,
                    account_name: conn?.account_handle || conn?.account_name,
                    handler_mode: 'human',
                  },
                  updated_at: nowIso,
                },
                { onConflict: 'organization_slug,channel,external_thread_id' }
              )
              .select('id')
              .single()
            savedThread = inserted
          }

          if (savedThread?.id) {
            await db.from('marketing_inbox_messages').upsert(
              {
                thread_id: savedThread.id,
                organization_slug: orgSlug,
                channel: 'instagram',
                external_message_id: commentId,
                direction: isSelf ? 'outbound' : 'inbound',
                sender_name: `@${authorUser}`,
                sender_id: authorUser,
                body: String(val.text),
                sent_at: nowIso,
                delivery_status: 'delivered',
              },
              {
                onConflict: 'organization_slug,channel,external_message_id',
                ignoreDuplicates: true,
              }
            )
          }
        }
      }
    }

    return NextResponse.json({ received: true })
  } catch (err: any) {
    console.error('[Meta Marketing Webhook Error]:', err)
    return NextResponse.json({ received: true, error: err?.message })
  }
}
