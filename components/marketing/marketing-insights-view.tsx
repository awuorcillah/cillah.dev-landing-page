'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import {
  RefreshCw,
  Loader2,
  PhoneCall,
  Users,
  Bookmark,
  Eye,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react'
import { toast } from 'sonner'
import { MarketingChannelLogo } from '@/components/marketing/channel-brand-logo'
import type { RoleTierPermissions } from '@/lib/marketing-config'
import {
  INSIGHTS_CHANNELS,
  getInsightsChannelConfig,
  type InsightsChannelId,
} from '@/lib/marketing-insights-config'
import {
  getDefaultOrgInsightsGoals,
  sanitizeOrgInsightsGoals,
  type OrgInsightsGoals,
} from '@/lib/org-insights-goals'
import type {
  ChannelInsightRow,
  ChannelSignalSummary,
  ExperimentRecord,
  FacebookInsightsResponse,
  InsightsResponse,
  InstagramInsightsResponse,
  TikTokInsightsResponse,
  YouTubeAnalyticsResponse,
} from './insights/types'
import {
  ConversionFunnelCard,
  MomentumAndRetentionChart,
  ValueAttributionDonut,
} from './insights/value-charts'
import { ChannelSignalPanels } from './insights/channel-signal-panels'
import { ExperimentGanttStrip } from './insights/experiment-gantt-strip'
import { InsightsAiDrawer } from './insights/insights-ai-drawer'
import { OrgGoalsModal } from './insights/org-goals-modal'

interface MarketingInsightsViewProps {
  organizationSlug: string
  permissions: RoleTierPermissions
}

type DurationRange = '24h' | '7d' | '30d' | '60d' | '90d' | '180d' | '365d' | 'all'

const DURATION_OPTIONS: { value: DurationRange; label: string }[] = [
  { value: '24h', label: '24 Hours' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: '60d', label: '60 Days' },
  { value: '90d', label: '90 Days' },
  { value: '180d', label: '180 Days' },
  { value: '365d', label: '1 Year' },
  { value: 'all', label: 'All Time' },
]

const SYNC_COOLDOWN_MS = 5 * 60 * 1000

const EMPTY_SIGNALS: ChannelSignalSummary = {
  avgSwipeRatePct: 0,
  avgRetentionPct: 0,
  watchTimeMinutes: 0,
  shares: 0,
  saves: 0,
  highIntentComments: 0,
  profileVisits: 0,
  followersGained: 0,
  emailSignups: 0,
  bookedCalls: 0,
  communityPostsCount: 0,
  storyViews: 0,
  avgStoryDropoffPct: 0,
  storyRepliesDms: 0,
  followerCountSnapshot: 0,
  commentReplyVideos: 0,
  invitesSent: 0,
  repeatViews: 0,
  quietConversions: 0,
  avgDwellSec: 0,
  outboundComments: 0,
  connectionRequestsSent: 0,
  outreachSent: 0,
  avgDeliverabilityPct: 0,
  avgOpenRatePct: 0,
  microYesReplies: 0,
  day7Escalated: 0,
  day14ClosedOrNurture: 0,
  resolutionsAdvance: 0,
  resolutionsDisqualify: 0,
  resolutionsCloseLoop: 0,
  avgSameDayReplyPct: 0,
  noShowsRecovered: 0,
  vanityLikes: 0,
  vanityComments: 0,
  highIntentTotal: 0,
}

export default function MarketingInsightsView({
  organizationSlug,
  permissions,
}: MarketingInsightsViewProps) {
  const [selectedChannel, setSelectedChannel] = useState<'all' | InsightsChannelId>('all')
  const [range, setRange] = useState<DurationRange>('30d')
  const [data, setData] = useState<InsightsResponse | null>(null)
  const [experiments, setExperiments] = useState<ExperimentRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)

  const [ytData, setYtData] = useState<YouTubeAnalyticsResponse | null>(null)
  const [ttData, setTtData] = useState<TikTokInsightsResponse | null>(null)
  const [igData, setIgData] = useState<InstagramInsightsResponse | null>(null)
  const [fbData, setFbData] = useState<FacebookInsightsResponse | null>(null)
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false)
  const [goalsModalOpen, setGoalsModalOpen] = useState(false)
  const [customGoals, setCustomGoals] = useState<OrgInsightsGoals | null>(null)

  useEffect(() => {
    try {
      const cached = window.localStorage.getItem(`cillah_org_insights_goals:${organizationSlug}`)
      if (cached) {
        setCustomGoals(sanitizeOrgInsightsGoals(JSON.parse(cached), organizationSlug))
        return
      }
    } catch {}
    setCustomGoals(null)
  }, [organizationSlug])

  const activeGoals: OrgInsightsGoals = useMemo(() => {
    if (customGoals) return customGoals
    if (data?.orgGoals) return data.orgGoals
    return getDefaultOrgInsightsGoals(organizationSlug)
  }, [customGoals, data?.orgGoals, organizationSlug])

  const lastSyncedRef = useRef<Record<string, number>>({})
  const requestSeqRef = useRef(0)

  const fetchExperiments = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/marketing/insights/experiments?org=${encodeURIComponent(organizationSlug)}`
      )
      const json = await res.json()
      if (res.ok && Array.isArray(json.experiments)) {
        setExperiments(json.experiments)
      }
    } catch {
      // keep insights resilient
    }
  }, [organizationSlug])

  const syncAndRefresh = useCallback(
    async (forceSync: boolean) => {
      const seq = ++requestSeqRef.current
      if (forceSync) {
        setSyncing(true)
      }
      setLoading(true)

      try {
        const now = Date.now()
        const applicablePlatforms: ('youtube' | 'tiktok' | 'instagram' | 'facebook')[] =
          selectedChannel === 'all'
            ? ['youtube', 'tiktok', 'instagram', 'facebook']
            : selectedChannel === 'youtube' ||
              selectedChannel === 'tiktok' ||
              selectedChannel === 'instagram' ||
              selectedChannel === 'facebook'
            ? [selectedChannel]
            : []

        const shouldSyncPlatform = (platform: string) => {
          if (forceSync) return true
          const key = `${organizationSlug}:${platform}:${platform === 'youtube' ? range : 'default'}`
          const last = lastSyncedRef.current[key] || 0
          return now - last > SYNC_COOLDOWN_MS
        }

        if (applicablePlatforms.length > 0) {
          await Promise.all(
            applicablePlatforms.map(async (platform) => {
              const doSync = shouldSyncPlatform(platform)
              const syncParam = doSync ? '&sync=true' : ''
              const url =
                platform === 'youtube'
                  ? `/api/marketing/insights/youtube?org=${encodeURIComponent(
                      organizationSlug
                    )}&range=${encodeURIComponent(range)}${syncParam}`
                  : `/api/marketing/insights/${platform}?org=${encodeURIComponent(
                      organizationSlug
                    )}${syncParam}`

              try {
                const res = await fetch(url)
                const json = await res.json()
                if (requestSeqRef.current !== seq) return
                if (res.ok || json.connected) {
                  if (platform === 'youtube') setYtData(json)
                  if (platform === 'tiktok') setTtData(json)
                  if (platform === 'instagram') setIgData(json)
                  if (platform === 'facebook') setFbData(json)
                  if (doSync) {
                    const key = `${organizationSlug}:${platform}:${
                      platform === 'youtube' ? range : 'default'
                    }`
                    lastSyncedRef.current[key] = Date.now()
                  }
                }
              } catch {
                // keep main insights resilient
              }
            })
          )
        }

        if (requestSeqRef.current !== seq) return

        const [insightsRes, expRes] = await Promise.all([
          fetch(
            `/api/marketing/insights?org=${encodeURIComponent(
              organizationSlug
            )}&channel=${encodeURIComponent(selectedChannel)}&range=${encodeURIComponent(range)}`
          ),
          fetch(`/api/marketing/insights/experiments?org=${encodeURIComponent(organizationSlug)}`),
        ])

        if (requestSeqRef.current !== seq) return

        const insightsJson = await insightsRes.json()
        if (insightsRes.ok) {
          setData(insightsJson)
        } else {
          toast.error(insightsJson.error || 'Could not load insights.')
        }

        const expJson = await expRes.json().catch(() => ({}))
        if (expRes.ok && Array.isArray(expJson.experiments)) {
          setExperiments(expJson.experiments)
        }

        if (forceSync) {
          toast.success('Insights synced & refreshed.')
        }
      } catch {
        toast.error('Failed to connect to Insights API.')
      } finally {
        if (requestSeqRef.current === seq) {
          setLoading(false)
          setSyncing(false)
        }
      }
    },
    [organizationSlug, selectedChannel, range]
  )

  useEffect(() => {
    syncAndRefresh(false)
  }, [syncAndRefresh])

  // Merge live platform API stats into channel rows so numbers are always consistent across cards, funnel & table
  const effectiveChannelRows = useMemo<ChannelInsightRow[]>(() => {
    const base = data?.channels || []
    const daysMap: Record<DurationRange, number | null> = {
      '24h': 1,
      '7d': 7,
      '30d': 30,
      '60d': 60,
      '90d': 90,
      '180d': 180,
      '365d': 365,
      all: null,
    }
    const cutoffMs = (() => {
      const days = daysMap[range]
      if (!days) return null
      return Date.now() - days * 24 * 60 * 60 * 1000
    })()

    const countInRange = (timestamps: (string | undefined)[]) => {
      if (!cutoffMs) return timestamps.filter(Boolean).length
      return timestamps.filter((ts) => {
        if (!ts) return false
        const t = new Date(ts).getTime()
        return Number.isFinite(t) && t >= cutoffMs
      }).length
    }

    return base.map((row) => {
      if (row.channel === 'instagram' && igData?.connected && igData.analytics) {
        const reach = Math.max(
          row.reach,
          igData.analytics.reach || 0,
          igData.analytics.views || 0
        )
        const shares = Math.max(row.signals.shares, igData.analytics.shares || 0)
        const saves = Math.max(row.signals.saves, igData.analytics.saves || 0)
        const profileVisits = Math.max(
          row.signals.profileVisits,
          igData.analytics.profileViews || 0
        )
        const followers = Math.max(
          row.signals.followerCountSnapshot,
          igData.profile?.followerCount || 0
        )
        const livePostsInRange = countInRange(
          (igData.analytics.recentMedia || []).map((m) => m.timestamp)
        )
        const postsPublished = Math.max(
          row.postsPublished,
          livePostsInRange,
          range === 'all' ? igData.profile?.mediaCount || 0 : 0
        )
        return {
          ...row,
          postsPublished,
          reach,
          signals: {
            ...row.signals,
            shares,
            saves,
            profileVisits,
            followerCountSnapshot: followers,
            highIntentTotal:
              saves +
              shares +
              row.signals.storyRepliesDms +
              row.signals.highIntentComments +
              row.signals.microYesReplies,
          },
        }
      }
      if (row.channel === 'youtube' && ytData?.connected && ytData.analytics) {
        const reach = Math.max(row.reach, ytData.analytics.views || 0)
        const retention =
          row.signals.avgRetentionPct > 0
            ? row.signals.avgRetentionPct
            : ytData.analytics.averageViewPercentage || 0
        const watchTimeMinutes = Math.max(
          row.signals.watchTimeMinutes,
          ytData.analytics.estimatedMinutesWatched || 0
        )
        const shares = Math.max(row.signals.shares, ytData.analytics.shares || 0)
        const netSubs = Math.max(
          row.signals.followersGained,
          ytData.analytics.netSubscribers || 0
        )
        const liveVideosInRange = countInRange(
          (ytData.analytics.recentVideos || []).map((v) => v.publishedAt)
        )
        const postsPublished = Math.max(
          row.postsPublished,
          liveVideosInRange,
          range === 'all' ? ytData.channel?.videoCount || 0 : 0
        )
        return {
          ...row,
          postsPublished,
          reach,
          signals: {
            ...row.signals,
            avgRetentionPct: retention,
            watchTimeMinutes,
            shares,
            followersGained: netSubs,
            highIntentTotal:
              row.signals.saves +
              shares +
              row.signals.storyRepliesDms +
              row.signals.highIntentComments +
              row.signals.microYesReplies,
          },
        }
      }
      if (row.channel === 'tiktok' && ttData?.connected && ttData.analytics) {
        const reach = Math.max(row.reach, ttData.analytics.views || 0)
        const shares = Math.max(row.signals.shares, ttData.analytics.shares || 0)
        const followers = Math.max(
          row.signals.followerCountSnapshot,
          ttData.profile?.followerCount || 0
        )
        const liveVideosInRange = countInRange(
          (ttData.analytics.recentVideos || []).map((v) => v.createTime)
        )
        const postsPublished = Math.max(
          row.postsPublished,
          liveVideosInRange,
          range === 'all' ? ttData.profile?.videoCount || 0 : 0
        )
        return {
          ...row,
          postsPublished,
          reach,
          signals: {
            ...row.signals,
            shares,
            followerCountSnapshot: followers,
            highIntentTotal:
              row.signals.saves +
              shares +
              row.signals.storyRepliesDms +
              row.signals.highIntentComments +
              row.signals.microYesReplies,
          },
        }
      }
      if (row.channel === 'facebook' && fbData?.connected && fbData.analytics) {
        const reach = Math.max(
          row.reach,
          fbData.analytics.reach || 0,
          fbData.analytics.views || 0
        )
        const shares = Math.max(row.signals.shares, fbData.analytics.shares || 0)
        const messaging = Math.max(
          row.signals.storyRepliesDms,
          fbData.analytics.messagingConversations || 0
        )
        const livePostsInRange = countInRange(
          (fbData.analytics.recentPosts || []).map((p) => p.createdTime)
        )
        const postsPublished = Math.max(row.postsPublished, livePostsInRange)
        return {
          ...row,
          postsPublished,
          reach,
          signals: {
            ...row.signals,
            shares,
            storyRepliesDms: messaging,
            highIntentTotal:
              row.signals.saves +
              shares +
              messaging +
              row.signals.highIntentComments +
              row.signals.microYesReplies,
          },
        }
      }
      return row
    })
  }, [data?.channels, igData, ytData, ttData, fbData, range])

  const effectiveFilteredRows = useMemo(
    () =>
      selectedChannel === 'all'
        ? effectiveChannelRows
        : effectiveChannelRows.filter((c) => c.channel === selectedChannel),
    [effectiveChannelRows, selectedChannel]
  )

  const effectiveTotals = useMemo(() => {
    return effectiveFilteredRows.reduce(
      (acc, item) => ({
        reach: acc.reach + item.reach,
        clicks: acc.clicks + item.clicks,
        leads: acc.leads + item.leads,
        signupLeads: acc.signupLeads + (item.signupLeads || 0),
        conversions: acc.conversions + item.conversions,
        bookedCalls: acc.bookedCalls + item.signals.bookedCalls,
        emailSignups: acc.emailSignups + item.signals.emailSignups,
        quietConversions: acc.quietConversions + item.signals.quietConversions,
        saves: acc.saves + item.signals.saves,
        shares: acc.shares + item.signals.shares,
        dms: acc.dms + item.signals.storyRepliesDms,
        highIntentComments: acc.highIntentComments + item.signals.highIntentComments,
        highIntent: acc.highIntent + item.signals.highIntentTotal,
        retentionSum:
          acc.retentionSum + (item.signals.avgRetentionPct > 0 ? item.signals.avgRetentionPct : 0),
        retentionCount: acc.retentionCount + (item.signals.avgRetentionPct > 0 ? 1 : 0),
      }),
      {
        reach: 0,
        clicks: 0,
        leads: 0,
        signupLeads: 0,
        conversions: 0,
        bookedCalls: 0,
        emailSignups: 0,
        quietConversions: 0,
        saves: 0,
        shares: 0,
        dms: 0,
        highIntentComments: 0,
        highIntent: 0,
        retentionSum: 0,
        retentionCount: 0,
      }
    )
  }, [effectiveFilteredRows])

  const effectiveAvgRetention =
    effectiveTotals.retentionCount > 0
      ? Number((effectiveTotals.retentionSum / effectiveTotals.retentionCount).toFixed(1))
      : data?.northStar?.avgRetentionPct || 0

  const effectiveSecondaryCount =
    activeGoals.preset === 'saas_agency'
      ? effectiveTotals.signupLeads + effectiveTotals.emailSignups
      : effectiveTotals.leads + effectiveTotals.emailSignups

  const effectivePrimaryCount =
    effectiveTotals.bookedCalls + effectiveTotals.conversions + effectiveTotals.quietConversions

  const effectiveFilteredSignals: ChannelSignalSummary = useMemo(
    () => ({
      ...(data?.filteredSignals || EMPTY_SIGNALS),
      saves: Math.max(data?.filteredSignals?.saves || 0, effectiveTotals.saves),
      shares: Math.max(data?.filteredSignals?.shares || 0, effectiveTotals.shares),
      storyRepliesDms: Math.max(data?.filteredSignals?.storyRepliesDms || 0, effectiveTotals.dms),
      highIntentComments: Math.max(
        data?.filteredSignals?.highIntentComments || 0,
        effectiveTotals.highIntentComments
      ),
      highIntentTotal: Math.max(
        data?.filteredSignals?.highIntentTotal || 0,
        effectiveTotals.highIntent
      ),
    }),
    [data?.filteredSignals, effectiveTotals]
  )

  const effectiveFunnelStages = useMemo(() => {
    if (selectedChannel === 'youtube' || selectedChannel === 'outreach') {
      const stages = data?.funnelStages || []
      return stages.map((stage, idx) => {
        if (idx === 0 && !stage.isPct) {
          return { ...stage, value: Math.max(stage.value, effectiveTotals.reach) }
        }
        return stage
      })
    }

    return [
      {
        label: 'Reach',
        value: effectiveTotals.reach,
        sublabel: 'People reached',
        color: '#38bdf8',
      },
      {
        label: 'Saves',
        value: effectiveTotals.saves,
        sublabel: 'Saved for later',
        color: '#E5C992',
      },
      {
        label: 'Shares',
        value: effectiveTotals.shares,
        sublabel: 'Shared with others',
        color: '#E1306C',
      },
      {
        label: 'DMs / Messages',
        value: effectiveTotals.dms,
        sublabel: 'Direct conversations started',
        color: '#f59e0b',
      },
      {
        label: activeGoals.secondaryGoalLabel,
        value: effectiveSecondaryCount,
        sublabel: `${effectiveTotals.clicks.toLocaleString()} link clicks`,
        color: '#a855f7',
      },
      {
        label: activeGoals.primaryGoalLabel,
        value: effectivePrimaryCount,
        sublabel: `${effectiveTotals.conversions + effectiveTotals.quietConversions} ${activeGoals.wonLabel}`,
        color: '#34d399',
      },
    ]
  }, [
    data?.funnelStages,
    selectedChannel,
    effectiveTotals,
    effectiveSecondaryCount,
    effectivePrimaryCount,
    activeGoals,
  ])

  const activeChannelCfg =
    selectedChannel === 'all' ? null : getInsightsChannelConfig(selectedChannel)
  const activeChannelLabel =
    selectedChannel === 'all'
      ? 'All Channels'
      : activeChannelCfg?.label || selectedChannel

  const activeDurationLabel =
    DURATION_OPTIONS.find((d) => d.value === range)?.label || '30 Days'

  const insightsSnapshot = useMemo(() => {
    const recentContent: Record<string, any[]> = {}
    if ((selectedChannel === 'all' || selectedChannel === 'youtube') && ytData?.analytics?.recentVideos?.length) {
      recentContent.youtube = ytData.analytics.recentVideos
    }
    if ((selectedChannel === 'all' || selectedChannel === 'instagram') && igData?.analytics?.recentMedia?.length) {
      recentContent.instagram = igData.analytics.recentMedia
    }
    if ((selectedChannel === 'all' || selectedChannel === 'tiktok') && ttData?.analytics?.recentVideos?.length) {
      recentContent.tiktok = ttData.analytics.recentVideos
    }
    if ((selectedChannel === 'all' || selectedChannel === 'facebook') && fbData?.analytics?.recentPosts?.length) {
      recentContent.facebook = fbData.analytics.recentPosts
    }

    return {
      selectedChannel: activeChannelLabel,
      duration: activeDurationLabel,
      organizationGoals: activeGoals,
      totals: {
        [activeGoals.primaryGoalLabel]: effectivePrimaryCount,
        [activeGoals.secondaryGoalLabel]: effectiveSecondaryCount,
        wonDeals: effectiveTotals.conversions + effectiveTotals.quietConversions,
        saves: effectiveTotals.saves,
        shares: effectiveTotals.shares,
        dmsAndMessages: effectiveTotals.dms,
        clicks: effectiveTotals.clicks,
        reachOrViews: effectiveTotals.reach,
        avgRetentionPct: effectiveAvgRetention,
      },
      channels: effectiveFilteredRows.map((c) => ({
        channel: c.shortLabel,
        reachOrViews: c.reach,
        clicks: c.clicks,
        saves: c.signals.saves,
        shares: c.signals.shares,
        dmsAndMessages: c.signals.storyRepliesDms,
        profileVisits: c.signals.profileVisits,
        retentionPct: c.signals.avgRetentionPct,
        [activeGoals.secondaryGoalLabel]:
          activeGoals.preset === 'saas_agency'
            ? (c.signupLeads || 0) + c.signals.emailSignups
            : c.leads + c.signals.emailSignups,
        [activeGoals.primaryGoalLabel]: c.signals.bookedCalls + c.conversions + c.signals.quietConversions,
        postsPublished: c.postsPublished,
      })),
      recentContent,
    }
  }, [
    selectedChannel,
    activeChannelLabel,
    activeDurationLabel,
    activeGoals,
    effectivePrimaryCount,
    effectiveSecondaryCount,
    effectiveTotals,
    effectiveAvgRetention,
    effectiveFilteredRows,
    ytData,
    igData,
    ttData,
    fbData,
  ])

  const LOGO_CHANNELS = new Set([
    'instagram',
    'facebook',
    'tiktok',
    'linkedin',
    'youtube',
    'whatsapp_status',
  ])

  return (
    <div className="space-y-6">
      {/* CLEAN CONTROL BAR */}
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 sm:p-5 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedChannel !== 'all' && LOGO_CHANNELS.has(selectedChannel) ? (
              <MarketingChannelLogo channel={selectedChannel} className="w-6 h-6" />
            ) : (
              activeChannelCfg && (
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: activeChannelCfg.accentHex }}
                />
              )
            )}
            <h3 className="text-lg font-extrabold text-white truncate">{activeChannelLabel}</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Channel Dropdown */}
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Channel</span>
              <select
                value={selectedChannel}
                onChange={(e) =>
                  setSelectedChannel(e.target.value as 'all' | InsightsChannelId)
                }
                className="bg-transparent text-xs font-bold text-white focus:outline-none cursor-pointer pr-1"
              >
                <option value="all" className="bg-slate-900 text-white">
                  All Channels
                </option>
                {INSIGHTS_CHANNELS.map((ch) => (
                  <option key={ch.id} value={ch.id} className="bg-slate-900 text-white">
                    {ch.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            {/* Duration Dropdown */}
            <div className="flex items-center gap-1.5 rounded-xl bg-slate-950 border border-slate-800 px-3 py-1.5">
              <span className="text-[11px] font-semibold text-slate-400">Duration</span>
              <select
                value={range}
                onChange={(e) => setRange(e.target.value as DurationRange)}
                className="bg-transparent text-xs font-bold text-[#E5C992] focus:outline-none cursor-pointer pr-1"
              >
                {DURATION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value} className="bg-slate-900 text-white">
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Ask AI Analyst Button */}
            <button
              type="button"
              onClick={() => setAiDrawerOpen(true)}
              title="Ask ChatGPT about the numbers on your screen"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C9A66B] hover:bg-[#d8b87d] text-slate-950 text-xs font-bold transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ask AI</span>
            </button>

            {(permissions.canPublishDirectly || permissions.canManageRoles) && (
              <button
                type="button"
                onClick={() => setGoalsModalOpen(true)}
                title="Customize your organization's Insights goals"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#C9A66B]" />
                <span className="hidden sm:inline">Goals</span>
              </button>
            )}

            {/* Unified Sync + Refresh Button */}
            <button
              type="button"
              onClick={() => syncAndRefresh(true)}
              disabled={loading || syncing}
              title="Sync live platform metrics and refresh CRM numbers"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#C9A66B] ${
                  loading || syncing ? 'animate-spin' : ''
                }`}
              />
              <span>{syncing ? 'Syncing...' : 'Refresh'}</span>
            </button>
          </div>
        </div>
      </div>

      {loading && !data ? (
        <div className="py-16 flex items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-[#C9A66B]" /> Loading insights...
        </div>
      ) : (
        <>
          {/* 4-CARD SUMMARY STRIP */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-emerald-500/5 border border-emerald-500/30 p-4">
              <div className="flex items-center justify-between text-emerald-300 text-xs font-bold">
                <span>{activeGoals.primaryGoalLabel}</span>
                <PhoneCall className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-black text-emerald-400 mt-2">
                {effectivePrimaryCount.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {activeGoals.primaryGoalSublabel} ·{' '}
                {effectiveTotals.conversions + effectiveTotals.quietConversions}{' '}
                {activeGoals.wonLabel}
              </p>
            </div>

            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-slate-300 text-xs font-semibold">
                <span>{activeGoals.secondaryGoalLabel}</span>
                <Users className="w-4 h-4 text-purple-400" />
              </div>
              <p className="text-2xl font-black text-white mt-2">
                {effectiveSecondaryCount.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {activeGoals.secondaryGoalSublabel}
              </p>
            </div>

            <div className="rounded-2xl bg-[#C9A66B]/5 border border-[#C9A66B]/30 p-4">
              <div className="flex items-center justify-between text-[#E5C992] text-xs font-bold">
                <span>Saves, Shares &amp; DMs</span>
                <Bookmark className="w-4 h-4 text-[#C9A66B]" />
              </div>
              <p className="text-2xl font-black text-white mt-2">
                {effectiveTotals.highIntent.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">High-intent actions</p>
            </div>

            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-slate-300 text-xs font-semibold">
                <span>Reach</span>
                <Eye className="w-4 h-4 text-sky-400" />
              </div>
              <p className="text-2xl font-black text-white mt-2">
                {effectiveTotals.reach.toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {effectiveAvgRetention > 0
                  ? `${effectiveAvgRetention}% avg retention`
                  : activeDurationLabel}
              </p>
            </div>
          </div>

          {/* FUNNEL + DONUT */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ConversionFunnelCard
              title="Conversion Funnel"
              subtitle={`${activeChannelLabel} (${activeDurationLabel})`}
              stages={effectiveFunnelStages}
            />
            <ValueAttributionDonut
              selectedChannel={selectedChannel}
              valueAttribution={data?.valueAttributionDonut || []}
              resolutions={data?.resolutionDonut || []}
              filteredSignals={effectiveFilteredSignals}
              orgGoals={activeGoals}
            />
          </div>

          {/* TREND CHART */}
          <MomentumAndRetentionChart
            trendSeries={data?.trendSeries || []}
            activeChannelLabel={activeChannelLabel}
          />

          {/* CHANNEL PANELS */}
          <ChannelSignalPanels
            selectedChannel={selectedChannel}
            channels={effectiveChannelRows}
            orgGoals={activeGoals}
            ytData={ytData}
            ttData={ttData}
            igData={igData}
            fbData={fbData}
          />

          {/* SCORECARD TABLE */}
          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden shadow-xl">
            <div className="p-5 border-b border-slate-800">
              <h4 className="text-sm font-bold text-white">Channel Scorecard</h4>
              <p className="text-xs text-slate-400">
                Click any row to filter by that channel.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-4">Channel</th>
                    <th className="py-3.5 px-4 text-right">Reach</th>
                    <th className="py-3.5 px-4 text-right">Clicks</th>
                    <th className="py-3.5 px-4 text-right">Saves / Shares / DMs</th>
                    <th className="py-3.5 px-4 text-right">Retention</th>
                    <th className="py-3.5 px-4 text-right">{activeGoals.secondaryGoalLabel}</th>
                    <th className="py-3.5 px-4 text-right">{activeGoals.primaryGoalLabel}</th>
                    <th className="py-3.5 px-4 text-right">Posts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {effectiveFilteredRows.map((row) => {
                    const secondaryCount =
                      activeGoals.preset === 'saas_agency'
                        ? (row.signupLeads || 0) + row.signals.emailSignups
                        : row.leads + row.signals.emailSignups
                    const primaryCount =
                      row.signals.bookedCalls + row.conversions + row.signals.quietConversions
                    return (
                      <tr
                        key={row.channel}
                        onClick={() =>
                          setSelectedChannel(selectedChannel === row.channel ? 'all' : row.channel)
                        }
                        className="hover:bg-slate-800/40 transition-colors cursor-pointer"
                      >
                        <td className="py-3.5 px-4 font-bold text-white">
                          <div className="flex items-center gap-2.5">
                            {LOGO_CHANNELS.has(row.channel) ? (
                              <MarketingChannelLogo channel={row.channel} className="w-4 h-4" />
                            ) : (
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: row.accentHex }}
                              />
                            )}
                            <span>{row.shortLabel}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right">{row.reach.toLocaleString()}</td>
                        <td className="py-3.5 px-4 text-right font-semibold text-sky-300">
                          {row.clicks.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 text-right font-bold text-[#E5C992]">
                          {row.signals.highIntentTotal.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 text-right">{row.signals.avgRetentionPct}%</td>
                        <td className="py-3.5 px-4 text-right font-semibold text-purple-300">
                          {secondaryCount.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 text-right font-black text-emerald-400">
                          {primaryCount.toLocaleString()}
                        </td>
                        <td className="py-3.5 px-4 text-right text-slate-400">
                          {row.postsPublished}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* COMPACT COLLAPSIBLE TEST TIMELINE */}
          <ExperimentGanttStrip
            organizationSlug={organizationSlug}
            selectedChannel={selectedChannel}
            experiments={experiments}
            canEdit={permissions.canPublishDirectly}
            onChanged={fetchExperiments}
          />
        </>
      )}

      <InsightsAiDrawer
        open={aiDrawerOpen}
        organizationSlug={organizationSlug}
        activeChannelLabel={activeChannelLabel}
        activeDurationLabel={activeDurationLabel}
        insightsSnapshot={insightsSnapshot}
        onClose={() => setAiDrawerOpen(false)}
      />

      <OrgGoalsModal
        open={goalsModalOpen}
        organizationSlug={organizationSlug}
        currentGoals={activeGoals}
        onClose={() => setGoalsModalOpen(false)}
        onSaved={(nextGoals) => setCustomGoals(nextGoals)}
      />
    </div>
  )
}
