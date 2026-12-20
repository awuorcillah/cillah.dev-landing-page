'use client'

import { useMemo, useState } from 'react'
import {
  PhoneCall,
  AlertCircle,
  Bookmark,
  MessageCircle,
  Clock,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Mail,
  CheckCircle2,
  UserPlus,
  Eye,
  ExternalLink,
  Film,
  ArrowUpDown,
} from 'lucide-react'
import { MarketingChannelLogo } from '@/components/marketing/channel-brand-logo'
import { CHANNEL_PLAYBOOK_META, type InsightsChannelId } from '@/lib/marketing-insights-config'
import type { OrgInsightsGoals } from '@/lib/org-insights-goals'
import { BenchmarkGauge } from './value-charts'
import type {
  ChannelInsightRow,
  FacebookInsightsResponse,
  InstagramInsightsResponse,
  TikTokInsightsResponse,
  YouTubeAnalyticsResponse,
} from './types'

function formatDurationSec(seconds: number): string {
  const s = Math.max(0, Math.round(seconds || 0))
  const mins = Math.floor(s / 60)
  const rem = s % 60
  return mins > 0 ? `${mins}m ${rem}s` : `${rem}s`
}

function formatWatchMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(minutes || 0))
  if (m >= 60) return `${(m / 60).toFixed(1)} hrs`
  return `${m.toLocaleString()} min`
}

export interface ContentItemRow {
  id: string
  title: string
  date: string
  thumbnailUrl?: string | null
  url?: string | null
  views: number
  shares?: number
  saves?: number
  likes?: number
  comments?: number
  bookedConsultations?: number
  signups?: number
}

type ContentSortKey =
  | 'newest'
  | 'views'
  | 'shares'
  | 'saves'
  | 'primary_goal'
  | 'secondary_goal'

function formatContentTimestamp(iso?: string): string {
  const raw = String(iso || '').trim()
  if (!raw) return ''
  const ms = Date.parse(raw)
  if (!Number.isFinite(ms)) return raw.slice(0, 10)
  const d = new Date(ms)
  const datePart = d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  const hasTime =
    raw.includes('T') && !(d.getUTCHours() === 0 && d.getUTCMinutes() === 0)
  if (!hasTime) return datePart
  const timePart = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  return `${datePart} · ${timePart}`
}

export function RecentContentList({
  items,
  primaryGoalLabel,
  secondaryGoalLabel,
  defaultExpanded = false,
  hideToggleHeader = false,
}: {
  items: ContentItemRow[]
  primaryGoalLabel: string
  secondaryGoalLabel: string
  defaultExpanded?: boolean
  hideToggleHeader?: boolean
}) {
  const [expanded, setExpanded] = useState(Boolean(defaultExpanded || hideToggleHeader))
  const [sortBy, setSortBy] = useState<ContentSortKey>('newest')

  const sortedItems = useMemo(() => {
    const ts = (d?: string) => (d ? Date.parse(d) || 0 : 0)
    return [...(items || [])].sort((a, b) => {
      switch (sortBy) {
        case 'views':
          return (b.views || 0) - (a.views || 0) || ts(b.date) - ts(a.date)
        case 'shares':
          return (b.shares || 0) - (a.shares || 0) || ts(b.date) - ts(a.date)
        case 'saves':
          return (b.saves || 0) - (a.saves || 0) || ts(b.date) - ts(a.date)
        case 'primary_goal':
          return (
            (b.bookedConsultations || 0) - (a.bookedConsultations || 0) ||
            ts(b.date) - ts(a.date)
          )
        case 'secondary_goal':
          return (
            (b.signups || 0) - (a.signups || 0) || ts(b.date) - ts(a.date)
          )
        case 'newest':
        default:
          return ts(b.date) - ts(a.date)
      }
    })
  }, [items, sortBy])

  if (!items || items.length === 0) return null

  const allGoalZero =
    (sortBy === 'primary_goal' &&
      items.every((i) => (i.bookedConsultations || 0) === 0)) ||
    (sortBy === 'secondary_goal' && items.every((i) => (i.signups || 0) === 0))

  return (
    <div className={hideToggleHeader ? 'space-y-2.5' : 'pt-3 border-t border-slate-800/70 space-y-2.5'}>
      {!hideToggleHeader && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center justify-between w-full rounded-xl bg-slate-950/70 hover:bg-slate-950 border border-slate-800 px-3.5 py-2.5 transition-colors cursor-pointer text-left"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="text-[11px] font-bold uppercase tracking-wider text-white">
              Content ({items.length})
            </span>
            {!expanded && (
              <span className="text-[11px] text-slate-400 truncate">
                Click to view posts vertically &amp; filter by metric
              </span>
            )}
          </div>
          {expanded ? (
            <ChevronUp className="w-4 h-4 text-[#E5C992] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
          )}
        </button>
      )}

      {(hideToggleHeader || expanded) && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-950/60 border border-slate-800/80 px-3 py-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#C9A66B]" />
              Sort / Filter
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ContentSortKey)}
              aria-label="Sort or filter content by metric"
              className="rounded-lg bg-slate-900 border border-slate-700 text-slate-100 text-xs font-semibold px-2.5 py-1.5 focus:outline-none focus:border-[#C9A66B] cursor-pointer"
            >
              <option value="newest">Newest First (Time Added)</option>
              <option value="views">Most Views</option>
              <option value="shares">Most Shared</option>
              <option value="saves">Most Saves</option>
              <option value="primary_goal">Most {primaryGoalLabel}</option>
              <option value="secondary_goal">Most {secondaryGoalLabel}</option>
            </select>
          </div>

          {allGoalZero && (
            <p className="text-[11px] text-slate-400 px-1">
              Per-post {sortBy === 'primary_goal' ? primaryGoalLabel : secondaryGoalLabel}{' '}
              populate automatically as visitors click tagged{' '}
              <code className="text-[#E5C992]">?src=</code> links from individual posts.
            </p>
          )}

          <div className="flex flex-col gap-2">
            {sortedItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-xl bg-slate-950/80 border border-slate-800/90 p-3 min-w-0"
              >
                {item.thumbnailUrl ? (
                  <img
                    src={item.thumbnailUrl}
                    alt={item.title}
                    className="w-12 h-12 rounded-lg object-cover border border-slate-800 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                    <Film className="w-4 h-4 text-slate-500" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-white truncate">{item.title}</p>
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-slate-400 hover:text-[#E5C992] shrink-0"
                        title="Open post"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-slate-400 mt-1.5">
                    <span className="text-slate-400">
                      {formatContentTimestamp(item.date)}
                    </span>
                    {item.views === 0 &&
                    !item.shares &&
                    !item.saves &&
                    !item.likes &&
                    !item.comments &&
                    !item.bookedConsultations &&
                    !item.signups &&
                    sortBy === 'newest' ? (
                      <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-semibold">
                        Published
                      </span>
                    ) : (
                      <>
                        <span
                          className={`font-semibold ${
                            sortBy === 'views'
                              ? 'text-[#E5C992] bg-[#C9A66B]/15 border border-[#C9A66B]/30 px-1.5 py-0.5 rounded-md'
                              : 'text-white'
                          }`}
                        >
                          {item.views.toLocaleString()} views
                        </span>
                        {((typeof item.shares === 'number' && item.shares > 0) ||
                          sortBy === 'shares') && (
                          <span
                            className={`font-semibold ${
                              sortBy === 'shares'
                                ? 'text-sky-200 bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.5 rounded-md'
                                : 'text-sky-300'
                            }`}
                          >
                            {(item.shares || 0).toLocaleString()} shares
                          </span>
                        )}
                        {((typeof item.saves === 'number' && item.saves > 0) ||
                          sortBy === 'saves') && (
                          <span
                            className={`font-semibold ${
                              sortBy === 'saves'
                                ? 'text-[#E5C992] bg-[#C9A66B]/15 border border-[#C9A66B]/30 px-1.5 py-0.5 rounded-md'
                                : 'text-[#E5C992]'
                            }`}
                          >
                            {(item.saves || 0).toLocaleString()} saves
                          </span>
                        )}
                        {((typeof item.bookedConsultations === 'number' &&
                          item.bookedConsultations > 0) ||
                          sortBy === 'primary_goal') && (
                          <span className="text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 rounded-md font-semibold">
                            {(item.bookedConsultations || 0).toLocaleString()}{' '}
                            {primaryGoalLabel}
                          </span>
                        )}
                        {((typeof item.signups === 'number' && item.signups > 0) ||
                          sortBy === 'secondary_goal') && (
                          <span className="text-purple-300 bg-purple-500/15 border border-purple-500/30 px-1.5 py-0.5 rounded-md font-semibold">
                            {(item.signups || 0).toLocaleString()} {secondaryGoalLabel}
                          </span>
                        )}
                        <span>
                          {(item.likes || 0).toLocaleString()} likes ·{' '}
                          {(item.comments || 0).toLocaleString()} cmts
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function IgnoredNoiseFootnote({
  label,
  text,
  metrics,
}: {
  label: string
  text: string
  metrics?: { name: string; value: number }[]
}) {
  const [open, setOpen] = useState(false)
  const hasAny = (metrics || []).some((m) => m.value > 0)

  return (
    <div className="pt-2 border-t border-slate-800/70">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center justify-between w-full text-left text-[11px] text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
      >
        <span className="flex items-center gap-1.5">
          <ShieldAlert className="w-3.5 h-3.5 text-slate-500" />
          <span>{label}</span>
        </span>
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
      </button>
      {open && (
        <div className="mt-2 rounded-xl bg-slate-950/70 border border-slate-800/80 p-3 text-[11px] text-slate-400 space-y-1.5">
          <p>{text}</p>
          {hasAny && (
            <div className="flex flex-wrap gap-3 pt-1 text-slate-500">
              {metrics!.map((m) => (
                <span key={m.name}>
                  {m.name}: <strong className="text-slate-400">{m.value.toLocaleString()}</strong>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

interface ChannelSignalPanelsProps {
  selectedChannel: 'all' | InsightsChannelId
  channels: ChannelInsightRow[]
  orgGoals?: OrgInsightsGoals
  ytData: YouTubeAnalyticsResponse | null
  ttData: TikTokInsightsResponse | null
  igData: InstagramInsightsResponse | null
  fbData: FacebookInsightsResponse | null
}

export function ChannelSignalPanels({
  selectedChannel,
  channels,
  orgGoals,
  ytData,
  ttData,
  igData,
  fbData,
}: ChannelSignalPanelsProps) {
  const primaryLabel = orgGoals?.primaryGoalLabel || 'Booked Consultations'
  const secondaryLabel = orgGoals?.secondaryGoalLabel || 'Signups'
  const byId = new Map(channels.map((c) => [c.channel, c]))
  const ytRow = byId.get('youtube')
  const igRow = byId.get('instagram')
  const ttRow = byId.get('tiktok')
  const fbRow = byId.get('facebook')
  const liRow = byId.get('linkedin')
  const outRow = byId.get('outreach')

  const show = (id: InsightsChannelId) =>
    selectedChannel === 'all' || selectedChannel === id

  const showYouTube =
    show('youtube') &&
    (ytData?.connected ||
      (ytRow &&
        (ytRow.signals.avgSwipeRatePct > 0 ||
          ytRow.signals.avgRetentionPct > 0 ||
          ytRow.signals.watchTimeMinutes > 0 ||
          ytRow.reach > 0 ||
          selectedChannel === 'youtube')))

  const showInstagram =
    show('instagram') &&
    (igData?.connected ||
      (igRow &&
        (igRow.signals.saves > 0 ||
          igRow.signals.shares > 0 ||
          igRow.signals.storyViews > 0 ||
          igRow.reach > 0 ||
          selectedChannel === 'instagram')))

  const showTikTok =
    show('tiktok') &&
    (ttData?.connected ||
      (ttRow &&
        (ttRow.signals.avgRetentionPct > 0 ||
          ttRow.signals.watchTimeMinutes > 0 ||
          ttRow.reach > 0 ||
          selectedChannel === 'tiktok')))

  const showFacebook =
    show('facebook') &&
    (fbData?.connected ||
      (fbRow &&
        (fbRow.signals.shares > 0 ||
          fbRow.signals.repeatViews > 0 ||
          fbRow.signals.quietConversions > 0 ||
          fbRow.reach > 0 ||
          selectedChannel === 'facebook')))

  const showLinkedIn =
    show('linkedin') &&
    (selectedChannel === 'linkedin' ||
      (liRow &&
        (liRow.signals.saves > 0 ||
          liRow.signals.emailSignups > 0 ||
          liRow.signals.highIntentComments > 0 ||
          liRow.leads > 0 ||
          liRow.reach > 0)))

  const showOutreach =
    show('outreach') &&
    (selectedChannel === 'outreach' ||
      (outRow &&
        (outRow.signals.bookedCalls > 0 ||
          outRow.signals.outreachSent > 0 ||
          outRow.signals.microYesReplies > 0 ||
          outRow.leads > 0)))

  return (
    <div className="space-y-4">
      {/* YOUTUBE */}
      {showYouTube && ytRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-red-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex items-center gap-3 min-w-0">
            <MarketingChannelLogo channel="youtube" className="w-9 h-9" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-extrabold text-white">YouTube</h4>
                {ytData?.channel?.title && (
                  <span className="text-xs font-medium text-slate-400 truncate">
                    · {ytData.channel.title}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {ytData?.connected
                  ? `${(ytData.channel?.subscriberCount || 0).toLocaleString()} subscribers · ${(
                      ytData.channel?.videoCount || 0
                    ).toLocaleString()} videos`
                  : 'YouTube Shorts metrics'}
              </p>
            </div>
          </div>

          {ytData?.error && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 flex items-start gap-2 text-xs text-amber-200">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{ytData.error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Views</span>
                <Eye className="w-3.5 h-3.5 text-red-400" />
              </div>
              <p className="text-lg font-black text-white mt-1.5">
                {Math.max(ytRow.reach, ytData?.analytics?.views || 0).toLocaleString()}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Watch Time</span>
                <Clock className="w-3.5 h-3.5 text-[#C9A66B]" />
              </div>
              <p className="text-lg font-black text-white mt-1.5">
                {formatWatchMinutes(
                  Math.max(
                    ytRow.signals.watchTimeMinutes,
                    ytData?.analytics?.estimatedMinutesWatched || 0
                  )
                )}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Avg:{' '}
                {ytData?.analytics?.averageViewDurationSec
                  ? formatDurationSec(ytData.analytics.averageViewDurationSec)
                  : '—'}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Avg Retention</span>
                <Clock className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="text-lg font-black text-white mt-1.5">
                {(ytRow.signals.avgRetentionPct || ytData?.analytics?.averageViewPercentage || 0)}%
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Target: 80%</p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Subscribers</span>
                <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <p className="text-lg font-black text-emerald-400 mt-1.5">
                +
                {Math.max(
                  ytRow.signals.followersGained,
                  ytData?.analytics?.netSubscribers || 0
                ).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {(ytData?.channel?.subscriberCount || 0).toLocaleString()} total
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span className="truncate">{secondaryLabel} &amp; {primaryLabel}</span>
                <PhoneCall className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" />
              </div>
              <p className="text-lg font-black text-white mt-1.5">
                {(ytRow.leads + ytRow.signals.bookedCalls).toLocaleString()}
              </p>
            </div>
          </div>

          <RecentContentList
            primaryGoalLabel={primaryLabel}
            secondaryGoalLabel={secondaryLabel}
            items={(ytData?.analytics?.recentVideos || []).map((v) => ({
              id: v.id,
              title: v.title,
              date: v.publishedAt,
              thumbnailUrl: v.thumbnailUrl,
              url: v.permalink,
              views: v.views,
              likes: v.likes,
              comments: v.comments,
            }))}
          />

          <IgnoredNoiseFootnote
            label="Ignored on Shorts (Likes, Comments, Shares)"
            text={CHANNEL_PLAYBOOK_META.youtube.noiseIgnored}
            metrics={[
              { name: 'Likes', value: ytData?.analytics?.likes || ytRow.signals.vanityLikes },
              { name: 'Comments', value: ytData?.analytics?.comments || ytRow.signals.vanityComments },
              { name: 'Shares', value: ytData?.analytics?.shares || ytRow.signals.shares },
            ]}
          />
        </div>
      )}

      {/* INSTAGRAM */}
      {showInstagram && igRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-pink-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex items-center gap-3 min-w-0">
            <MarketingChannelLogo channel="instagram" className="w-9 h-9" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-extrabold text-white">Instagram</h4>
                {(igData?.profile?.username || igData?.profile?.displayName) && (
                  <span className="text-xs font-medium text-slate-400 truncate">
                    · {igData?.profile?.username || igData?.profile?.displayName}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {(igData?.profile?.followerCount || igRow.signals.followerCountSnapshot || 0).toLocaleString()} followers ·{' '}
                {Math.max(igRow.reach, igData?.analytics?.views || 0, igData?.analytics?.reach || 0).toLocaleString()} views
              </p>
            </div>
          </div>

          {igData?.error && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 flex items-start gap-2 text-xs text-amber-200">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{igData.error}</span>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-slate-400 font-semibold">Views</span>
              <p className="text-xl font-black text-white mt-1">
                {Math.max(igRow.reach, igData?.analytics?.views || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-slate-400 font-semibold">Reach</span>
              <p className="text-xl font-black text-white mt-1">
                {(igData?.analytics?.reach || igRow.reach || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-pink-500/25 p-3.5">
              <span className="text-[11px] text-pink-300 font-semibold">Shares</span>
              <p className="text-xl font-black text-white mt-1">
                {Math.max(igRow.signals.shares, igData?.analytics?.shares || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-[#C9A66B]/30 p-3.5">
              <span className="text-[11px] text-[#E5C992] font-semibold">Saves</span>
              <p className="text-xl font-black text-[#E5C992] mt-1">
                {Math.max(igRow.signals.saves, igData?.analytics?.saves || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-sky-300 font-semibold">Profile Visits</span>
              <p className="text-xl font-black text-white mt-1">
                {Math.max(igRow.signals.profileVisits, igData?.analytics?.profileViews || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-emerald-300 font-semibold">Followers</span>
              <p className="text-xl font-black text-emerald-400 mt-1">
                {(igData?.profile?.followerCount || igRow.signals.followerCountSnapshot || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-emerald-500/25 p-3.5 col-span-2 sm:col-span-1">
              <span className="text-[11px] text-emerald-300 font-semibold truncate block">
                {secondaryLabel} &amp; {primaryLabel}
              </span>
              <p className="text-xl font-black text-emerald-400 mt-1">
                {(igRow.leads + igRow.signals.bookedCalls).toLocaleString()}
              </p>
            </div>
          </div>

          <RecentContentList
            primaryGoalLabel={primaryLabel}
            secondaryGoalLabel={secondaryLabel}
            items={(igData?.analytics?.recentMedia || []).map((m) => ({
              id: m.id,
              title: m.caption,
              date: m.timestamp,
              thumbnailUrl: m.thumbnailUrl,
              url: m.permalink,
              views: m.views || m.reach,
              shares: m.shares,
              saves: m.saves,
              likes: m.likes,
              comments: m.comments,
            }))}
          />

          <IgnoredNoiseFootnote
            label="Muted Likes & Comments"
            text={CHANNEL_PLAYBOOK_META.instagram.noiseIgnored}
            metrics={[
              { name: 'Likes', value: igData?.analytics?.likes || igRow.signals.vanityLikes },
              { name: 'Comments', value: igData?.analytics?.comments || igRow.signals.vanityComments },
            ]}
          />
        </div>
      )}

      {/* TIKTOK */}
      {showTikTok && ttRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-cyan-400/25 p-5 space-y-4 shadow-xl">
          <div className="flex items-center gap-3 min-w-0">
            <MarketingChannelLogo channel="tiktok" className="w-9 h-9" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-extrabold text-white">TikTok</h4>
                {ttData?.profile?.displayName && (
                  <span className="text-xs font-medium text-slate-400 truncate">
                    · {ttData.profile.displayName}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {(ttData?.profile?.followerCount || ttRow.signals.followerCountSnapshot || 0).toLocaleString()} followers
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-cyan-300 font-semibold">Views</span>
              <p className="text-xl font-black text-white mt-1">
                {Math.max(ttRow.reach, ttData?.analytics?.views || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-emerald-300 font-semibold">Followers</span>
              <p className="text-xl font-black text-emerald-400 mt-1">
                {(ttData?.profile?.followerCount || ttRow.signals.followerCountSnapshot || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-sky-300 font-semibold">Shares</span>
              <p className="text-xl font-black text-white mt-1">
                {Math.max(ttRow.signals.shares, ttData?.analytics?.shares || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-[#E5C992] font-semibold">Likes &amp; Comments</span>
              <p className="text-xl font-black text-white mt-1">
                {((ttData?.analytics?.likes || 0) + (ttData?.analytics?.comments || 0)).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {(ttData?.analytics?.likes || 0).toLocaleString()} likes · {(ttData?.analytics?.comments || 0).toLocaleString()} cmts
              </p>
            </div>
          </div>

          <BenchmarkGauge
            label="Bio-Link Milestone (1,000 Followers)"
            value={ttData?.profile?.followerCount || ttRow.signals.followerCountSnapshot || 0}
            target={1000}
            unit=""
            sublabel="Unlocks link in bio"
          />

          <RecentContentList
            primaryGoalLabel={primaryLabel}
            secondaryGoalLabel={secondaryLabel}
            items={(ttData?.analytics?.recentVideos || []).map((v) => ({
              id: v.id,
              title: v.title,
              date: v.createTime,
              thumbnailUrl: v.coverImageUrl,
              url: v.shareUrl,
              views: v.views,
              shares: v.shares,
              likes: v.likes,
              comments: v.comments,
            }))}
          />
        </div>
      )}

      {/* FACEBOOK */}
      {showFacebook && fbRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-blue-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex items-center gap-3 min-w-0">
            <MarketingChannelLogo channel="facebook" className="w-9 h-9" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h4 className="text-sm font-extrabold text-white">Facebook</h4>
                {fbData?.profile?.name && (
                  <span className="text-xs font-medium text-slate-400 truncate">
                    · {fbData.profile.name}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                {(fbData?.profile?.followersCount || 0).toLocaleString()} followers ·{' '}
                {Math.max(fbRow.reach, fbData?.analytics?.views || 0, fbData?.analytics?.reach || 0).toLocaleString()} views
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-slate-400 font-semibold">Views</span>
              <p className="text-xl font-black text-white mt-1">
                {Math.max(fbRow.reach, fbData?.analytics?.views || 0, fbData?.analytics?.reach || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-blue-300 font-semibold">Shares</span>
              <p className="text-xl font-black text-white mt-1">
                {Math.max(fbRow.signals.shares, fbData?.analytics?.shares || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-[#E5C992] font-semibold">Messaging Started</span>
              <p className="text-xl font-black text-white mt-1">
                {Math.max(fbRow.signals.storyRepliesDms, fbData?.analytics?.messagingConversations || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-emerald-500/30 p-3.5">
              <span className="text-[11px] text-emerald-300 font-semibold">Engagements &amp; Deals</span>
              <p className="text-xl font-black text-emerald-400 mt-1">
                {Math.max(
                  fbRow.signals.quietConversions + fbRow.conversions + fbRow.leads,
                  fbData?.analytics?.engagements || 0
                ).toLocaleString()}
              </p>
            </div>
          </div>

          <RecentContentList
            primaryGoalLabel={primaryLabel}
            secondaryGoalLabel={secondaryLabel}
            items={(fbData?.analytics?.recentPosts || []).map((p) => ({
              id: p.id,
              title: p.message,
              date: p.createdTime,
              thumbnailUrl: p.thumbnailUrl,
              url: p.permalinkUrl,
              views: p.views,
              shares: p.shares,
              likes: p.likes,
              comments: p.comments,
            }))}
          />
        </div>
      )}

      {/* LINKEDIN */}
      {showLinkedIn && liRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-sky-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex items-center gap-3">
            <MarketingChannelLogo channel="linkedin" className="w-9 h-9" />
            <div>
              <h4 className="text-sm font-extrabold text-white">LinkedIn</h4>
              <p className="text-[11px] text-slate-400">Saves, comments &amp; email list growth</p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl bg-[#C9A66B]/10 border border-[#C9A66B]/40 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-[#E5C992] font-bold">
                <span>Saves</span>
                <Bookmark className="w-3.5 h-3.5" />
              </div>
              <p className="text-2xl font-black text-white mt-1">
                {liRow.signals.saves.toLocaleString()}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Comments</span>
                <MessageCircle className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="text-xl font-black text-white mt-1">
                {liRow.signals.highIntentComments.toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                +{liRow.signals.outboundComments} outbound
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Read Retention</span>
                <Eye className="w-3.5 h-3.5 text-purple-400" />
              </div>
              <p className="text-xl font-black text-white mt-1">
                {liRow.signals.avgRetentionPct}%
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-emerald-500/30 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
                <span>Email Signups</span>
                <Mail className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <p className="text-xl font-black text-emerald-400 mt-1">
                {liRow.signals.emailSignups.toLocaleString()}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span className="truncate">{secondaryLabel} &amp; {primaryLabel}</span>
                <PhoneCall className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" />
              </div>
              <p className="text-xl font-black text-white mt-1">
                {(liRow.leads + liRow.signals.bookedCalls).toLocaleString()}
              </p>
            </div>
          </div>

          <BenchmarkGauge
            label="Daily Connections"
            value={liRow.signals.connectionRequestsSent}
            target={20}
            unit=""
            sublabel="Target: 20/day"
          />

          <IgnoredNoiseFootnote
            label="Muted Likes & Raw Reach"
            text={CHANNEL_PLAYBOOK_META.linkedin.noiseIgnored}
            metrics={[
              { name: 'Likes', value: liRow.signals.vanityLikes },
              { name: 'Reach', value: liRow.reach },
            ]}
          />
        </div>
      )}

      {/* OUTREACH */}
      {showOutreach && outRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-amber-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
              <PhoneCall className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <h4 className="text-sm font-extrabold text-white">
                Outreach (Email · DMs · Calls · IRL)
              </h4>
              <p className="text-[11px] text-slate-400">Booked calls &amp; reply movement</p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-emerald-300 font-bold">
                <span>{primaryLabel}</span>
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
              <p className="text-2xl font-black text-emerald-400 mt-1">
                {outRow.signals.bookedCalls.toLocaleString()}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-slate-400 font-semibold">Deliverability</span>
              <p className="text-xl font-black text-white mt-1">
                {outRow.signals.avgDeliverabilityPct}%
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-slate-400 font-semibold">Open Rate</span>
              <p className="text-xl font-black text-white mt-1">
                {outRow.signals.avgOpenRatePct}%
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-amber-300 font-semibold">Positive Replies</span>
              <p className="text-xl font-black text-white mt-1">
                {outRow.signals.microYesReplies.toLocaleString()}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 col-span-2 lg:col-span-1">
              <span className="text-[11px] text-sky-300 font-semibold">Same-Day Reply</span>
              <p className="text-xl font-black text-white mt-1">
                {outRow.signals.avgSameDayReplyPct}%
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-semibold">Day 7 Follow-ups</span>
              <span className="text-lg font-black text-amber-300">
                {outRow.signals.day7Escalated}
              </span>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-semibold">Day 14 Resolved</span>
              <span className="text-lg font-black text-emerald-400">
                {outRow.signals.day14ClosedOrNurture}
              </span>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-semibold">No-Shows Recovered</span>
              <span className="text-lg font-black text-sky-300">
                {outRow.signals.noShowsRecovered}
              </span>
            </div>
          </div>

          <IgnoredNoiseFootnote
            label="Ignored Noise (Read receipts, generic 'thanks', vibe)"
            text={CHANNEL_PLAYBOOK_META.outreach.noiseIgnored}
          />
        </div>
      )}
    </div>
  )
}

const DROPDOWN_LOGO_CHANNELS = new Set([
  'instagram',
  'facebook',
  'tiktok',
  'linkedin',
  'youtube',
  'whatsapp_status',
])

export function ChannelRowDropdownContent({
  row,
  orgGoals,
  ytData,
  ttData,
  igData,
  fbData,
}: {
  row: ChannelInsightRow
  orgGoals?: OrgInsightsGoals
  ytData: YouTubeAnalyticsResponse | null
  ttData: TikTokInsightsResponse | null
  igData: InstagramInsightsResponse | null
  fbData: FacebookInsightsResponse | null
}) {
  const primaryLabel = orgGoals?.primaryGoalLabel || 'Booked Consultations'
  const secondaryLabel = orgGoals?.secondaryGoalLabel || 'Signups'

  const fallbackItems: ContentItemRow[] = (row.publishedItems || []).map((p) => ({
    id: p.id,
    title: p.title,
    date: p.date,
    thumbnailUrl: p.thumbnailUrl,
    url: p.url,
    views: 0,
  }))

  let items: ContentItemRow[] = fallbackItems
  let accountHandle: string | null = null
  let apiError: string | null = null
  const highlights: { label: string; value: string }[] = []

  if (row.channel === 'youtube') {
    const liveVideos = ytData?.analytics?.recentVideos || []
    if (liveVideos.length > 0) {
      items = liveVideos.map((v) => ({
        id: v.id,
        title: v.title,
        date: v.publishedAt,
        thumbnailUrl: v.thumbnailUrl,
        url: v.permalink,
        views: v.views,
        likes: v.likes,
        comments: v.comments,
      }))
    }
    accountHandle = ytData?.channel?.handle || ytData?.channel?.title || null
    apiError = ytData?.error || null
    if (ytData?.channel?.subscriberCount !== undefined) {
      highlights.push({
        label: 'Subscribers',
        value: (ytData.channel.subscriberCount || 0).toLocaleString(),
      })
    }
    if (ytData?.analytics?.estimatedMinutesWatched || row.signals.watchTimeMinutes) {
      highlights.push({
        label: 'Watch Time',
        value: formatWatchMinutes(
          ytData?.analytics?.estimatedMinutesWatched || row.signals.watchTimeMinutes
        ),
      })
    }
    if (ytData?.analytics?.averageViewDurationSec) {
      highlights.push({
        label: 'Avg View',
        value: formatDurationSec(ytData.analytics.averageViewDurationSec),
      })
    }
  } else if (row.channel === 'instagram') {
    const liveMedia = igData?.analytics?.recentMedia || []
    if (liveMedia.length > 0) {
      items = liveMedia.map((m) => ({
        id: m.id,
        title: m.caption,
        date: m.timestamp,
        thumbnailUrl: m.thumbnailUrl,
        url: m.permalink,
        views: m.views || m.reach,
        shares: m.shares,
        saves: m.saves,
        likes: m.likes,
        comments: m.comments,
      }))
    }
    accountHandle = igData?.profile?.username || igData?.profile?.displayName || null
    apiError = igData?.error || null
    const followers = igData?.profile?.followerCount || row.signals.followerCountSnapshot || 0
    if (followers > 0) highlights.push({ label: 'Followers', value: followers.toLocaleString() })
    const profileVisits = Math.max(row.signals.profileVisits, igData?.analytics?.profileViews || 0)
    if (profileVisits > 0) {
      highlights.push({ label: 'Profile Visits', value: profileVisits.toLocaleString() })
    }
    if (igData?.analytics?.views) {
      highlights.push({ label: 'Views', value: igData.analytics.views.toLocaleString() })
    }
  } else if (row.channel === 'tiktok') {
    const liveVideos = ttData?.analytics?.recentVideos || []
    if (liveVideos.length > 0) {
      items = liveVideos.map((v) => ({
        id: v.id,
        title: v.title,
        date: v.createTime,
        thumbnailUrl: v.coverImageUrl,
        url: v.shareUrl,
        views: v.views,
        shares: v.shares,
        likes: v.likes,
        comments: v.comments,
      }))
    }
    accountHandle = ttData?.profile?.displayName || ttData?.profile?.username || null
    apiError = ttData?.error || null
    const followers = ttData?.profile?.followerCount || row.signals.followerCountSnapshot || 0
    highlights.push({ label: 'Followers', value: followers.toLocaleString() })
    if (ttData?.analytics?.likes || ttData?.analytics?.comments) {
      highlights.push({
        label: 'Likes / Comments',
        value: `${(ttData?.analytics?.likes || 0).toLocaleString()} / ${(
          ttData?.analytics?.comments || 0
        ).toLocaleString()}`,
      })
    }
  } else if (row.channel === 'facebook') {
    const livePosts = fbData?.analytics?.recentPosts || []
    if (livePosts.length > 0) {
      items = livePosts.map((p) => ({
        id: p.id,
        title: p.message,
        date: p.createdTime,
        thumbnailUrl: p.thumbnailUrl,
        url: p.permalinkUrl,
        views: p.views,
        shares: p.shares,
        likes: p.likes,
        comments: p.comments,
      }))
    }
    accountHandle = fbData?.profile?.name || null
    apiError = fbData?.error || null
    if (fbData?.profile?.followersCount) {
      highlights.push({
        label: 'Followers',
        value: fbData.profile.followersCount.toLocaleString(),
      })
    }
    if (fbData?.analytics?.engagements) {
      highlights.push({
        label: 'Engagements',
        value: fbData.analytics.engagements.toLocaleString(),
      })
    }
  }

  return (
    <div className="space-y-3">
      {/* Platform Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {DROPDOWN_LOGO_CHANNELS.has(row.channel) ? (
            <MarketingChannelLogo channel={row.channel} className="w-6 h-6 shrink-0" />
          ) : (
            <span
              className="w-3 h-3 rounded-full shrink-0"
              style={{ backgroundColor: row.accentHex }}
            />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-extrabold text-white">{row.shortLabel} Content</span>
              {accountHandle && (
                <span className="text-[11px] text-slate-400 truncate">· {accountHandle}</span>
              )}
              <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-[10px] font-semibold text-slate-300">
                {items.length} {items.length === 1 ? 'item' : 'items'}
              </span>
            </div>
          </div>
        </div>

        {highlights.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {highlights.map((h) => (
              <span
                key={h.label}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10.5px] text-slate-400"
              >
                <span>{h.label}:</span>
                <strong className="text-white">{h.value}</strong>
              </span>
            ))}
          </div>
        )}
      </div>

      {apiError && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-2.5 flex items-start gap-2 text-[11px] text-amber-200">
          <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>{apiError}</span>
        </div>
      )}

      {row.channel === 'tiktok' && (
        <BenchmarkGauge
          label="Bio-Link Milestone (1,000 Followers)"
          value={ttData?.profile?.followerCount || row.signals.followerCountSnapshot || 0}
          target={1000}
          unit=""
          sublabel="Unlocks link in bio"
        />
      )}

      {row.channel === 'outreach' ? (
        <div className="space-y-3">
          {(row.signals.outreachSent > 0 ||
            row.signals.avgOpenRatePct > 0 ||
            row.signals.microYesReplies > 0) && (
            <div className="flex flex-wrap items-center gap-2">
              {row.signals.outreachSent > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10.5px] text-slate-400">
                  <span>Sent:</span>
                  <strong className="text-white">{row.signals.outreachSent.toLocaleString()}</strong>
                </span>
              )}
              {row.signals.avgOpenRatePct > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10.5px] text-slate-400">
                  <span>Open Rate:</span>
                  <strong className="text-emerald-300">{row.signals.avgOpenRatePct}%</strong>
                </span>
              )}
              {row.signals.microYesReplies > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 text-[10.5px] text-slate-400">
                  <span>Positive Replies:</span>
                  <strong className="text-amber-300">{row.signals.microYesReplies.toLocaleString()}</strong>
                </span>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Cold Email Outreach */}
            <div className="rounded-xl bg-slate-950/90 border border-sky-500/25 p-4 space-y-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-sky-400" />
                  <h5 className="text-xs font-extrabold text-sky-300">Cold Email Outreach</h5>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  First-touch outreach to new prospects · tag links with{' '}
                  <code className="text-sky-300">?src=cold_email</code>
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-400 uppercase">Clicks</p>
                  <p className="text-base font-black text-sky-300 mt-0.5">
                    {(row.emailOutreachBreakdown?.cold.clicks || 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-400 uppercase truncate">
                    {secondaryLabel}
                  </p>
                  <p className="text-base font-black text-purple-300 mt-0.5">
                    {(row.emailOutreachBreakdown?.cold.signups || 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-400 uppercase truncate">
                    {primaryLabel}
                  </p>
                  <p className="text-base font-black text-emerald-400 mt-0.5">
                    {(row.emailOutreachBreakdown?.cold.bookedConsultations || 0).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            {/* Warm Email Outreach */}
            <div className="rounded-xl bg-slate-950/90 border border-amber-500/25 p-4 space-y-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <h5 className="text-xs font-extrabold text-amber-300">Warm Email Outreach</h5>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Follow-ups, referrals &amp; engaged leads · tag links with{' '}
                  <code className="text-amber-300">?src=warm_email</code>
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-400 uppercase">Clicks</p>
                  <p className="text-base font-black text-sky-300 mt-0.5">
                    {(row.emailOutreachBreakdown?.warm.clicks || 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-400 uppercase truncate">
                    {secondaryLabel}
                  </p>
                  <p className="text-base font-black text-purple-300 mt-0.5">
                    {(row.emailOutreachBreakdown?.warm.signups || 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <p className="text-[10px] font-semibold text-slate-400 uppercase truncate">
                    {primaryLabel}
                  </p>
                  <p className="text-base font-black text-emerald-400 mt-0.5">
                    {(row.emailOutreachBreakdown?.warm.bookedConsultations || 0).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : items.length > 0 ? (
        <RecentContentList
          items={items}
          primaryGoalLabel={primaryLabel}
          secondaryGoalLabel={secondaryLabel}
          defaultExpanded
          hideToggleHeader
        />
      ) : (
        <p className="text-xs text-slate-400 py-2">
          No individual posts recorded for {row.shortLabel} in this period yet.
        </p>
      )}
    </div>
  )
}
