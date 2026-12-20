import type { SupabaseClient } from '@supabase/supabase-js'
import { decryptToken, encryptToken } from '@/lib/social-crypto'
import { refreshYouTubeAccessToken, type SocialConnectionRow } from '@/lib/social-publishers'
import {
  sendWhatsAppTextMessage,
  sendWhatsAppRichMessage,
  sendWhatsAppReaction,
  type WhatsAppRichPayload,
} from '@/lib/whatsapp'

export type InboxChannel =
  | 'instagram'
  | 'facebook'
  | 'whatsapp'
  | 'youtube'
  | 'tiktok'
  | 'linkedin'
  | 'gmail'
  | 'outlook'

export interface InboxThreadRecord {
  id: string
  organization_slug: string
  channel: InboxChannel
  thread_type: 'dm' | 'comment' | 'email'
  external_thread_id: string
  external_account_id: string | null
  contact_id: string | null
  contact_name: string
  contact_handle: string | null
  contact_avatar_url: string | null
  post_reference_title: string | null
  post_reference_url: string | null
  last_message_preview: string
  last_message_at: string
  unread_count: number
  status: 'open' | 'resolved' | 'archived'
  assigned_to_email: string | null
  metadata: Record<string, any>
  created_at: string
  updated_at: string
}

export interface InboxMessageRecord {
  id: string
  thread_id: string
  organization_slug: string
  channel: InboxChannel
  external_message_id: string
  direction: 'inbound' | 'outbound'
  sender_name: string
  sender_id: string | null
  body: string
  media_url: string | null
  sent_at: string
  sent_by_email: string | null
  delivery_status: 'sent' | 'delivered' | 'failed' | 'local_only'
  error_message: string | null
  created_at: string
}

export interface ChannelSyncSummary {
  channel: InboxChannel
  accountName: string
  syncedThreads: number
  syncedMessages: number
  note?: string
}

export function normalizeProfileKey(value?: string | null): string {
  return String(value || '')
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
}

function isNumericId(value?: string | null): boolean {
  return /^\d{6,}$/.test(String(value || '').trim())
}

function threadTokens(t: {
  contact_id?: string | null
  contact_handle?: string | null
  contact_name?: string | null
}): string[] {
  const out = new Set<string>()
  const cid = normalizeProfileKey(t.contact_id)
  const handle = normalizeProfileKey(t.contact_handle)
  const name = normalizeProfileKey(t.contact_name)
  if (cid) out.add(cid)
  if (handle) out.add(handle)
  // Also allow matching bare username stored in contact_name (e.g. "cheryl_cilla" or "@cheryl_cilla")
  if (name && !name.includes(' ') && name.length >= 3) out.add(name)
  return Array.from(out)
}

/**
 * Finds an existing thread belonging to the SAME profile on the same org + channel + account
 * so all past and future DMs, comments, and emails for one profile stay inside ONE single thread.
 */
export async function findExistingProfileThread(
  db: SupabaseClient,
  input: {
    organization_slug: string
    channel: InboxChannel
    thread_type?: 'dm' | 'comment' | 'email'
    external_account_id?: string | null
    external_thread_id?: string | null
    contact_id?: string | null
    contact_handle?: string | null
    contact_name?: string | null
  }
): Promise<InboxThreadRecord | null> {
  // 1. Exact external_thread_id match first
  if (input.external_thread_id) {
    const { data: exact } = await db
      .from('marketing_inbox_threads')
      .select('*')
      .eq('organization_slug', input.organization_slug)
      .eq('channel', input.channel)
      .eq('external_thread_id', input.external_thread_id)
      .maybeSingle()
    if (exact) return exact as InboxThreadRecord
  }

  // Comments stay separated into their own comment threads (never merged into DMs)
  if (input.thread_type === 'comment') {
    return null
  }

  // 2. Same-profile lookup within the same org + channel (+ same thread_type & page/account)
  let query = db
    .from('marketing_inbox_threads')
    .select('*')
    .eq('organization_slug', input.organization_slug)
    .eq('channel', input.channel)
    .order('last_message_at', { ascending: false })
    .limit(200)

  if (input.thread_type) {
    query = query.eq('thread_type', input.thread_type)
  }
  if (input.external_account_id) {
    query = query.eq('external_account_id', input.external_account_id)
  }

  const { data: candidates } = await query
  const rows = (candidates || []) as InboxThreadRecord[]
  if (rows.length === 0) return null

  const incomingTokens = new Set(threadTokens(input))
  if (incomingTokens.size === 0) return null

  const matches = rows.filter((row) => {
    const rowToks = threadTokens(row)
    return rowToks.some((tok) => incomingTokens.has(tok))
  })

  if (matches.length === 0) return null
  // Prefer an existing DM/email thread over a comment-only thread so replies work seamlessly
  return (
    matches.find((m) => m.thread_type === 'dm' || m.thread_type === 'email') || matches[0]
  )
}

/**
 * Automatically merges any legacy duplicate rows belonging to the exact same profile
 * on the same channel + connected account into ONE unified conversation thread.
 */
export async function consolidateDuplicateProfileThreads(
  db: SupabaseClient,
  orgSlug: string
): Promise<number> {
  const { data: allRows } = await db
    .from('marketing_inbox_threads')
    .select('*')
    .eq('organization_slug', orgSlug)
    .order('last_message_at', { ascending: false })
    .limit(300)

  const rows = (allRows || []) as InboxThreadRecord[]
  if (rows.length < 2) return 0

  // Union-find clustering per (channel, external_account_id) by shared profile tokens
  const parent = rows.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  const union = (a: number, b: number) => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent[rb] = ra
  }

  const tokenOwner = new Map<string, number>()
  rows.forEach((row, idx) => {
    // Keep comment threads separate from DMs and from each other
    if (row.thread_type === 'comment') return
    const scope = `${row.channel}|${row.thread_type}|${row.external_account_id || ''}`
    for (const tok of threadTokens(row)) {
      const key = `${scope}|${tok}`
      const existingIdx = tokenOwner.get(key)
      if (existingIdx !== undefined) {
        union(existingIdx, idx)
      } else {
        tokenOwner.set(key, idx)
      }
    }
  })

  const groups = new Map<number, InboxThreadRecord[]>()
  rows.forEach((row, idx) => {
    const root = find(idx)
    const list = groups.get(root) || []
    list.push(row)
    groups.set(root, list)
  })

  let mergedCount = 0
  for (const group of groups.values()) {
    if (group.length <= 1) continue

    // Pick canonical winner: prefer dm/email over comment, numeric contact_id, and newest last_message_at
    const sorted = [...group].sort((a, b) => {
      const aDm = a.thread_type === 'dm' || a.thread_type === 'email' ? 1 : 0
      const bDm = b.thread_type === 'dm' || b.thread_type === 'email' ? 1 : 0
      if (bDm !== aDm) return bDm - aDm
      const aNum = isNumericId(a.contact_id) ? 1 : 0
      const bNum = isNumericId(b.contact_id) ? 1 : 0
      if (bNum !== aNum) return bNum - aNum
      return new Date(b.last_message_at).getTime() - new Date(a.last_message_at).getTime()
    })

    const winner = sorted[0]
    const duplicates = sorted.slice(1)

    // Combine metadata, keep freshest preview/timestamp, strongest contact fields
    let mergedMeta: Record<string, any> = {}
    let newestTime = new Date(winner.last_message_at).getTime()
    let newestPreview = winner.last_message_preview
    let newestIso = winner.last_message_at
    let bestContactId = winner.contact_id
    let bestContactName = winner.contact_name
    let bestContactHandle = winner.contact_handle
    let bestAvatar = winner.contact_avatar_url
    let totalUnread = Number(winner.unread_count || 0)

    for (const row of [...duplicates].reverse().concat([winner])) {
      mergedMeta = { ...mergedMeta, ...(row.metadata || {}) }
      const ts = new Date(row.last_message_at).getTime()
      if (ts > newestTime) {
        newestTime = ts
        newestIso = row.last_message_at
        newestPreview = row.last_message_preview
      }
      if (!isNumericId(bestContactId) && isNumericId(row.contact_id)) {
        bestContactId = row.contact_id
      }
      if (!bestContactHandle && row.contact_handle) bestContactHandle = row.contact_handle
      if (!bestAvatar && row.contact_avatar_url) bestAvatar = row.contact_avatar_url
      if (
        row.contact_name &&
        !/^(Instagram|Messenger|Facebook)\s+User/i.test(row.contact_name) &&
        (/^(Instagram|Messenger|Facebook)\s+User/i.test(bestContactName) || !bestContactName)
      ) {
        bestContactName = row.contact_name
      }
    }
    for (const dup of duplicates) {
      totalUnread += Number(dup.unread_count || 0)
    }

    // Re-point all messages from duplicate threads onto the canonical winner thread
    const dupIds = duplicates.map((d) => d.id)
    await db
      .from('marketing_inbox_messages')
      .update({ thread_id: winner.id })
      .in('thread_id', dupIds)

    await db
      .from('marketing_inbox_threads')
      .update({
        contact_id: bestContactId,
        contact_name: bestContactName,
        contact_handle: bestContactHandle,
        contact_avatar_url: bestAvatar,
        last_message_preview: newestPreview,
        last_message_at: newestIso,
        unread_count: totalUnread,
        metadata: mergedMeta,
        updated_at: new Date().toISOString(),
      })
      .eq('id', winner.id)

    await db.from('marketing_inbox_threads').delete().in('id', dupIds)
    mergedCount += dupIds.length
  }

  return mergedCount
}

async function upsertThreadWithMessages(
  db: SupabaseClient,
  threadInput: {
    organization_slug: string
    channel: InboxChannel
    thread_type: 'dm' | 'comment' | 'email'
    external_thread_id: string
    external_account_id?: string | null
    contact_id?: string | null
    contact_name: string
    contact_handle?: string | null
    contact_avatar_url?: string | null
    post_reference_title?: string | null
    post_reference_url?: string | null
    metadata?: Record<string, any>
  },
  messages: Array<{
    external_message_id: string
    direction: 'inbound' | 'outbound'
    sender_name: string
    sender_id?: string | null
    body: string
    media_url?: string | null
    sent_at: string
  }>
): Promise<{ threadId: string | null; insertedMessages: number }> {
  if (messages.length === 0) return { threadId: null, insertedMessages: 0 }

  const sorted = [...messages].sort(
    (a, b) => new Date(a.sent_at).getTime() - new Date(b.sent_at).getTime()
  )
  const latest = sorted[sorted.length - 1]
  const nowIso = new Date().toISOString()

  // Match an existing thread for the SAME profile & thread_type on this account
  const existingThread = await findExistingProfileThread(db, {
    organization_slug: threadInput.organization_slug,
    channel: threadInput.channel,
    thread_type: threadInput.thread_type,
    external_account_id: threadInput.external_account_id || null,
    external_thread_id: threadInput.external_thread_id,
    contact_id: threadInput.contact_id || null,
    contact_handle: threadInput.contact_handle || null,
    contact_name: threadInput.contact_name,
  })

  const latestTs = new Date(latest.sent_at).getTime()
  const existingTs = existingThread ? new Date(existingThread.last_message_at).getTime() : 0
  const incomingIsNewer = !existingThread || latestTs >= existingTs

  const hasNewInbound =
    latest.direction === 'inbound' &&
    (!existingThread || latestTs > existingTs)

  const nextUnread = existingThread
    ? hasNewInbound
      ? Number(existingThread.unread_count || 0) + 1
      : Number(existingThread.unread_count || 0)
    : latest.direction === 'inbound'
    ? 1
    : 0

  // Preserve existing AI/Human handler metadata; default new chats to AI-first ('ai'),
  // and immediately flag 'request_human' if the latest inbound message asks for a human!
  const existingMeta = ((existingThread as any)?.metadata || {}) as Record<string, any>
  const currentHandlerMode = String(existingMeta.handler_mode || 'ai')
  const asksForHuman =
    hasNewInbound &&
    /\b(speak|talk|chat|connect|transfer)\s+(to|with)\s+(a\s+)?(human|person|agent|rep|representative|someone|staff|manager|owner|real\s+person)\b|\b(real\s+person|live\s+agent|human\s+agent|human\s+please|need\s+a\s+human|want\s+a\s+human|customer\s+care|call\s+me|not\s+a\s+bot)\b/i.test(
      latest.body
    )

  const mergedMetadata: Record<string, any> = {
    ...existingMeta,
    ...(threadInput.metadata || {}),
    handler_mode:
      currentHandlerMode === 'human'
        ? 'human'
        : asksForHuman
        ? 'request_human'
        : currentHandlerMode || 'ai',
    ...(asksForHuman && currentHandlerMode !== 'human'
      ? { human_requested_reason: 'Client requested a human agent.' }
      : {}),
  }

  // Keep DM/email type and numeric DM contact_id intact when merging a comment from the same profile
  const resolvedThreadType: 'dm' | 'comment' | 'email' =
    existingThread?.thread_type === 'dm' || threadInput.thread_type === 'dm'
      ? 'dm'
      : existingThread?.thread_type === 'email' || threadInput.thread_type === 'email'
      ? 'email'
      : 'comment'

  const resolvedContactId =
    existingThread && isNumericId(existingThread.contact_id) && !isNumericId(threadInput.contact_id)
      ? existingThread.contact_id
      : threadInput.contact_id || existingThread?.contact_id || null

  const resolvedContactName =
    threadInput.contact_name && !/^(Instagram|Messenger|Facebook)\s+User/i.test(threadInput.contact_name)
      ? threadInput.contact_name
      : existingThread?.contact_name || threadInput.contact_name || 'Social User'

  let savedThreadId: string | null = null

  if (existingThread?.id) {
    const { data: updated, error: updErr } = await db
      .from('marketing_inbox_threads')
      .update({
        thread_type: resolvedThreadType,
        external_account_id: threadInput.external_account_id || existingThread.external_account_id,
        contact_id: resolvedContactId,
        contact_name: resolvedContactName,
        contact_handle: threadInput.contact_handle || existingThread.contact_handle || null,
        contact_avatar_url:
          threadInput.contact_avatar_url || existingThread.contact_avatar_url || null,
        post_reference_title:
          threadInput.post_reference_title || existingThread.post_reference_title || null,
        post_reference_url:
          threadInput.post_reference_url || existingThread.post_reference_url || null,
        last_message_preview: incomingIsNewer
          ? latest.body.slice(0, 280)
          : existingThread.last_message_preview,
        last_message_at: incomingIsNewer ? latest.sent_at : existingThread.last_message_at,
        unread_count: nextUnread,
        metadata: mergedMetadata,
        updated_at: nowIso,
      })
      .eq('id', existingThread.id)
      .select('id')
      .single()

    if (updErr) {
      console.warn('[Social Inbox] Thread update failed:', updErr.message)
      return { threadId: null, insertedMessages: 0 }
    }
    savedThreadId = updated?.id || existingThread.id
  } else {
    const { data: savedThread, error: threadErr } = await db
      .from('marketing_inbox_threads')
      .upsert(
        {
          organization_slug: threadInput.organization_slug,
          channel: threadInput.channel,
          thread_type: resolvedThreadType,
          external_thread_id: threadInput.external_thread_id,
          external_account_id: threadInput.external_account_id || null,
          contact_id: resolvedContactId,
          contact_name: resolvedContactName,
          contact_handle: threadInput.contact_handle || null,
          contact_avatar_url: threadInput.contact_avatar_url || null,
          post_reference_title: threadInput.post_reference_title || null,
          post_reference_url: threadInput.post_reference_url || null,
          last_message_preview: latest.body.slice(0, 280),
          last_message_at: latest.sent_at,
          unread_count: nextUnread,
          metadata: mergedMetadata,
          updated_at: nowIso,
        },
        { onConflict: 'organization_slug,channel,external_thread_id' }
      )
      .select('id')
      .single()

    if (threadErr || !savedThread?.id) {
      console.warn('[Social Inbox] Thread upsert failed:', threadErr?.message)
      return { threadId: null, insertedMessages: 0 }
    }
    savedThreadId = savedThread.id
  }

  const rows = sorted.map((m) => ({
    thread_id: savedThreadId,
    organization_slug: threadInput.organization_slug,
    channel: threadInput.channel,
    external_message_id: m.external_message_id,
    direction: m.direction,
    sender_name: m.sender_name || 'User',
    sender_id: m.sender_id || null,
    body: m.body,
    media_url: m.media_url || null,
    sent_at: m.sent_at,
    delivery_status: 'delivered',
  }))

  const { error: msgErr } = await db
    .from('marketing_inbox_messages')
    .upsert(rows, {
      onConflict: 'organization_slug,channel,external_message_id',
      ignoreDuplicates: true,
    })

  if (msgErr) {
    console.warn('[Social Inbox] Messages upsert warning:', msgErr.message)
  }

  // Re-home any previously merged comments into their dedicated comment thread
  if (threadInput.thread_type === 'comment' && rows.length > 0) {
    await db
      .from('marketing_inbox_messages')
      .update({ thread_id: savedThreadId })
      .eq('organization_slug', threadInput.organization_slug)
      .eq('channel', threadInput.channel)
      .in(
        'external_message_id',
        rows.map((r) => r.external_message_id)
      )
      .neq('thread_id', savedThreadId)
  }

  return { threadId: savedThreadId, insertedMessages: rows.length }
}

/**
 * Syncs live comments & DMs from connected Facebook, Instagram, and YouTube channels.
 */
export async function syncOrganizationInbox(
  db: SupabaseClient,
  orgSlug: string
): Promise<{
  syncedThreads: number
  syncedMessages: number
  channelResults: ChannelSyncSummary[]
}> {
  const { data: connections } = await db
    .from('marketing_social_connections')
    .select('*')
    .eq('organization_slug', orgSlug)
    .eq('status', 'connected')

  const activeConns = (connections || []) as SocialConnectionRow[]
  const channelResults: ChannelSyncSummary[] = []
  let totalThreads = 0
  let totalMessages = 0

  // 1. ALL CONNECTED FACEBOOK PAGES (supports multiple pages per organization!)
  const fbConns = activeConns.filter((c) => c.channel === 'facebook')
  for (const fbConn of fbConns) {
    const summary: ChannelSyncSummary = {
      channel: 'facebook',
      accountName: fbConn.account_name,
      syncedThreads: 0,
      syncedMessages: 0,
    }
    const notes: string[] = []
    try {
      const pageToken = decryptToken(fbConn.access_token_enc)
      if (!pageToken) {
        throw new Error('Reconnect Facebook in Connect menu to refresh access token.')
      }
      const pageId = fbConn.account_id

      // 1a. Facebook Page Messenger Conversations (requires pages_messaging)
      const dmRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(
          pageId
        )}/conversations?fields=id,updated_time,participants,messages.limit(20){id,message,from,created_time}&limit=20&access_token=${encodeURIComponent(
          pageToken
        )}`,
        { cache: 'no-store' }
      )
      const dmJson = await dmRes.json().catch(() => ({}))
      if (dmRes.ok && Array.isArray(dmJson.data)) {
        for (const conv of dmJson.data) {
          const participants: any[] = conv?.participants?.data || []
          const other = participants.find((p) => String(p.id) !== String(pageId)) || participants[0]
          const rawMsgs: any[] = conv?.messages?.data || []
          const parsedMsgs = rawMsgs
            .filter((m) => Boolean(m.message))
            .map((m) => ({
              external_message_id: String(m.id),
              direction: (String(m?.from?.id) === String(pageId) ? 'outbound' : 'inbound') as
                | 'inbound'
                | 'outbound',
              sender_name: String(m?.from?.name || other?.name || 'Facebook User'),
              sender_id: m?.from?.id ? String(m.from.id) : null,
              body: String(m.message),
              sent_at: m.created_time || conv.updated_time || new Date().toISOString(),
            }))

          if (parsedMsgs.length > 0) {
            const res = await upsertThreadWithMessages(
              db,
              {
                organization_slug: orgSlug,
                channel: 'facebook',
                thread_type: 'dm',
                external_thread_id: `fb-dm-${pageId}-${other?.id || conv.id}`,
                external_account_id: pageId,
                contact_id: other?.id ? String(other.id) : null,
                contact_name: String(other?.name || 'Messenger Contact'),
                metadata: {
                  conversation_id: conv.id,
                  page_id: pageId,
                  account_name: fbConn.account_name,
                },
              },
              parsedMsgs
            )
            if (res.threadId) {
              summary.syncedThreads += 1
              summary.syncedMessages += res.insertedMessages
            }
          }
        }
      } else if (dmJson?.error?.message) {
        notes.push('Messenger DMs need pages_messaging permission')
      }

      // 1b. Facebook Page Post Comments
      const postsRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(
          pageId
        )}/posts?fields=id,message,permalink_url,comments.limit(15){id,message,from,created_time,comments.limit(10){id,message,from,created_time}}&limit=10&access_token=${encodeURIComponent(
          pageToken
        )}`,
        { cache: 'no-store' }
      )
      const postsJson = await postsRes.json().catch(() => ({}))
      if (postsRes.ok && Array.isArray(postsJson.data)) {
        for (const post of postsJson.data) {
          const comments: any[] = post?.comments?.data || []
          for (const comment of comments) {
            if (!comment.message) continue
            const msgs = [
              {
                external_message_id: String(comment.id),
                direction: (String(comment?.from?.id) === String(pageId)
                  ? 'outbound'
                  : 'inbound') as 'inbound' | 'outbound',
                sender_name: String(comment?.from?.name || 'Facebook Follower'),
                sender_id: comment?.from?.id ? String(comment.from.id) : null,
                body: String(comment.message),
                sent_at: comment.created_time || new Date().toISOString(),
              },
              ...((comment?.comments?.data || []) as any[])
                .filter((r) => Boolean(r.message))
                .map((r) => ({
                  external_message_id: String(r.id),
                  direction: (String(r?.from?.id) === String(pageId)
                    ? 'outbound'
                    : 'inbound') as 'inbound' | 'outbound',
                  sender_name: String(r?.from?.name || 'Facebook User'),
                  sender_id: r?.from?.id ? String(r.from.id) : null,
                  body: String(r.message),
                  sent_at: r.created_time || new Date().toISOString(),
                })),
            ]

            const res = await upsertThreadWithMessages(
              db,
              {
                organization_slug: orgSlug,
                channel: 'facebook',
                thread_type: 'comment',
                external_thread_id: `fb-comment-${comment.id}`,
                external_account_id: pageId,
                contact_id: comment?.from?.id ? String(comment.from.id) : null,
                contact_name: String(comment?.from?.name || 'Facebook Follower'),
                post_reference_title: String(post.message || 'Facebook Post').slice(0, 120),
                post_reference_url: post.permalink_url || null,
                metadata: {
                  comment_id: comment.id,
                  post_id: post.id,
                  page_id: pageId,
                  account_name: fbConn.account_name,
                },
              },
              msgs
            )
            if (res.threadId) {
              summary.syncedThreads += 1
              summary.syncedMessages += res.insertedMessages
            }
          }
        }
      }
    } catch (err: any) {
      notes.push(err?.message || 'Could not sync Facebook Page')
    }
    if (notes.length > 0) summary.note = notes.join(' · ')
    totalThreads += summary.syncedThreads
    totalMessages += summary.syncedMessages
    channelResults.push(summary)
  }

  // 2. ALL CONNECTED INSTAGRAM BUSINESS ACCOUNTS (supports multiple IG pages!)
  const igConns = activeConns.filter((c) => c.channel === 'instagram')
  for (const igConn of igConns) {
    const summary: ChannelSyncSummary = {
      channel: 'instagram',
      accountName: igConn.account_handle || igConn.account_name,
      syncedThreads: 0,
      syncedMessages: 0,
    }
    const notes: string[] = []
    try {
      const token = decryptToken(igConn.access_token_enc)
      if (!token) {
        throw new Error('Reconnect Instagram via Connect to refresh access token.')
      }
      const igId = igConn.account_id
      const isDirectIgLogin = (igConn.metadata as any)?.auth_method === 'instagram_login'
      const linkedPageId = String(
        (igConn.metadata as any)?.linked_fb_page_id ||
          (igConn.metadata as any)?.page_id ||
          (!isDirectIgLogin ? fbConns[0]?.account_id : '') ||
          ''
      ).trim()
      const matchedFb = !isDirectIgLogin
        ? fbConns.find((f) => String(f.account_id) === linkedPageId)
        : undefined
      const dmToken = matchedFb?.access_token_enc
        ? decryptToken(matchedFb.access_token_enc) || token
        : token

      // 2a. Instagram DMs (supports BOTH Direct Instagram Login via graph.instagram.com AND Facebook-linked Pages!)
      const dmEndpoint = isDirectIgLogin
        ? `https://graph.instagram.com/v21.0/me/conversations?fields=id,updated_time,participants,messages.limit(20){id,message,from,to,created_time}&limit=20&access_token=${encodeURIComponent(
            token
          )}`
        : linkedPageId
        ? `https://graph.facebook.com/v21.0/${encodeURIComponent(
            linkedPageId
          )}/conversations?platform=instagram&fields=id,updated_time,participants,messages.limit(20){id,message,from,to,created_time}&limit=20&access_token=${encodeURIComponent(
            dmToken
          )}`
        : null

      if (dmEndpoint) {
        const igDmRes = await fetch(dmEndpoint, { cache: 'no-store' })
        const igDmJson = await igDmRes.json().catch(() => ({}))
        if (igDmRes.ok && Array.isArray(igDmJson.data)) {
          const ownHandle = (igConn.account_handle || '').replace(/^@/, '').toLowerCase()
          const appScopedId = String((igConn.metadata as any)?.app_scoped_id || '')
          for (const conv of igDmJson.data) {
            const participants: any[] = conv?.participants?.data || []
            const other =
              participants.find(
                (p) =>
                  String(p.id) !== String(igId) &&
                  String(p.id) !== appScopedId &&
                  String(p.id) !== String(linkedPageId) &&
                  (!ownHandle || String(p.username || '').toLowerCase() !== ownHandle)
              ) || participants[0]
            const rawMsgs: any[] = conv?.messages?.data || []
            const parsedMsgs = rawMsgs
              .filter((m) => Boolean(m.message))
              .map((m) => {
                const fromId = String(m?.from?.id || '')
                const fromUser = String(m?.from?.username || '').toLowerCase()
                const isOutbound =
                  fromId === String(igId) ||
                  (Boolean(appScopedId) && fromId === appScopedId) ||
                  (Boolean(linkedPageId) && fromId === String(linkedPageId)) ||
                  (Boolean(ownHandle) && fromUser === ownHandle)
                return {
                  external_message_id: String(m.id),
                  direction: (isOutbound ? 'outbound' : 'inbound') as 'inbound' | 'outbound',
                  sender_name: String(
                    m?.from?.username || m?.from?.name || other?.username || 'Instagram User'
                  ),
                  sender_id: fromId || null,
                  body: String(m.message),
                  sent_at: m.created_time || conv.updated_time || new Date().toISOString(),
                }
              })

            if (parsedMsgs.length > 0) {
              const res = await upsertThreadWithMessages(
                db,
                {
                  organization_slug: orgSlug,
                  channel: 'instagram',
                  thread_type: 'dm',
                  external_thread_id: `ig-dm-${igId}-${other?.id || conv.id}`,
                  external_account_id: igId,
                  contact_id: other?.id ? String(other.id) : null,
                  contact_name: String(other?.name || other?.username || 'Instagram Contact'),
                  contact_handle: other?.username ? `@${other.username}` : null,
                  metadata: {
                    conversation_id: conv.id,
                    ig_id: igId,
                    auth_method: isDirectIgLogin ? 'instagram_login' : 'facebook_login',
                    ...(linkedPageId ? { page_id: linkedPageId, linked_fb_page_id: linkedPageId } : {}),
                    account_name: igConn.account_handle || igConn.account_name,
                  },
                },
                parsedMsgs
              )
              if (res.threadId) {
                summary.syncedThreads += 1
                summary.syncedMessages += res.insertedMessages
              }
            }
          }
        } else if (igDmJson?.error?.message) {
          notes.push(`Reconnect via Connect menu for IG DMs (${igDmJson.error.message})`)
        }
      }

      // 2b. Instagram Media Comments
      const mediaUrl = isDirectIgLogin
        ? `https://graph.instagram.com/v21.0/me/media?fields=id,caption,permalink,comments.limit(15){id,text,username,timestamp,replies.limit(10){id,text,username,timestamp}}&limit=10&access_token=${encodeURIComponent(
            token
          )}`
        : `https://graph.facebook.com/v21.0/${encodeURIComponent(
            igId
          )}/media?fields=id,caption,permalink,comments.limit(15){id,text,username,timestamp,replies.limit(10){id,text,username,timestamp}}&limit=10&access_token=${encodeURIComponent(
            token
          )}`
      const mediaRes = await fetch(mediaUrl, { cache: 'no-store' })
      const mediaJson = await mediaRes.json().catch(() => ({}))
      if (mediaRes.ok && Array.isArray(mediaJson.data)) {
        const ownHandle = (igConn.account_handle || '').replace(/^@/, '').toLowerCase()
        for (const item of mediaJson.data) {
          const comments: any[] = item?.comments?.data || []
          for (const c of comments) {
            if (!c.text) continue
            const authorUser = String(c.username || 'instagram_user')
            const msgs = [
              {
                external_message_id: String(c.id),
                direction: (ownHandle && authorUser.toLowerCase() === ownHandle
                  ? 'outbound'
                  : 'inbound') as 'inbound' | 'outbound',
                sender_name: `@${authorUser}`,
                sender_id: authorUser,
                body: String(c.text),
                sent_at: c.timestamp || new Date().toISOString(),
              },
              ...((c?.replies?.data || []) as any[])
                .filter((r) => Boolean(r.text))
                .map((r) => {
                  const rUser = String(r.username || 'instagram_user')
                  return {
                    external_message_id: String(r.id),
                    direction: (ownHandle && rUser.toLowerCase() === ownHandle
                      ? 'outbound'
                      : 'inbound') as 'inbound' | 'outbound',
                    sender_name: `@${rUser}`,
                    sender_id: rUser,
                    body: String(r.text),
                    sent_at: r.timestamp || new Date().toISOString(),
                  }
                }),
            ]

            const res = await upsertThreadWithMessages(
              db,
              {
                organization_slug: orgSlug,
                channel: 'instagram',
                thread_type: 'comment',
                external_thread_id: `ig-comment-${c.id}`,
                external_account_id: igId,
                contact_id: authorUser,
                contact_name: `@${authorUser}`,
                contact_handle: `@${authorUser}`,
                post_reference_title: String(item.caption || 'Instagram Post').slice(0, 120),
                post_reference_url: item.permalink || null,
                metadata: {
                  comment_id: c.id,
                  media_id: item.id,
                  ig_id: igId,
                  account_name: igConn.account_handle || igConn.account_name,
                },
              },
              msgs
            )
            if (res.threadId) {
              summary.syncedThreads += 1
              summary.syncedMessages += res.insertedMessages
            }
          }
        }
      } else if (mediaJson?.error?.message) {
        notes.push('Instagram Comments need instagram_manage_comments permission')
      }
    } catch (err: any) {
      notes.push(err?.message || 'Could not sync Instagram')
    }
    if (notes.length > 0) summary.note = notes.join(' · ')
    totalThreads += summary.syncedThreads
    totalMessages += summary.syncedMessages
    channelResults.push(summary)
  }

  // 3. ALL CONNECTED YOUTUBE CHANNELS (supports multiple YouTube channels!)
  const ytConns = activeConns.filter((c) => c.channel === 'youtube')
  for (const ytConn of ytConns) {
    const summary: ChannelSyncSummary = {
      channel: 'youtube',
      accountName: ytConn.account_name,
      syncedThreads: 0,
      syncedMessages: 0,
    }
    try {
      const accessToken = await refreshYouTubeAccessToken(ytConn, db)
      if (!accessToken) {
        summary.note = 'Reconnect YouTube via Connect menu to refresh token.'
      } else {
        const ytUrl = new URL('https://www.googleapis.com/youtube/v3/commentThreads')
        ytUrl.searchParams.set('part', 'snippet,replies')
        ytUrl.searchParams.set('allThreadsRelatedToChannelId', ytConn.account_id)
        ytUrl.searchParams.set('maxResults', '25')
        ytUrl.searchParams.set('textFormat', 'plainText')

        const ytRes = await fetch(ytUrl.toString(), {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: 'no-store',
        })
        const ytJson = await ytRes.json().catch(() => ({}))
        if (ytRes.ok && Array.isArray(ytJson.items)) {
          for (const item of ytJson.items) {
            const top = item?.snippet?.topLevelComment
            const topSnippet = top?.snippet
            if (!top?.id || !topSnippet?.textDisplay) continue

            const videoId = String(item?.snippet?.videoId || topSnippet.videoId || '')
            const msgs = [
              {
                external_message_id: String(top.id),
                direction: (String(topSnippet?.authorChannelId?.value || '') ===
                String(ytConn.account_id)
                  ? 'outbound'
                  : 'inbound') as 'inbound' | 'outbound',
                sender_name: String(topSnippet.authorDisplayName || 'YouTube Viewer'),
                sender_id: topSnippet?.authorChannelId?.value || null,
                body: String(topSnippet.textDisplay),
                sent_at: topSnippet.publishedAt || new Date().toISOString(),
              },
              ...((item?.replies?.comments || []) as any[])
                .filter((r) => Boolean(r?.snippet?.textDisplay))
                .map((r) => ({
                  external_message_id: String(r.id),
                  direction: (String(r?.snippet?.authorChannelId?.value || '') ===
                  String(ytConn.account_id)
                    ? 'outbound'
                    : 'inbound') as 'inbound' | 'outbound',
                  sender_name: String(r.snippet.authorDisplayName || 'YouTube User'),
                  sender_id: r?.snippet?.authorChannelId?.value || null,
                  body: String(r.snippet.textDisplay),
                  sent_at: r.snippet.publishedAt || new Date().toISOString(),
                })),
            ]

            const res = await upsertThreadWithMessages(
              db,
              {
                organization_slug: orgSlug,
                channel: 'youtube',
                thread_type: 'comment',
                external_thread_id: `yt-thread-${item.id}`,
                external_account_id: ytConn.account_id,
                contact_id: topSnippet?.authorChannelId?.value || null,
                contact_name: String(topSnippet.authorDisplayName || 'YouTube Viewer'),
                contact_avatar_url: topSnippet.authorProfileImageUrl || null,
                post_reference_title: videoId ? `YouTube Video (${videoId})` : 'YouTube Video',
                post_reference_url: videoId ? `https://www.youtube.com/watch?v=${videoId}` : null,
                metadata: {
                  parent_comment_id: top.id,
                  video_id: videoId,
                  channel_id: ytConn.account_id,
                  account_name: ytConn.account_handle || ytConn.account_name,
                },
              },
              msgs
            )
            if (res.threadId) {
              summary.syncedThreads += 1
              summary.syncedMessages += res.insertedMessages
            }
          }
        } else if (ytJson?.error?.message) {
          summary.note = ytJson.error.message
        }
      }
    } catch (err: any) {
      summary.note = err?.message || 'Could not sync YouTube comments'
    }
    totalThreads += summary.syncedThreads
    totalMessages += summary.syncedMessages
    channelResults.push(summary)
  }

  // 4. ALL CONNECTED GMAIL / GOOGLE WORKSPACE ACCOUNTS (multi-mailbox safe!)
  const gmailConns = activeConns.filter((c) => c.channel === 'gmail')
  for (const gmailConn of gmailConns) {
    const summary: ChannelSyncSummary = {
      channel: 'gmail',
      accountName: gmailConn.account_handle || gmailConn.account_name,
      syncedThreads: 0,
      syncedMessages: 0,
    }
    try {
      const accessToken = await refreshGmailAccessToken(gmailConn, db)
      if (!accessToken) {
        summary.note = 'Reconnect Gmail via + Connect to refresh access.'
      } else {
        const myEmail = String(gmailConn.account_handle || gmailConn.account_id || '')
          .trim()
          .toLowerCase()
        const sendAsAliases = await fetchGmailSendAsAliases(accessToken, myEmail)
        const ownEmails = new Set<string>(
          [myEmail, ...sendAsAliases.map((a) => a.email)].filter(Boolean)
        )
        const customLabelMap = new Map<string, string>()
        try {
          const labelsRes = await fetch(
            'https://gmail.googleapis.com/gmail/v1/users/me/labels',
            { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
          )
          if (labelsRes.ok) {
            const labelsJson = await labelsRes.json().catch(() => ({}))
            const labelList: any[] = Array.isArray(labelsJson?.labels) ? labelsJson.labels : []
            for (const l of labelList) {
              if (l?.type === 'user' && l?.id && l?.name) {
                customLabelMap.set(String(l.id), String(l.name))
              }
            }
          }
        } catch {
          // Graceful fallback: continue syncing without custom label names
        }

        const [inboxListRes, otherListRes] = await Promise.all([
          fetch(
            'https://gmail.googleapis.com/gmail/v1/users/me/threads?maxResults=30&q=in:inbox',
            { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
          ),
          fetch(
            'https://gmail.googleapis.com/gmail/v1/users/me/threads?maxResults=15&includeSpamTrash=true&q=in:sent%20OR%20in:drafts%20OR%20is:starred%20OR%20in:spam%20OR%20in:trash',
            { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
          ),
        ])
        const inboxListJson = await inboxListRes.json().catch(() => ({}))
        const otherListJson = await otherListRes.json().catch(() => ({}))
        if (!inboxListRes.ok && !otherListRes.ok) {
          summary.note =
            inboxListJson?.error?.message ||
            otherListJson?.error?.message ||
            'Could not list Gmail threads.'
        } else {
          const threadIdSet = new Set<string>()
          for (const t of Array.isArray(inboxListJson?.threads) ? inboxListJson.threads : []) {
            if (t?.id) threadIdSet.add(String(t.id))
          }
          for (const t of Array.isArray(otherListJson?.threads) ? otherListJson.threads : []) {
            if (t?.id) threadIdSet.add(String(t.id))
          }
          const threadIds = Array.from(threadIdSet).slice(0, 45)

          for (let i = 0; i < threadIds.length; i += 8) {
            const batch = threadIds.slice(i, i + 8)
            const details = await Promise.all(
              batch.map(async (tid) => {
                const r = await fetch(
                  `https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(
                    tid
                  )}?format=full`,
                  { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
                ).catch(() => null)
                if (!r || !r.ok) return null
                return r.json().catch(() => null)
              })
            )

            for (const tData of details) {
              if (!tData?.id || !Array.isArray(tData.messages) || tData.messages.length === 0) {
                continue
              }
              let subject = '(No subject)'
              let contactName = 'Email Contact'
              let contactEmail = ''
              let lastMessageIdHeader = ''

              const parsedMsgs: Array<{
                external_message_id: string
                direction: 'inbound' | 'outbound'
                sender_name: string
                sender_id?: string | null
                body: string
                sent_at: string
              }> = []

              for (const m of tData.messages) {
                const headers: any[] = m?.payload?.headers || []
                const fromRaw = getEmailHeader(headers, 'From')
                const toRaw = getEmailHeader(headers, 'To')
                const subjRaw = getEmailHeader(headers, 'Subject')
                const msgIdHeader = getEmailHeader(headers, 'Message-ID')
                if (subjRaw && subject === '(No subject)') subject = subjRaw
                if (msgIdHeader) lastMessageIdHeader = msgIdHeader

                const fromParsed = parseEmailAddress(fromRaw)
                const toParsed = parseEmailAddress(toRaw)
                const isOutbound =
                  Boolean(fromParsed.email) && ownEmails.has(fromParsed.email.toLowerCase())

                if (!isOutbound && fromParsed.email) {
                  contactName = fromParsed.name || fromParsed.email
                  contactEmail = fromParsed.email
                } else if (isOutbound && !contactEmail && toParsed.email) {
                  contactName = toParsed.name || toParsed.email
                  contactEmail = toParsed.email
                }

                const bodyText =
                  extractGmailBody(m.payload) ||
                  stripHtmlToText(String(m.snippet || '')) ||
                  '(Empty email)'
                const sentAt = m.internalDate
                  ? new Date(Number(m.internalDate)).toISOString()
                  : new Date().toISOString()

                parsedMsgs.push({
                  external_message_id: String(m.id),
                  direction: isOutbound ? 'outbound' : 'inbound',
                  sender_name: fromParsed.name || fromParsed.email || 'Sender',
                  sender_id: fromParsed.email || null,
                  body: bodyText.slice(0, 6000),
                  sent_at: sentAt,
                })
              }

              if (parsedMsgs.length > 0) {
                const labelSet = new Set<string>()
                for (const m of tData.messages) {
                  if (Array.isArray(m?.labelIds)) {
                    for (const lid of m.labelIds) {
                      if (lid) labelSet.add(String(lid))
                    }
                  }
                }
                const customLabels = Array.from(labelSet)
                  .map((lid) => customLabelMap.get(lid))
                  .filter((name): name is string => Boolean(name))
                const emailCategory = labelSet.has('CATEGORY_PROMOTIONS')
                  ? 'promotions'
                  : labelSet.has('CATEGORY_SOCIAL')
                  ? 'social'
                  : labelSet.has('CATEGORY_UPDATES')
                  ? 'updates'
                  : 'primary'
                const purchaseCheckText = `${subject} ${
                  parsedMsgs[parsedMsgs.length - 1]?.body?.slice(0, 300) || ''
                }`
                const isPurchase =
                  /\b(order|receipt|invoice|payment|purchase|billing|subscription|paid|charged)\b/i.test(
                    purchaseCheckText
                  )

                const receivedByEmail = resolveReceivedByEmailFromMessages(
                  tData.messages,
                  sendAsAliases,
                  myEmail
                )
                const res = await upsertThreadWithMessages(
                  db,
                  {
                    organization_slug: orgSlug,
                    channel: 'gmail',
                    thread_type: 'email',
                    external_thread_id: `gmail-${gmailConn.account_id}-${tData.id}`,
                    external_account_id: gmailConn.account_id,
                    contact_id: contactEmail || null,
                    contact_name: contactName,
                    contact_handle: contactEmail || null,
                    post_reference_title: subject,
                    metadata: {
                      gmail_thread_id: String(tData.id),
                      last_message_id_header: lastMessageIdHeader || null,
                      subject,
                      reply_to_email: contactEmail || null,
                      received_by_email: receivedByEmail || myEmail || null,
                      account_name: gmailConn.account_handle || gmailConn.account_name,
                      gmail_labels: Array.from(labelSet),
                      gmail_custom_labels: customLabels,
                      email_in_inbox: labelSet.has('INBOX'),
                      email_category: emailCategory,
                      email_is_starred: labelSet.has('STARRED'),
                      email_is_important: labelSet.has('IMPORTANT'),
                      email_is_sent: labelSet.has('SENT'),
                      email_is_draft: labelSet.has('DRAFT'),
                      email_is_spam: labelSet.has('SPAM'),
                      email_is_trash: labelSet.has('TRASH'),
                      email_is_unread: labelSet.has('UNREAD'),
                      email_is_purchase: isPurchase,
                    },
                  },
                  parsedMsgs
                )
                if (res.threadId) {
                  summary.syncedThreads += 1
                  summary.syncedMessages += res.insertedMessages
                }
              }
            }
          }
        }
      }
    } catch (err: any) {
      summary.note = err?.message || 'Could not sync Gmail inbox.'
    }
    totalThreads += summary.syncedThreads
    totalMessages += summary.syncedMessages
    channelResults.push(summary)
  }

  // 5. ALL CONNECTED OUTLOOK / MICROSOFT 365 ACCOUNTS (multi-mailbox safe!)
  const outlookConns = activeConns.filter((c) => c.channel === 'outlook')
  for (const outlookConn of outlookConns) {
    const summary: ChannelSyncSummary = {
      channel: 'outlook',
      accountName: outlookConn.account_handle || outlookConn.account_name,
      syncedThreads: 0,
      syncedMessages: 0,
    }
    try {
      const accessToken = await refreshOutlookAccessToken(outlookConn, db)
      if (!accessToken) {
        summary.note = 'Reconnect Outlook via + Connect to refresh access.'
      } else {
        const myEmail = String(outlookConn.account_handle || outlookConn.account_id || '')
          .trim()
          .toLowerCase()
        const msgRes = await fetch(
          'https://graph.microsoft.com/v1.0/me/messages?$top=30&$orderby=receivedDateTime%20desc&$select=id,conversationId,subject,from,toRecipients,bodyPreview,body,receivedDateTime,sentDateTime,isDraft,internetMessageId,flag,importance,isRead',
          { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
        )
        const msgJson = await msgRes.json().catch(() => ({}))
        if (!msgRes.ok) {
          summary.note = msgJson?.error?.message || 'Could not read Outlook messages.'
        } else {
          const rawMessages: any[] = Array.isArray(msgJson.value)
            ? msgJson.value.filter((m: any) => !m.isDraft)
            : []
          const byConversation = new Map<string, any[]>()
          for (const m of rawMessages) {
            const convId = String(m.conversationId || m.id)
            const list = byConversation.get(convId) || []
            list.push(m)
            byConversation.set(convId, list)
          }

          for (const [convId, convMsgs] of byConversation.entries()) {
            const ordered = [...convMsgs].sort(
              (a, b) =>
                new Date(a.receivedDateTime || a.sentDateTime || 0).getTime() -
                new Date(b.receivedDateTime || b.sentDateTime || 0).getTime()
            )
            let subject = '(No subject)'
            let contactName = 'Outlook Contact'
            let contactEmail = ''
            let lastOutlookMessageId = ''

            const parsedMsgs = ordered.map((m) => {
              if (m.subject && subject === '(No subject)') subject = String(m.subject)
              lastOutlookMessageId = String(m.id)
              const fromAddr = String(m?.from?.emailAddress?.address || '').trim()
              const fromName = String(m?.from?.emailAddress?.name || fromAddr || 'Sender').trim()
              const firstTo = m?.toRecipients?.[0]?.emailAddress
              const toAddr = String(firstTo?.address || '').trim()
              const toName = String(firstTo?.name || toAddr || '').trim()

              const isOutbound = Boolean(myEmail) && fromAddr.toLowerCase() === myEmail
              if (!isOutbound && fromAddr) {
                contactName = fromName || fromAddr
                contactEmail = fromAddr
              } else if (isOutbound && !contactEmail && toAddr) {
                contactName = toName || toAddr
                contactEmail = toAddr
              }

              const rawBody =
                m?.body?.contentType === 'text'
                  ? String(m.body.content || '')
                  : stripHtmlToText(String(m?.body?.content || m?.bodyPreview || ''))

              return {
                external_message_id: String(m.id),
                direction: (isOutbound ? 'outbound' : 'inbound') as 'inbound' | 'outbound',
                sender_name: fromName || 'Sender',
                sender_id: fromAddr || null,
                body: (rawBody || String(m.bodyPreview || '(Empty email)')).slice(0, 6000),
                sent_at: m.receivedDateTime || m.sentDateTime || new Date().toISOString(),
              }
            })

            if (parsedMsgs.length > 0) {
              const res = await upsertThreadWithMessages(
                db,
                {
                  organization_slug: orgSlug,
                  channel: 'outlook',
                  thread_type: 'email',
                  external_thread_id: `outlook-${outlookConn.account_id}-${convId}`,
                  external_account_id: outlookConn.account_id,
                  contact_id: contactEmail || null,
                  contact_name: contactName,
                  contact_handle: contactEmail || null,
                  post_reference_title: subject,
                  metadata: {
                    conversation_id: convId,
                    outlook_last_message_id: lastOutlookMessageId,
                    subject,
                    reply_to_email: contactEmail || null,
                    account_name: outlookConn.account_handle || outlookConn.account_name,
                    email_in_inbox: true,
                    email_category: 'primary',
                    email_is_starred: convMsgs.some(
                      (m: any) => m?.flag?.flagStatus === 'flagged'
                    ),
                    email_is_important: convMsgs.some(
                      (m: any) => String(m?.importance || '').toLowerCase() === 'high'
                    ),
                    email_is_sent: parsedMsgs.some((p) => p.direction === 'outbound'),
                    email_is_draft: false,
                    email_is_spam: false,
                    email_is_trash: false,
                    email_is_unread: convMsgs.some((m: any) => m?.isRead === false),
                  },
                },
                parsedMsgs
              )
              if (res.threadId) {
                summary.syncedThreads += 1
                summary.syncedMessages += res.insertedMessages
              }
            }
          }
        }
      }
    } catch (err: any) {
      summary.note = err?.message || 'Could not sync Outlook inbox.'
    }
    totalThreads += summary.syncedThreads
    totalMessages += summary.syncedMessages
    channelResults.push(summary)
  }

  // Consolidate any legacy duplicate rows for the same profile into ONE unified thread
  await consolidateDuplicateProfileThreads(db, orgSlug).catch(() => 0)

  return {
    syncedThreads: totalThreads,
    syncedMessages: totalMessages,
    channelResults,
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Email Helpers (Gmail & Outlook OAuth Token Refresh + MIME/HTML Parsing)
// ─────────────────────────────────────────────────────────────────────────────

function getEmailHeader(headers: Array<{ name?: string; value?: string }>, key: string): string {
  const found = headers.find((h) => String(h?.name || '').toLowerCase() === key.toLowerCase())
  return String(found?.value || '').trim()
}

function parseEmailAddress(raw: string): { name: string; email: string } {
  const cleaned = String(raw || '').trim()
  const match = cleaned.match(/^(.*?)\s*<([^>]+)>$/)
  if (match) {
    const name = match[1].replace(/^["']|["']$/g, '').trim()
    const email = match[2].trim()
    return { name: name || email, email }
  }
  const simpleEmail = cleaned.replace(/[<>]/g, '').trim()
  return { name: simpleEmail || 'Email Contact', email: simpleEmail }
}

interface GmailSendAsAlias {
  email: string
  displayName: string
  isPrimary: boolean
  isDefault: boolean
}

function getAllEmailHeaders(
  headers: Array<{ name?: string; value?: string }>,
  key: string
): string[] {
  const target = key.toLowerCase()
  return headers
    .filter((h) => String(h?.name || '').toLowerCase() === target)
    .map((h) => String(h?.value || '').trim())
    .filter(Boolean)
}

function extractAllEmailAddresses(raw: string): string[] {
  const matches = String(raw || '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)
  if (!matches) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const m of matches) {
    const lower = m.toLowerCase()
    if (!seen.has(lower)) {
      seen.add(lower)
      out.push(lower)
    }
  }
  return out
}

async function fetchGmailSendAsAliases(
  accessToken: string,
  primaryEmailFallback: string
): Promise<GmailSendAsAlias[]> {
  const fallbackEmail = String(primaryEmailFallback || '').trim().toLowerCase()
  const fallback: GmailSendAsAlias[] = fallbackEmail
    ? [{ email: fallbackEmail, displayName: '', isPrimary: true, isDefault: true }]
    : []
  try {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/settings/sendAs', {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    })
    if (!res.ok) return fallback
    const json = await res.json().catch(() => ({}))
    const list: any[] = Array.isArray(json?.sendAs) ? json.sendAs : []
    const parsed: GmailSendAsAlias[] = list
      .filter((item) => {
        if (!item?.sendAsEmail) return false
        const status = String(item.verificationStatus || '').toLowerCase()
        return item.isPrimary === true || status === 'accepted'
      })
      .map((item) => ({
        email: String(item.sendAsEmail).trim().toLowerCase(),
        displayName: String(item.displayName || '').trim(),
        isPrimary: Boolean(item.isPrimary),
        isDefault: Boolean(item.isDefault),
      }))
    return parsed.length > 0 ? parsed : fallback
  } catch {
    return fallback
  }
}

function findVerifiedAliasForEmail(
  targetEmail: string,
  aliases: GmailSendAsAlias[]
): GmailSendAsAlias | null {
  const lower = String(targetEmail || '').trim().toLowerCase()
  if (!lower) return null
  const exact = aliases.find((a) => a.email === lower)
  if (exact) return exact
  const atIdx = lower.lastIndexOf('@')
  const domain = atIdx >= 0 ? lower.slice(atIdx + 1) : ''
  if (!domain) return null
  const sameDomainNonPrimary = aliases.filter((a) => !a.isPrimary && a.email.endsWith(`@${domain}`))
  if (sameDomainNonPrimary.length === 0) return null
  return sameDomainNonPrimary.find((a) => a.isDefault) || sameDomainNonPrimary[0]
}

function resolveReceivedByEmailFromMessages(
  messages: any[],
  aliases: GmailSendAsAlias[],
  primaryEmail: string
): string | null {
  const primaryLower = String(primaryEmail || '').trim().toLowerCase()
  const ownEmails = new Set<string>(
    [primaryLower, ...aliases.map((a) => a.email)].filter(Boolean)
  )
  const nonPrimaryAliases = aliases.filter((a) => !a.isPrimary)
  const nonPrimaryEmails = new Set<string>(nonPrimaryAliases.map((a) => a.email))
  const nonPrimaryDomains = new Set<string>(
    nonPrimaryAliases.map((a) => a.email.split('@')[1]).filter(Boolean)
  )

  const newestFirst = [...messages].reverse()
  for (const m of newestFirst) {
    const headers: Array<{ name?: string; value?: string }> = m?.payload?.headers || []
    const fromEmail = parseEmailAddress(getEmailHeader(headers, 'From')).email.toLowerCase()
    if (fromEmail && ownEmails.has(fromEmail)) continue

    const directRecipients: string[] = []
    for (const hName of ['To', 'X-Original-To', 'Cc']) {
      for (const val of getAllEmailHeaders(headers, hName)) {
        for (const addr of extractAllEmailAddresses(val)) {
          if (!directRecipients.includes(addr)) directRecipients.push(addr)
        }
      }
    }
    const deliveredRecipients: string[] = []
    for (const val of getAllEmailHeaders(headers, 'Delivered-To')) {
      for (const addr of extractAllEmailAddresses(val)) {
        if (!deliveredRecipients.includes(addr)) deliveredRecipients.push(addr)
      }
    }

    const directAlias = directRecipients.find((addr) => nonPrimaryEmails.has(addr))
    if (directAlias) return directAlias

    const deliveredAlias = deliveredRecipients.find((addr) => nonPrimaryEmails.has(addr))
    if (deliveredAlias) return deliveredAlias

    const directDomainAddr = directRecipients.find((addr) => {
      const d = addr.split('@')[1]
      return Boolean(d) && nonPrimaryDomains.has(d)
    })
    if (directDomainAddr) {
      const matched = findVerifiedAliasForEmail(directDomainAddr, nonPrimaryAliases)
      if (matched) return matched.email
    }

    if (
      primaryLower &&
      (directRecipients.includes(primaryLower) || deliveredRecipients.includes(primaryLower))
    ) {
      return primaryLower
    }
  }

  for (const m of newestFirst) {
    const headers: Array<{ name?: string; value?: string }> = m?.payload?.headers || []
    const fromEmail = parseEmailAddress(getEmailHeader(headers, 'From')).email.toLowerCase()
    if (fromEmail && ownEmails.has(fromEmail)) {
      return fromEmail
    }
  }

  return null
}

function formatMimeFromHeader(alias: GmailSendAsAlias): string {
  const cleanEmail = alias.email.replace(/[\r\n]+/g, '').trim()
  const cleanName = alias.displayName.replace(/[\r\n]+/g, '').trim()
  if (!cleanName) return cleanEmail
  const hasNonAscii = /[^\x20-\x7E]/.test(cleanName)
  const encodedName = hasNonAscii
    ? `=?UTF-8?B?${Buffer.from(cleanName, 'utf8').toString('base64')}?=`
    : `"${cleanName.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
  return `${encodedName} <${cleanEmail}>`
}

function decodeBase64Url(input: string): string {
  try {
    const base64 = input.replace(/-/g, '+').replace(/_/g, '/')
    return Buffer.from(base64, 'base64').toString('utf8')
  } catch {
    return ''
  }
}

function stripHtmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

function extractGmailBody(payload: any): string {
  if (!payload) return ''
  const findPart = (node: any, mime: string): string => {
    if (!node) return ''
    if (String(node.mimeType || '').toLowerCase() === mime && node.body?.data) {
      return decodeBase64Url(String(node.body.data))
    }
    if (Array.isArray(node.parts)) {
      for (const p of node.parts) {
        const res = findPart(p, mime)
        if (res) return res
      }
    }
    return ''
  }
  const plain = findPart(payload, 'text/plain').trim()
  if (plain) return plain
  const html = findPart(payload, 'text/html').trim()
  if (html) return stripHtmlToText(html)
  if (payload.body?.data) {
    return stripHtmlToText(decodeBase64Url(String(payload.body.data)))
  }
  return ''
}

async function refreshGmailAccessToken(
  conn: SocialConnectionRow,
  db: SupabaseClient
): Promise<string | null> {
  const current = decryptToken(conn.access_token_enc)
  const expiresMs = conn.token_expires_at ? new Date(conn.token_expires_at).getTime() : 0
  if (current && (!expiresMs || expiresMs - Date.now() > 5 * 60 * 1000)) {
    return current
  }

  const refreshToken = decryptToken(conn.refresh_token_enc)
  const clientId =
    process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || process.env.YOUTUBE_CLIENT_ID
  const clientSecret =
    process.env.GMAIL_CLIENT_SECRET ||
    process.env.GOOGLE_CLIENT_SECRET ||
    process.env.YOUTUBE_CLIENT_SECRET

  if (!refreshToken || !clientId || !clientSecret) {
    return current
  }

  try {
    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.access_token) return current

    const expiresAt = data.expires_in
      ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString()
      : null

    await db
      .from('marketing_social_connections')
      .update({
        access_token_enc: encryptToken(data.access_token),
        token_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', conn.id)

    return String(data.access_token)
  } catch {
    return current
  }
}

async function refreshOutlookAccessToken(
  conn: SocialConnectionRow,
  db: SupabaseClient
): Promise<string | null> {
  const current = decryptToken(conn.access_token_enc)
  const expiresMs = conn.token_expires_at ? new Date(conn.token_expires_at).getTime() : 0
  if (current && (!expiresMs || expiresMs - Date.now() > 5 * 60 * 1000)) {
    return current
  }

  const refreshToken = decryptToken(conn.refresh_token_enc)
  const clientId = process.env.MICROSOFT_CLIENT_ID || process.env.OUTLOOK_CLIENT_ID
  const clientSecret = process.env.MICROSOFT_CLIENT_SECRET || process.env.OUTLOOK_CLIENT_SECRET
  const tenantId = (process.env.MICROSOFT_TENANT_ID || 'common').trim()

  if (!refreshToken || !clientId || !clientSecret) {
    return current
  }

  try {
    const res = await fetch(
      `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: clientId,
          client_secret: clientSecret,
          refresh_token: refreshToken,
          grant_type: 'refresh_token',
          scope: 'openid profile email offline_access User.Read Mail.ReadWrite Mail.Send',
        }),
      }
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.access_token) return current

    const expiresAt = data.expires_in
      ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString()
      : null

    await db
      .from('marketing_social_connections')
      .update({
        access_token_enc: encryptToken(data.access_token),
        ...(data.refresh_token ? { refresh_token_enc: encryptToken(data.refresh_token) } : {}),
        token_expires_at: expiresAt,
        updated_at: new Date().toISOString(),
      })
      .eq('id', conn.id)

    return String(data.access_token)
  } catch {
    return current
  }
}

/**
 * Dispatches an outbound reply to the originating social platform API and returns delivery status.
 */
function is24HourWindowError(json: any): boolean {
  const code = Number(json?.error?.code || 0)
  const subcode = Number(json?.error?.error_subcode || 0)
  const msg = String(json?.error?.message || '')
  return (
    code === 10 ||
    code === 2018278 ||
    subcode === 2018278 ||
    /24\s*hour|outside.*window|allowed\s+window|standard\s+messaging\s+window/i.test(msg)
  )
}

async function isThreadOutside24hWindow(
  db: SupabaseClient,
  threadId: string
): Promise<boolean> {
  const { data } = await db
    .from('marketing_inbox_messages')
    .select('sent_at')
    .eq('thread_id', threadId)
    .eq('direction', 'inbound')
    .order('sent_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!data?.sent_at) return false
  const ageMs = Date.now() - new Date(data.sent_at).getTime()
  return ageMs > 24 * 60 * 60 * 1000 && ageMs <= 7 * 24 * 60 * 60 * 1000
}

export type InboxReplyAttachment =
  | {
      type: 'image' | 'video' | 'audio' | 'document' | 'sticker'
      url: string
      filename?: string
      mime_type?: string
      caption?: string
    }
  | {
      type: 'location'
      latitude: number
      longitude: number
      name?: string
      address?: string
    }
  | {
      type: 'contact'
      name: string
      phone: string
      email?: string
      org?: string
    }
  | {
      type: 'poll'
      question: string
      options: string[]
    }
  | {
      type: 'event'
      title: string
      date: string
      time?: string
      location?: string
      description?: string
    }
  | {
      type: 'catalogue'
      title: string
      price?: string
      description?: string
      url?: string
    }

export interface MessageReactionEntry {
  emoji: string
  actor_email: string
  actor_name: string
  updated_at: string
}

async function resolveWhatsAppCredentialsForThread(
  db: SupabaseClient,
  thread: InboxThreadRecord
): Promise<{ orgToken: string | null; orgPhoneId: string | null }> {
  const { data: waRows } = await db
    .from('marketing_social_connections')
    .select('account_id, access_token_enc, metadata, updated_at')
    .eq('organization_slug', thread.organization_slug)
    .eq('provider', 'whatsapp')
    .eq('status', 'connected')
    .order('updated_at', { ascending: false })

  const cloudRows = (Array.isArray(waRows) ? waRows : []).filter(
    (r: any) => r?.metadata?.mode === 'cloud_api'
  )
  const matchedWa =
    (thread.external_account_id
      ? cloudRows.find(
          (r: any) =>
            String(r?.metadata?.phone_number_id || '') === String(thread.external_account_id) ||
            String(r?.account_id || '') === String(thread.external_account_id)
        )
      : null) || cloudRows[0]

  const orgToken = matchedWa?.access_token_enc
    ? decryptToken(matchedWa.access_token_enc)
    : null
  const orgPhoneId =
    (matchedWa?.metadata?.phone_number_id
      ? String(matchedWa.metadata.phone_number_id)
      : null) ||
    (thread.external_account_id ? String(thread.external_account_id) : null) ||
    (thread.metadata?.phone_number_id ? String(thread.metadata.phone_number_id) : null)

  return { orgToken, orgPhoneId }
}

function buildWhatsAppRichPayload(
  attachment: InboxReplyAttachment,
  captionText: string
): WhatsAppRichPayload {
  switch (attachment.type) {
    case 'image':
      return {
        kind: 'image',
        link: attachment.url,
        caption: (attachment.caption || captionText || '').trim() || undefined,
      }
    case 'video':
      return {
        kind: 'video',
        link: attachment.url,
        caption: (attachment.caption || captionText || '').trim() || undefined,
      }
    case 'audio':
      return {
        kind: 'audio',
        link: attachment.url,
      }
    case 'document':
      return {
        kind: 'document',
        link: attachment.url,
        filename: attachment.filename || undefined,
        caption: (attachment.caption || captionText || '').trim() || undefined,
      }
    case 'sticker':
      return {
        kind: 'sticker',
        link: attachment.url,
      }
    case 'location':
      return {
        kind: 'location',
        latitude: Number(attachment.latitude),
        longitude: Number(attachment.longitude),
        name: attachment.name || undefined,
        address: attachment.address || undefined,
      }
    case 'contact':
      return {
        kind: 'contact',
        name: attachment.name,
        phone: attachment.phone,
        email: attachment.email,
        org: attachment.org,
      }
    case 'poll':
      return {
        kind: 'poll',
        question: attachment.question,
        options: attachment.options,
      }
    case 'event': {
      const lines = [
        `📅 *${attachment.title.trim()}*`,
        `🗓️ ${attachment.date}${attachment.time ? ` • ${attachment.time}` : ''}`,
        attachment.location ? `📍 ${attachment.location}` : '',
        attachment.description ? `\n${attachment.description}` : '',
      ].filter(Boolean)
      return { kind: 'text', body: lines.join('\n') }
    }
    case 'catalogue': {
      const lines = [
        `🛍️ *${attachment.title.trim()}*`,
        attachment.price ? `💰 ${attachment.price}` : '',
        attachment.description ? attachment.description : '',
        attachment.url ? `🔗 ${attachment.url}` : '',
      ].filter(Boolean)
      return { kind: 'text', body: lines.join('\n') }
    }
  }
}

export async function dispatchInboxReply(
  db: SupabaseClient,
  thread: InboxThreadRecord,
  replyText: string,
  options?: {
    isHumanAgent?: boolean
    attachment?: InboxReplyAttachment | null
    replyToExternalMessageId?: string | null
  }
): Promise<{
  externalMessageId: string
  deliveryStatus: 'sent' | 'delivered' | 'failed' | 'local_only'
  errorMessage?: string
  usedHumanAgentTag?: boolean
}> {
  const fallbackId = `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

  // 1. WhatsApp Cloud API (uses org's connected Cloud API / Coexistence account first, then env fallback)
  if (thread.channel === 'whatsapp') {
    const recipient = (thread.contact_id || '').trim()
    if (!recipient) {
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: 'No recipient phone number on this WhatsApp thread.',
      }
    }

    const { orgToken, orgPhoneId } = await resolveWhatsAppCredentialsForThread(db, thread)
    const contextMessageId =
      options?.replyToExternalMessageId &&
      !String(options.replyToExternalMessageId).startsWith('local-')
        ? String(options.replyToExternalMessageId)
        : null

    const res = options?.attachment
      ? await sendWhatsAppRichMessage({
          to: recipient,
          message: buildWhatsAppRichPayload(options.attachment, replyText),
          phoneNumberId: orgPhoneId,
          accessToken: orgToken,
          contextMessageId,
        })
      : await sendWhatsAppTextMessage({
          to: recipient,
          text: replyText,
          phoneNumberId: orgPhoneId,
          accessToken: orgToken,
          contextMessageId,
        })
    if (res.success) {
      return {
        externalMessageId: String(res.data?.messages?.[0]?.id || fallbackId),
        deliveryStatus: 'sent',
      }
    }

    const errText = typeof res.error === 'string' ? res.error : ''
    const isWindowExpired =
      Number((res as any).errorCode || 0) === 131047 ||
      /24\s*hour|re-engagement/i.test(errText)

    return {
      externalMessageId: fallbackId,
      deliveryStatus: 'failed',
      errorMessage: isWindowExpired
        ? '24-hour WhatsApp service window expired. Send an approved WhatsApp Template from the WhatsApp Cloud panel, or reply from the WhatsApp Business app in Coexistence mode.'
        : errText ||
          'WhatsApp API could not deliver reply (check WhatsApp Cloud connection or WHATSAPP_ACCESS_TOKEN).',
    }
  }

  // Look up the exact active social connection matching this thread's account_id (multi-page safe!)
  const { data: conns } = await db
    .from('marketing_social_connections')
    .select('*')
    .eq('organization_slug', thread.organization_slug)
    .eq('channel', thread.channel)
    .eq('status', 'connected')
    .order('updated_at', { ascending: false })

  const connList = (conns || []) as SocialConnectionRow[]
  const conn =
    (thread.external_account_id
      ? connList.find((c) => String(c.account_id) === String(thread.external_account_id))
      : null) || connList[0]

  if (!conn) {
    return {
      externalMessageId: fallbackId,
      deliveryStatus: 'local_only',
      errorMessage: `Connect ${thread.channel} via Connect menu to send live replies.`,
    }
  }

  const socialConn = conn as SocialConnectionRow

  // 2. Facebook Page (DM or Comment)
  if (thread.channel === 'facebook') {
    const token = decryptToken(socialConn.access_token_enc)
    if (!token) {
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: 'Facebook token expired. Reconnect Meta in Connected Accounts.',
      }
    }
    if (thread.thread_type === 'comment' && thread.metadata?.comment_id) {
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(
          String(thread.metadata.comment_id)
        )}/comments`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: replyText, access_token: token }),
        }
      )
      const json = await res.json().catch(() => ({}))
      if (res.ok && json.id) {
        return { externalMessageId: String(json.id), deliveryStatus: 'sent' }
      }
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: json?.error?.message || 'Facebook rejected the comment reply.',
      }
    }

    if (thread.contact_id) {
      const pageId = String(thread.metadata?.page_id || socialConn.account_id)
      const useHumanTagInitially =
        Boolean(options?.isHumanAgent) && (await isThreadOutside24hWindow(db, thread.id))

      const sendFbDm = async (withHumanTag: boolean) => {
        const res = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/messages`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(
              withHumanTag
                ? {
                    recipient: { id: thread.contact_id },
                    messaging_type: 'MESSAGE_TAG',
                    tag: 'HUMAN_AGENT',
                    message: { text: replyText },
                    access_token: token,
                  }
                : {
                    recipient: { id: thread.contact_id },
                    messaging_type: 'RESPONSE',
                    message: { text: replyText },
                    access_token: token,
                  }
            ),
          }
        )
        const json = await res.json().catch(() => ({}))
        return { ok: res.ok, json }
      }

      let result = await sendFbDm(useHumanTagInitially)
      let usedHuman = useHumanTagInitially
      if (
        !useHumanTagInitially &&
        (!result.ok || !result.json?.message_id) &&
        options?.isHumanAgent &&
        is24HourWindowError(result.json)
      ) {
        result = await sendFbDm(true)
        usedHuman = true
      }

      if (result.ok && result.json?.message_id) {
        return {
          externalMessageId: String(result.json.message_id),
          deliveryStatus: 'sent',
          usedHumanAgentTag: usedHuman,
        }
      }
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: result.json?.error?.message || 'Facebook Messenger rejected the reply.',
      }
    }
  }

  // 3. Instagram Business (DM or Comment — supports Direct Instagram Login & Facebook-linked Pages!)
  if (thread.channel === 'instagram') {
    const token = decryptToken(socialConn.access_token_enc)
    if (!token) {
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: 'Instagram token expired. Reconnect Instagram via + Connect.',
      }
    }
    const isDirectIgLogin =
      (socialConn.metadata as any)?.auth_method === 'instagram_login' ||
      thread.metadata?.auth_method === 'instagram_login'
    const graphHost = isDirectIgLogin ? 'https://graph.instagram.com' : 'https://graph.facebook.com'

    if (thread.thread_type === 'comment' && thread.metadata?.comment_id) {
      const res = await fetch(
        `${graphHost}/v21.0/${encodeURIComponent(String(thread.metadata.comment_id))}/replies`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: replyText, access_token: token }),
        }
      )
      const json = await res.json().catch(() => ({}))
      if (res.ok && json.id) {
        return { externalMessageId: String(json.id), deliveryStatus: 'sent' }
      }
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: json?.error?.message || 'Instagram rejected the comment reply.',
      }
    }

    if (thread.contact_id && isDirectIgLogin) {
      const useHumanTagInitially =
        Boolean(options?.isHumanAgent) && (await isThreadOutside24hWindow(db, thread.id))

      const sendIgDirectDm = async (withHumanTag: boolean) => {
        const res = await fetch('https://graph.instagram.com/v21.0/me/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(
            withHumanTag
              ? {
                  recipient: { id: thread.contact_id },
                  messaging_type: 'MESSAGE_TAG',
                  tag: 'HUMAN_AGENT',
                  message: { text: replyText },
                  access_token: token,
                }
              : {
                  recipient: { id: thread.contact_id },
                  message: { text: replyText },
                  access_token: token,
                }
          ),
        })
        const json = await res.json().catch(() => ({}))
        return { ok: res.ok, json }
      }

      let result = await sendIgDirectDm(useHumanTagInitially)
      let usedHuman = useHumanTagInitially
      if (
        !useHumanTagInitially &&
        (!result.ok || (!result.json?.message_id && !result.json?.id)) &&
        options?.isHumanAgent &&
        is24HourWindowError(result.json)
      ) {
        result = await sendIgDirectDm(true)
        usedHuman = true
      }

      if (result.ok && (result.json?.message_id || result.json?.id)) {
        return {
          externalMessageId: String(result.json.message_id || result.json.id),
          deliveryStatus: 'sent',
          usedHumanAgentTag: usedHuman,
        }
      }
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: result.json?.error?.message || 'Instagram Direct DM API rejected the reply.',
      }
    }

    const replyPageId = String(
      thread.metadata?.page_id ||
        thread.metadata?.linked_fb_page_id ||
        (socialConn.metadata as any)?.linked_fb_page_id ||
        (socialConn.metadata as any)?.page_id ||
        ''
    ).trim()

    if (thread.contact_id && replyPageId) {
      const useHumanTagInitially =
        Boolean(options?.isHumanAgent) && (await isThreadOutside24hWindow(db, thread.id))

      const sendIgPageDm = async (withHumanTag: boolean) => {
        const res = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(replyPageId)}/messages`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(
              withHumanTag
                ? {
                    recipient: { id: thread.contact_id },
                    messaging_type: 'MESSAGE_TAG',
                    tag: 'HUMAN_AGENT',
                    message: { text: replyText },
                    access_token: token,
                  }
                : {
                    recipient: { id: thread.contact_id },
                    message: { text: replyText },
                    access_token: token,
                  }
            ),
          }
        )
        const json = await res.json().catch(() => ({}))
        return { ok: res.ok, json }
      }

      let result = await sendIgPageDm(useHumanTagInitially)
      let usedHuman = useHumanTagInitially
      if (
        !useHumanTagInitially &&
        (!result.ok || !result.json?.message_id) &&
        options?.isHumanAgent &&
        is24HourWindowError(result.json)
      ) {
        result = await sendIgPageDm(true)
        usedHuman = true
      }

      if (result.ok && result.json?.message_id) {
        return {
          externalMessageId: String(result.json.message_id),
          deliveryStatus: 'sent',
          usedHumanAgentTag: usedHuman,
        }
      }
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: result.json?.error?.message || 'Instagram DM API rejected the reply.',
      }
    }
  }

  // 4. YouTube Comment Reply
  if (thread.channel === 'youtube' && thread.metadata?.parent_comment_id) {
    const accessToken = await refreshYouTubeAccessToken(socialConn, db)
    if (!accessToken) {
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: 'YouTube token expired. Reconnect YouTube in Connected Accounts.',
      }
    }
    const res = await fetch(
      'https://www.googleapis.com/youtube/v3/comments?part=snippet',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          snippet: {
            parentId: String(thread.metadata.parent_comment_id),
            textOriginal: replyText,
          },
        }),
      }
    )
    const json = await res.json().catch(() => ({}))
    if (res.ok && json.id) {
      return { externalMessageId: String(json.id), deliveryStatus: 'sent' }
    }
    return {
      externalMessageId: fallbackId,
      deliveryStatus: 'failed',
      errorMessage:
        json?.error?.message ||
        'YouTube comment replies require the youtube.force-ssl scope.',
    }
  }

  // 5. Gmail Threaded Email Reply
  if (thread.channel === 'gmail') {
    const accessToken = await refreshGmailAccessToken(socialConn, db)
    if (!accessToken) {
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: 'Gmail token expired. Reconnect Gmail via + Connect.',
      }
    }
    const recipient = String(
      thread.metadata?.reply_to_email || thread.contact_handle || thread.contact_id || ''
    ).trim()
    if (!recipient) {
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: 'No recipient email address found on this Gmail thread.',
      }
    }

    const primaryEmail = String(socialConn.account_handle || socialConn.account_id || '')
      .trim()
      .toLowerCase()
    const sendAsAliases = await fetchGmailSendAsAliases(accessToken, primaryEmail)

    let targetFromEmail = String(thread.metadata?.received_by_email || '').trim().toLowerCase()
    if (!targetFromEmail && thread.metadata?.gmail_thread_id) {
      try {
        const metaRes = await fetch(
          `https://gmail.googleapis.com/gmail/v1/users/me/threads/${encodeURIComponent(
            String(thread.metadata.gmail_thread_id)
          )}?format=metadata&metadataHeaders=From&metadataHeaders=To&metadataHeaders=Cc&metadataHeaders=Delivered-To&metadataHeaders=X-Original-To`,
          { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
        )
        if (metaRes.ok) {
          const tJson = await metaRes.json().catch(() => ({}))
          targetFromEmail =
            resolveReceivedByEmailFromMessages(tJson?.messages || [], sendAsAliases, primaryEmail) ||
            ''
        }
      } catch {
        // Ignore lookup errors and fall back to Gmail default
      }
    }
    const matchedFromAlias = targetFromEmail
      ? findVerifiedAliasForEmail(targetFromEmail, sendAsAliases)
      : null

    const rawSubject = String(
      thread.metadata?.subject || thread.post_reference_title || 'Re: Your message'
    ).trim()
    const replySubject = /^re:/i.test(rawSubject) ? rawSubject : `Re: ${rawSubject}`
    const headerLines = [
      ...(matchedFromAlias ? [`From: ${formatMimeFromHeader(matchedFromAlias)}`] : []),
      `To: ${recipient}`,
      `Subject: ${replySubject}`,
      'MIME-Version: 1.0',
      'Content-Type: text/plain; charset="UTF-8"',
    ]
    if (thread.metadata?.last_message_id_header) {
      headerLines.push(`In-Reply-To: ${String(thread.metadata.last_message_id_header)}`)
      headerLines.push(`References: ${String(thread.metadata.last_message_id_header)}`)
    }
    const rawMime = `${headerLines.join('\r\n')}\r\n\r\n${replyText}`
    const encoded = Buffer.from(rawMime, 'utf8')
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

    const sendBody: Record<string, string> = { raw: encoded }
    if (thread.metadata?.gmail_thread_id) {
      sendBody.threadId = String(thread.metadata.gmail_thread_id)
    }

    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(sendBody),
    })
    const json = await res.json().catch(() => ({}))
    if (res.ok && json.id) {
      return { externalMessageId: String(json.id), deliveryStatus: 'sent' }
    }
    return {
      externalMessageId: fallbackId,
      deliveryStatus: 'failed',
      errorMessage: json?.error?.message || 'Gmail API rejected the email reply.',
    }
  }

  // 6. Outlook / Microsoft 365 Threaded Email Reply
  if (thread.channel === 'outlook') {
    const accessToken = await refreshOutlookAccessToken(socialConn, db)
    if (!accessToken) {
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: 'Outlook token expired. Reconnect Outlook via + Connect.',
      }
    }

    const lastMessageId = String(thread.metadata?.outlook_last_message_id || '').trim()
    if (lastMessageId) {
      const res = await fetch(
        `https://graph.microsoft.com/v1.0/me/messages/${encodeURIComponent(lastMessageId)}/reply`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ comment: replyText }),
        }
      )
      if (res.ok) {
        return { externalMessageId: `outlook-reply-${Date.now()}`, deliveryStatus: 'sent' }
      }
      const json = await res.json().catch(() => ({}))
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: json?.error?.message || 'Outlook Graph API rejected the reply.',
      }
    }

    const recipient = String(
      thread.metadata?.reply_to_email || thread.contact_handle || thread.contact_id || ''
    ).trim()
    if (!recipient) {
      return {
        externalMessageId: fallbackId,
        deliveryStatus: 'failed',
        errorMessage: 'No recipient email address found on this Outlook thread.',
      }
    }
    const rawSubject = String(
      thread.metadata?.subject || thread.post_reference_title || 'Re: Your message'
    ).trim()
    const replySubject = /^re:/i.test(rawSubject) ? rawSubject : `Re: ${rawSubject}`

    const sendRes = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: {
          subject: replySubject,
          body: { contentType: 'Text', content: replyText },
          toRecipients: [{ emailAddress: { address: recipient } }],
        },
        saveToSentItems: true,
      }),
    })
    if (sendRes.ok) {
      return { externalMessageId: `outlook-send-${Date.now()}`, deliveryStatus: 'sent' }
    }
    const sendJson = await sendRes.json().catch(() => ({}))
    return {
      externalMessageId: fallbackId,
      deliveryStatus: 'failed',
      errorMessage: sendJson?.error?.message || 'Outlook Graph API could not send email.',
    }
  }

  return {
    externalMessageId: fallbackId,
    deliveryStatus: 'local_only',
    errorMessage: 'Saved internally; live reply API not yet enabled for this channel.',
  }
}

export function isSocialCommentMessage(
  channel: string,
  externalMessageId?: string | null,
  threadType?: string | null,
  threadMeta?: Record<string, any> | null
): boolean {
  if (channel !== 'facebook' && channel !== 'instagram') return false
  const extId = String(externalMessageId || '').trim()
  if (!extId || extId.startsWith('local-') || extId.startsWith('m_')) return false
  if (threadType === 'comment') return true
  if (threadMeta?.comment_id && String(threadMeta.comment_id) === extId) return true
  if (channel === 'facebook' && /^\d+_\d+$/.test(extId)) return true
  if (channel === 'instagram' && /^\d{10,}$/.test(extId)) return true
  return false
}

export async function moderateSocialComment(
  db: SupabaseClient,
  thread: InboxThreadRecord,
  message: InboxMessageRecord,
  action: 'reply' | 'edit' | 'hide' | 'unhide' | 'delete',
  text?: string
): Promise<{ ok: boolean; externalCommentId?: string; errorMessage?: string }> {
  if (thread.channel !== 'instagram' && thread.channel !== 'facebook') {
    return {
      ok: false,
      errorMessage: 'Comment moderation is only supported for Instagram and Facebook comments.',
    }
  }

  let commentId = String(message.external_message_id || '').trim()
  if ((!commentId || commentId.startsWith('local-')) && message.direction === 'inbound') {
    commentId = String(thread.metadata?.comment_id || '').trim()
  }
  if (!commentId || commentId.startsWith('local-')) {
    return { ok: false, errorMessage: 'This message does not have a live Meta comment ID.' }
  }

  const trimmedText = String(text || '').trim()
  if ((action === 'reply' || action === 'edit') && !trimmedText) {
    return { ok: false, errorMessage: 'Comment text cannot be empty.' }
  }

  const { data: conns } = await db
    .from('marketing_social_connections')
    .select('*')
    .eq('organization_slug', thread.organization_slug)
    .eq('channel', thread.channel)
    .eq('status', 'connected')
    .order('updated_at', { ascending: false })

  const connList = (conns || []) as SocialConnectionRow[]
  const conn =
    (thread.external_account_id
      ? connList.find((c) => String(c.account_id) === String(thread.external_account_id))
      : null) || connList[0]

  if (!conn) {
    return {
      ok: false,
      errorMessage: `No active ${thread.channel} connection found for this organization.`,
    }
  }

  const token = decryptToken(conn.access_token_enc)
  if (!token) {
    return {
      ok: false,
      errorMessage: `${thread.channel} OAuth token expired. Reconnect in Connected Accounts.`,
    }
  }

  if (thread.channel === 'instagram') {
    const isDirectIgLogin =
      (conn.metadata as any)?.auth_method === 'instagram_login' ||
      thread.metadata?.auth_method === 'instagram_login'
    const graphHost = isDirectIgLogin ? 'https://graph.instagram.com' : 'https://graph.facebook.com'

    if (action === 'edit') {
      return {
        ok: false,
        errorMessage: 'Instagram API supports replying, hiding/unhiding, and deleting comments.',
      }
    }

    if (action === 'reply') {
      const res = await fetch(
        `${graphHost}/v21.0/${encodeURIComponent(commentId)}/replies`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: trimmedText, access_token: token }),
        }
      )
      const json = await res.json().catch(() => ({}))
      if (res.ok && json.id) {
        return { ok: true, externalCommentId: String(json.id) }
      }
      return {
        ok: false,
        errorMessage: json?.error?.message || 'Meta rejected Instagram comment reply.',
      }
    }

    const url =
      action === 'delete'
        ? `${graphHost}/v21.0/${encodeURIComponent(commentId)}?access_token=${encodeURIComponent(token)}`
        : `${graphHost}/v21.0/${encodeURIComponent(commentId)}?hide=${
            action === 'hide' ? 'true' : 'false'
          }&access_token=${encodeURIComponent(token)}`

    const res = await fetch(url, { method: action === 'delete' ? 'DELETE' : 'POST' })
    const json = await res.json().catch(() => ({}))
    if (res.ok && !json.error) {
      return { ok: true }
    }
    return {
      ok: false,
      errorMessage: json?.error?.message || 'Meta rejected Instagram comment moderation action.',
    }
  }

  // Facebook Page comment moderation
  if (action === 'reply') {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(commentId)}/comments`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmedText, access_token: token }),
      }
    )
    const json = await res.json().catch(() => ({}))
    if (res.ok && json.id) {
      return { ok: true, externalCommentId: String(json.id) }
    }
    return {
      ok: false,
      errorMessage: json?.error?.message || 'Meta rejected Facebook comment reply.',
    }
  }

  if (action === 'edit') {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(commentId)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmedText, access_token: token }),
      }
    )
    const json = await res.json().catch(() => ({}))
    if (res.ok && !json.error) {
      return { ok: true }
    }
    return {
      ok: false,
      errorMessage: json?.error?.message || 'Meta rejected Facebook comment edit.',
    }
  }

  if (action === 'delete') {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(
        commentId
      )}?access_token=${encodeURIComponent(token)}`,
      { method: 'DELETE' }
    )
    const json = await res.json().catch(() => ({}))
    if (res.ok && !json.error) {
      return { ok: true }
    }
    return {
      ok: false,
      errorMessage: json?.error?.message || 'Meta rejected Facebook comment deletion.',
    }
  }

  const res = await fetch(
    `https://graph.facebook.com/v21.0/${encodeURIComponent(commentId)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        is_hidden: action === 'hide',
        access_token: token,
      }),
    }
  )
  const json = await res.json().catch(() => ({}))
  if (res.ok && !json.error) {
    return { ok: true }
  }
  return {
    ok: false,
    errorMessage: json?.error?.message || 'Meta rejected Facebook comment moderation action.',
  }
}

/**
 * Dispatches an emoji reaction to WhatsApp Cloud API (or Meta IG/FB DMs when supported).
 * Always falls back gracefully to `local_only` so reactions still persist in the unified inbox.
 */
export async function dispatchInboxReaction(
  db: SupabaseClient,
  thread: InboxThreadRecord,
  message: InboxMessageRecord,
  emoji: string
): Promise<{
  deliveryStatus: 'sent' | 'local_only'
  errorMessage?: string
}> {
  const extMsgId = String(message.external_message_id || '').trim()
  if (!extMsgId || extMsgId.startsWith('local-')) {
    return { deliveryStatus: 'local_only' }
  }

  // WhatsApp Cloud API reaction
  if (thread.channel === 'whatsapp') {
    const recipient = (thread.contact_id || '').trim()
    if (!recipient) return { deliveryStatus: 'local_only' }
    const { orgToken, orgPhoneId } = await resolveWhatsAppCredentialsForThread(db, thread)
    const res = await sendWhatsAppReaction({
      to: recipient,
      messageId: extMsgId,
      emoji,
      phoneNumberId: orgPhoneId,
      accessToken: orgToken,
    })
    if (res.success) {
      return { deliveryStatus: 'sent' }
    }
    return {
      deliveryStatus: 'local_only',
      errorMessage: typeof res.error === 'string' ? res.error : undefined,
    }
  }

  // Facebook & Instagram DM reactions (best-effort via Meta Messaging API)
  if (
    (thread.channel === 'facebook' || thread.channel === 'instagram') &&
    thread.thread_type === 'dm' &&
    thread.contact_id
  ) {
    try {
      const { data: conns } = await db
        .from('marketing_social_connections')
        .select('*')
        .eq('organization_slug', thread.organization_slug)
        .eq('channel', thread.channel)
        .eq('status', 'connected')
        .order('updated_at', { ascending: false })

      const connList = (conns || []) as SocialConnectionRow[]
      const conn =
        (thread.external_account_id
          ? connList.find((c) => String(c.account_id) === String(thread.external_account_id))
          : null) || connList[0]

      const token = conn?.access_token_enc ? decryptToken(conn.access_token_enc) : null
      if (!token) return { deliveryStatus: 'local_only' }

      const isDirectIgLogin =
        thread.channel === 'instagram' &&
        ((conn?.metadata as any)?.auth_method === 'instagram_login' ||
          thread.metadata?.auth_method === 'instagram_login')

      const endpoint = isDirectIgLogin
        ? 'https://graph.instagram.com/v21.0/me/messages'
        : `https://graph.facebook.com/v21.0/${encodeURIComponent(
            String(thread.metadata?.page_id || conn?.account_id || 'me')
          )}/messages`

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipient: { id: thread.contact_id },
          sender_action: emoji ? 'react' : 'unreact',
          payload: {
            message_id: extMsgId,
            ...(emoji ? { reaction: emoji } : {}),
          },
          access_token: token,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (res.ok && !json?.error) {
        return { deliveryStatus: 'sent' }
      }
      return {
        deliveryStatus: 'local_only',
        errorMessage: json?.error?.message,
      }
    } catch {
      return { deliveryStatus: 'local_only' }
    }
  }

  return { deliveryStatus: 'local_only' }
}
