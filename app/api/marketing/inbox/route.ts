import { NextRequest, NextResponse } from 'next/server'
import {
  resolveMarketingAuth,
  getServiceRoleClient,
  isMissingTableError,
} from '@/lib/marketing-auth'
import { getThreadHandlerInfo } from '@/lib/inbox-ai-handler'

export async function GET(request: NextRequest) {
  const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'
  const channelsParam = (request.nextUrl.searchParams.get('channels') || '').trim().toLowerCase()
  const accountsParam = (request.nextUrl.searchParams.get('accounts') || '').trim()
  const statusFilter = (request.nextUrl.searchParams.get('status') || 'open').toLowerCase()
  const handlerFilter = (request.nextUrl.searchParams.get('handler') || 'all').toLowerCase()
  const agentFilter = (request.nextUrl.searchParams.get('agent') || 'all').toLowerCase()
  const searchQuery = (request.nextUrl.searchParams.get('q') || '').trim().toLowerCase()

  const selectedChannels = channelsParam
    ? channelsParam.split(',').map((s) => s.trim()).filter(Boolean)
    : []
  const selectedAccounts = accountsParam
    ? accountsParam.split(',').map((s) => s.trim()).filter(Boolean)
    : []

  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase

  const [{ data: allThreads, error: threadsErr }, { data: connRows }] = await Promise.all([
    db
      .from('marketing_inbox_threads')
      .select('*')
      .eq('organization_slug', orgSlug)
      .order('last_message_at', { ascending: false })
      .limit(200),
    db
      .from('marketing_social_connections')
      .select('id, channel, account_id, account_name, account_handle, status, metadata')
      .eq('organization_slug', orgSlug)
      .eq('status', 'connected')
      .order('channel', { ascending: true }),
  ])

  const connectedAccounts = (connRows || []).map((c: any) => ({
    id: String(c.id),
    channel: String(c.channel),
    account_id: String(c.account_id),
    account_name: String(c.account_name || c.account_handle || c.account_id),
    account_handle: c.account_handle ? String(c.account_handle) : null,
  }))

  if (threadsErr) {
    if (isMissingTableError(threadsErr)) {
      return NextResponse.json({
        threads: [],
        channelCounts: {
          all: 0,
          whatsapp: 0,
          instagram: 0,
          facebook: 0,
          gmail: 0,
          outlook: 0,
          youtube: 0,
          tiktok: 0,
          linkedin: 0,
        },
        handlerCounts: { all: 0, ai: 0, request_human: 0, human: 0, spam: 0 },
        unreadTotal: 0,
        connectedAccounts,
        schema_pending: true,
      })
    }
    return NextResponse.json({ error: threadsErr.message }, { status: 500 })
  }

  const connectedWaIds = new Set<string>()
  for (const c of connRows || []) {
    if (c.channel === 'whatsapp_status') {
      if (c.account_id) connectedWaIds.add(String(c.account_id).trim())
      if (c.metadata?.phone_number_id) {
        connectedWaIds.add(String(c.metadata.phone_number_id).trim())
      }
    }
  }

  const rawThreads = (allThreads || []).filter((t: any) => {
    if (t.channel === 'whatsapp' && t.external_account_id) {
      const extId = String(t.external_account_id).trim()
      if (extId && !connectedWaIds.has(extId)) return false
    }
    return true
  })
  const channelCounts: Record<string, number> = {
    all: 0,
    whatsapp: 0,
    instagram: 0,
    facebook: 0,
    gmail: 0,
    outlook: 0,
    youtube: 0,
    tiktok: 0,
    linkedin: 0,
  }
  const accountCounts: Record<string, number> = {}
  const handlerCounts = {
    all: 0,
    ai: 0,
    request_human: 0,
    human: 0,
    spam: 0,
  }
  let unreadTotal = 0

  const isSpamThread = (t: any) =>
    t?.metadata?.ai_stopped_spam === true ||
    (Array.isArray(t?.metadata?.chat_labels) &&
      t.metadata.chat_labels.some((l: any) => String(l?.id || '').toLowerCase() === 'spam'))

  for (const t of rawThreads) {
    const hInfo = getThreadHandlerInfo(t)
    if (statusFilter === 'all' || t.status === statusFilter) {
      channelCounts.all += 1
      if (channelCounts[t.channel] !== undefined) {
        channelCounts[t.channel] += 1
      }
      if (t.external_account_id) {
        const key = `${t.channel}:${t.external_account_id}`
        accountCounts[key] = (accountCounts[key] || 0) + 1
      }
      handlerCounts.all += 1
      handlerCounts[hInfo.mode] += 1
      if (isSpamThread(t)) handlerCounts.spam += 1
    }
    if (
      t.status === 'open' &&
      t.metadata?.email_is_spam !== true &&
      t.metadata?.email_is_trash !== true
    ) {
      unreadTotal += Number(t.unread_count || 0)
    }
  }

  const filtered = rawThreads.filter((t: any) => {
    const hInfo = getThreadHandlerInfo(t)
    if (statusFilter !== 'all' && t.status !== statusFilter) return false

    if (selectedAccounts.length > 0) {
      const acctKey = `${t.channel}:${t.external_account_id || ''}`
      const matchesAccount =
        selectedAccounts.includes(acctKey) ||
        (t.external_account_id && selectedAccounts.includes(String(t.external_account_id)))
      const matchesChannelFallback =
        selectedChannels.length > 0 && selectedChannels.includes(t.channel)
      if (!matchesAccount && !matchesChannelFallback) return false
    } else if (selectedChannels.length > 0 && !selectedChannels.includes(t.channel)) {
      return false
    }

    if (handlerFilter === 'spam') {
      if (!isSpamThread(t)) return false
    } else if (handlerFilter !== 'all' && hInfo.mode !== handlerFilter) {
      return false
    }
    if (agentFilter !== 'all') {
      const assignedLower = (hInfo.assignedToEmail || '').toLowerCase()
      const lastLower = (hInfo.lastHandledByEmail || '').toLowerCase()
      if (assignedLower !== agentFilter && lastLower !== agentFilter) return false
    }
    if (searchQuery) {
      const chatLabelNames = Array.isArray(t.metadata?.chat_labels)
        ? t.metadata.chat_labels.map((l: any) => String(l?.name || '')).join(' ')
        : ''
      const hay = `${t.contact_name || ''} ${t.contact_handle || ''} ${
        t.last_message_preview || ''
      } ${t.post_reference_title || ''} ${hInfo.assignedToName || ''} ${
        hInfo.assignedToEmail || ''
      } ${chatLabelNames}`.toLowerCase()
      if (!hay.includes(searchQuery)) return false
    }
    return true
  }).sort((a: any, b: any) => {
    const aPinned = Boolean(a?.metadata?.pinned)
    const bPinned = Boolean(b?.metadata?.pinned)
    if (aPinned !== bPinned) return aPinned ? -1 : 1
    if (aPinned && bPinned) {
      const aPinTs = Date.parse(String(a?.metadata?.pinned_at || '')) || 0
      const bPinTs = Date.parse(String(b?.metadata?.pinned_at || '')) || 0
      if (aPinTs !== bPinTs) return bPinTs - aPinTs
    }
    const aMsgTs = Date.parse(String(a?.last_message_at || '')) || 0
    const bMsgTs = Date.parse(String(b?.last_message_at || '')) || 0
    return bMsgTs - aMsgTs
  })

  return NextResponse.json({
    threads: filtered,
    channelCounts,
    accountCounts,
    handlerCounts,
    unreadTotal,
    connectedAccounts,
    schema_pending: false,
  })
}
