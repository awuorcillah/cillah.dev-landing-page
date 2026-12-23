'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { toast } from 'sonner'
import {
  Search,
  Send,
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
  Smile,
  SmilePlus,
  Plus,
  FileText,
  MapPin,
  BarChart2,
  Calendar,
  Store,
  Download,
  Pin,
  PinOff,
  Star,
  Tag,
  Users,
  Info,
  ShoppingBag,
  ShieldAlert,
  FileEdit,
  Mail,
  Menu,
  Bookmark,
  MessageCircle,
  MessageSquare,
} from 'lucide-react'
import type { getRolePermissions } from '@/lib/marketing-config'
import type {
  InboxMessageRecord,
  InboxReplyAttachment,
  InboxThreadRecord,
  MessageReactionEntry,
} from '@/lib/social-inbox'
import { getThreadHandlerInfo, type InboxHandlerMode } from '@/lib/inbox-ai-handler'
import { MarketingChannelLogo } from '@/components/marketing/channel-brand-logo'
import { QUICK_REACTION_EMOJIS } from '@/components/marketing/inbox-emoji-data'
import InboxEmojiPopover from '@/components/marketing/inbox-emoji-popover'
import WhatsAppChatComposer from '@/components/marketing/whatsapp-chat-composer'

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

type TimeRangeFilter = 'all' | '24h' | '7d' | 'custom'

function getTodayDateInputValue(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function formatCustomDateLabel(yyyyMmDd: string): string {
  const parts = yyyyMmDd.split('-').map(Number)
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return yyyyMmDd
  const [y, m, d] = parts
  const dt = new Date(y, m - 1, d)
  if (Number.isNaN(dt.getTime())) return yyyyMmDd
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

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

function isThreadPinned(t: InboxThreadRecord): boolean {
  return Boolean((t.metadata as any)?.pinned)
}

type ChatLabelColor =
  | 'emerald'
  | 'red'
  | 'blue'
  | 'orange'
  | 'amber'
  | 'purple'
  | 'pink'
  | 'teal'

interface ChatLabelItem {
  id: string
  name: string
  color: ChatLabelColor
  isPreset?: boolean
}

const CHAT_LABEL_COLOR_ORDER: ChatLabelColor[] = [
  'emerald',
  'red',
  'blue',
  'orange',
  'amber',
  'purple',
  'pink',
  'teal',
]

const CHAT_LABEL_STYLES: Record<
  ChatLabelColor,
  { name: string; dot: string; swatch: string; pill: string; cardBorder: string }
> = {
  emerald: {
    name: 'Green',
    dot: 'bg-emerald-400',
    swatch: 'bg-emerald-500',
    pill: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
    cardBorder: 'border-l-[3px] border-l-emerald-400',
  },
  red: {
    name: 'Red',
    dot: 'bg-red-500',
    swatch: 'bg-red-500',
    pill: 'bg-red-500/20 text-red-200 border-red-400/55',
    cardBorder: 'border-l-[3px] border-l-red-500',
  },
  blue: {
    name: 'Blue',
    dot: 'bg-blue-400',
    swatch: 'bg-blue-500',
    pill: 'bg-blue-500/20 text-blue-200 border-blue-400/50',
    cardBorder: 'border-l-[3px] border-l-blue-400',
  },
  orange: {
    name: 'Orange',
    dot: 'bg-orange-500',
    swatch: 'bg-orange-500',
    pill: 'bg-orange-500/20 text-orange-200 border-orange-400/55',
    cardBorder: 'border-l-[3px] border-l-orange-500',
  },
  amber: {
    name: 'Gold',
    dot: 'bg-amber-400',
    swatch: 'bg-amber-400',
    pill: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
    cardBorder: 'border-l-[3px] border-l-amber-400',
  },
  purple: {
    name: 'Purple',
    dot: 'bg-purple-400',
    swatch: 'bg-purple-500',
    pill: 'bg-purple-500/20 text-purple-200 border-purple-400/50',
    cardBorder: 'border-l-[3px] border-l-purple-400',
  },
  pink: {
    name: 'Pink',
    dot: 'bg-pink-400',
    swatch: 'bg-pink-500',
    pill: 'bg-pink-500/20 text-pink-200 border-pink-400/50',
    cardBorder: 'border-l-[3px] border-l-pink-400',
  },
  teal: {
    name: 'Teal',
    dot: 'bg-teal-400',
    swatch: 'bg-teal-500',
    pill: 'bg-teal-500/20 text-teal-200 border-teal-400/50',
    cardBorder: 'border-l-[3px] border-l-teal-400',
  },
}

const PRESET_CHAT_LABELS: ChatLabelItem[] = [
  { id: 'resolved', name: 'Resolved', color: 'emerald', isPreset: true },
  { id: 'request_human', name: 'Request Human', color: 'red', isPreset: true },
  { id: 'nurture', name: 'Nurture', color: 'blue', isPreset: true },
  { id: 'hot_lead', name: 'Hot Lead', color: 'orange', isPreset: true },
  { id: 'booked', name: 'Booked', color: 'purple', isPreset: true },
  { id: 'paid', name: 'Paid', color: 'amber', isPreset: true },
  { id: 'signed_up', name: 'Signed Up', color: 'teal', isPreset: true },
  { id: 'spam', name: 'Spam', color: 'pink', isPreset: true },
]

const PRESET_CHAT_LABEL_IDS = new Set(PRESET_CHAT_LABELS.map((l) => l.id))

function normalizeChatLabelColor(raw: unknown): ChatLabelColor {
  const str = String(raw || '').toLowerCase().trim() as ChatLabelColor
  return CHAT_LABEL_COLOR_ORDER.includes(str) ? str : 'blue'
}

function getThreadChatLabels(t: InboxThreadRecord): ChatLabelItem[] {
  const metaLabels = (t.metadata as any)?.chat_labels
  const result: ChatLabelItem[] = []
  const seen = new Set<string>()

  if (Array.isArray(metaLabels)) {
    for (const raw of metaLabels) {
      if (!raw || typeof raw !== 'object') continue
      const name = String((raw as any).name || '').trim()
      const id = String((raw as any).id || '').trim()
      if (!name || !id || seen.has(id)) continue
      seen.add(id)
      result.push({
        id,
        name,
        color: normalizeChatLabelColor((raw as any).color),
        isPreset: PRESET_CHAT_LABEL_IDS.has(id),
      })
    }
  }

  if (t.status === 'resolved' && !seen.has('resolved')) {
    seen.add('resolved')
    result.unshift(PRESET_CHAT_LABELS[0])
  }

  if (getThreadHandlerInfo(t).mode === 'request_human' && !seen.has('request_human')) {
    seen.add('request_human')
    result.push(PRESET_CHAT_LABELS[1])
  }

  return result
}

type EmailFolderKey =
  | 'all_inboxes'
  | 'primary'
  | 'promotions'
  | 'social'
  | 'updates'
  | 'starred'
  | 'important'
  | 'purchases'
  | 'sent'
  | 'drafts'
  | 'all_mail'
  | 'spam'
  | 'trash'
  | `label:${string}`

type EmailCategory = 'primary' | 'promotions' | 'social' | 'updates'

interface EmailMetaNormalized {
  inInbox: boolean
  category: EmailCategory
  isStarred: boolean
  isImportant: boolean
  isSent: boolean
  isDraft: boolean
  isSpam: boolean
  isTrash: boolean
  isUnread: boolean
  isPurchase: boolean
  customLabels: string[]
}

function getEmailMeta(t: InboxThreadRecord): EmailMetaNormalized {
  const m = (t.metadata || {}) as Record<string, any>
  const hasSyncedMeta =
    Array.isArray(m.gmail_labels) || typeof m.email_in_inbox === 'boolean'
  const rawCat = String(m.email_category || 'primary').toLowerCase()
  const category: EmailCategory =
    rawCat === 'promotions' || rawCat === 'social' || rawCat === 'updates'
      ? rawCat
      : 'primary'
  const textForPurchase = `${t.post_reference_title || ''} ${(
    t.last_message_preview || ''
  ).slice(0, 280)}`
  const inferredPurchase =
    typeof m.email_is_purchase === 'boolean'
      ? m.email_is_purchase
      : /\b(order|receipt|invoice|payment|purchase|billing|subscription|paid|charged)\b/i.test(
          textForPurchase
        )

  return {
    inInbox: hasSyncedMeta ? Boolean(m.email_in_inbox) : true,
    category,
    isStarred: Boolean(m.email_is_starred),
    isImportant: Boolean(m.email_is_important),
    isSent: Boolean(m.email_is_sent),
    isDraft: Boolean(m.email_is_draft),
    isSpam: Boolean(m.email_is_spam),
    isTrash: Boolean(m.email_is_trash),
    isUnread:
      Number(t.unread_count || 0) > 0 ||
      (typeof m.email_is_unread === 'boolean' && m.email_is_unread),
    isPurchase: inferredPurchase,
    customLabels: Array.isArray(m.gmail_custom_labels)
      ? m.gmail_custom_labels.map((x: any) => String(x)).filter(Boolean)
      : [],
  }
}

function matchesEmailFolder(t: InboxThreadRecord, folder: EmailFolderKey): boolean {
  const em = getEmailMeta(t)
  if (folder.startsWith('label:')) {
    const target = folder.slice('label:'.length)
    return em.customLabels.includes(target)
  }
  switch (folder) {
    case 'all_inboxes':
      return em.inInbox && !em.isSpam && !em.isTrash
    case 'primary':
      return em.inInbox && em.category === 'primary' && !em.isSpam && !em.isTrash
    case 'promotions':
      return em.inInbox && em.category === 'promotions' && !em.isSpam && !em.isTrash
    case 'social':
      return em.inInbox && em.category === 'social' && !em.isSpam && !em.isTrash
    case 'updates':
      return em.inInbox && em.category === 'updates' && !em.isSpam && !em.isTrash
    case 'starred':
      return em.isStarred && !em.isTrash
    case 'important':
      return em.isImportant && !em.isSpam && !em.isTrash
    case 'purchases':
      return em.isPurchase && !em.isSpam && !em.isTrash
    case 'sent':
      return em.isSent && !em.isTrash
    case 'drafts':
      return em.isDraft && !em.isTrash
    case 'all_mail':
      return !em.isSpam && !em.isTrash
    case 'spam':
      return em.isSpam
    case 'trash':
      return em.isTrash
    default:
      return true
  }
}

function getEmailFolderLabel(folder: EmailFolderKey): string {
  if (folder.startsWith('label:')) return folder.slice('label:'.length)
  switch (folder) {
    case 'all_inboxes':
      return 'All inboxes'
    case 'primary':
      return 'Primary'
    case 'promotions':
      return 'Promotions'
    case 'social':
      return 'Social'
    case 'updates':
      return 'Updates'
    case 'starred':
      return 'Starred'
    case 'important':
      return 'Important'
    case 'purchases':
      return 'Purchases'
    case 'sent':
      return 'Sent'
    case 'drafts':
      return 'Drafts'
    case 'all_mail':
      return 'All mail'
    case 'spam':
      return 'Spam'
    case 'trash':
      return 'Bin'
    default:
      return 'Primary'
  }
}

function sortThreadsWithPinnedFirst(list: InboxThreadRecord[]): InboxThreadRecord[] {
  return [...list].sort((a, b) => {
    const aPinned = isThreadPinned(a)
    const bPinned = isThreadPinned(b)
    if (aPinned !== bPinned) return aPinned ? -1 : 1
    if (aPinned && bPinned) {
      const aPinTs = Date.parse(String((a.metadata as any)?.pinned_at || '')) || 0
      const bPinTs = Date.parse(String((b.metadata as any)?.pinned_at || '')) || 0
      if (aPinTs !== bPinTs) return bPinTs - aPinTs
    }
    const aMsgTs = Date.parse(String(a.last_message_at || '')) || 0
    const bMsgTs = Date.parse(String(b.last_message_at || '')) || 0
    return bMsgTs - aMsgTs
  })
}

function matchesTimeRange(
  iso: string,
  range: TimeRangeFilter,
  customDate?: string
): boolean {
  if (range === 'all') return true
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return false
  if (range === '24h') {
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000
    return date.getTime() >= dayAgo
  }
  if (range === 'custom') {
    if (!customDate) return true
    const parts = customDate.split('-').map(Number)
    if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return true
    const [y, m, d] = parts
    return (
      date.getFullYear() === y &&
      date.getMonth() === m - 1 &&
      date.getDate() === d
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
    spam: 0,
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

  const [handlerFilter, setHandlerFilter] = useState<'all' | InboxHandlerMode | 'spam'>('all')
  const [statusFilter, setStatusFilter] = useState<'open' | 'resolved' | 'all'>('open')
  const [timeRange, setTimeRange] = useState<TimeRangeFilter>('all')
  const [customDate, setCustomDate] = useState<string>('')
  const [timeDropdownOpen, setTimeDropdownOpen] = useState(false)
  const timeMenuRef = useRef<HTMLDivElement>(null)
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
  const [togglingPinId, setTogglingPinId] = useState<string | null>(null)
  const [customChatLabels, setCustomChatLabels] = useState<ChatLabelItem[]>([])
  const [labelMenuOpen, setLabelMenuOpen] = useState(false)
  const [savingLabelsThreadId, setSavingLabelsThreadId] = useState<string | null>(null)
  const [newLabelName, setNewLabelName] = useState('')
  const [newLabelColor, setNewLabelColor] = useState<ChatLabelColor>('purple')
  const labelMenuRef = useRef<HTMLDivElement>(null)
  const [emailFolderByCol, setEmailFolderByCol] = useState<Record<string, EmailFolderKey>>({})
  const [emailMenuOpenCol, setEmailMenuOpenCol] = useState<string | null>(null)
  const [togglingStarId, setTogglingStarId] = useState<string | null>(null)
  const [socialTabByCol, setSocialTabByCol] = useState<Record<string, 'dm' | 'comment'>>({})

  // Emoji reactions, quote replies, and non-WhatsApp emoji picker state
  const [replyingToMsg, setReplyingToMsg] = useState<InboxMessageRecord | null>(null)
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null)
  const [fullReactionPickerMsgId, setFullReactionPickerMsgId] = useState<string | null>(null)
  const [reactingMsgId, setReactingMsgId] = useState<string | null>(null)
  const [nonWaEmojiOpen, setNonWaEmojiOpen] = useState(false)
  const [waSubOverlayOpen, setWaSubOverlayOpen] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const didInitialAutoSyncRef = useRef(false)
  const didRestoreThreadRef = useRef(false)
  const activeThreadIdRef = useRef<string | null>(null)
  const pushedThreadHistoryRef = useRef(false)
  const boardScrollRef = useRef<HTMLDivElement>(null)
  const savedBoardScrollLeftRef = useRef<number | null>(null)
  const messagesCacheRef = useRef<Map<string, InboxMessageRecord[]>>(new Map())
  const scrollBehaviorRef = useRef<'auto' | 'smooth'>('auto')

  useEffect(() => {
    activeThreadIdRef.current = activeThread?.id || null
  }, [activeThread])

  useEffect(() => {
    if (typeof document === 'undefined' || !activeThread) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [activeThread])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(`marketing_chat_custom_labels:${organizationSlug}`)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          const valid = parsed
            .filter((item) => item && typeof item === 'object' && item.id && item.name)
            .filter((item) => !PRESET_CHAT_LABEL_IDS.has(String(item.id)))
            .map((item) => ({
              id: String(item.id),
              name: String(item.name).trim().slice(0, 40),
              color: normalizeChatLabelColor(item.color),
            }))
          setCustomChatLabels(valid)
        }
      } else {
        setCustomChatLabels([])
      }
    } catch {
      setCustomChatLabels([])
    }
  }, [organizationSlug])

  useEffect(() => {
    if (threads.length === 0 || typeof window === 'undefined') return
    setCustomChatLabels((prev) => {
      const map = new Map<string, ChatLabelItem>(prev.map((l) => [l.id, l]))
      let changed = false
      for (const t of threads) {
        const rawList = (t.metadata as any)?.chat_labels
        if (!Array.isArray(rawList)) continue
        for (const raw of rawList) {
          if (!raw || typeof raw !== 'object') continue
          const id = String((raw as any).id || '').trim()
          const name = String((raw as any).name || '').trim().slice(0, 40)
          if (!id || !name || PRESET_CHAT_LABEL_IDS.has(id)) continue
          if (!map.has(id)) {
            map.set(id, { id, name, color: normalizeChatLabelColor((raw as any).color) })
            changed = true
          }
        }
      }
      if (!changed) return prev
      const next = Array.from(map.values())
      try {
        window.localStorage.setItem(
          `marketing_chat_custom_labels:${organizationSlug}`,
          JSON.stringify(next)
        )
      } catch {}
      return next
    })
  }, [threads, organizationSlug])

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setFilterDropdownOpen(false)
      }
      if (timeMenuRef.current && !timeMenuRef.current.contains(e.target as Node)) {
        setTimeDropdownOpen(false)
      }
      if (labelMenuRef.current && !labelMenuRef.current.contains(e.target as Node)) {
        setLabelMenuOpen(false)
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
            json.handlerCounts || { all: 0, ai: 0, request_human: 0, human: 0, spam: 0 }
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
      if (activeThreadIdRef.current) return
      fetchThreads(true)
    }, 12000)
    return () => clearInterval(pollTimer)
  }, [fetchThreads, runBackgroundSync])

  const clearDrawerUiAndRestoreScroll = useCallback(() => {
    if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    activeThreadIdRef.current = null
    setActiveThread(null)
    setReplyingToMsg(null)
    setReactionPickerMsgId(null)
    setFullReactionPickerMsgId(null)
    setNonWaEmojiOpen(false)
    setWaSubOverlayOpen(false)
    setLabelMenuOpen(false)
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(`marketing_active_thread:${organizationSlug}`)
      } catch {}
      const targetScrollLeft = savedBoardScrollLeftRef.current
      savedBoardScrollLeftRef.current = null
      if (targetScrollLeft !== null) {
        window.requestAnimationFrame(() => {
          if (boardScrollRef.current) {
            boardScrollRef.current.scrollLeft = targetScrollLeft
          }
        })
      }
    }
  }, [organizationSlug])

  const openThread = useCallback(
    async (thread: InboxThreadRecord, pushHistory = true) => {
      if (!activeThreadIdRef.current) {
        savedBoardScrollLeftRef.current = boardScrollRef.current?.scrollLeft ?? null
      }
      activeThreadIdRef.current = thread.id
      setActiveThread(thread)
      setReplyingToMsg(null)
      setReactionPickerMsgId(null)
      setFullReactionPickerMsgId(null)
      setNonWaEmojiOpen(false)
      setLabelMenuOpen(false)
      scrollBehaviorRef.current = 'auto'

      const cachedMsgs = messagesCacheRef.current.get(thread.id)
      if (cachedMsgs) {
        setMessages(cachedMsgs)
        setLoadingMessages(false)
      } else {
        setMessages([])
        setLoadingMessages(true)
      }

      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.setItem(
            `marketing_active_thread:${organizationSlug}`,
            thread.id
          )
        } catch {}
        if (pushHistory) {
          const currentUrl = new URL(window.location.href)
          const existingState =
            window.history.state && typeof window.history.state === 'object'
              ? window.history.state
              : {}
          if (!pushedThreadHistoryRef.current && !currentUrl.searchParams.get('thread')) {
            if (currentUrl.searchParams.get('marketing_tab') !== 'inbox') {
              const baseUrl = new URL(currentUrl.toString())
              baseUrl.searchParams.set('marketing_tab', 'inbox')
              baseUrl.searchParams.delete('thread')
              const baseState: Record<string, any> = {
                ...existingState,
                marketing_tab: 'inbox',
              }
              delete baseState.thread
              delete baseState.inbox_drawer
              window.history.replaceState(baseState, '', `${baseUrl.pathname}${baseUrl.search}`)
            }
            const nextUrl = new URL(window.location.href)
            nextUrl.searchParams.set('marketing_tab', 'inbox')
            nextUrl.searchParams.set('thread', thread.id)
            window.history.pushState(
              {
                ...existingState,
                marketing_tab: 'inbox',
                thread: thread.id,
                inbox_drawer: true,
              },
              '',
              `${nextUrl.pathname}${nextUrl.search}`
            )
            pushedThreadHistoryRef.current = true
          } else {
            currentUrl.searchParams.set('marketing_tab', 'inbox')
            currentUrl.searchParams.set('thread', thread.id)
            window.history.replaceState(
              {
                ...existingState,
                marketing_tab: 'inbox',
                thread: thread.id,
              },
              '',
              `${currentUrl.pathname}${currentUrl.search}`
            )
          }
        }
      }

      try {
        const res = await fetch(
          `/api/marketing/inbox/${encodeURIComponent(thread.id)}?org=${encodeURIComponent(
            organizationSlug
          )}`,
          { cache: 'no-store' }
        )
        const json = await res.json()
        if (res.ok) {
          const fetchedMsgs: InboxMessageRecord[] = json.messages || []
          messagesCacheRef.current.set(thread.id, fetchedMsgs)
          if (activeThreadIdRef.current === thread.id) {
            setMessages(fetchedMsgs)
            if (json.thread) setActiveThread(json.thread)
          }
          setThreads((prev) =>
            prev.map((t) => (t.id === thread.id ? { ...t, unread_count: 0 } : t))
          )
        }
      } catch {
        if (activeThreadIdRef.current === thread.id) {
          toast.error('Could not load conversation messages.')
        }
      } finally {
        if (activeThreadIdRef.current === thread.id) {
          setLoadingMessages(false)
        }
      }
    },
    [organizationSlug]
  )

  const closeActiveThread = useCallback(() => {
    clearDrawerUiAndRestoreScroll()
    if (typeof window !== 'undefined') {
      if (pushedThreadHistoryRef.current) {
        pushedThreadHistoryRef.current = false
        window.history.back()
      } else {
        const url = new URL(window.location.href)
        url.searchParams.set('marketing_tab', 'inbox')
        url.searchParams.delete('thread')
        const mergedState: Record<string, any> = {
          ...(window.history.state && typeof window.history.state === 'object'
            ? window.history.state
            : {}),
          marketing_tab: 'inbox',
        }
        delete mergedState.thread
        delete mergedState.inbox_drawer
        window.history.replaceState(mergedState, '', `${url.pathname}${url.search}`)
      }
    }
  }, [clearDrawerUiAndRestoreScroll])

  // Restore active thread from ?thread=... after refresh/remount so user stays in the exact chat
  useEffect(() => {
    if (didRestoreThreadRef.current || activeThread || threads.length === 0) return
    if (typeof window === 'undefined') return
    const params = new URLSearchParams(window.location.search)
    const targetId = params.get('thread')
    if (!targetId) {
      didRestoreThreadRef.current = true
      return
    }
    const matched = threads.find((t) => t.id === targetId)
    if (matched) {
      didRestoreThreadRef.current = true
      openThread(matched, false)
    }
  }, [threads, activeThread, openThread])

  // Pressing phone Back button or Escape while reading a chat returns cleanly to the columns!
  useEffect(() => {
    if (typeof window === 'undefined') return
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search)
      if (!params.get('thread')) {
        pushedThreadHistoryRef.current = false
        if (activeThreadIdRef.current !== null) {
          clearDrawerUiAndRestoreScroll()
        }
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (fullReactionPickerMsgId) {
        setFullReactionPickerMsgId(null)
        return
      }
      if (reactionPickerMsgId) {
        setReactionPickerMsgId(null)
        return
      }
      if (nonWaEmojiOpen) {
        setNonWaEmojiOpen(false)
        return
      }
      if (labelMenuOpen) {
        setLabelMenuOpen(false)
        return
      }
      if (waSubOverlayOpen) {
        return
      }
      if (activeThread) {
        closeActiveThread()
      }
    }
    window.addEventListener('popstate', handlePopState)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('popstate', handlePopState)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [
    activeThread,
    closeActiveThread,
    clearDrawerUiAndRestoreScroll,
    fullReactionPickerMsgId,
    reactionPickerMsgId,
    nonWaEmojiOpen,
    labelMenuOpen,
    waSubOverlayOpen,
  ])

  useEffect(() => {
    if (messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: scrollBehaviorRef.current })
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

  // Apply Time Range filter client-side (24 hrs / 7 Days / All / Custom Date)
  const timeFilteredThreads = threads.filter((t) =>
    matchesTimeRange(t.last_message_at, timeRange, customDate)
  )

  const timeSummaryLabel =
    timeRange === '24h'
      ? '24 hrs'
      : timeRange === '7d'
        ? '7 Days'
        : timeRange === 'custom'
          ? customDate
            ? formatCustomDateLabel(customDate)
            : 'Custom Date'
          : 'All Time'

  const timeRangeEmptySuffix =
    timeRange === '24h'
      ? 'in the last 24 hrs'
      : timeRange === '7d'
        ? 'in the last 7 days'
        : timeRange === 'custom'
          ? customDate
            ? `on ${formatCustomDateLabel(customDate)}`
            : 'on this date'
          : 'yet'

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

  const sendRichReply = async (payload: {
    text: string
    attachment?: InboxReplyAttachment | null
    replyTo?: InboxMessageRecord | null
  }) => {
    const targetThread = activeThread
    if (!targetThread || sendingReply) return
    const trimmed = payload.text.trim()
    if (!trimmed && !payload.attachment) return

    const nowIso = new Date().toISOString()
    const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const optimisticBody = trimmed || (payload.attachment ? '[Attachment]' : '')
    const optimisticMsg: InboxMessageRecord = {
      id: tempId,
      thread_id: targetThread.id,
      organization_slug: organizationSlug,
      channel: targetThread.channel,
      external_message_id: tempId,
      direction: 'outbound',
      sender_name: 'You',
      sender_id: null,
      body: optimisticBody,
      media_url: null,
      sent_at: nowIso,
      sent_by_email: null,
      delivery_status: 'sent',
      error_message: null,
      created_at: nowIso,
    }

    scrollBehaviorRef.current = 'smooth'
    const baseCached = messagesCacheRef.current.get(targetThread.id) || messages
    const optimisticList = [...baseCached, optimisticMsg]
    messagesCacheRef.current.set(targetThread.id, optimisticList)
    if (activeThreadIdRef.current === targetThread.id) {
      setMessages(optimisticList)
      setReplyText('')
      setReplyingToMsg(null)
      setNonWaEmojiOpen(false)
    }
    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetThread.id
          ? {
              ...t,
              last_message_preview: optimisticBody.slice(0, 280),
              last_message_at: nowIso,
              unread_count: 0,
            }
          : t
      )
    )

    setSendingReply(true)
    try {
      const res = await fetch(
        `/api/marketing/inbox/${encodeURIComponent(targetThread.id)}/reply`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organization_slug: organizationSlug,
            text: trimmed,
            ...(payload.attachment ? { attachment: payload.attachment } : {}),
            ...(payload.replyTo
              ? {
                  reply_to_message_id: payload.replyTo.id,
                  reply_to_external_message_id: payload.replyTo.external_message_id,
                  reply_to_preview: {
                    sender_name: payload.replyTo.sender_name,
                    body: payload.replyTo.body,
                  },
                }
              : {}),
          }),
        }
      )
      const json = await res.json()
      if (!res.ok) {
        const rolledBack = (messagesCacheRef.current.get(targetThread.id) || []).filter(
          (m) => m.id !== tempId
        )
        messagesCacheRef.current.set(targetThread.id, rolledBack)
        if (activeThreadIdRef.current === targetThread.id) {
          setMessages((prev) => prev.filter((m) => m.id !== tempId))
          setReplyText((cur) => (cur ? cur : trimmed))
        }
        toast.error(json.error || 'Failed to send reply.')
        return
      }

      const updatedThread: InboxThreadRecord = json.thread || {
        ...targetThread,
        last_message_preview: json.message?.body || optimisticBody,
        last_message_at: json.message?.sent_at || nowIso,
      }

      const currentCached = messagesCacheRef.current.get(targetThread.id) || []
      const reconciled = json.message
        ? currentCached.some((m) => m.id === tempId)
          ? currentCached.map((m) => (m.id === tempId ? json.message : m))
          : [...currentCached, json.message]
        : currentCached
      messagesCacheRef.current.set(targetThread.id, reconciled)

      if (activeThreadIdRef.current === targetThread.id) {
        setMessages(reconciled)
        setActiveThread(updatedThread)
      }
      setThreads((prev) =>
        prev.map((t) => (t.id === targetThread.id ? updatedThread : t))
      )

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
    } catch {
      const rolledBack = (messagesCacheRef.current.get(targetThread.id) || []).filter(
        (m) => m.id !== tempId
      )
      messagesCacheRef.current.set(targetThread.id, rolledBack)
      if (activeThreadIdRef.current === targetThread.id) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId))
        setReplyText((cur) => (cur ? cur : trimmed))
      }
      toast.error('Network error sending reply.')
    } finally {
      setSendingReply(false)
    }
  }

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!activeThread || !replyText.trim() || sendingReply) return
    await sendRichReply({ text: replyText, replyTo: replyingToMsg })
  }

  const handleReactToMessage = async (msg: InboxMessageRecord, emoji: string) => {
    if (!activeThread || reactingMsgId) return
    setReactingMsgId(msg.id)
    setReactionPickerMsgId(null)
    setFullReactionPickerMsgId(null)
    try {
      const res = await fetch(
        `/api/marketing/inbox/${encodeURIComponent(activeThread.id)}/react`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organization_slug: organizationSlug,
            message_id: msg.id,
            emoji,
          }),
        }
      )
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || 'Could not save reaction.')
        return
      }
      if (json.thread) {
        setActiveThread(json.thread)
        setThreads((prev) =>
          prev.map((t) => (t.id === activeThread.id ? json.thread : t))
        )
      }
      if (json.warning && activeThread.channel === 'whatsapp') {
        toast.warning(`Reaction saved in Chats (${json.warning})`)
      }
    } catch {
      toast.error('Network error saving reaction.')
    } finally {
      setReactingMsgId(null)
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
          const nextList = [
            ...(messagesCacheRef.current.get(activeThread.id) || messages),
            json.message,
          ]
          messagesCacheRef.current.set(activeThread.id, nextList)
          if (activeThreadIdRef.current === activeThread.id) {
            setMessages(nextList)
          }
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
          const nextList = (messagesCacheRef.current.get(activeThread.id) || messages).map(
            (m) => (m.id === msg.id ? json.message : m)
          )
          messagesCacheRef.current.set(activeThread.id, nextList)
          if (activeThreadIdRef.current === activeThread.id) {
            setMessages(nextList)
          }
        }
        setCommentEditTargetId(null)
        setCommentEditText('')
        toast.success('Comment updated on Facebook!')
      } else if (action === 'delete') {
        const nextList = (messagesCacheRef.current.get(activeThread.id) || messages).filter(
          (m) => m.id !== msg.id
        )
        messagesCacheRef.current.set(activeThread.id, nextList)
        if (activeThreadIdRef.current === activeThread.id) {
          setMessages(nextList)
        }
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

  const handleToggleStar = async (
    thread: InboxThreadRecord,
    e?: React.MouseEvent | React.KeyboardEvent
  ) => {
    e?.stopPropagation()
    if (togglingStarId === thread.id) return
    const nextStarred = !getEmailMeta(thread).isStarred
    const prevMeta = (thread.metadata || {}) as Record<string, any>
    const existingLabels = Array.isArray(prevMeta.gmail_labels)
      ? prevMeta.gmail_labels.map((l: any) => String(l))
      : []
    const labelSet = new Set<string>(existingLabels)
    if (nextStarred) labelSet.add('STARRED')
    else labelSet.delete('STARRED')
    const optimisticMeta = {
      ...prevMeta,
      email_is_starred: nextStarred,
      gmail_labels: Array.from(labelSet),
    }

    setTogglingStarId(thread.id)
    setThreads((prev) =>
      prev.map((t) => (t.id === thread.id ? { ...t, metadata: optimisticMeta } : t))
    )
    setActiveThread((prev) =>
      prev && prev.id === thread.id ? { ...prev, metadata: optimisticMeta } : prev
    )

    try {
      const res = await fetch(`/api/marketing/inbox/${encodeURIComponent(thread.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          starred: nextStarred,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.thread) {
        setThreads((prev) =>
          prev.map((t) => (t.id === thread.id ? { ...t, metadata: prevMeta } : t))
        )
        setActiveThread((prev) =>
          prev && prev.id === thread.id ? { ...prev, metadata: prevMeta } : prev
        )
        toast.error(json.error || 'Could not update star.')
        return
      }
      setThreads((prev) => prev.map((t) => (t.id === thread.id ? json.thread : t)))
      setActiveThread((prev) => (prev && prev.id === thread.id ? json.thread : prev))
      toast.success(nextStarred ? 'Email starred' : 'Star removed')
    } catch {
      setThreads((prev) =>
        prev.map((t) => (t.id === thread.id ? { ...t, metadata: prevMeta } : t))
      )
      setActiveThread((prev) =>
        prev && prev.id === thread.id ? { ...prev, metadata: prevMeta } : prev
      )
      toast.error('Network error updating star.')
    } finally {
      setTogglingStarId(null)
    }
  }

  const handleTogglePin = async (
    thread: InboxThreadRecord,
    e?: React.MouseEvent | React.KeyboardEvent
  ) => {
    e?.stopPropagation()
    if (togglingPinId === thread.id) return
    const nextPinned = !isThreadPinned(thread)
    const nowIso = new Date().toISOString()
    const prevMeta = (thread.metadata || {}) as Record<string, any>
    const optimisticMeta = {
      ...prevMeta,
      pinned: nextPinned,
      pinned_at: nextPinned ? nowIso : null,
    }

    setTogglingPinId(thread.id)
    setThreads((prev) =>
      prev.map((t) => (t.id === thread.id ? { ...t, metadata: optimisticMeta } : t))
    )
    setActiveThread((prev) =>
      prev && prev.id === thread.id ? { ...prev, metadata: optimisticMeta } : prev
    )

    try {
      const res = await fetch(`/api/marketing/inbox/${encodeURIComponent(thread.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          pinned: nextPinned,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.thread) {
        setThreads((prev) =>
          prev.map((t) => (t.id === thread.id ? { ...t, metadata: prevMeta } : t))
        )
        setActiveThread((prev) =>
          prev && prev.id === thread.id ? { ...prev, metadata: prevMeta } : prev
        )
        toast.error(json.error || 'Could not update pin state.')
        return
      }
      setThreads((prev) => prev.map((t) => (t.id === thread.id ? json.thread : t)))
      setActiveThread((prev) => (prev && prev.id === thread.id ? json.thread : prev))
      toast.success(nextPinned ? 'Chat pinned to top' : 'Chat unpinned')
    } catch {
      setThreads((prev) =>
        prev.map((t) => (t.id === thread.id ? { ...t, metadata: prevMeta } : t))
      )
      setActiveThread((prev) =>
        prev && prev.id === thread.id ? { ...prev, metadata: prevMeta } : prev
      )
      toast.error('Network error updating pin state.')
    } finally {
      setTogglingPinId(null)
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

  const availableChatLabels: ChatLabelItem[] = [...PRESET_CHAT_LABELS, ...customChatLabels]

  const persistCustomLabels = (next: ChatLabelItem[]) => {
    setCustomChatLabels(next)
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(
          `marketing_chat_custom_labels:${organizationSlug}`,
          JSON.stringify(next)
        )
      } catch {}
    }
  }

  const handleSaveThreadLabels = async (
    thread: InboxThreadRecord,
    nextLabels: ChatLabelItem[]
  ) => {
    if (savingLabelsThreadId === thread.id) return
    const payloadLabels = nextLabels.map(({ id, name, color }) => ({ id, name, color }))
    const prevThread = thread
    const prevMeta = (thread.metadata || {}) as Record<string, any>
    const hasResolved = nextLabels.some((l) => l.id === 'resolved')
    const hasRequestHuman = nextLabels.some((l) => l.id === 'request_human')
    const optimisticStatus: InboxThreadRecord['status'] = hasResolved
      ? 'resolved'
      : thread.status === 'resolved'
        ? 'open'
        : thread.status
    const prevMode = String(prevMeta.handler_mode || 'ai')
    const optimisticHandlerMode = hasRequestHuman
      ? 'request_human'
      : prevMode === 'request_human'
        ? 'human'
        : prevMode
    const optimisticThread: InboxThreadRecord = {
      ...thread,
      status: optimisticStatus,
      metadata: {
        ...prevMeta,
        chat_labels: payloadLabels,
        handler_mode: optimisticHandlerMode,
        ...(hasRequestHuman
          ? {
              assigned_to_name: null,
              human_requested_reason:
                prevMeta.human_requested_reason || 'Labeled as Request Human.',
            }
          : prevMode === 'request_human'
            ? { human_requested_reason: null }
            : {}),
      },
    }

    setSavingLabelsThreadId(thread.id)
    setThreads((prev) => prev.map((t) => (t.id === thread.id ? optimisticThread : t)))
    setActiveThread((prev) => (prev && prev.id === thread.id ? optimisticThread : prev))

    try {
      const res = await fetch(`/api/marketing/inbox/${encodeURIComponent(thread.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          chat_labels: payloadLabels,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.thread) {
        setThreads((prev) => prev.map((t) => (t.id === thread.id ? prevThread : t)))
        setActiveThread((prev) => (prev && prev.id === thread.id ? prevThread : prev))
        toast.error(json.error || 'Could not update chat labels.')
        return
      }
      setThreads((prev) => prev.map((t) => (t.id === thread.id ? json.thread : t)))
      setActiveThread((prev) => (prev && prev.id === thread.id ? json.thread : prev))
    } catch {
      setThreads((prev) => prev.map((t) => (t.id === thread.id ? prevThread : t)))
      setActiveThread((prev) => (prev && prev.id === thread.id ? prevThread : prev))
      toast.error('Network error updating chat labels.')
    } finally {
      setSavingLabelsThreadId(null)
    }
  }

  const handleToggleChatLabel = async (label: ChatLabelItem) => {
    if (!activeThread) return
    const current = getThreadChatLabels(activeThread)
    const exists = current.some((l) => l.id === label.id)
    const next = exists ? current.filter((l) => l.id !== label.id) : [...current, label]
    await handleSaveThreadLabels(activeThread, next)
    toast.success(
      exists ? `Removed "${label.name}" label` : `Added "${label.name}" label`
    )
  }

  const handleCreateAndApplyCustomLabel = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!activeThread) return
    const trimmed = newLabelName.trim().slice(0, 40)
    if (!trimmed) return

    const existing = availableChatLabels.find(
      (l) => l.name.toLowerCase() === trimmed.toLowerCase()
    )
    if (existing) {
      setNewLabelName('')
      const current = getThreadChatLabels(activeThread)
      if (!current.some((l) => l.id === existing.id)) {
        await handleSaveThreadLabels(activeThread, [...current, existing])
        toast.success(`Added "${existing.name}" label`)
      } else {
        toast.info(`"${existing.name}" is already applied.`)
      }
      return
    }

    const slug = trimmed
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24)
    const created: ChatLabelItem = {
      id: `custom_${slug || 'label'}_${Date.now().toString(36)}`,
      name: trimmed,
      color: newLabelColor,
    }
    persistCustomLabels([...customChatLabels, created])
    setNewLabelName('')
    const current = getThreadChatLabels(activeThread)
    await handleSaveThreadLabels(activeThread, [...current, created])
    toast.success(`Created & added "${created.name}" label`)
  }

  const handleDeleteCustomLabel = async (labelId: string, e: React.MouseEvent) => {
    e.stopPropagation()
    const nextCustom = customChatLabels.filter((l) => l.id !== labelId)
    persistCustomLabels(nextCustom)
    if (activeThread) {
      const current = getThreadChatLabels(activeThread)
      if (current.some((l) => l.id === labelId)) {
        await handleSaveThreadLabels(
          activeThread,
          current.filter((l) => l.id !== labelId)
        )
      }
    }
    toast.success('Custom label deleted')
  }

  const activeHandler = activeThread ? getThreadHandlerInfo(activeThread) : null
  const activeThreadLabels = activeThread ? getThreadChatLabels(activeThread) : []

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

                  {/* Select by Specific Connected Page / Mailbox */}
                  {connectedAccounts.length > 0 ? (
                    <div className="space-y-0.5">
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
                  ) : (
                    <p className="px-2.5 py-3 text-xs text-slate-400 text-center">
                      No connected pages or mailboxes yet.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Time Filter Dropdown: 24 hrs / 7 Days / All / Custom Date */}
            <div className="relative" ref={timeMenuRef}>
              <button
                type="button"
                onClick={() => setTimeDropdownOpen((o) => !o)}
                className={`inline-flex items-center gap-2 h-10 px-3.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${timeDropdownOpen || timeRange !== 'all'
                    ? 'bg-[#C9A66B]/15 border-[#C9A66B]/60 text-[#E5C687]'
                    : 'bg-[#090B12] border-white/10 text-white hover:border-[#C9A66B]/50'
                  }`}
              >
                <Clock className="w-3.5 h-3.5 text-[#C9A66B]" />
                <span>{timeSummaryLabel}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-slate-400 transition-transform ${timeDropdownOpen ? 'rotate-180 text-[#C9A66B]' : ''
                    }`}
                />
              </button>

              {timeDropdownOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-64 max-w-[calc(100vw-24px)] z-50 rounded-2xl bg-[#0E131F] border border-[#C9A66B]/40 shadow-2xl p-2 space-y-1">
                  <div className="px-2.5 py-1.5 border-b border-white/[0.07]">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#C9A66B]">
                      Filter by Time
                    </span>
                  </div>

                  {(
                    [
                      { id: '24h', label: '24 hrs' },
                      { id: '7d', label: '7 Days' },
                      { id: 'all', label: 'All' },
                      { id: 'custom', label: 'Custom' },
                    ] as const
                  ).map((opt) => {
                    const active = timeRange === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setTimeRange(opt.id)
                          if (opt.id === 'custom') {
                            if (!customDate) {
                              setCustomDate(getTodayDateInputValue())
                            }
                          } else {
                            setTimeDropdownOpen(false)
                          }
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${active
                            ? 'bg-[#C9A66B]/15 text-[#E5C687] font-semibold'
                            : 'text-slate-200 hover:bg-white/[0.05]'
                          }`}
                      >
                        <span>{opt.label}</span>
                        {active && <Check className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" />}
                      </button>
                    )
                  })}

                  {timeRange === 'custom' && (
                    <div className="pt-2 mt-1 border-t border-white/[0.08] space-y-2 px-1.5 pb-1">
                      <label className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        <Calendar className="w-3 h-3 text-[#C9A66B]" />
                        <span>Pick exact date</span>
                      </label>
                      <input
                        type="date"
                        value={customDate}
                        onChange={(e) => {
                          setCustomDate(e.target.value)
                          setTimeRange('custom')
                        }}
                        className="w-full h-9 px-2.5 rounded-xl bg-[#090B12] border border-white/15 text-xs text-white focus:outline-none focus:border-[#C9A66B] [color-scheme:dark]"
                      />
                      <button
                        type="button"
                        onClick={() => setTimeDropdownOpen(false)}
                        className="w-full h-8 rounded-xl bg-[#C9A66B] hover:bg-[#D9B97E] text-[#090B12] text-xs font-black transition-colors cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  )}
                </div>
              )}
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

            <button
              type="button"
              onClick={() => setHandlerFilter('spam')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${handlerFilter === 'spam'
                  ? 'bg-pink-500/20 border-pink-400/60 text-pink-200'
                  : 'bg-[#090B12] border-white/10 text-slate-400 hover:text-pink-200'
                }`}
              title="Non-customer / Spam chats silenced from AI"
            >
              <span className="w-2 h-2 rounded-full bg-pink-400" />
              <span>Spam</span>
              <span className="text-[10px] opacity-80">({handlerCounts.spam || 0})</span>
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
        <div
          ref={boardScrollRef}
          className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory [scrollbar-width:thin]"
        >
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
              const isEmailCol = ch === 'gmail' || ch === 'outlook'
              const isSocialSplitCol = ch === 'instagram' || ch === 'facebook'
              const allColThreads = sortThreadsWithPinnedFirst(
                timeFilteredThreads.filter((t) => {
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
              )
              const activeEmailFolder: EmailFolderKey = emailFolderByCol[col.key] || 'primary'
              const isEmailMenuOpen = emailMenuOpenCol === col.key
              const activeSocialTab: 'dm' | 'comment' = socialTabByCol[col.key] || 'dm'
              const socialTabStats = isSocialSplitCol
                ? (() => {
                    const dmThreads = allColThreads.filter((t) => t.thread_type !== 'comment')
                    const commentThreads = allColThreads.filter((t) => t.thread_type === 'comment')
                    return {
                      dmThreads,
                      commentThreads,
                      dmCount: dmThreads.length,
                      commentCount: commentThreads.length,
                    }
                  })()
                : null
              const colThreads = isEmailCol
                ? allColThreads.filter((t) => matchesEmailFolder(t, activeEmailFolder))
                : isSocialSplitCol && socialTabStats
                  ? activeSocialTab === 'comment'
                    ? socialTabStats.commentThreads
                    : socialTabStats.dmThreads
                  : allColThreads

              const emailFolderStats = isEmailCol
                ? (() => {
                    const counts: Record<string, number> = {
                      all_inboxes: 0,
                      primary: 0,
                      promotions: 0,
                      social: 0,
                      updates: 0,
                      starred: 0,
                      important: 0,
                      purchases: 0,
                      sent: 0,
                      drafts: 0,
                      all_mail: 0,
                      spam: 0,
                      trash: 0,
                    }
                    const unreadCounts: Record<string, number> = {
                      all_inboxes: 0,
                      primary: 0,
                      promotions: 0,
                      social: 0,
                      updates: 0,
                    }
                    const customLabelCounts = new Map<string, number>()

                    for (const t of allColThreads) {
                      const em = getEmailMeta(t)
                      if (!em.isSpam && !em.isTrash) {
                        counts.all_mail += 1
                        if (em.inInbox) {
                          counts.all_inboxes += 1
                          counts[em.category] += 1
                          if (em.isUnread) {
                            unreadCounts.all_inboxes += 1
                            unreadCounts[em.category] += 1
                          }
                        }
                        if (em.isImportant) counts.important += 1
                        if (em.isPurchase) counts.purchases += 1
                      }
                      if (em.isStarred && !em.isTrash) counts.starred += 1
                      if (em.isSent && !em.isTrash) counts.sent += 1
                      if (em.isDraft && !em.isTrash) counts.drafts += 1
                      if (em.isSpam) counts.spam += 1
                      if (em.isTrash) counts.trash += 1
                      for (const lbl of em.customLabels) {
                        customLabelCounts.set(lbl, (customLabelCounts.get(lbl) || 0) + 1)
                      }
                    }

                    const customLabels = Array.from(customLabelCounts.entries()).sort((a, b) =>
                      a[0].localeCompare(b[0])
                    )
                    return { counts, unreadCounts, customLabels }
                  })()
                : null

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

              const setEmailFolder = (next: EmailFolderKey) => {
                setEmailFolderByCol((prev) => ({ ...prev, [col.key]: next }))
                setEmailMenuOpenCol(null)
              }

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

                    {!isSocialSplitCol && !isEmailCol && (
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
                    )}
                  </div>

                  {/* Two-header tabs (DMs / Comments) for Instagram & Facebook */}
                  {isSocialSplitCol && socialTabStats && (
                    <div className="grid grid-cols-2 gap-1.5 px-2.5 py-2 border-b border-white/[0.08] bg-[#0B0F1A]">
                      {(
                        [
                          {
                            key: 'dm' as const,
                            label: 'DMs',
                            Icon: MessageCircle,
                            count: socialTabStats.dmCount,
                            activeClass:
                              ch === 'instagram'
                                ? 'bg-pink-500/20 border-pink-400/55 text-pink-200'
                                : 'bg-blue-500/20 border-blue-400/55 text-blue-200',
                          },
                          {
                            key: 'comment' as const,
                            label: 'Comments',
                            Icon: MessageSquare,
                            count: socialTabStats.commentCount,
                            activeClass:
                              ch === 'instagram'
                                ? 'bg-fuchsia-500/20 border-fuchsia-400/55 text-fuchsia-200'
                                : 'bg-sky-500/20 border-sky-400/55 text-sky-200',
                          },
                        ] as const
                      ).map(({ key, label, Icon, count, activeClass }) => {
                        const active = activeSocialTab === key
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() =>
                              setSocialTabByCol((prev) => ({ ...prev, [col.key]: key }))
                            }
                            aria-pressed={active}
                            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                              active
                                ? activeClass
                                : 'bg-[#090B12] border-white/[0.08] text-slate-400 hover:text-slate-200 hover:border-white/20'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span>{label}</span>
                            <span
                              className={`px-1.5 py-0.2 rounded-full text-[9px] font-black tabular-nums ${
                                active ? 'bg-white/15 text-current' : 'bg-white/[0.06] text-slate-300'
                              }`}
                            >
                              {count}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  )}

                  {/* Gmail-style folder bar & slide-down drawer menu for Gmail / Outlook */}
                  {isEmailCol && emailFolderStats && (
                    <div className="border-b border-white/[0.08] bg-[#0B0F1A]">
                      <div className="px-2.5 py-2 flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none]">
                        <button
                          type="button"
                          onClick={() =>
                            setEmailMenuOpenCol(isEmailMenuOpen ? null : col.key)
                          }
                          aria-expanded={isEmailMenuOpen}
                          title="Open email folders and labels"
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 transition-colors cursor-pointer ${
                            isEmailMenuOpen
                              ? 'bg-slate-200/20 border-slate-300/40 text-white'
                              : 'bg-white/[0.06] border-white/10 text-slate-100 hover:bg-white/[0.12]'
                          }`}
                        >
                          <Menu className="w-3 h-3 shrink-0" />
                          <span>{getEmailFolderLabel(activeEmailFolder)}</span>
                          <ChevronDown
                            className={`w-3 h-3 shrink-0 transition-transform ${
                              isEmailMenuOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {(
                          [
                            { key: 'primary', label: 'Primary', count: emailFolderStats.counts.primary, unread: emailFolderStats.unreadCounts.primary },
                            { key: 'important', label: 'Important', count: emailFolderStats.counts.important, unread: 0 },
                            { key: 'starred', label: 'Starred', count: emailFolderStats.counts.starred, unread: 0 },
                            { key: 'updates', label: 'Updates', count: emailFolderStats.counts.updates, unread: emailFolderStats.unreadCounts.updates },
                            { key: 'promotions', label: 'Promotions', count: emailFolderStats.counts.promotions, unread: emailFolderStats.unreadCounts.promotions },
                            { key: 'sent', label: 'Sent', count: emailFolderStats.counts.sent, unread: 0 },
                            { key: 'all_mail', label: 'All mail', count: emailFolderStats.counts.all_mail, unread: 0 },
                          ] as Array<{ key: EmailFolderKey; label: string; count: number; unread: number }>
                        ).map((pill) => {
                          const active = activeEmailFolder === pill.key
                          return (
                            <button
                              key={pill.key}
                              type="button"
                              onClick={() => setEmailFolder(pill.key)}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold border shrink-0 transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#C9A66B]/20 border-[#C9A66B]/60 text-[#E5C687]'
                                  : 'bg-[#090B12] border-white/[0.08] text-slate-400 hover:text-slate-200 hover:border-white/20'
                              }`}
                            >
                              <span>{pill.label}</span>
                              {pill.unread > 0 ? (
                                <span
                                  className={`px-1.5 rounded-full text-[9px] font-black ${
                                    pill.key === 'updates'
                                      ? 'bg-amber-400/90 text-[#090B12]'
                                      : 'bg-slate-200/85 text-[#090B12]'
                                  }`}
                                >
                                  {pill.unread}
                                </span>
                              ) : pill.count > 0 ? (
                                <span className="text-[9px] opacity-70">{pill.count}</span>
                              ) : null}
                            </button>
                          )
                        })}
                      </div>

                      {isEmailMenuOpen && (
                        <div className="px-2 pb-2.5 pt-1 border-t border-white/[0.06] bg-[#121620] max-h-[300px] overflow-y-auto space-y-0.5 [scrollbar-width:thin]">
                          {(
                            [
                              { key: 'all_inboxes', label: 'All inboxes', Icon: Inbox, count: emailFolderStats.counts.all_inboxes, unread: 0, pillTone: 'slate' },
                              { key: 'primary', label: 'Primary', Icon: Inbox, count: emailFolderStats.counts.primary, unread: emailFolderStats.unreadCounts.primary, pillTone: 'slate' },
                              { key: 'promotions', label: 'Promotions', Icon: Tag, count: emailFolderStats.counts.promotions, unread: emailFolderStats.unreadCounts.promotions, pillTone: 'emerald' },
                              { key: 'social', label: 'Social', Icon: Users, count: emailFolderStats.counts.social, unread: emailFolderStats.unreadCounts.social, pillTone: 'sky' },
                              { key: 'updates', label: 'Updates', Icon: Info, count: emailFolderStats.counts.updates, unread: emailFolderStats.unreadCounts.updates, pillTone: 'amber' },
                            ] as const
                          ).map(({ key, label, Icon, count, unread, pillTone }) => {
                            const active = activeEmailFolder === key
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setEmailFolder(key)}
                                className={`w-full px-3 py-1.5 rounded-full flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-slate-300/20 text-white'
                                    : 'text-slate-300 hover:bg-white/[0.06]'
                                }`}
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <Icon className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                                  <span className="truncate">{label}</span>
                                </span>
                                {unread > 0 ? (
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                                      pillTone === 'amber'
                                        ? 'bg-amber-300/90 text-[#090B12]'
                                        : pillTone === 'emerald'
                                        ? 'bg-emerald-300/90 text-[#090B12]'
                                        : pillTone === 'sky'
                                        ? 'bg-sky-300/90 text-[#090B12]'
                                        : 'bg-slate-200/85 text-[#090B12]'
                                    }`}
                                  >
                                    {unread} new
                                  </span>
                                ) : count > 0 ? (
                                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                    {count}
                                  </span>
                                ) : null}
                              </button>
                            )
                          })}

                          <div className="pt-2 pb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                            All labels
                          </div>

                          {(
                            [
                              { key: 'starred', label: 'Starred', Icon: Star, count: emailFolderStats.counts.starred },
                              { key: 'important', label: 'Important', Icon: Bookmark, count: emailFolderStats.counts.important },
                              { key: 'purchases', label: 'Purchases', Icon: ShoppingBag, count: emailFolderStats.counts.purchases },
                              { key: 'sent', label: 'Sent', Icon: Send, count: emailFolderStats.counts.sent },
                              { key: 'drafts', label: 'Drafts', Icon: FileEdit, count: emailFolderStats.counts.drafts },
                              { key: 'all_mail', label: 'All mail', Icon: Mail, count: emailFolderStats.counts.all_mail },
                              { key: 'spam', label: 'Spam', Icon: ShieldAlert, count: emailFolderStats.counts.spam },
                              { key: 'trash', label: 'Bin', Icon: Trash2, count: emailFolderStats.counts.trash },
                            ] as const
                          ).map(({ key, label, Icon, count }) => {
                            const active = activeEmailFolder === key
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setEmailFolder(key)}
                                className={`w-full px-3 py-1.5 rounded-full flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-slate-300/20 text-white'
                                    : 'text-slate-300 hover:bg-white/[0.06]'
                                }`}
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <Icon
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      key === 'starred'
                                        ? 'text-amber-400'
                                        : key === 'important'
                                        ? 'text-amber-300'
                                        : key === 'spam'
                                        ? 'text-rose-400'
                                        : 'text-slate-400'
                                    }`}
                                  />
                                  <span className="truncate">{label}</span>
                                </span>
                                {count > 0 && (
                                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                    {count}
                                  </span>
                                )}
                              </button>
                            )
                          })}

                          {emailFolderStats.customLabels.length > 0 && (
                            <>
                              <div className="pt-2 pb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                Labels
                              </div>
                              {emailFolderStats.customLabels.map(([lblName, lblCount]) => {
                                const key: EmailFolderKey = `label:${lblName}`
                                const active = activeEmailFolder === key
                                return (
                                  <button
                                    key={key}
                                    type="button"
                                    onClick={() => setEmailFolder(key)}
                                    className={`w-full px-3 py-1.5 rounded-full flex items-center justify-between gap-2 text-xs font-semibold transition-colors cursor-pointer ${
                                      active
                                        ? 'bg-blue-500/20 text-blue-100'
                                        : 'text-slate-300 hover:bg-white/[0.06]'
                                    }`}
                                  >
                                    <span className="flex items-center gap-2.5 min-w-0">
                                      <Tag className="w-3.5 h-3.5 shrink-0 text-blue-400" />
                                      <span className="truncate">{lblName}</span>
                                    </span>
                                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                                      {lblCount}
                                    </span>
                                  </button>
                                )
                              })}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Column Threads Stream */}
                  <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 bg-[#090B12]/35">
                    {colThreads.length === 0 ? (
                      <div className="py-12 px-4 text-center space-y-2">
                        <div className="w-10 h-10 rounded-2xl bg-[#090B12] border border-white/10 flex items-center justify-center mx-auto">
                          <Inbox className="w-4 h-4 text-slate-500" />
                        </div>
                        <p className="text-xs font-bold text-slate-300">
                          {isEmailCol
                            ? `No emails in ${getEmailFolderLabel(activeEmailFolder)}`
                            : isSocialSplitCol
                              ? `No ${col.label} ${activeSocialTab === 'dm' ? 'DMs' : 'Comments'} ${timeRangeEmptySuffix}`
                              : `No ${col.label} ${timeRangeEmptySuffix}`}
                        </p>
                        <p className="text-[11px] text-slate-500 leading-relaxed">
                          {isEmailCol && colAccounts.length > 0
                            ? 'Click Refresh / Sync above to pull the latest folders and labels, or choose All mail.'
                            : ch === 'whatsapp'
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
                      const pinned = isThreadPinned(thread)
                      const unread = Number(thread.unread_count || 0) > 0
                      const pageLabel = String((thread.metadata as any)?.account_name || '')
                      const emailMeta =
                        thread.channel === 'gmail' || thread.channel === 'outlook'
                          ? getEmailMeta(thread)
                          : null
                      const cardChatLabels = getThreadChatLabels(thread)
                      const primaryLabelBorder =
                        cardChatLabels.length > 0
                          ? CHAT_LABEL_STYLES[cardChatLabels[0].color].cardBorder
                          : ''
                      return (
                        <div
                          key={thread.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => openThread(thread)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              openThread(thread)
                            }
                          }}
                          className={`w-full p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${primaryLabelBorder} ${isSelected
                              ? `${meta.headerBg} ${meta.headerBorder}`
                              : pinned
                                ? `bg-[#C9A66B]/[0.06] border-[#C9A66B]/45 ${meta.cardHover} hover:bg-[#C9A66B]/[0.1]`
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
                              <div className="flex items-center gap-1.5 shrink-0">
                                <span className="text-[10px] text-slate-400 whitespace-nowrap">
                                  {formatChatDateTime(thread.last_message_at)}
                                </span>
                                {emailMeta && (
                                  <button
                                    type="button"
                                    disabled={togglingStarId === thread.id}
                                    onClick={(e) => handleToggleStar(thread, e)}
                                    title={emailMeta.isStarred ? 'Unstar email' : 'Star email'}
                                    aria-label={emailMeta.isStarred ? 'Unstar email' : 'Star email'}
                                    className={`p-1 rounded-md transition-colors cursor-pointer disabled:opacity-50 ${
                                      emailMeta.isStarred
                                        ? 'text-amber-400 bg-amber-500/15 hover:bg-amber-500/25'
                                        : 'text-slate-500 hover:text-amber-300 hover:bg-white/[0.06]'
                                    }`}
                                  >
                                    <Star
                                      className={`w-3 h-3 ${emailMeta.isStarred ? 'fill-current' : ''}`}
                                    />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={togglingPinId === thread.id}
                                  onClick={(e) => handleTogglePin(thread, e)}
                                  title={pinned ? 'Unpin chat' : 'Pin chat to top'}
                                  aria-label={pinned ? 'Unpin chat' : 'Pin chat to top'}
                                  className={`p-1 rounded-md transition-colors cursor-pointer disabled:opacity-50 ${
                                    pinned
                                      ? 'text-[#E5C992] bg-[#C9A66B]/20 hover:bg-[#C9A66B]/30'
                                      : 'text-slate-500 hover:text-slate-200 hover:bg-white/[0.06]'
                                  }`}
                                >
                                  <Pin className={`w-3 h-3 ${pinned ? 'fill-current' : ''}`} />
                                </button>
                              </div>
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

                              {cardChatLabels.map((lbl) => {
                                const sty = CHAT_LABEL_STYLES[lbl.color]
                                return (
                                  <span
                                    key={lbl.id}
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border text-[9px] font-bold max-w-[125px] truncate ${sty.pill}`}
                                    title={`Label: ${lbl.name}`}
                                  >
                                    <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${sty.dot}`} />
                                    <span className="truncate">{lbl.name}</span>
                                  </span>
                                )
                              })}

                              {emailMeta?.isImportant && (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[9px] font-bold"
                                  title="Marked Important"
                                >
                                  <Bookmark className="w-2.5 h-2.5 fill-current" />
                                  <span>Important</span>
                                </span>
                              )}

                              {emailMeta?.customLabels.map((lbl) => (
                                <span
                                  key={lbl}
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-500/15 border border-blue-400/35 text-blue-300 text-[9px] font-bold max-w-[110px] truncate"
                                  title={`Label: ${lbl}`}
                                >
                                  <Tag className="w-2.5 h-2.5 shrink-0" />
                                  <span className="truncate">{lbl}</span>
                                </span>
                              ))}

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
                        </div>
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
      {/* Stays open strictly until user clicks the X / Back button in the header */}
      {activeThread && activeHandler && (
        <div
          className="fixed inset-0 z-[80] h-[100dvh] w-full bg-[#090B12] sm:bg-black/75 sm:backdrop-blur-sm flex justify-end overflow-hidden"
          onClick={() => {
            setReactionPickerMsgId(null)
            setFullReactionPickerMsgId(null)
            setNonWaEmojiOpen(false)
          }}
        >
          <div
            onClick={(e) => {
              e.stopPropagation()
              if (reactionPickerMsgId) setReactionPickerMsgId(null)
              if (fullReactionPickerMsgId) setFullReactionPickerMsgId(null)
              if (nonWaEmojiOpen) setNonWaEmojiOpen(false)
            }}
            className="w-full sm:max-w-2xl h-[100dvh] bg-[#090B12] border-l border-white/10 shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Drawer Header */}
            <div className="shrink-0 px-3 sm:px-4 py-2.5 sm:py-3 border-b border-white/[0.08] bg-[#0F1422] flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={closeActiveThread}
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white text-xs font-bold shrink-0 cursor-pointer"
                    aria-label="Back to channel columns"
                  >
                    <ArrowLeft className="w-4 h-4 shrink-0" />
                    <span className="sm:hidden">Chats</span>
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-black text-white truncate max-w-[180px] sm:max-w-[300px]">
                        {activeThread.contact_name}
                      </p>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${(CHANNEL_META[activeThread.channel] || CHANNEL_META.all).badge
                          }`}
                      >
                        <MarketingChannelLogo channel={activeThread.channel} className="w-3 h-3 shrink-0" />
                        <span>
                          {(CHANNEL_META[activeThread.channel] || CHANNEL_META.all).shortLabel}{' '}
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
                        <span className="truncate max-w-[200px] sm:max-w-[380px]">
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

                <button
                  type="button"
                  onClick={closeActiveThread}
                  className="p-2 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-white shrink-0 cursor-pointer"
                  aria-label="Close chat"
                  title="Close chat"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={togglingPinId === activeThread.id}
                  onClick={() => handleTogglePin(activeThread)}
                  title={isThreadPinned(activeThread) ? 'Unpin chat' : 'Pin chat to top'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                    isThreadPinned(activeThread)
                      ? 'bg-[#C9A66B]/20 hover:bg-[#C9A66B]/30 border-[#C9A66B]/50 text-[#E5C992]'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-slate-300 hover:text-white'
                  }`}
                >
                  {isThreadPinned(activeThread) ? (
                    <>
                      <PinOff className="w-3.5 h-3.5" />
                      <span>Pinned</span>
                    </>
                  ) : (
                    <>
                      <Pin className="w-3.5 h-3.5" />
                      <span>Pin</span>
                    </>
                  )}
                </button>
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

                <div className="relative" ref={labelMenuRef}>
                  <button
                    type="button"
                    disabled={savingLabelsThreadId === activeThread.id}
                    onClick={(e) => {
                      e.stopPropagation()
                      setLabelMenuOpen((o) => !o)
                    }}
                    aria-expanded={labelMenuOpen}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                      labelMenuOpen || activeThreadLabels.length > 0
                        ? 'bg-[#C9A66B]/15 border-[#C9A66B]/55 text-[#E5C687] hover:bg-[#C9A66B]/25'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10 text-slate-200 hover:text-white'
                    }`}
                  >
                    <Tag className="w-3.5 h-3.5 text-[#E5C687] shrink-0" />
                    <span>Label</span>
                    {activeThreadLabels.length > 0 && (
                      <span className="px-1.5 rounded-full bg-[#C9A66B] text-[#090B12] text-[10px] font-black">
                        {activeThreadLabels.length}
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                        labelMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  {labelMenuOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute right-0 sm:left-0 top-full mt-1.5 w-72 max-w-[calc(100vw-24px)] z-50 rounded-2xl bg-[#0E131F] border border-[#C9A66B]/40 shadow-2xl p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between px-1.5 pb-1 border-b border-white/[0.07]">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#C9A66B]">
                          Chat Labels
                        </span>
                        <span className="text-[10px] text-slate-400">
                          {activeThreadLabels.length} selected
                        </span>
                      </div>

                      <div className="max-h-52 overflow-y-auto space-y-1 [scrollbar-width:thin]">
                        {availableChatLabels.map((lbl) => {
                          const sty = CHAT_LABEL_STYLES[lbl.color]
                          const checked = activeThreadLabels.some((a) => a.id === lbl.id)
                          return (
                            <div
                              key={lbl.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => handleToggleChatLabel(lbl)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault()
                                  handleToggleChatLabel(lbl)
                                }
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                                checked ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span
                                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${sty.dot}`}
                                />
                                <span
                                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-bold truncate ${sty.pill}`}
                                >
                                  {lbl.name}
                                </span>
                              </span>
                              <span className="flex items-center gap-1 shrink-0">
                                {checked && <Check className="w-3.5 h-3.5 text-[#E5C687]" />}
                                {!lbl.isPreset && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleDeleteCustomLabel(lbl.id, e)}
                                    title={`Delete "${lbl.name}"`}
                                    aria-label={`Delete "${lbl.name}"`}
                                    className="p-0.5 rounded text-slate-500 hover:text-red-300 hover:bg-red-500/15 transition-colors cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                )}
                              </span>
                            </div>
                          )
                        })}
                      </div>

                      <form
                        onSubmit={handleCreateAndApplyCustomLabel}
                        className="pt-2 border-t border-white/[0.08] space-y-2"
                      >
                        <p className="px-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Add Label
                        </p>
                        <input
                          type="text"
                          value={newLabelName}
                          onChange={(e) => setNewLabelName(e.target.value)}
                          placeholder="New label name..."
                          maxLength={40}
                          className="w-full h-8 px-2.5 rounded-xl bg-[#090B12] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {CHAT_LABEL_COLOR_ORDER.map((color) => {
                              const sty = CHAT_LABEL_STYLES[color]
                              const picked = newLabelColor === color
                              return (
                                <button
                                  key={color}
                                  type="button"
                                  onClick={() => setNewLabelColor(color)}
                                  title={sty.name}
                                  aria-label={`Choose ${sty.name} color`}
                                  className={`w-4 h-4 rounded-full cursor-pointer transition-transform ${sty.swatch} ${
                                    picked
                                      ? 'ring-2 ring-white ring-offset-2 ring-offset-[#0E131F] scale-110'
                                      : 'opacity-75 hover:opacity-100'
                                  }`}
                                />
                              )
                            })}
                          </div>
                          <button
                            type="submit"
                            disabled={!newLabelName.trim()}
                            className="inline-flex items-center gap-1 px-2.5 h-7 rounded-lg bg-[#C9A66B] hover:bg-[#D9B97E] text-[#090B12] text-[11px] font-black transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </div>
              </div>

              {activeThreadLabels.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  {activeThreadLabels.map((lbl) => {
                    const sty = CHAT_LABEL_STYLES[lbl.color]
                    return (
                      <span
                        key={lbl.id}
                        className={`inline-flex items-center gap-1.5 pl-2 pr-1 py-0.5 rounded-full border text-[10px] font-bold ${sty.pill}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${sty.dot}`} />
                        <span>{lbl.name}</span>
                        <button
                          type="button"
                          onClick={() => handleToggleChatLabel(lbl)}
                          aria-label={`Remove ${lbl.name} label`}
                          title={`Remove ${lbl.name}`}
                          className="p-0.5 rounded-full hover:bg-black/25 transition-colors cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    )
                  })}
                </div>
              )}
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
            <div
              className={`flex-1 overflow-y-auto p-4 space-y-3 ${
                activeThread.channel === 'whatsapp' ? 'bg-[#0B141A]' : ''
              }`}
              style={
                activeThread.channel === 'whatsapp'
                  ? {
                      backgroundImage:
                        'radial-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), radial-gradient(rgba(255,255,255,0.02) 1px, transparent 1px)',
                      backgroundSize: '28px 28px',
                      backgroundPosition: '0 0, 14px 14px',
                    }
                  : undefined
              }
            >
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
                  const isWhatsApp = activeThread.channel === 'whatsapp'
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

                  const msgMeta = (activeThread.metadata?.message_meta?.[msg.id] || {}) as {
                    attachment?: InboxReplyAttachment
                    reply_to_preview?: { sender_name?: string; body?: string }
                  }
                  const richAttachment = msgMeta.attachment
                  const replyPreview = msgMeta.reply_to_preview
                  const msgMediaUrl =
                    msg.media_url ||
                    (richAttachment && 'url' in richAttachment ? richAttachment.url : null)

                  const rawReactions: MessageReactionEntry[] = Array.isArray(
                    activeThread.metadata?.message_reactions?.[msg.id]
                  )
                    ? activeThread.metadata.message_reactions[msg.id]
                    : []
                  const groupedReactions = Array.from(
                    rawReactions.reduce((acc, r) => {
                      const list = acc.get(r.emoji) || []
                      list.push(r.actor_name || r.actor_email)
                      acc.set(r.emoji, list)
                      return acc
                    }, new Map<string, string[]>())
                  )

                  const isGenericMediaPlaceholder =
                    Boolean(msgMediaUrl || richAttachment) &&
                    /^\[(Image|Video|Voice note|Sticker|Document:.*)\]$/i.test(msg.body.trim())

                  return (
                    <div key={msg.id} className="space-y-2.5">
                      {showDayDivider && (
                        <div className="flex items-center justify-center py-1">
                          <span
                            className={`px-3 py-0.5 rounded-full text-[10px] font-medium ${
                              isWhatsApp
                                ? 'bg-[#182229] text-[#8696A0]'
                                : 'bg-white/[0.05] border border-white/10 text-slate-400'
                            }`}
                          >
                            {formatDayDivider(msg.sent_at)}
                          </span>
                        </div>
                      )}
                      <div
                        className={`flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`group relative flex items-center gap-1.5 max-w-[92%] sm:max-w-[85%] ${
                            isOutbound ? 'flex-row-reverse' : 'flex-row'
                          }`}
                        >
                          {/* Floating Quick Reaction Bar */}
                          {reactionPickerMsgId === msg.id && permissions.canUploadAndDraft && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className={`absolute -top-11 z-30 flex items-center gap-0.5 px-2 py-1 rounded-full bg-[#1F2C34] border border-white/15 shadow-2xl ${
                                isOutbound ? 'right-0' : 'left-0'
                              }`}
                            >
                              {QUICK_REACTION_EMOJIS.map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  disabled={reactingMsgId === msg.id}
                                  onClick={() => handleReactToMessage(msg, emoji)}
                                  className="h-7 w-7 rounded-full hover:bg-white/15 flex items-center justify-center text-base transition-transform hover:scale-125 cursor-pointer"
                                >
                                  {emoji}
                                </button>
                              ))}
                              <button
                                type="button"
                                onClick={() => {
                                  setReactionPickerMsgId(null)
                                  setFullReactionPickerMsgId(msg.id)
                                }}
                                className="h-7 w-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-[#AEBAC1] hover:text-white cursor-pointer"
                                title="More emojis"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}

                          {/* Full Emoji Picker Popover for Reaction */}
                          {fullReactionPickerMsgId === msg.id && permissions.canUploadAndDraft && (
                            <div
                              className={`absolute bottom-full mb-2 z-40 ${
                                isOutbound ? 'right-0' : 'left-0'
                              }`}
                            >
                              <InboxEmojiPopover
                                title="React with emoji"
                                onSelect={(emoji) => handleReactToMessage(msg, emoji)}
                                onClose={() => setFullReactionPickerMsgId(null)}
                              />
                            </div>
                          )}

                          {/* Message Bubble */}
                          <div
                            className={`rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                              isWhatsApp
                                ? isOutbound
                                  ? isBotMsg
                                    ? 'bg-cyan-900/70 border border-cyan-400/40 text-white rounded-br-sm'
                                    : 'bg-[#005C4B] border border-[#005C4B] text-[#E9EDEF] rounded-br-sm'
                                  : 'bg-[#1F2C34] border border-white/[0.06] text-[#E9EDEF] rounded-bl-sm'
                                : isOutbound
                                ? isBotMsg
                                  ? 'bg-cyan-500/15 border border-cyan-400/40 text-white rounded-br-sm'
                                  : 'bg-[#C9A66B]/20 border border-[#C9A66B]/45 text-white rounded-br-sm'
                                : 'bg-[#0F1422] border border-white/10 text-slate-100 rounded-bl-sm'
                            } ${isHiddenComment ? 'opacity-65' : ''}`}
                          >
                            {/* Quoted Reply Snippet */}
                            {replyPreview && (
                              <div className="mb-2 rounded-lg bg-black/25 border-l-2 border-[#00A884] px-2.5 py-1.5 text-[11px]">
                                <p className="font-bold text-[#00A884] truncate">
                                  {replyPreview.sender_name || 'Reply'}
                                </p>
                                <p className="text-slate-300 truncate">{replyPreview.body}</p>
                              </div>
                            )}

                            <p
                              className={`text-[10px] font-bold mb-1 inline-flex items-center gap-1.5 ${
                                isBotMsg
                                  ? 'text-cyan-300'
                                  : isWhatsApp && isOutbound
                                  ? 'text-emerald-200/90'
                                  : isWhatsApp
                                  ? 'text-[#00A884]'
                                  : 'text-[#E5C687]'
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

                            {/* Rich Media & WhatsApp Attachment Cards */}
                            {msgMediaUrl &&
                              (richAttachment?.type === 'image' ||
                                richAttachment?.type === 'sticker' ||
                                /\.(png|jpe?g|webp|gif)(\?|$)/i.test(msgMediaUrl)) && (
                                <a
                                  href={msgMediaUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block mb-1.5"
                                >
                                  <img
                                    src={msgMediaUrl}
                                    alt={msg.body || 'Attachment'}
                                    className="max-h-64 rounded-xl object-cover border border-white/10"
                                  />
                                </a>
                              )}

                            {msgMediaUrl &&
                              (richAttachment?.type === 'video' ||
                                /\.(mp4|mov|webm)(\?|$)/i.test(msgMediaUrl)) &&
                              richAttachment?.type !== 'audio' && (
                                <video
                                  src={msgMediaUrl}
                                  controls
                                  playsInline
                                  className="max-h-64 w-full rounded-xl mb-1.5 bg-black/40"
                                />
                              )}

                            {msgMediaUrl &&
                              (richAttachment?.type === 'audio' ||
                                /\.(ogg|mp3|m4a|wav|aac|opus)(\?|$)/i.test(msgMediaUrl)) && (
                                <audio
                                  src={msgMediaUrl}
                                  controls
                                  className="w-full min-w-[210px] h-9 my-1"
                                />
                              )}

                            {msgMediaUrl && richAttachment?.type === 'document' && (
                              <a
                                href={msgMediaUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center gap-2.5 rounded-xl bg-black/25 border border-white/10 px-3 py-2 mb-1.5 hover:bg-black/35 transition-colors"
                              >
                                <FileText className="w-5 h-5 text-[#8B6EFF] shrink-0" />
                                <span className="text-[11px] font-semibold truncate flex-1">
                                  {richAttachment.filename || 'Document'}
                                </span>
                                <Download className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                              </a>
                            )}

                            {richAttachment?.type === 'location' && (
                              <a
                                href={`https://www.google.com/maps?q=${richAttachment.latitude},${richAttachment.longitude}`}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-start gap-2.5 rounded-xl bg-black/25 border border-white/10 px-3 py-2 mb-1.5 hover:bg-black/35"
                              >
                                <MapPin className="w-5 h-5 text-[#1FA855] shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                  <p className="text-[11px] font-bold text-white truncate">
                                    {richAttachment.name || 'Shared Location'}
                                  </p>
                                  {richAttachment.address && (
                                    <p className="text-[10px] text-slate-300 truncate">
                                      {richAttachment.address}
                                    </p>
                                  )}
                                  <p className="text-[10px] text-[#4ADE80] underline mt-0.5">
                                    Open in Google Maps
                                  </p>
                                </div>
                              </a>
                            )}

                            {richAttachment?.type === 'contact' && (
                              <div className="flex items-start gap-2.5 rounded-xl bg-black/25 border border-white/10 px-3 py-2 mb-1.5">
                                <div className="w-8 h-8 rounded-full bg-[#00A8E8]/20 flex items-center justify-center shrink-0">
                                  <User className="w-4 h-4 text-[#00A8E8]" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-[11px] font-bold text-white truncate">
                                    {richAttachment.name}
                                  </p>
                                  <p className="text-[10px] text-slate-300">{richAttachment.phone}</p>
                                  {richAttachment.email && (
                                    <p className="text-[10px] text-slate-400 truncate">
                                      {richAttachment.email}
                                    </p>
                                  )}
                                  {richAttachment.org && (
                                    <p className="text-[10px] text-slate-400 truncate">
                                      {richAttachment.org}
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}

                            {richAttachment?.type === 'poll' && (
                              <div className="rounded-xl bg-black/25 border border-white/10 px-3 py-2.5 mb-1.5 space-y-1.5">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FFBC38]">
                                  <BarChart2 className="w-3.5 h-3.5 shrink-0" />
                                  <span>{richAttachment.question}</span>
                                </div>
                                <div className="space-y-1">
                                  {richAttachment.options.map((opt, oIdx) => (
                                    <div
                                      key={oIdx}
                                      className="px-2.5 py-1 rounded-lg bg-white/10 text-[11px] text-[#E9EDEF]"
                                    >
                                      {opt}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}

                            {richAttachment?.type === 'event' && (
                              <div className="flex items-start gap-2.5 rounded-xl bg-black/25 border border-white/10 px-3 py-2 mb-1.5">
                                <Calendar className="w-5 h-5 text-[#FF2E74] shrink-0 mt-0.5" />
                                <div className="min-w-0 space-y-0.5">
                                  <p className="text-[11px] font-bold text-white">
                                    {richAttachment.title}
                                  </p>
                                  <p className="text-[10px] text-slate-300">
                                    {richAttachment.date}
                                    {richAttachment.time ? ` • ${richAttachment.time}` : ''}
                                  </p>
                                  {richAttachment.location && (
                                    <p className="text-[10px] text-slate-400">
                                      {richAttachment.location}
                                    </p>
                                  )}
                                </div>
                              </div>
                            )}

                            {richAttachment?.type === 'catalogue' && (
                              <div className="flex items-start gap-2.5 rounded-xl bg-black/25 border border-white/10 px-3 py-2 mb-1.5">
                                <Store className="w-5 h-5 text-[#C9A66B] shrink-0 mt-0.5" />
                                <div className="min-w-0 space-y-0.5">
                                  <p className="text-[11px] font-bold text-white">
                                    {richAttachment.title}
                                  </p>
                                  {richAttachment.price && (
                                    <p className="text-[10px] font-semibold text-emerald-300">
                                      {richAttachment.price}
                                    </p>
                                  )}
                                  {richAttachment.description && (
                                    <p className="text-[10px] text-slate-300">
                                      {richAttachment.description}
                                    </p>
                                  )}
                                  {richAttachment.url && (
                                    <a
                                      href={richAttachment.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-0.5 text-[10px] text-[#E5C687] underline"
                                    >
                                      View item <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  )}
                                </div>
                              </div>
                            )}

                            {!isGenericMediaPlaceholder && !richAttachment?.type?.match(/^(location|contact|poll|event|catalogue)$/) && (
                              <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                            )}
                          </div>

                          {/* Subtle Hover / Tap Action Icons (React with Emoji + Quote Reply on WhatsApp) */}
                          {permissions.canUploadAndDraft && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              className="flex items-center gap-1 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setFullReactionPickerMsgId(null)
                                  setReactionPickerMsgId((prev) =>
                                    prev === msg.id ? null : msg.id
                                  )
                                }}
                                className="h-7 w-7 rounded-full bg-[#1F2C34]/90 hover:bg-[#2A3942] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                                title="React with emoji"
                                aria-label="React with emoji"
                              >
                                <SmilePlus className="w-3.5 h-3.5" />
                              </button>
                              {isWhatsApp && (
                                <button
                                  type="button"
                                  onClick={() => setReplyingToMsg(msg)}
                                  className="h-7 w-7 rounded-full bg-[#1F2C34]/90 hover:bg-[#2A3942] border border-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
                                  title="Reply to this message"
                                  aria-label="Reply to this message"
                                >
                                  <Reply className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Emoji Reaction Pill Badges */}
                        {groupedReactions.length > 0 && (
                          <div
                            className={`flex flex-wrap items-center gap-1 -mt-1.5 z-10 px-2 ${
                              isOutbound ? 'justify-end' : 'justify-start'
                            }`}
                          >
                            {groupedReactions.map(([emoji, actors]) => (
                              <button
                                key={`${msg.id}-${emoji}`}
                                type="button"
                                disabled={!permissions.canUploadAndDraft || reactingMsgId === msg.id}
                                onClick={() => handleReactToMessage(msg, emoji)}
                                title={actors.join(', ')}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-[#1F2C34] border border-white/15 hover:border-[#00A884]/70 text-[11px] shadow-md cursor-pointer disabled:cursor-default"
                              >
                                <span>{emoji}</span>
                                {actors.length > 1 && (
                                  <span className="text-[10px] font-bold text-slate-300">
                                    {actors.length}
                                  </span>
                                )}
                              </button>
                            ))}
                          </div>
                        )}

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

            {/* Reply Composer: Authentic WhatsApp Business interface for WhatsApp, unchanged layout + emoji button for all other platforms */}
            {activeThread.channel === 'whatsapp' ? (
              <div className="bg-[#0B141A]">
                {activeHandler.mode !== 'human' && permissions.canUploadAndDraft && (
                  <p className="text-[10px] text-[#8696A0] px-3.5 pt-1.5">
                    Sending a message will automatically take over from{' '}
                    {activeHandler.mode === 'request_human' ? 'Request Human' : 'AI Bot'} and tag
                    this chat to <strong className="text-emerald-300">your name</strong>.
                  </p>
                )}
                <WhatsAppChatComposer
                  organizationSlug={organizationSlug}
                  disabled={!permissions.canUploadAndDraft}
                  sending={sendingReply}
                  text={replyText}
                  onTextChange={setReplyText}
                  replyingTo={replyingToMsg}
                  onCancelReply={() => setReplyingToMsg(null)}
                  onSend={sendRichReply}
                  onOverlayChange={setWaSubOverlayOpen}
                />
              </div>
            ) : (
              <div className="border-t border-white/[0.08] bg-[#0F1422] p-3.5 space-y-1.5 relative">
                {activeHandler.mode !== 'human' && permissions.canUploadAndDraft && (
                  <p className="text-[10px] text-slate-400 px-1">
                    Sending a message will automatically take over from{' '}
                    {activeHandler.mode === 'request_human' ? 'Request Human' : 'AI Bot'} and tag
                    this chat to <strong className="text-emerald-300">your name</strong>.
                  </p>
                )}
                {nonWaEmojiOpen && permissions.canUploadAndDraft && (
                  <div className="absolute bottom-full left-3.5 mb-2 z-40">
                    <InboxEmojiPopover
                      title="Insert emoji"
                      onSelect={(emoji) => setReplyText((prev) => `${prev}${emoji}`)}
                      onClose={() => setNonWaEmojiOpen(false)}
                    />
                  </div>
                )}
                <form onSubmit={handleSendReply} className="flex items-end gap-2">
                  <button
                    type="button"
                    disabled={!permissions.canUploadAndDraft}
                    onClick={(e) => {
                      e.stopPropagation()
                      setNonWaEmojiOpen((o) => !o)
                    }}
                    className={`h-10 w-10 rounded-xl border flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-40 ${
                      nonWaEmojiOpen
                        ? 'bg-[#C9A66B]/20 border-[#C9A66B]/60 text-[#E5C687]'
                        : 'bg-[#090B12] border-white/10 text-slate-400 hover:text-white'
                    }`}
                    title="Insert emoji"
                    aria-label="Insert emoji"
                  >
                    <Smile className="w-4 h-4" />
                  </button>
                  <textarea
                    rows={2}
                    disabled={!permissions.canUploadAndDraft}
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
            )}
          </div>
        </div>
      )}
    </div>
  )
}
