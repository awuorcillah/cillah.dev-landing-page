import type { SupabaseClient } from '@supabase/supabase-js'
import {
  evaluateAndHandleInboxWithAI,
  getThreadHandlerInfo,
} from '@/lib/inbox-ai-handler'
import { getOrgPlaybook, resolveOrgWhatsAppCredentials } from '@/lib/ai-agent-playbook'
import { sendWhatsAppTextMessage } from '@/lib/whatsapp'
import {
  findExistingProfileThread,
  type InboxMessageRecord,
  type InboxThreadRecord,
} from '@/lib/social-inbox'

export function extractWhatsAppInteractiveId(msg: any): string | null {
  const btnId =
    typeof msg?.interactive?.button_reply?.id === 'string'
      ? msg.interactive.button_reply.id.trim()
      : ''
  if (btnId) return btnId
  const listId =
    typeof msg?.interactive?.list_reply?.id === 'string'
      ? msg.interactive.list_reply.id.trim()
      : ''
  if (listId) return listId
  return null
}

/**
 * Extracts readable message text from inbound, echo, or history WhatsApp message objects.
 */
export function extractWhatsAppMessageBody(msg: any): string {
  if (!msg || typeof msg !== 'object') return ''

  const textBody = typeof msg?.text?.body === 'string' ? msg.text.body.trim() : ''
  if (textBody) return textBody

  const buttonReply =
    typeof msg?.interactive?.button_reply?.title === 'string'
      ? msg.interactive.button_reply.title.trim()
      : ''
  if (buttonReply) return buttonReply

  const listReply =
    typeof msg?.interactive?.list_reply?.title === 'string'
      ? msg.interactive.list_reply.title.trim()
      : ''
  if (listReply) return listReply

  const buttonText = typeof msg?.button?.text === 'string' ? msg.button.text.trim() : ''
  if (buttonText) return buttonText

  if (msg?.image) {
    const caption = typeof msg.image?.caption === 'string' ? msg.image.caption.trim() : ''
    return caption || '[Image]'
  }
  if (msg?.video) {
    const caption = typeof msg.video?.caption === 'string' ? msg.video.caption.trim() : ''
    return caption || '[Video]'
  }
  if (msg?.document) {
    const caption =
      typeof msg.document?.caption === 'string' ? msg.document.caption.trim() : ''
    if (caption) return caption
    const filename =
      typeof msg.document?.filename === 'string' ? msg.document.filename.trim() : ''
    return filename ? `[Document: ${filename}]` : '[Document]'
  }
  if (msg?.audio) return '[Voice / Audio]'
  if (msg?.sticker) return '[Sticker]'
  if (msg?.reaction?.emoji) return `[Reaction ${String(msg.reaction.emoji)}]`
  if (msg?.location) {
    const locLabel = msg.location.name || msg.location.address || 'shared'
    return `[Location: ${String(locLabel)}]`
  }

  return msg?.type ? `[${String(msg.type)} message]` : ''
}

function toIsoTimestamp(rawTimestamp: unknown): string {
  const num = Number(rawTimestamp)
  if (Number.isFinite(num) && num > 0) {
    // WhatsApp Cloud timestamps are Unix seconds; handle ms defensively.
    const ms = num > 1e12 ? num : num * 1000
    return new Date(ms).toISOString()
  }
  return new Date().toISOString()
}

function formatPhoneHandle(phone: string): string {
  const clean = phone.replace(/^\+/, '').trim()
  return clean ? `+${clean}` : phone
}

/**
 * Resolves the owning organization and WhatsApp account display info from `marketing_social_connections`.
 */
export async function resolveWhatsAppOrgConnection(
  db: SupabaseClient,
  ids: { phoneNumberId?: string | null; wabaId?: string | null }
): Promise<{
  matched: boolean
  orgSlug: string
  accountName: string
  displayPhone: string | null
  aiAutoReplyEnabled: boolean
  ownPhoneDigits: Set<string>
}> {
  const phoneNumberId = (ids.phoneNumberId || '').trim()
  const wabaId = (ids.wabaId || '').trim()

  const { data: rows } = await db
    .from('marketing_social_connections')
    .select('organization_slug, account_id, account_name, account_handle, metadata')
    .eq('provider', 'whatsapp')
    .eq('status', 'connected')
    .order('updated_at', { ascending: false })

  const list = Array.isArray(rows) ? rows : []

  const ownPhoneDigits = new Set<string>()
  for (const r of list) {
    const candidates = [r?.metadata?.display_phone_number, r?.account_handle]
    for (const c of candidates) {
      const d = String(c || '').replace(/\D/g, '')
      if (d.length >= 7) ownPhoneDigits.add(d)
    }
  }

  let matched = phoneNumberId
    ? list.find((r: any) => {
        const metaPhoneId = String(r?.metadata?.phone_number_id || '').trim()
        return metaPhoneId === phoneNumberId || String(r?.account_id || '').trim() === phoneNumberId
      })
    : undefined

  if (!matched && wabaId) {
    matched = list.find((r: any) => {
      const metaWabaId = String(r?.metadata?.waba_id || '').trim()
      return metaWabaId === wabaId || String(r?.account_id || '').trim() === wabaId
    })
  }

  return {
    matched: Boolean(matched),
    orgSlug: String(matched?.organization_slug || 'cillah-dev'),
    accountName: String(matched?.account_name || 'WhatsApp Business'),
    displayPhone:
      (matched?.metadata?.display_phone_number
        ? String(matched.metadata.display_phone_number)
        : null) ||
      (matched?.account_handle ? String(matched.account_handle) : null),
    aiAutoReplyEnabled: Boolean(matched?.metadata?.ai_auto_reply === true),
    ownPhoneDigits,
  }
}

async function applyWhatsAppWebhookReaction(
  db: SupabaseClient,
  params: {
    orgSlug: string
    phoneNumberId: string | null
    peerPhone: string
    actorId: string
    actorName: string
    targetExternalMsgId: string
    emoji: string
  }
): Promise<boolean> {
  const extThreadId = `wa-${params.peerPhone}`
  const existingThread = await findExistingProfileThread(db, {
    organization_slug: params.orgSlug,
    channel: 'whatsapp',
    thread_type: 'dm',
    external_account_id: params.phoneNumberId || null,
    external_thread_id: extThreadId,
    contact_id: params.peerPhone,
    contact_handle: formatPhoneHandle(params.peerPhone),
    contact_name: params.actorName,
  })
  if (!existingThread?.id) return false

  const { data: targetMsg } = await db
    .from('marketing_inbox_messages')
    .select('id')
    .eq('thread_id', existingThread.id)
    .eq('external_message_id', params.targetExternalMsgId)
    .maybeSingle()
  if (!targetMsg?.id) return false

  const existingMeta = (existingThread.metadata || {}) as Record<string, any>
  const allReactions = { ...(existingMeta.message_reactions || {}) } as Record<
    string,
    Array<{ emoji: string; actor_email: string; actor_name: string; updated_at: string }>
  >
  const currentList = Array.isArray(allReactions[targetMsg.id])
    ? [...allReactions[targetMsg.id]]
    : []
  const actorKey = params.actorId.toLowerCase()
  const filtered = currentList.filter(
    (r) => String(r?.actor_email || '').toLowerCase() !== actorKey
  )
  if (params.emoji) {
    filtered.push({
      emoji: params.emoji,
      actor_email: actorKey,
      actor_name: params.actorName,
      updated_at: new Date().toISOString(),
    })
  }
  if (filtered.length > 0) {
    allReactions[targetMsg.id] = filtered
  } else {
    delete allReactions[targetMsg.id]
  }

  await db
    .from('marketing_inbox_threads')
    .update({
      metadata: {
        ...existingMeta,
        message_reactions: allReactions,
      },
      updated_at: new Date().toISOString(),
    })
    .eq('id', existingThread.id)

  return true
}

/**
 * Processes Meta WhatsApp Cloud API & Coexistence webhooks (`messages`, `smb_message_echoes`, `history`).
 */
export async function processWhatsAppWebhookPayload(
  db: SupabaseClient,
  body: any
): Promise<void> {
  const entries: any[] = Array.isArray(body?.entry) ? body.entry : []
  if (entries.length === 0) return

  for (const entry of entries) {
    const wabaId = String(entry?.id || '').trim()
    const changes: any[] = Array.isArray(entry?.changes) ? entry.changes : []

    for (const change of changes) {
      const field = String(change?.field || '').trim()
      const value = change?.value || {}
      const phoneNumberId = String(value?.metadata?.phone_number_id || '').trim()
      const metaDisplayPhone = value?.metadata?.display_phone_number
        ? String(value.metadata.display_phone_number)
        : null

      const {
        matched,
        orgSlug,
        accountName,
        displayPhone,
        aiAutoReplyEnabled,
        ownPhoneDigits,
      } = await resolveWhatsAppOrgConnection(db, {
        phoneNumberId,
        wabaId,
      })
      if (!matched) {
        console.info('[WhatsApp Webhook] Ignoring event for disconnected number:', {
          phoneNumberId,
          wabaId,
          metaDisplayPhone,
        })
        continue
      }
      const resolvedDisplayPhone = displayPhone || metaDisplayPhone

      // 1. Inbound customer messages
      if (field === 'messages') {
        const contactMap = new Map<string, string>()
        const contacts: any[] = Array.isArray(value?.contacts) ? value.contacts : []
        for (const c of contacts) {
          const waId = String(c?.wa_id || '').trim()
          const profileName = String(c?.profile?.name || '').trim()
          if (waId && profileName) {
            contactMap.set(waId, profileName)
          }
        }

        let hasPublishedWaProject = false
        if (!aiAutoReplyEnabled) {
          const { data: pubRows } = await db
            .from('marketing_ai_projects')
            .select('id, published_channels')
            .eq('organization_slug', orgSlug)
            .eq('status', 'published')
            .limit(10)
          hasPublishedWaProject = (pubRows || []).some(
            (p: any) =>
              Array.isArray(p.published_channels) &&
              p.published_channels.includes('whatsapp')
          )
        }
        const playbook =
          !aiAutoReplyEnabled && !hasPublishedWaProject
            ? await getOrgPlaybook(db, orgSlug)
            : null
        const shouldRunAi =
          aiAutoReplyEnabled === true ||
          hasPublishedWaProject ||
          Boolean(playbook?.enabled && playbook?.channels?.whatsapp)

        const messages: any[] = Array.isArray(value?.messages) ? value.messages : []
        for (const msg of messages) {
          if (!msg?.from) continue
          const fromPhone = String(msg.from).trim()
          const contactName = contactMap.get(fromPhone) || fromPhone

          if (msg.type === 'reaction' && msg.reaction?.message_id) {
            const handled = await applyWhatsAppWebhookReaction(db, {
              orgSlug,
              phoneNumberId: phoneNumberId || null,
              peerPhone: fromPhone,
              actorId: `wa-contact:${fromPhone}`,
              actorName: contactName,
              targetExternalMsgId: String(msg.reaction.message_id),
              emoji: String(msg.reaction.emoji || '').trim(),
            })
            if (handled) continue
          }

          const textBody = extractWhatsAppMessageBody(msg)
          if (!textBody) continue

          const contactHandle = formatPhoneHandle(fromPhone)
          const sentAtIso = toIsoTimestamp(msg.timestamp)
          const nowIso = new Date().toISOString()
          const extThreadId = `wa-${fromPhone}`

          const existingThread = await findExistingProfileThread(db, {
            organization_slug: orgSlug,
            channel: 'whatsapp',
            thread_type: 'dm',
            external_account_id: phoneNumberId || null,
            external_thread_id: extThreadId,
            contact_id: fromPhone,
            contact_handle: contactHandle,
            contact_name: contactName,
          })

          const existingMeta = ((existingThread?.metadata || {}) as Record<string, any>)
          const nextMeta: Record<string, any> = {
            ...existingMeta,
            phone_number_id: phoneNumberId || existingMeta.phone_number_id || null,
            waba_id: wabaId || existingMeta.waba_id || null,
            display_phone_number:
              resolvedDisplayPhone || existingMeta.display_phone_number || null,
            account_name: accountName,
            last_inbound_at: sentAtIso,
            handler_mode: existingMeta.handler_mode || (shouldRunAi ? 'ai' : 'human'),
          }

          let savedThread: InboxThreadRecord | null = null
          if (existingThread?.id) {
            const { data: updated, error: updErr } = await db
              .from('marketing_inbox_threads')
              .update({
                external_account_id:
                  phoneNumberId || existingThread.external_account_id || null,
                contact_id: fromPhone,
                contact_name:
                  contactName !== fromPhone
                    ? contactName
                    : existingThread.contact_name || contactName,
                contact_handle: contactHandle,
                last_message_preview: textBody.slice(0, 280),
                last_message_at: sentAtIso,
                unread_count: Number(existingThread.unread_count || 0) + 1,
                status: 'open',
                metadata: nextMeta,
                updated_at: nowIso,
              })
              .eq('id', existingThread.id)
              .select('*')
              .single()
            if (updErr) {
              console.error('[WhatsApp Inbox] Thread update failed:', updErr.message)
            }
            savedThread = (updated as InboxThreadRecord) || existingThread
          } else {
            const { data: inserted, error: insErr } = await db
              .from('marketing_inbox_threads')
              .upsert(
                {
                  organization_slug: orgSlug,
                  channel: 'whatsapp',
                  thread_type: 'dm',
                  external_thread_id: extThreadId,
                  external_account_id: phoneNumberId || null,
                  contact_id: fromPhone,
                  contact_name: contactName,
                  contact_handle: contactHandle,
                  last_message_preview: textBody.slice(0, 280),
                  last_message_at: sentAtIso,
                  unread_count: 1,
                  status: 'open',
                  metadata: nextMeta,
                  updated_at: nowIso,
                },
                { onConflict: 'organization_slug,channel,external_thread_id' }
              )
              .select('*')
              .single()
            if (insErr) {
              console.error('[WhatsApp Inbox] Thread upsert failed:', insErr.message)
            }
            savedThread = (inserted as InboxThreadRecord) || null
          }

          if (savedThread?.id) {
            const { data: insertedMsgRows, error: msgErr } = await db
              .from('marketing_inbox_messages')
              .upsert(
                {
                  thread_id: savedThread.id,
                  organization_slug: orgSlug,
                  channel: 'whatsapp',
                  external_message_id: String(msg.id || `wa-msg-${Date.now()}`),
                  direction: 'inbound',
                  sender_name: contactName,
                  sender_id: fromPhone,
                  body: textBody,
                  sent_at: sentAtIso,
                  delivery_status: 'delivered',
                },
                {
                  onConflict: 'organization_slug,channel,external_message_id',
                  ignoreDuplicates: true,
                }
              )
              .select('id')
            if (msgErr) {
              console.error('[WhatsApp Inbox] Message upsert failed:', msgErr.message)
            }
            const isNewInboundMessage =
              Array.isArray(insertedMsgRows) && insertedMsgRows.length > 0

            const hInfo = getThreadHandlerInfo(savedThread)
            const senderDigits = fromPhone.replace(/\D/g, '')
            const isOwnNumber = Boolean(senderDigits && ownPhoneDigits.has(senderDigits))
            const interactiveId = extractWhatsAppInteractiveId(msg)

            // Zero-token fast path: Appointment reminder preference buttons
            const remPrefMatch = interactiveId
              ? interactiveId.match(/^rempref_(whatsapp|email|both)_(.+)$/i)
              : null
            if (remPrefMatch && !isOwnNumber) {
              const prefChannel = remPrefMatch[1].toLowerCase() as 'whatsapp' | 'email' | 'both'
              const aptId = remPrefMatch[2]
              const prefLabel =
                prefChannel === 'whatsapp'
                  ? 'WhatsApp'
                  : prefChannel === 'email'
                    ? 'Email'
                    : 'WhatsApp & Email'
              await db
                .from('appointments')
                .update({
                  reminder_channel: prefChannel,
                  updated_at: new Date().toISOString(),
                })
                .eq('id', aptId)

              const waCreds = await resolveOrgWhatsAppCredentials(db, orgSlug, phoneNumberId)
              const confirmBody = `Got it! We'll send your 24-hour and 1-hour appointment reminders via ${prefLabel}. Looking forward to speaking with you!`
              const waRes = await sendWhatsAppTextMessage({
                to: fromPhone,
                text: confirmBody,
                phoneNumberId: waCreds.phoneNumberId,
                accessToken: waCreds.accessToken,
              })
              const confirmNow = new Date().toISOString()
              await db.from('marketing_inbox_messages').insert({
                thread_id: savedThread.id,
                organization_slug: orgSlug,
                channel: 'whatsapp',
                external_message_id: String(
                  (waRes as any)?.data?.messages?.[0]?.id || `rempref-${Date.now()}`
                ),
                direction: 'outbound',
                sender_name: 'AI Bot',
                sender_id: 'ai-bot',
                body: confirmBody,
                sent_at: confirmNow,
                sent_by_email: 'ai-bot@cillah.dev',
                delivery_status: waRes.success ? 'sent' : 'failed',
                error_message: waRes.success ? null : waRes.error || null,
              })
              await db
                .from('marketing_inbox_threads')
                .update({
                  last_message_preview: confirmBody.slice(0, 280),
                  last_message_at: confirmNow,
                  unread_count: 0,
                  updated_at: confirmNow,
                })
                .eq('id', savedThread.id)
              continue
            }

            if (
              isNewInboundMessage &&
              shouldRunAi &&
              !isOwnNumber &&
              (msg.type === 'text' || msg.type === 'interactive') &&
              hInfo.mode === 'ai'
            ) {
              const { data: recentMsgs } = await db
                .from('marketing_inbox_messages')
                .select('*')
                .eq('thread_id', savedThread.id)
                .order('sent_at', { ascending: true })
                .limit(14)

              await evaluateAndHandleInboxWithAI({
                db,
                thread: savedThread,
                recentMessages: (recentMsgs || []) as InboxMessageRecord[],
                organizationName: accountName,
                interactiveId,
              })
            }
          }
        }
      }

      // 2. Coexistence & Cloud API outbound echoes from WhatsApp Business App / WhatsApp Web
      if (field === 'smb_message_echoes' || field === 'message_echoes') {
        const echoes: any[] = Array.isArray(value?.message_echoes)
          ? value.message_echoes
          : Array.isArray(value?.messages)
          ? value.messages
          : []

        const contactMap = new Map<string, string>()
        const contacts: any[] = Array.isArray(value?.contacts) ? value.contacts : []
        for (const c of contacts) {
          const waId = String(c?.wa_id || '').trim()
          const profileName = String(c?.profile?.name || '').trim()
          if (waId && profileName) {
            contactMap.set(waId, profileName)
          }
        }

        for (const echo of echoes) {
          const recipientPhone = String(echo?.to || echo?.to_user_id || '').trim()
          if (!recipientPhone) continue
          const appHandlerLabel = `${accountName} (WhatsApp App)`

          if (echo.type === 'reaction' && echo.reaction?.message_id) {
            const handled = await applyWhatsAppWebhookReaction(db, {
              orgSlug,
              phoneNumberId: phoneNumberId || null,
              peerPhone: recipientPhone,
              actorId: `wa-app:${phoneNumberId || accountName}`,
              actorName: appHandlerLabel,
              targetExternalMsgId: String(echo.reaction.message_id),
              emoji: String(echo.reaction.emoji || '').trim(),
            })
            if (handled) continue
          }

          const textBody = extractWhatsAppMessageBody(echo)
          if (!textBody) continue

          const sentAtIso = toIsoTimestamp(echo.timestamp)
          const nowIso = new Date().toISOString()
          const extThreadId = `wa-${recipientPhone}`
          const contactHandle = formatPhoneHandle(recipientPhone)
          const contactName = contactMap.get(recipientPhone) || contactHandle
          const isBotCommand = textBody.toLowerCase().includes('#bot')

          const existingThread = await findExistingProfileThread(db, {
            organization_slug: orgSlug,
            channel: 'whatsapp',
            thread_type: 'dm',
            external_account_id: phoneNumberId || null,
            external_thread_id: extThreadId,
            contact_id: recipientPhone,
            contact_handle: contactHandle,
            contact_name: contactName,
          })

          const existingMeta = ((existingThread?.metadata || {}) as Record<string, any>)
          let lastInboundIdForHandback: string | null = null
          if (isBotCommand && existingThread?.id) {
            const { data: latestInboundRow } = await db
              .from('marketing_inbox_messages')
              .select('id')
              .eq('thread_id', existingThread.id)
              .eq('organization_slug', orgSlug)
              .eq('direction', 'inbound')
              .order('sent_at', { ascending: false })
              .limit(1)
              .maybeSingle()
            lastInboundIdForHandback = latestInboundRow?.id || null
          }
          const nextMeta: Record<string, any> = {
            ...existingMeta,
            phone_number_id: phoneNumberId || existingMeta.phone_number_id || null,
            waba_id: wabaId || existingMeta.waba_id || null,
            display_phone_number:
              resolvedDisplayPhone || existingMeta.display_phone_number || null,
            account_name: accountName,
            ...(isBotCommand
              ? {
                  handler_mode: 'ai',
                  assigned_to_name: null,
                  human_requested_reason: null,
                  handed_back_to_ai_at: nowIso,
                  handed_back_to_ai_last_inbound_id: lastInboundIdForHandback,
                }
              : {
                  handler_mode: 'human',
                  assigned_to_name: existingMeta.assigned_to_name || appHandlerLabel,
                  last_handled_by_name: appHandlerLabel,
                  human_requested_reason: null,
                  last_echo_source: 'whatsapp_business_app',
                }),
          }

          let savedThreadId: string | null = null
          if (existingThread?.id) {
            const { data: updated } = await db
              .from('marketing_inbox_threads')
              .update({
                external_account_id:
                  phoneNumberId || existingThread.external_account_id || null,
                assigned_to_email: isBotCommand
                  ? null
                  : existingThread.assigned_to_email || null,
                last_message_preview: textBody.slice(0, 280),
                last_message_at: sentAtIso,
                unread_count: 0,
                status: 'open',
                metadata: nextMeta,
                updated_at: nowIso,
              })
              .eq('id', existingThread.id)
              .select('id')
              .single()
            savedThreadId = updated?.id || existingThread.id
          } else {
            const { data: inserted } = await db
              .from('marketing_inbox_threads')
              .upsert(
                {
                  organization_slug: orgSlug,
                  channel: 'whatsapp',
                  thread_type: 'dm',
                  external_thread_id: extThreadId,
                  external_account_id: phoneNumberId || null,
                  contact_id: recipientPhone,
                  contact_name: contactName,
                  contact_handle: contactHandle,
                  assigned_to_email: null,
                  last_message_preview: textBody.slice(0, 280),
                  last_message_at: sentAtIso,
                  unread_count: 0,
                  status: 'open',
                  metadata: nextMeta,
                  updated_at: nowIso,
                },
                { onConflict: 'organization_slug,channel,external_thread_id' }
              )
              .select('id')
              .single()
            savedThreadId = inserted?.id || null
          }

          if (savedThreadId) {
            await db.from('marketing_inbox_messages').upsert(
              {
                thread_id: savedThreadId,
                organization_slug: orgSlug,
                channel: 'whatsapp',
                external_message_id: String(echo.id || `wa-echo-${Date.now()}`),
                direction: 'outbound',
                sender_name: appHandlerLabel,
                sender_id: String(echo?.from || phoneNumberId || 'whatsapp-app'),
                body: textBody,
                sent_at: sentAtIso,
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

      // 3. Coexistence initial chat history sync (no AI auto-replies on historical messages)
      if (field === 'history') {
        const historyChunks: any[] = Array.isArray(value?.history) ? value.history : []
        for (const chunk of historyChunks) {
          const threads: any[] = Array.isArray(chunk?.threads) ? chunk.threads : []
          for (const t of threads) {
            const customerPhone = String(t?.id || '').trim()
            if (!customerPhone) continue

            const rawMsgs: any[] = Array.isArray(t?.messages) ? t.messages : []
            const parsedMsgs = rawMsgs
              .map((m) => {
                const bodyText = extractWhatsAppMessageBody(m)
                if (!bodyText) return null
                const isInbound = String(m?.from || '').trim() === customerPhone
                return {
                  external_message_id: String(
                    m?.id || `wa-hist-${customerPhone}-${m?.timestamp || Date.now()}`
                  ),
                  direction: (isInbound ? 'inbound' : 'outbound') as 'inbound' | 'outbound',
                  sender_name: isInbound
                    ? formatPhoneHandle(customerPhone)
                    : `${accountName} (WhatsApp App)`,
                  sender_id: m?.from ? String(m.from) : null,
                  body: bodyText,
                  sent_at: toIsoTimestamp(m?.timestamp),
                }
              })
              .filter(Boolean) as Array<{
              external_message_id: string
              direction: 'inbound' | 'outbound'
              sender_name: string
              sender_id: string | null
              body: string
              sent_at: string
            }>

            if (parsedMsgs.length === 0) continue

            parsedMsgs.sort(
              (a, b) => new Date(a.sent_at).getTime() - new Date(b.sent_at).getTime()
            )
            const latest = parsedMsgs[parsedMsgs.length - 1]
            const latestInbound = [...parsedMsgs]
              .reverse()
              .find((m) => m.direction === 'inbound')
            const contactHandle = formatPhoneHandle(customerPhone)
            const extThreadId = `wa-${customerPhone}`
            const nowIso = new Date().toISOString()

            const existingThread = await findExistingProfileThread(db, {
              organization_slug: orgSlug,
              channel: 'whatsapp',
              thread_type: 'dm',
              external_account_id: phoneNumberId || null,
              external_thread_id: extThreadId,
              contact_id: customerPhone,
              contact_handle: contactHandle,
              contact_name: contactHandle,
            })

            const existingMeta = ((existingThread?.metadata || {}) as Record<string, any>)
            const existingTs = existingThread
              ? new Date(existingThread.last_message_at).getTime()
              : 0
            const incomingTs = new Date(latest.sent_at).getTime()
            const incomingIsNewer = !existingThread || incomingTs >= existingTs

            const nextMeta: Record<string, any> = {
              ...existingMeta,
              phone_number_id: phoneNumberId || existingMeta.phone_number_id || null,
              waba_id: wabaId || existingMeta.waba_id || null,
              display_phone_number:
                resolvedDisplayPhone || existingMeta.display_phone_number || null,
              account_name: accountName,
              ...(latestInbound
                ? { last_inbound_at: latestInbound.sent_at }
                : {}),
              handler_mode: existingMeta.handler_mode || 'human',
            }

            let savedThreadId: string | null = null
            if (existingThread?.id) {
              const { data: updated } = await db
                .from('marketing_inbox_threads')
                .update({
                  external_account_id:
                    phoneNumberId || existingThread.external_account_id || null,
                  last_message_preview: incomingIsNewer
                    ? latest.body.slice(0, 280)
                    : existingThread.last_message_preview,
                  last_message_at: incomingIsNewer
                    ? latest.sent_at
                    : existingThread.last_message_at,
                  metadata: nextMeta,
                  updated_at: nowIso,
                })
                .eq('id', existingThread.id)
                .select('id')
                .single()
              savedThreadId = updated?.id || existingThread.id
            } else {
              const { data: inserted } = await db
                .from('marketing_inbox_threads')
                .upsert(
                  {
                    organization_slug: orgSlug,
                    channel: 'whatsapp',
                    thread_type: 'dm',
                    external_thread_id: extThreadId,
                    external_account_id: phoneNumberId || null,
                    contact_id: customerPhone,
                    contact_name: contactHandle,
                    contact_handle: contactHandle,
                    last_message_preview: latest.body.slice(0, 280),
                    last_message_at: latest.sent_at,
                    unread_count: 0,
                    status: 'open',
                    metadata: nextMeta,
                    updated_at: nowIso,
                  },
                  { onConflict: 'organization_slug,channel,external_thread_id' }
                )
                .select('id')
                .single()
              savedThreadId = inserted?.id || null
            }

            if (savedThreadId) {
              await db.from('marketing_inbox_messages').upsert(
                parsedMsgs.map((m) => ({
                  thread_id: savedThreadId,
                  organization_slug: orgSlug,
                  channel: 'whatsapp',
                  external_message_id: m.external_message_id,
                  direction: m.direction,
                  sender_name: m.sender_name,
                  sender_id: m.sender_id,
                  body: m.body,
                  sent_at: m.sent_at,
                  delivery_status: 'delivered',
                })),
                {
                  onConflict: 'organization_slug,channel,external_message_id',
                  ignoreDuplicates: true,
                }
              )
            }
          }
        }
      }
    }
  }
}
