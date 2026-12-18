'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { toast } from 'sonner'
import {
  Search,
  Send,
  CheckCircle2,
  RotateCcw,
  ExternalLink,
  AlertTriangle,
  Loader2,
  ArrowLeft,
  Inbox,
  Check,
  AlertCircle,
  Bot,
  User,
  Hand,
  Sparkles,
  ChevronDown,
  Filter,
  X,
  Clock,
  Eye,
  EyeOff,
  Trash2,
  Reply,
  Pencil,
} from 'lucide-react'
import type { getRolePermissions } from '@/lib/marketing-config'
import type {
  InboxMessageRecord,
  InboxThreadRecord,
} from '@/lib/social-inbox'
import { getThreadHandlerInfo, type InboxHandlerMode } from '@/lib/inbox-ai-handler'
import { MarketingChannelLogo } from '@/components/marketing/channel-brand-logo'

interface ConnectedInboxAccount {
  id: string
  channel: string
  account_id: string
  account_name: string
  account_handle: string | null
}

interface MarketingInboxViewProps {
  organizationSlug: string
  permissions: ReturnType<typeof getRolePermissions>
  selectedAgentFilter?: string
  onOpenConnections?: () => void
}

interface ChannelStyleMeta {
  label: string
  shortLabel: string
  dot: string
  badge: string
  headerBg: string
  headerBorder: string
  headerText: string
  columnBorder: string
  cardHover: string
  countPill: string
}

const CHANNEL_META: Record<string, ChannelStyleMeta> = {
  all: {
    label: 'All Channels',
    shortLabel: 'All',
    dot: 'bg-[#C9A66B]',
    badge: 'bg-[#C9A66B]/15 text-[#E5C687] border-[#C9A66B]/35',
    headerBg: 'bg-[#C9A66B]/12',
    headerBorder: 'border-[#C9A66B]/35',
    headerText: 'text-[#E5C687]',
    columnBorder: 'border-[#C9A66B]/25',
    cardHover: 'hover:border-[#C9A66B]/50',
    countPill: 'bg-[#C9A66B]/20 text-[#E5C687]',
  },
  whatsapp: {
    label: 'WhatsApp',
    shortLabel: 'WA',
    dot: 'bg-emerald-500',
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    headerBg: 'bg-emerald-500/12',
    headerBorder: 'border-emerald-500/40',
    headerText: 'text-emerald-300',
    columnBorder: 'border-emerald-500/25',
    cardHover: 'hover:border-emerald-400/55',
    countPill: 'bg-emerald-500/20 text-emerald-200',
  },
  instagram: {
    label: 'Instagram',
    shortLabel: 'IG',
    dot: 'bg-pink-500',
    badge: 'bg-pink-500/15 text-pink-300 border-pink-500/35',
    headerBg: 'bg-pink-500/12',
    headerBorder: 'border-pink-500/40',
    headerText: 'text-pink-300',
    columnBorder: 'border-pink-500/25',
    cardHover: 'hover:border-pink-400/55',
    countPill: 'bg-pink-500/20 text-pink-200',
  },
  facebook: {
    label: 'Facebook',
    shortLabel: 'FB',
    dot: 'bg-blue-500',
    badge: 'bg-blue-500/15 text-blue-300 border-blue-500/35',
    headerBg: 'bg-blue-500/12',
    headerBorder: 'border-blue-500/40',
    headerText: 'text-blue-300',
    columnBorder: 'border-blue-500/25',
    cardHover: 'hover:border-blue-400/55',
    countPill: 'bg-blue-500/20 text-blue-200',
  },
  gmail: {
    label: 'Gmail',
    shortLabel: 'Gmail',
    dot: 'bg-rose-500',
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    headerBg: 'bg-rose-500/12',
    headerBorder: 'border-rose-500/40',
    headerText: 'text-rose-300',
    columnBorder: 'border-rose-500/25',
    cardHover: 'hover:border-rose-400/55',
    countPill: 'bg-rose-500/20 text-rose-200',
  },
  outlook: {
    label: 'Outlook',
    shortLabel: 'Outlook',
    dot: 'bg-indigo-500',
    badge: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35',
    headerBg: 'bg-indigo-500/12',
    headerBorder: 'border-indigo-500/40',
    headerText: 'text-indigo-300',
    columnBorder: 'border-indigo-500/25',
    cardHover: 'hover:border-indigo-400/55',
    countPill: 'bg-indigo-500/20 text-indigo-200',
  },
  youtube: {
    label: 'YouTube',
    shortLabel: 'YT',
    dot: 'bg-red-500',
    badge: 'bg-red-500/15 text-red-300 border-red-500/35',
    headerBg: 'bg-red-500/12',
    headerBorder: 'border-red-500/40',
    headerText: 'text-red-300',
    columnBorder: 'border-red-500/25',
    cardHover: 'hover:border-red-400/55',
    countPill: 'bg-red-500/20 text-red-200',
  },
  tiktok: {
    label: 'TikTok',
    shortLabel: 'TT',
    dot: 'bg-cyan-400',
    badge: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
    headerBg: 'bg-cyan-500/12',
    headerBorder: 'border-cyan-400/40',
    headerText: 'text-cyan-300',
    columnBorder: 'border-cyan-400/25',
    cardHover: 'hover:border-cyan-400/55',
    countPill: 'bg-cyan-500/20 text-cyan-200',
  },
  linkedin: {
    label: 'LinkedIn',
    shortLabel: 'IN',
    dot: 'bg-sky-500',
    badge: 'bg-sky-500/15 text-sky-300 border-sky-500/35',
    headerBg: 'bg-sky-500/12',
    headerBorder: 'border-sky-500/40',
    headerText: 'text-sky-300',
    columnBorder: 'border-sky-500/25',
    cardHover: 'hover:border-sky-400/55',
    countPill: 'bg-sky-500/20 text-sky-200',
  },
}

const INBOX_CHANNELS = [
  'whatsapp',
  'instagram',
  'facebook',
  'gmail',
  'outlook',
  'youtube',
  'tiktok',
  'linkedin',
] as const

type TimeRangeFilter = 'all' | 'today' | '7d'

function normalizeConnectionChannel(ch: string): string {
  return ch === 'whatsapp_status' ? 'whatsapp' : ch
}

function formatChatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const sameYear = date.getFullYear() === now.getFullYear()
  const datePart = date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
  const timePart = date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
  return `${datePart}, ${timePart}`
}

function formatDayDivider(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()

  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)

  const formattedDate = date.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })

  if (isSameDay(date, now)) return `Today • ${formattedDate}`
  if (isSameDay(date, yesterday)) return `Yesterday • ${formattedDate}`
  return formattedDate
}

function matchesTimeRange(iso: string, range: TimeRangeFilter): boolean {
  if (range === 'all') return true
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return false
  const now = new Date()
  if (range === 'today') {
    return (
      date.getFullYear() === now.getFullYear() &&
      date.getMonth() === now.getMonth() &&
      date.getDate() === now.getDate()
    )
  }
  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
  return date.getTime() >= sevenDaysAgo
}

function HandlerTagBadge({
  thread,
  compact = false,
}: {
  thread: InboxThreadRecord
  compact?: boolean
}) {
  const info = getThreadHandlerInfo(thread)

  if (info.mode === 'request_human') {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/60 text-amber-200 text-[10px] font-black tracking-wide shrink-0 animate-pulse"
        title={info.humanRequestedReason || 'Delegated to a human team member'}
      >
        <Hand className="w-3 h-3 text-amber-300 shrink-0" />
        <span>Request Human</span>
      </span>
    )
  }

  if (info.mode === 'human' && info.assignedToName) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/45 text-emerald-200 text-[10px] font-bold max-w-[140px] shrink-0"
        title={`Handled by ${info.assignedToName} (${info.assignedToEmail || ''})`}
      >
        <User className="w-3 h-3 text-emerald-300 shrink-0" />
        <span className="truncate">{info.assignedToName}</span>
      </span>
    )
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full bg-cyan-500/15 border border-cyan-400/45 text-cyan-300 shrink-0 ${compact ? 'w-5 h-5' : 'px-2 py-0.5 gap-1'
        }`}
      title={
        info.lastHandledByName
          ? `Handled by AI Bot (last human: ${info.lastHandledByName})`
          : 'Handled by AI Bot'
      }
      aria-label="Handled by AI Bot"
    >
      <Bot className="w-3.5 h-3.5" />
    </span>
  )
}

export default function MarketingInboxView({
  organizationSlug,
  permissions,
  selectedAgentFilter = 'all',
  onOpenConnections,
}: MarketingInboxViewProps) {
  const [threads, setThreads] = useState<InboxThreadRecord[]>([])
  const [channelCounts, setChannelCounts] = useState<Record<string, number>>({
    all: 0,
    whatsapp: 0,
    instagram: 0,
    facebook: 0,
    gmail: 0,
    outlook: 0,
    youtube: 0,
    tiktok: 0,
    linkedin: 0,
  })
  const [accountCounts, setAccountCounts] = useState<Record<string, number>>({})
  const [handlerCounts, setHandlerCounts] = useState({
    all: 0,
    ai: 0,
    request_human: 0,
    human: 0,
  })
  const [connectedAccounts, setConnectedAccounts] = useState<ConnectedInboxAccount[]>([])
  const [schemaPending, setSchemaPending] = useState(false)
  const [loadingThreads, setLoadingThreads] = useState(true)
  const [autoSyncing, setAutoSyncing] = useState(false)

  // Multi-select Filter Dropdown (Channels & specific Pages/Mailboxes)
  const [selectedChannels, setSelectedChannels] = useState<string[]>([])
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([])
  const [filterDropdownOpen, setFilterDropdownOpen] = useState(false)
  const filterMenuRef = useRef<HTMLDivElement>(null)

  const [handlerFilter, setHandlerFilter] = useState<'all' | InboxHandlerMode>('all')
  const [statusFilter, setStatusFilter] = useState<'open' | 'resolved' | 'all'>('open')
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')

  const [activeThread, setActiveThread] = useState<InboxThreadRecord | null>(null)
  const [messages, setMessages] = useState<InboxMessageRecord[]>([])
  const [loadingMessages, setLoadingMessages] = useState(false)

  const [replyText, setReplyText] = useState('')
  const [sendingReply, setSendingReply] = useState(false)
  const [moderatingKey, setModeratingKey] = useState<string | null>(null)
  const [commentReplyTargetId, setCommentReplyTargetId] = useState<string | null>(null)
  const [commentReplyText, setCommentReplyText] = useState('')
  const [commentEditTargetId, setCommentEditTargetId] = useState<string | null>(null)
  const [commentEditText, setCommentEditText] = useState('')
  const [runningAi, setRunningAi] = useState(false)
  const [updatingMode, setUpdatingMode] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const didInitialAutoSyncRef = useRef(false)

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setFilterDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  const fetchThreads = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingThreads(true)
      try {
        const params = new URLSearchParams({
          org: organizationSlug,
          status: statusFilter,
          handler: handlerFilter,
          agent: selectedAgentFilter || 'all',
        })
        if (selectedChannels.length > 0) params.set('channels', selectedChannels.join(','))
        if (selectedAccounts.length > 0) params.set('accounts', selectedAccounts.join(','))
        if (searchQuery.trim()) params.set('q', searchQuery.trim())

        const res = await fetch(`/api/marketing/inbox?${params.toString()}`, {
          cache: 'no-store',
        })
        const json = await res.json()
        if (res.ok) {
          setThreads(json.threads || [])
          setChannelCounts(
            json.channelCounts || {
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
          )
          setAccountCounts(json.accountCounts || {})
          setHandlerCounts(
            json.handlerCounts || { all: 0, ai: 0, request_human: 0, human: 0 }
          )
          setConnectedAccounts(json.connectedAccounts || [])
          setSchemaPending(Boolean(json.schema_pending))
        }
      } catch {
        if (!silent) toast.error('Could not load chats.')
      } finally {
        if (!silent) setLoadingThreads(false)
      }
    },
    [
      organizationSlug,
      selectedChannels,
      selectedAccounts,
      statusFilter,
      handlerFilter,
      selectedAgentFilter,
      searchQuery,
    ]
  )

  // Auto-sync live conversations whenever the user opens Chats or refreshes Chrome!
  const runBackgroundSync = useCallback(async () => {
    setAutoSyncing(true)
    try {
      const res = await fetch('/api/marketing/inbox/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organization_slug: organizationSlug }),
      })
      if (res.ok) {
        await fetchThreads(true)
      }
    } catch {
      // Silent background sync
    } finally {
      setAutoSyncing(false)
    }
  }, [organizationSlug, fetchThreads])

  useEffect(() => {
    fetchThreads(false)
    if (!didInitialAutoSyncRef.current) {
      didInitialAutoSyncRef.current = true
      runBackgroundSync()
    }
    const pollTimer = setInterval(() => {
      fetchThreads(true)
    }, 12000)
    return () => clearInterval(pollTimer)
  }, [fetchThreads, runBackgroundSync])

  const openThread = useCallback(
    async (thread: InboxThreadRecord, pushHistory = true) => {
      setActiveThread(thread)
      if (pushHistory && typeof window !== 'undefined') {
        const url = new URL(window.location.href)
        if (url.searchParams.get('thread') !== thread.id) {
          url.searchParams.set('marketing_tab', 'inbox')
          url.searchParams.set('thread', thread.id)
          window.history.pushState(
            { marketing_tab: 'inbox', thread: thread.id },
            '',
            `${url.pathname}${url.search}`
          )
        }
      }
      setLoadingMessages(true)
      try {
        const res = await fetch(
          `/api/marketing/inbox/${encodeURIComponent(thread.id)}?org=${encodeURIComponent(
            organizationSlug
          )}`,
          { cache: 'no-store' }
        )
        const json = await res.json()
        if (res.ok) {
          setMessages(json.messages || [])
          if (json.thread) setActiveThread(json.thread)
          setThreads((prev) =>
            prev.map((t) => (t.id === thread.id ? { ...t, unread_count: 0 } : t))
          )
        }
      } catch {
        toast.error('Could not load conversation messages.')
      } finally {
        setLoadingMessages(false)
      }
    },
    [organizationSlug]
  )

  const closeActiveThread = useCallback(() => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href)
      if (url.searchParams.has('thread')) {
        window.history.back()
        return
      }
    }
    setActiveThread(null)
  }, [])

  // Pressing phone Back button or Escape while reading a chat returns cleanly to the columns!
  useEffect(() => {
    if (typeof window === 'undefined') return
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search)
      if (!params.get('thread')) {
        setActiveThread(null)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && activeThread) {
        closeActiveThread()
      }
    }
    window.addEventListener('popstate', handlePopState)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('popstate', handlePopState)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [activeThread, closeActiveThread])

  useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages])

  const toggleChannelSelection = (ch: string) => {
    setSelectedChannels((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]
    )
  }

  const toggleAccountSelection = (acctKey: string) => {
    setSelectedAccounts((prev) =>
      prev.includes(acctKey) ? prev.filter((a) => a !== acctKey) : [...prev, acctKey]
    )
  }

  const clearChannelFilters = () => {
    setSelectedChannels([])
    setSelectedAccounts([])
  }

  const filterSummaryLabel = (() => {
    const totalPicked = selectedChannels.length + selectedAccounts.length
    if (totalPicked === 0) return `All Channels (${channelCounts.all || 0})`
    if (selectedAccounts.length === 1 && selectedChannels.length === 0) {
      const acct = connectedAccounts.find(
        (a) => `${normalizeConnectionChannel(a.channel)}:${a.account_id}` === selectedAccounts[0]
      )
      return acct ? acct.account_handle || acct.account_name : '1 Account'
    }
    if (selectedChannels.length === 1 && selectedAccounts.length === 0) {
      return CHANNEL_META[selectedChannels[0]]?.label || selectedChannels[0]
    }
    return `${totalPicked} Selected`
  })()

  // Apply Time Range filter client-side (Today / 7 Days / All Time)
  const timeFilteredThreads = threads.filter((t) =>
    matchesTimeRange(t.last_message_at, timeRange)
  )

  // Determine which channel columns to display:
  // - If user selected specific channels or accounts -> show ONLY those selected channels!
  // - Otherwise -> show all channels that have connected accounts or threads (in clean brand order)
  const visibleColumnChannels: string[] = (() => {
    const picked = new Set<string>(selectedChannels)
    for (const acctKey of selectedAccounts) {
      const ch = normalizeConnectionChannel(acctKey.split(':')[0] || '')
      if (ch) picked.add(ch)
    }
    if (picked.size > 0) {
      return INBOX_CHANNELS.filter((ch) => picked.has(ch))
    }

    const activeSet = new Set<string>()
    for (const acct of connectedAccounts) {
      const norm = normalizeConnectionChannel(acct.channel)
      // LinkedIn & TikTok restrict third-party organic DM/comment APIs, so hide empty columns unless threads exist or user selects them
      if (norm !== 'linkedin' && norm !== 'tiktok') {
        activeSet.add(norm)
      }
    }
    for (const t of threads) {
      activeSet.add(t.channel)
    }
    const ordered = INBOX_CHANNELS.filter((ch) => activeSet.has(ch))
    if (ordered.length > 0) return ordered
    return ['whatsapp', 'instagram', 'facebook', 'gmail']
  })()

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeThread || !replyText.trim() || sendingReply) return

    setSendingReply(true)
    try {
      const res = await fetch(
        `/api/marketing/inbox/${encodeURIComponent(activeThread.id)}/reply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organization_slug: organizationSlug,
            text: replyText.trim(),
          }),
        }
      )
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Failed to send reply.')
        return
      }

      const updatedThread: InboxThreadRecord = json.thread || {
        ...activeThread,
        last_message_preview: replyText.trim(),
        last_message_at: json.message?.sent_at || new Date().toISOString(),
      }

      if (json.message) {
        setMessages((prev) => [...prev, json.message])
      }
      setActiveThread(updatedThread)
      setThreads((prev) =>
        prev.map((t) => (t.id === activeThread.id ? updatedThread : t))
      )
      setReplyText('')

      const hInfo = getThreadHandlerInfo(updatedThread)
      if (json.deliveryStatus === 'sent') {
        toast.success(
          json.usedHumanAgentTag
            ? `Reply sent via Human Agent (7-day window)! Chat is now tagged to ${hInfo.assignedToName || 'you'}.`
            : `Reply sent! Chat is now tagged to ${hInfo.assignedToName || 'you'}.`
        )
      } else if (json.warning) {
        toast.warning(`${json.warning} (Chat tagged to ${hInfo.assignedToName || 'you'}).`)
      }
      fetchThreads(true)
    } catch {
      toast.error('Network error sending reply.')
    } finally {
      setSendingReply(false)
    }
  }

  const handleModerateComment = async (
    msg: InboxMessageRecord,
    action: 'reply' | 'edit' | 'hide' | 'unhide' | 'delete',
    textOverride?: string
  ) => {
    if (!activeThread || moderatingKey) return
    if (
      action === 'delete' &&
      !confirm('Delete this comment permanently on Meta and remove it from Chats?')
    ) {
      return
    }
    const cleanText = String(textOverride || '').trim()
    if ((action === 'reply' || action === 'edit') && !cleanText) {
      toast.error('Please enter comment text first.')
      return
    }
    const key = `${msg.id}:${action}`
    setModeratingKey(key)
    try {
      const res = await fetch(
        `/api/marketing/inbox/${encodeURIComponent(activeThread.id)}/moderate`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organization_slug: organizationSlug,
            message_id: msg.id,
            action,
            ...(cleanText ? { text: cleanText } : {}),
          }),
        }
      )
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || 'Could not moderate comment.')
        return
      }
      if (action === 'reply') {
        if (json.message) {
          setMessages((prev) => [...prev, json.message])
        }
        if (json.thread) {
          setActiveThread(json.thread)
          setThreads((prev) => prev.map((t) => (t.id === activeThread.id ? json.thread : t)))
        }
        setCommentReplyTargetId(null)
        setCommentReplyText('')
        toast.success(
          `Comment reply posted to ${
            activeThread.channel === 'instagram' ? 'Instagram' : 'Facebook'
          }!`
        )
      } else if (action === 'edit') {
        if (json.message) {
          setMessages((prev) => prev.map((m) => (m.id === msg.id ? json.message : m)))
        }
        setCommentEditTargetId(null)
        setCommentEditText('')
        toast.success('Comment updated on Facebook!')
      } else if (action === 'delete') {
        setMessages((prev) => prev.filter((m) => m.id !== msg.id))
        if (json.thread) {
          setActiveThread(json.thread)
          setThreads((prev) => prev.map((t) => (t.id === activeThread.id ? json.thread : t)))
        }
        toast.success(
          `Comment deleted on ${
            activeThread.channel === 'instagram' ? 'Instagram' : 'Facebook'
          }!`
        )
      } else {
        if (json.thread) {
          setActiveThread(json.thread)
          setThreads((prev) => prev.map((t) => (t.id === activeThread.id ? json.thread : t)))
        }
        toast.success(action === 'hide' ? 'Comment hidden' : 'Comment unhidden')
      }
    } catch {
      toast.error('Network error moderating comment.')
    } finally {
      setModeratingKey(null)
    }
  }

  const handleSwitchHandlerMode = async (nextMode: InboxHandlerMode) => {
    if (!activeThread || updatingMode) return
    setUpdatingMode(true)
    try {
      const res = await fetch(
        `/api/marketing/inbox/${encodeURIComponent(activeThread.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organization_slug: organizationSlug,
            handler_mode: nextMode,
          }),
        }
      )
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not update chat handler.')
        return
      }
      setActiveThread(json.thread)
      setThreads((prev) =>
        prev.map((t) => (t.id === activeThread.id ? json.thread : t))
      )
      if (nextMode === 'ai') toast.success('Handed back to AI Bot.')
      else if (nextMode === 'request_human') toast.success('Flagged as Request Human.')
      fetchThreads(true)
    } catch {
      toast.error('Failed to update chat handler.')
    } finally {
      setUpdatingMode(false)
    }
  }

  const handleRunAiReply = async () => {
    if (!activeThread || runningAi) return
    setRunningAi(true)
    try {
      const res = await fetch(
        `/api/marketing/inbox/${encodeURIComponent(activeThread.id)}/ai-respond`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ organization_slug: organizationSlug }),
        }
      )
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'AI could not respond.')
        return
      }
      if (json.thread) {
        setActiveThread(json.thread)
        setThreads((prev) =>
          prev.map((t) => (t.id === activeThread.id ? json.thread : t))
        )
      }
      if (json.message) setMessages((prev) => [...prev, json.message])
      if (json.action === 'escalated_human') {
        toast.warning(json.reason || 'AI delegated this chat — tagged Request Human.')
      } else if (json.action === 'replied') {
        toast.success('AI Bot replied to the client.')
      } else {
        toast.info(json.reason || 'Chat is currently handled by a human.')
      }
      fetchThreads(true)
    } catch {
      toast.error('Network error calling AI Bot.')
    } finally {
      setRunningAi(false)
    }
  }

  const handleToggleResolve = async () => {
    if (!activeThread) return
    const nextStatus = activeThread.status === 'resolved' ? 'open' : 'resolved'
    try {
      const res = await fetch(
        `/api/marketing/inbox/${encodeURIComponent(activeThread.id)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organization_slug: organizationSlug,
            status: nextStatus,
          }),
        }
      )
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not update conversation status.')
        return
      }
      setActiveThread(json.thread)
      toast.success(
        nextStatus === 'resolved' ? 'Conversation marked resolved.' : 'Conversation reopened.'
      )
      fetchThreads(true)
    } catch {
      toast.error('Failed to update conversation status.')
    }
  }

  const activeHandler = activeThread ? getThreadHandlerInfo(activeThread) : null

  return (
    <div className="space-y-4 w-full min-w-0">
      {/* Schema Pending Notice */}
      {schemaPending && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-amber-200">One-Time Database Setup for Chats</p>
            <p className="text-slate-300 leading-relaxed">
              Run{' '}
              <code className="px-1.5 py-0.5 rounded bg-slate-950 text-[#E5C992]">
                supabase/marketing_unified_inbox_schema.sql
              </code>{' '}
              in your Supabase SQL Editor to activate multi-platform chats storage.
            </p>
          </div>
        </div>
      )}

      {/* CLEAN TOP CONTROL BAR */}
      <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left: Multi-Select Channel Columns Dropdown + Time Filter + Search */}
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <div className="relative" ref={filterMenuRef}>
              <button
                type="button"
                onClick={() => setFilterDropdownOpen((o) => !o)}
                className={`inline-flex items-center gap-2 h-10 px-3.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${filterDropdownOpen || selectedChannels.length > 0 || selectedAccounts.length > 0
                    ? 'bg-[#C9A66B]/15 border-[#C9A66B]/60 text-[#E5C687]'
                    : 'bg-[#090B12] border-white/10 text-white hover:border-[#C9A66B]/50'
                  }`}
              >
                <Filter className="w-3.5 h-3.5 text-[#C9A66B]" />
                <span>{filterSummaryLabel}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${filterDropdownOpen ? 'rotate-180 text-[#C9A66B]' : ''
                    }`}
                />
              </button>

              {filterDropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-72 max-w-[calc(100vw-24px)] max-h-[70vh] overflow-y-auto z-50 rounded-2xl bg-[#0E131F] border border-[#C9A66B]/40 shadow-2xl p-2 space-y-2">
                  <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-white/[0.07]">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#C9A66B]">
                      Show Channel Columns
                    </span>
                    {(selectedChannels.length > 0 || selectedAccounts.length > 0) && (
                      <button
                        type="button"
                        onClick={clearChannelFilters}
                        className="text-[11px] font-semibold text-[#E5C687] hover:underline cursor-pointer"
                      >
                        Show All
                      </button>
                    )}
                  </div>

                  {/* Select by Channel */}
                  <div className="space-y-0.5">
                    <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      Channels
                    </p>
                    {INBOX_CHANNELS.map((ch) => {
                      const meta = CHANNEL_META[ch]
                      const checked = selectedChannels.includes(ch)
                      const count = channelCounts[ch] || 0
                      return (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => toggleChannelSelection(ch)}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${checked
                              ? 'bg-[#C9A66B]/15 text-white font-semibold'
                              : 'text-slate-200 hover:bg-white/[0.05]'
                            }`}
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] ${checked
                                  ? 'bg-[#C9A66B] border-[#C9A66B] text-[#090B12] font-black'
                                  : 'border-slate-600 bg-[#090B12]'
                                }`}
                            >
                              {checked ? '✓' : ''}
                            </span>
                            <MarketingChannelLogo channel={ch} className="w-4 h-4 shrink-0" />
                            <span>{meta.label}</span>
                            {(ch === 'linkedin' || ch === 'tiktok') && (
                              <span className="text-[9px] text-slate-500 font-normal">
                                (Publishing only)
                              </span>
                            )}
                          </span>
                          <span className="text-[10px] text-slate-400">{count}</span>
                        </button>
                      )
                    })}
                  </div>

                  {/* Select by Specific Connected Page / Mailbox */}
                  {connectedAccounts.length > 0 && (
                    <div className="space-y-0.5 pt-2 border-t border-white/[0.07]">
                      <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Connected Pages &amp; Mailboxes
                      </p>
                      {connectedAccounts.map((acct) => {
                        const normChannel = normalizeConnectionChannel(acct.channel)
                        const meta = CHANNEL_META[normChannel] || CHANNEL_META.all
                        const key = `${normChannel}:${acct.account_id}`
                        const checked = selectedAccounts.includes(key)
                        const count = accountCounts[key] || 0
                        return (
                          <button
                            key={acct.id}
                            type="button"
                            onClick={() => toggleAccountSelection(key)}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${checked
                                ? 'bg-[#C9A66B]/15 text-white font-semibold'
                                : 'text-slate-200 hover:bg-white/[0.05]'
                              }`}
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] shrink-0 ${checked
                                    ? 'bg-[#C9A66B] border-[#C9A66B] text-[#090B12] font-black'
                                    : 'border-slate-600 bg-[#090B12]'
                                  }`}
                              >
                                {checked ? '✓' : ''}
                              </span>
                              <MarketingChannelLogo channel={normChannel} className="w-4 h-4 shrink-0" />
                              <span className="truncate">
                                {acct.account_handle || acct.account_name}
                              </span>
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0">{count}</span>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Time Filter: Today / 7 Days / All Time */}
            <div className="inline-flex items-center bg-[#090B12] border border-white/10 rounded-xl p-1 h-10">
              <Clock className="w-3.5 h-3.5 text-slate-500 ml-2 mr-1 hidden sm:block" />
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: '7d', label: '7 Days' },
                  { id: 'all', label: 'All' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTimeRange(opt.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${timeRange === opt.id
                      ? 'bg-[#C9A66B]/20 text-[#E5C687]'
                      : 'text-slate-400 hover:text-white'
                    }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Search Input */}
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search contact, subject, or chat..."
                className="w-full h-10 pl-8 pr-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]"
              />
            </div>

            {autoSyncing && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[11px] text-slate-400">
                <Loader2 className="w-3 h-3 animate-spin text-[#C9A66B]" />
                <span>Syncing...</span>
              </span>
            )}
          </div>
        </div>

        {/* Second Row: Handler Filter + Open/Resolved/All */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/[0.06]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setHandlerFilter('all')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${handlerFilter === 'all'
                  ? 'bg-white/10 border-white/25 text-white'
                  : 'bg-[#090B12] border-white/10 text-slate-400 hover:text-white'
                }`}
            >
              <span>All Handlers</span>
              <span className="text-[10px] opacity-75">({handlerCounts.all})</span>
            </button>

            <button
              type="button"
              onClick={() => setHandlerFilter('ai')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${handlerFilter === 'ai'
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                  : 'bg-[#090B12] border-white/10 text-slate-400 hover:text-cyan-200'
                }`}
              title="Chats currently handled by AI Bot"
            >
              <Bot className="w-3.5 h-3.5 text-cyan-400" />
              <span className="text-[10px] opacity-80">({handlerCounts.ai})</span>
            </button>

            <button
              type="button"
              onClick={() => setHandlerFilter('request_human')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${handlerFilter === 'request_human'
                  ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                  : 'bg-[#090B12] border-white/10 text-slate-400 hover:text-amber-200'
                }`}
            >
              <Hand className="w-3 h-3 text-amber-400" />
              <span>Request Human</span>
              <span className="text-[10px] opacity-80">({handlerCounts.request_human})</span>
            </button>

            <button
              type="button"
              onClick={() => setHandlerFilter('human')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${handlerFilter === 'human'
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                  : 'bg-[#090B12] border-white/10 text-slate-400 hover:text-emerald-200'
                }`}
            >
              <User className="w-3 h-3 text-emerald-400" />
              <span>Human Taken Over</span>
              <span className="text-[10px] opacity-80">({handlerCounts.human})</span>
            </button>
          </div>

          {/* Open / Resolved / All status toggle */}
          <div className="inline-flex items-center bg-[#090B12] p-0.5 rounded-xl border border-white/[0.08]">
            {(['open', 'resolved', 'all'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold capitalize transition-colors cursor-pointer ${statusFilter === st
                    ? 'bg-[#C9A66B]/20 text-[#E5C687]'
                    : 'text-slate-400 hover:text-white'
                  }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* COLOR-CODED PER-CHANNEL COLUMNS BOARD */}
      {loadingThreads ? (
        <div className="rounded-3xl bg-[#0F1422] border border-white/10 py-20 flex items-center justify-center gap-2.5 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-[#C9A66B]" />
          <span>Loading channel columns...</span>
        </div>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory [scrollbar-width:thin]">
          {visibleColumnChannels
            .flatMap(
              (
                ch
              ): Array<{
                key: string
                channel: string
                label: string
                mode: 'dm' | 'comment' | 'all'
                meta: (typeof CHANNEL_META)['all']
                accountId?: string
                accountSubtitle?: string | null
                isUnassignedWa?: boolean
              }> => {
                const baseMeta = CHANNEL_META[ch] || CHANNEL_META.all
                if (ch === 'whatsapp') {
                  const allWaAccounts = connectedAccounts.filter(
                    (a) => normalizeConnectionChannel(a.channel) === 'whatsapp'
                  )
                  const allWaIds = new Set(allWaAccounts.map((a) => String(a.account_id)))
                  const waAccounts =
                    selectedAccounts.length > 0 && !selectedChannels.includes('whatsapp')
                      ? allWaAccounts.filter(
                          (a) =>
                            selectedAccounts.includes(`whatsapp:${a.account_id}`) ||
                            selectedAccounts.includes(String(a.account_id))
                        )
                      : allWaAccounts

                  if (waAccounts.length > 0) {
                    const cols: Array<{
                      key: string
                      channel: string
                      label: string
                      mode: 'dm' | 'comment' | 'all'
                      meta: (typeof CHANNEL_META)['all']
                      accountId?: string
                      accountSubtitle?: string | null
                      isUnassignedWa?: boolean
                    }> = waAccounts.map((acct, idx) => ({
                      key: `whatsapp:${acct.account_id}`,
                      channel: 'whatsapp',
                      label: acct.account_name ? `WhatsApp · ${acct.account_name}` : 'WhatsApp',
                      mode: 'all',
                      accountId: String(acct.account_id),
                      accountSubtitle: acct.account_handle || acct.account_id,
                      meta:
                        idx % 2 === 1
                          ? {
                              ...baseMeta,
                              dot: 'bg-teal-400',
                              headerBg: 'bg-teal-500/12',
                              headerBorder: 'border-teal-400/40',
                              headerText: 'text-teal-300',
                              columnBorder: 'border-teal-400/25',
                              cardHover: 'hover:border-teal-400/55',
                              countPill: 'bg-teal-500/20 text-teal-200',
                            }
                          : baseMeta,
                    }))

                    const hasOrphanWaThreads = timeFilteredThreads.some((t) => {
                      if (t.channel !== 'whatsapp') return false
                      const extId = String(t.external_account_id || '')
                      const metaPhoneId = String((t.metadata as any)?.phone_number_id || '')
                      return !allWaIds.has(extId) && !allWaIds.has(metaPhoneId)
                    })
                    if (hasOrphanWaThreads) {
                      cols.push({
                        key: 'whatsapp:other',
                        channel: 'whatsapp',
                        label: 'WhatsApp (Other)',
                        mode: 'all',
                        accountSubtitle: 'Other / Unassigned',
                        isUnassignedWa: true,
                        meta: baseMeta,
                      })
                    }
                    return cols
                  }

                  return [
                    {
                      key: 'whatsapp',
                      channel: 'whatsapp',
                      label: baseMeta.label,
                      mode: 'all',
                      meta: baseMeta,
                    },
                  ]
                }
                if (ch === 'instagram') {
                  return [
                    {
                      key: 'instagram:dm',
                      channel: 'instagram',
                      label: 'Instagram DMs',
                      mode: 'dm',
                      meta: baseMeta,
                    },
                    {
                      key: 'instagram:comment',
                      channel: 'instagram',
                      label: 'Instagram Comments',
                      mode: 'comment',
                      meta: {
                        ...baseMeta,
                        dot: 'bg-fuchsia-400',
                        headerBg: 'bg-fuchsia-500/12',
                        headerBorder: 'border-fuchsia-500/40',
                        headerText: 'text-fuchsia-300',
                        columnBorder: 'border-fuchsia-500/25',
                        cardHover: 'hover:border-fuchsia-400/55',
                        countPill: 'bg-fuchsia-500/20 text-fuchsia-200',
                      },
                    },
                  ]
                }
                if (ch === 'facebook') {
                  return [
                    {
                      key: 'facebook:dm',
                      channel: 'facebook',
                      label: 'Facebook DMs',
                      mode: 'dm',
                      meta: baseMeta,
                    },
                    {
                      key: 'facebook:comment',
                      channel: 'facebook',
                      label: 'Facebook Comments',
                      mode: 'comment',
                      meta: {
                        ...baseMeta,
                        dot: 'bg-sky-400',
                        headerBg: 'bg-sky-500/12',
                        headerBorder: 'border-sky-500/40',
                        headerText: 'text-sky-300',
                        columnBorder: 'border-sky-500/25',
                        cardHover: 'hover:border-sky-400/55',
                        countPill: 'bg-sky-500/20 text-sky-200',
                      },
                    },
                  ]
                }
                return [
                  {
                    key: ch,
                    channel: ch,
                    label: baseMeta.label,
                    mode: 'all',
                    meta: baseMeta,
                  },
                ]
              }
            )
            .map((col) => {
              const ch = col.channel
              const meta = col.meta
              const allChannelAccounts = connectedAccounts.filter(
                (a) => normalizeConnectionChannel(a.channel) === ch
              )
              const allChannelAccountIds = new Set(
                allChannelAccounts.map((a) => String(a.account_id))
              )
              const colThreads = timeFilteredThreads.filter((t) => {
                if (t.channel !== ch) return false
                if (col.accountId) {
                  const extId = String(t.external_account_id || '')
                  const metaPhoneId = String((t.metadata as any)?.phone_number_id || '')
                  if (extId !== col.accountId && metaPhoneId !== col.accountId) return false
                } else if (col.isUnassignedWa) {
                  const extId = String(t.external_account_id || '')
                  const metaPhoneId = String((t.metadata as any)?.phone_number_id || '')
                  if (allChannelAccountIds.has(extId) || allChannelAccountIds.has(metaPhoneId)) {
                    return false
                  }
                }
                if (col.mode === 'dm') return t.thread_type !== 'comment'
                if (col.mode === 'comment') return t.thread_type === 'comment'
                return true
              })
              const colAccounts = col.accountId
                ? allChannelAccounts.filter((a) => String(a.account_id) === col.accountId)
                : allChannelAccounts
              const headerSubtitle =
                col.accountSubtitle ??
                (colAccounts.length > 0
                  ? colAccounts.map((a) => a.account_handle || a.account_name).join(' • ')
                  : '')
              const unreadInCol = colThreads.reduce(
                (sum, t) => sum + Number(t.unread_count || 0),
                0
              )

              return (
                <section
                  key={col.key}
                  className={`w-[86vw] sm:w-[340px] flex-1 min-w-[300px] max-w-[440px] shrink-0 snap-start rounded-3xl bg-[#0F1422] border ${meta.columnBorder} flex flex-col overflow-hidden shadow-xl max-h-[680px]`}
                >
                  {/* Signature Channel Header */}
                  <div
                    className={`px-4 py-3 border-b ${meta.headerBorder} ${meta.headerBg} flex items-center justify-between gap-2`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <MarketingChannelLogo channel={ch} className="w-6 h-6 shrink-0" />
                      <div className="min-w-0">
                        <h3 className={`text-xs font-black uppercase tracking-wider truncate ${meta.headerText}`}>
                          {col.label}
                        </h3>
                        {headerSubtitle && (
                          <p className="text-[10px] text-slate-400 truncate">
                            {headerSubtitle}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {unreadInCol > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#C9A66B] text-[#090B12] text-[10px] font-black">
                          {unreadInCol} new
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-black ${meta.countPill}`}>
                        {colThreads.length}
                      </span>
                    </div>
                  </div>

                  {/* Column Threads Stream */}
                  <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 bg-[#090B12]/35">
                    {colThreads.length === 0 ? (
                      <div className="py-12 px-4 text-center space-y-2">
                        <div className="w-10 h-10 rounded-2xl bg-[#090B12] border border-white/10 flex items-center justify-center mx-auto">
                          <Inbox className="w-4 h-4 text-slate-500" />
                        </div>
                        <p className="text-xs font-bold text-slate-300">
                          {timeRange === 'today'
                            ? `No ${col.label} today`
                            : `No ${col.label} yet`}
                        </p>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          {ch === 'whatsapp'
                            ? 'WhatsApp chats & phone/WhatsApp Web replies (Coexistence) appear here live once your number is linked via WhatsApp Embedded Signup.'
                            : ch === 'tiktok'
                              ? 'TikTok is connected for video publishing & insights — TikTok restricts third-party DM and comment inbox APIs to select enterprise partners.'
                              : ch === 'linkedin'
                                ? 'LinkedIn is connected for post publishing only — LinkedIn restricts DM API access to Enterprise Partners.'
                                : colAccounts.length === 0
                                  ? `Connect ${col.label} via + Connect above.`
                                  : `New ${col.label} appear here automatically.`}
                        </p>
                      </div>
                    ) : (
                    colThreads.map((thread) => {
                      const isSelected = activeThread?.id === thread.id
                      const unread = Number(thread.unread_count || 0) > 0
                      const pageLabel = String((thread.metadata as any)?.account_name || '')
                      return (
                        <button
                          key={thread.id}
                          type="button"
                          onClick={() => openThread(thread)}
                          className={`w-full p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${isSelected
                              ? `${meta.headerBg} ${meta.headerBorder}`
                              : `bg-[#0E1320] border-white/[0.08] ${meta.cardHover} hover:bg-[#13192B]`
                            }`}
                        >
                          <div className="relative shrink-0">
                            {thread.contact_avatar_url ? (
                              <img
                                src={thread.contact_avatar_url}
                                alt={thread.contact_name}
                                className="w-9 h-9 rounded-full object-cover border border-white/10"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-[#090B12] border border-white/10 flex items-center justify-center text-[11px] font-black text-[#E5C687]">
                                {(thread.contact_name || '?').slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <span
                              className="w-4 h-4 rounded-full bg-[#0E1320] p-[1px] absolute -bottom-0.5 -right-0.5 flex items-center justify-center"
                              title={meta.label}
                            >
                              <MarketingChannelLogo channel={thread.channel} className="w-3.5 h-3.5" />
                            </span>
                          </div>

                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-white truncate">
                                {thread.contact_name}
                              </p>
                              <span className="text-[10px] text-slate-400 shrink-0 whitespace-nowrap">
                                {formatChatDateTime(thread.last_message_at)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[9px] font-bold uppercase border ${meta.badge}`}
                              >
                                <MarketingChannelLogo channel={thread.channel} className="w-3 h-3 shrink-0" />
                                <span>
                                  {meta.shortLabel}{' '}
                                  {thread.thread_type === 'email'
                                    ? 'Email'
                                    : thread.thread_type === 'comment'
                                      ? 'Comment'
                                      : 'DM'}
                                </span>
                              </span>

                              {pageLabel && (
                                <span className="text-[10px] text-slate-400 truncate max-w-[125px]">
                                  {pageLabel}
                                </span>
                              )}

                              <HandlerTagBadge thread={thread} compact={true} />

                              {unread && (
                                <span className="px-1.5 py-0.2 rounded-full bg-[#C9A66B] text-[#090B12] text-[9px] font-black">
                                  {thread.unread_count}
                                </span>
                              )}
                            </div>

                            {thread.thread_type === 'email' && thread.post_reference_title && (
                              <p className="text-[11px] font-semibold text-[#E5C687]/90 truncate">
                                {thread.post_reference_title}
                              </p>
                            )}

                            <p
                              className={`text-[11px] line-clamp-2 leading-relaxed ${unread ? 'text-slate-100 font-semibold' : 'text-slate-400'
                                }`}
                            >
                              {thread.last_message_preview || 'No preview'}
                            </p>
                          </div>
                        </button>
                      )
                    })
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}

      {/* SLIDE-OVER CONVERSATION DRAWER (Full-screen on phone, right drawer on desktop) */}
      {activeThread && activeHandler && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end"
          onClick={closeActiveThread}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-2xl h-full bg-[#090B12] border-l border-white/10 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="px-4 py-3.5 border-b border-white/[0.08] bg-[#0F1422] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={closeActiveThread}
                  className="p-2 rounded-xl bg-white/[0.05] text-slate-300 hover:text-white cursor-pointer shrink-0"
                  aria-label="Back to channel columns"
                >
                  <ArrowLeft className="w-4 h-4 sm:hidden" />
                  <X className="w-4 h-4 hidden sm:block" />
                </button>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-black text-white truncate">
                      {activeThread.contact_name}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${(CHANNEL_META[activeThread.channel] || CHANNEL_META.all).badge
                        }`}
                    >
                      <MarketingChannelLogo channel={activeThread.channel} className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {(CHANNEL_META[activeThread.channel] || CHANNEL_META.all).label}{' '}
                        {activeThread.thread_type === 'email'
                          ? 'Email'
                          : activeThread.thread_type === 'comment'
                            ? 'Comment'
                            : 'DM'}
                      </span>
                    </span>
                    <HandlerTagBadge thread={activeThread} />
                  </div>
                  {activeThread.post_reference_title && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5 truncate">
                      <span className="truncate max-w-[260px] sm:max-w-[420px]">
                        {activeThread.thread_type === 'email' ? 'Subject: ' : 'On: '}
                        {activeThread.post_reference_title}
                      </span>
                      {activeThread.post_reference_url && (
                        <a
                          href={activeThread.post_reference_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 text-[#E5C687] hover:underline shrink-0"
                        >
                          View <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {activeHandler.mode !== 'ai' ? (
                  <button
                    type="button"
                    disabled={updatingMode}
                    onClick={() => handleSwitchHandlerMode('ai')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/45 text-cyan-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    title="Hand this conversation back to AI Bot"
                  >
                    {updatingMode ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Bot className="w-3.5 h-3.5 text-cyan-300" />
                    )}
                    <span>Hand Back to AI</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={runningAi}
                    onClick={handleRunAiReply}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/45 text-cyan-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    title="Ask AI Bot to evaluate & respond (or escalate to Request Human)"
                  >
                    {runningAi ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-cyan-300" />
                    )}
                    <span>{runningAi ? 'AI Thinking...' : 'AI Reply'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleResolve}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${activeThread.status === 'resolved'
                      ? 'bg-amber-500/15 border-amber-500/35 text-amber-300 hover:bg-amber-500/25'
                      : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/25'
                    }`}
                >
                  {activeThread.status === 'resolved' ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" /> Reopen
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                    </>
                  )}
                </button>
              </div>
            </div>

            {activeHandler.mode === 'request_human' && (
              <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/30 flex items-center justify-between gap-2 text-xs text-amber-200">
                <div className="flex items-center gap-2 min-w-0">
                  <Hand className="w-4 h-4 text-amber-300 shrink-0" />
                  <span className="truncate">
                    <strong>Request Human:</strong>{' '}
                    {activeHandler.humanRequestedReason ||
                      'AI delegated this chat for a human team member.'}
                  </span>
                </div>
                <span className="text-[11px] text-amber-300/90 shrink-0 hidden sm:inline">
                  Reply below to claim
                </span>
              </div>
            )}

            {/* Messages Stream */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loadingMessages ? (
                <div className="py-16 flex items-center justify-center gap-2 text-xs text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-[#C9A66B]" />
                  <span>Loading messages...</span>
                </div>
              ) : messages.length === 0 ? (
                <p className="text-center text-xs text-slate-500 py-12">
                  No messages in this thread yet.
                </p>
              ) : (
                messages.map((msg, idx) => {
                  const isOutbound = msg.direction === 'outbound'
                  const isBotMsg =
                    msg.sender_id === 'ai-bot' || msg.sent_by_email === 'ai-bot@cillah.dev'
                  const curDay = new Date(msg.sent_at).toDateString()
                  const prevDay = idx > 0 ? new Date(messages[idx - 1].sent_at).toDateString() : ''
                  const showDayDivider = idx === 0 || curDay !== prevDay
                  const hiddenCommentIds: string[] = Array.isArray(
                    activeThread.metadata?.hidden_comment_ids
                  )
                    ? activeThread.metadata.hidden_comment_ids
                    : []
                  const extId = String(msg.external_message_id || '')
                  const isHiddenComment = hiddenCommentIds.includes(extId)
                  const isCommentMsg =
                    (activeThread.channel === 'instagram' || activeThread.channel === 'facebook') &&
                    Boolean(extId) &&
                    !extId.startsWith('local-') &&
                    !extId.startsWith('m_') &&
                    (activeThread.thread_type === 'comment' ||
                      String(activeThread.metadata?.comment_id || '') === extId ||
                      (activeThread.channel === 'facebook' && /^\d+_\d+$/.test(extId)) ||
                      (activeThread.channel === 'instagram' && /^\d{10,}$/.test(extId)))
                  const canModerateComment = isCommentMsg && permissions.canUploadAndDraft
                  return (
                    <div key={msg.id} className="space-y-2.5">
                      {showDayDivider && (
                        <div className="flex items-center justify-center py-1">
                          <span className="px-3 py-0.5 rounded-full bg-white/[0.05] border border-white/10 text-[10px] font-medium text-slate-400">
                            {formatDayDivider(msg.sent_at)}
                          </span>
                        </div>
                      )}
                      <div
                        className={`flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-sm ${isOutbound
                              ? isBotMsg
                                ? 'bg-cyan-500/15 border border-cyan-400/40 text-white rounded-br-sm'
                                : 'bg-[#C9A66B]/20 border border-[#C9A66B]/45 text-white rounded-br-sm'
                              : 'bg-[#0F1422] border border-white/10 text-slate-100 rounded-bl-sm'
                            } ${isHiddenComment ? 'opacity-65' : ''}`}
                        >
                          <p
                            className={`text-[10px] font-bold mb-1 inline-flex items-center gap-1.5 ${isBotMsg ? 'text-cyan-300' : 'text-[#E5C687]'
                              }`}
                          >
                            {isBotMsg ? <Bot className="w-3 h-3" /> : null}
                            <span>{msg.sender_name}</span>
                            {isCommentMsg && (
                              <span className="px-1.5 py-0.5 rounded bg-blue-500/15 border border-blue-400/30 text-blue-300 text-[9px] font-bold">
                                Comment
                              </span>
                            )}
                            {isHiddenComment && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[9px] font-bold">
                                Hidden
                              </span>
                            )}
                          </p>
                          <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 mt-1 px-1 text-[10px] text-slate-400">
                          <span>{formatChatDateTime(msg.sent_at)}</span>
                          {isOutbound && msg.delivery_status === 'sent' && (
                            <span className="inline-flex items-center gap-0.5 text-emerald-400">
                              <Check className="w-3 h-3" /> Sent
                            </span>
                          )}
                          {isOutbound && msg.delivery_status === 'failed' && (
                            <span
                              className="inline-flex items-center gap-0.5 text-rose-400"
                              title={msg.error_message || 'Delivery failed'}
                            >
                              <AlertCircle className="w-3 h-3" />{' '}
                              {msg.error_message || 'Not delivered'}
                            </span>
                          )}
                          {isOutbound && msg.delivery_status === 'local_only' && (
                            <span className="text-amber-400">Saved locally</span>
                          )}
                          {canModerateComment && (
                            <>
                              <button
                                type="button"
                                disabled={Boolean(moderatingKey)}
                                onClick={() => {
                                  setCommentEditTargetId(null)
                                  if (commentReplyTargetId === msg.id) {
                                    setCommentReplyTargetId(null)
                                    setCommentReplyText('')
                                  } else {
                                    setCommentReplyTargetId(msg.id)
                                    setCommentReplyText('')
                                  }
                                }}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/25 text-blue-300 cursor-pointer disabled:opacity-50"
                              >
                                <Reply className="w-2.5 h-2.5" />
                                <span>Reply</span>
                              </button>
                              {isOutbound && activeThread.channel === 'facebook' && (
                                <button
                                  type="button"
                                  disabled={Boolean(moderatingKey)}
                                  onClick={() => {
                                    setCommentReplyTargetId(null)
                                    if (commentEditTargetId === msg.id) {
                                      setCommentEditTargetId(null)
                                      setCommentEditText('')
                                    } else {
                                      setCommentEditTargetId(msg.id)
                                      setCommentEditText(msg.body)
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/25 text-amber-300 cursor-pointer disabled:opacity-50"
                                >
                                  <Pencil className="w-2.5 h-2.5" />
                                  <span>Edit</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={Boolean(moderatingKey)}
                                onClick={() =>
                                  handleModerateComment(msg, isHiddenComment ? 'unhide' : 'hide')
                                }
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-slate-300 hover:text-white cursor-pointer disabled:opacity-50"
                              >
                                {moderatingKey ===
                                `${msg.id}:${isHiddenComment ? 'unhide' : 'hide'}` ? (
                                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                ) : isHiddenComment ? (
                                  <Eye className="w-2.5 h-2.5" />
                                ) : (
                                  <EyeOff className="w-2.5 h-2.5" />
                                )}
                                <span>{isHiddenComment ? 'Unhide' : 'Hide'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={Boolean(moderatingKey)}
                                onClick={() => handleModerateComment(msg, 'delete')}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 cursor-pointer disabled:opacity-50"
                              >
                                {moderatingKey === `${msg.id}:delete` ? (
                                  <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                ) : (
                                  <Trash2 className="w-2.5 h-2.5" />
                                )}
                                <span>Delete</span>
                              </button>
                            </>
                          )}
                        </div>

                        {canModerateComment && commentReplyTargetId === msg.id && (
                          <div className="mt-2 w-full max-w-[85%] sm:max-w-[78%] flex items-center gap-1.5">
                            <input
                              type="text"
                              value={commentReplyText}
                              onChange={(e) => setCommentReplyText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  handleModerateComment(msg, 'reply', commentReplyText)
                                }
                              }}
                              placeholder="Write a public comment reply..."
                              className="flex-1 rounded-lg bg-[#090B12] border border-blue-500/40 px-2.5 py-1.5 text-[11px] text-white placeholder-slate-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={Boolean(moderatingKey) || !commentReplyText.trim()}
                              onClick={() => handleModerateComment(msg, 'reply', commentReplyText)}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-500 hover:bg-blue-400 text-slate-950 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              {moderatingKey === `${msg.id}:reply` ? 'Posting...' : 'Reply'}
                            </button>
                          </div>
                        )}

                        {canModerateComment && commentEditTargetId === msg.id && (
                          <div className="mt-2 w-full max-w-[85%] sm:max-w-[78%] flex items-center gap-1.5">
                            <input
                              type="text"
                              value={commentEditText}
                              onChange={(e) => setCommentEditText(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault()
                                  handleModerateComment(msg, 'edit', commentEditText)
                                }
                              }}
                              placeholder="Edit your Facebook comment..."
                              className="flex-1 rounded-lg bg-[#090B12] border border-amber-500/40 px-2.5 py-1.5 text-[11px] text-white placeholder-slate-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              disabled={Boolean(moderatingKey) || !commentEditText.trim()}
                              onClick={() => handleModerateComment(msg, 'edit', commentEditText)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                            >
                              {moderatingKey === `${msg.id}:edit` ? 'Saving...' : 'Save'}
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Reply Composer */}
            <div className="border-t border-white/[0.08] bg-[#0F1422] p-3.5 space-y-1.5">
              {activeHandler.mode !== 'human' && permissions.canUploadAndDraft && (
                <p className="text-[10px] text-slate-400 px-1">
                  Sending a message will automatically take over from{' '}
                  {activeHandler.mode === 'request_human' ? 'Request Human' : 'AI Bot'} and tag
                  this chat to <strong className="text-emerald-300">your name</strong>.
                </p>
              )}
              <form onSubmit={handleSendReply} className="flex items-end gap-2">
                <textarea
                  rows={2}
                  disabled={!permissions.canUploadAndDraft || sendingReply}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault()
                      handleSendReply(e)
                    }
                  }}
                  placeholder={
                    permissions.canUploadAndDraft
                      ? `Reply to ${activeThread.contact_name} on ${(CHANNEL_META[activeThread.channel] || CHANNEL_META.all).label
                      }... (Enter to send)`
                      : 'Read-only Analyst mode — replying is disabled.'
                  }
                  className="flex-1 resize-none rounded-xl bg-[#090B12] border border-white/10 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B] disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!permissions.canUploadAndDraft || !replyText.trim() || sendingReply}
                  className="h-10 px-4 rounded-xl bg-gradient-to-r from-[#C9A66B] to-[#E5C687] hover:opacity-95 text-[#090B12] font-black text-xs inline-flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-40 shrink-0"
                >
                  {sendingReply ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5" />
                  )}
                  <span>Send</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
