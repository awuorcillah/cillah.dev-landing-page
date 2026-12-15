'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  Sparkles,
  RefreshCw,
  Plus,
  Layers,
  Loader2,
  Youtube,
  Film,
  Instagram,
  Globe,
  PhoneCall,
  Users,
  Bookmark,
  Activity,
  CalendarRange,
  ShieldCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import type { RoleTierPermissions } from '@/lib/marketing-config'
import {
  CHANNEL_PLAYBOOK_META,
  INSIGHTS_CHANNELS,
  getInsightsChannelConfig,
  type InsightsChannelId,
} from '@/lib/marketing-insights-config'
import type {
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
import { LogSignalModal } from './insights/log-signal-modal'

interface MarketingInsightsViewProps {
  organizationSlug: string
  permissions: RoleTierPermissions
}

export default function MarketingInsightsView({
  organizationSlug,
  permissions,
}: MarketingInsightsViewProps) {
  const [selectedChannel, setSelectedChannel] = useState<'all' | InsightsChannelId>('all')
  const [range, setRange] = useState<'7d' | '30d' | '90d' | 'all'>('30d')
  const [data, setData] = useState<InsightsResponse | null>(null)
  const [experiments, setExperiments] = useState<ExperimentRecord[]>([])
  const [loading, setLoading] = useState(true)

  const [ytData, setYtData] = useState<YouTubeAnalyticsResponse | null>(null)
  const [loadingYt, setLoadingYt] = useState(false)
  const [syncingYt, setSyncingYt] = useState(false)

  const [ttData, setTtData] = useState<TikTokInsightsResponse | null>(null)
  const [loadingTt, setLoadingTt] = useState(false)
  const [syncingTt, setSyncingTt] = useState(false)

  const [igData, setIgData] = useState<InstagramInsightsResponse | null>(null)
  const [loadingIg, setLoadingIg] = useState(false)
  const [syncingIg, setSyncingIg] = useState(false)

  const [fbData, setFbData] = useState<FacebookInsightsResponse | null>(null)
  const [loadingFb, setLoadingFb] = useState(false)
  const [syncingFb, setSyncingFb] = useState(false)

  const [logModalOpen, setLogModalOpen] = useState(false)
  const [expModalOpen, setExpModalOpen] = useState(false)

  const fetchInsights = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(
        `/api/marketing/insights?org=${encodeURIComponent(organizationSlug)}&channel=${encodeURIComponent(
          selectedChannel
        )}&range=${encodeURIComponent(range)}`
      )
      const json = await res.json()
      if (res.ok) {
        setData(json)
      } else {
        toast.error(json.error || 'Could not load insights.')
      }
    } catch {
      toast.error('Failed to connect to Insights API.')
    } finally {
      setLoading(false)
    }
  }, [organizationSlug, selectedChannel, range])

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

  const fetchYouTubeAnalytics = useCallback(async () => {
    setLoadingYt(true)
    try {
      const res = await fetch(
        `/api/marketing/insights/youtube?org=${encodeURIComponent(organizationSlug)}&range=${encodeURIComponent(range)}`
      )
      const json = await res.json()
      if (res.ok || json.connected) {
        setYtData(json)
      }
    } catch {
      // keep main insights resilient
    } finally {
      setLoadingYt(false)
    }
  }, [organizationSlug, range])

  const handleSyncYouTubeAnalytics = async () => {
    setSyncingYt(true)
    try {
      const res = await fetch('/api/marketing/insights/youtube', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organization_slug: organizationSlug, range }),
      })
      const json: YouTubeAnalyticsResponse = await res.json()
      setYtData(json)
      if (!res.ok || json.error) {
        toast.error(json.error || 'Could not sync YouTube Analytics.')
        return
      }
      if (!json.connected) {
        toast.info('Connect YouTube in Connected Accounts first.')
        return
      }
      toast.success(
        `Synced YouTube Analytics (${json.syncedDays || 0} days · ${(json.analytics?.views || 0).toLocaleString()} views)`
      )
      fetchInsights()
    } catch {
      toast.error('Failed to sync YouTube Analytics.')
    } finally {
      setSyncingYt(false)
    }
  }

  const fetchTikTokInsights = useCallback(async () => {
    setLoadingTt(true)
    try {
      const res = await fetch(
        `/api/marketing/insights/tiktok?org=${encodeURIComponent(organizationSlug)}`
      )
      const json = await res.json()
      if (res.ok || json.connected) {
        setTtData(json)
      }
    } catch {
      // keep main insights resilient
    } finally {
      setLoadingTt(false)
    }
  }, [organizationSlug])

  const handleSyncTikTokInsights = async () => {
    setSyncingTt(true)
    try {
      const res = await fetch('/api/marketing/insights/tiktok', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organization_slug: organizationSlug }),
      })
      const json: TikTokInsightsResponse = await res.json()
      setTtData(json)
      if (!res.ok || json.error) {
        toast.error(json.error || 'Could not sync TikTok Insights.')
        return
      }
      if (!json.connected) {
        toast.info('Connect TikTok in Connected Accounts first.')
        return
      }
      toast.success(
        `Synced TikTok Insights (${(json.analytics?.views || 0).toLocaleString()} video views · ${(json.profile?.followerCount || 0).toLocaleString()} followers)`
      )
      fetchInsights()
    } catch {
      toast.error('Failed to sync TikTok Insights.')
    } finally {
      setSyncingTt(false)
    }
  }

  const fetchInstagramInsights = useCallback(async () => {
    setLoadingIg(true)
    try {
      const res = await fetch(
        `/api/marketing/insights/instagram?org=${encodeURIComponent(organizationSlug)}`
      )
      const json = await res.json()
      if (res.ok || json.connected) {
        setIgData(json)
      }
    } catch {
      // keep main insights resilient
    } finally {
      setLoadingIg(false)
    }
  }, [organizationSlug])

  const handleSyncInstagramInsights = async () => {
    setSyncingIg(true)
    try {
      const res = await fetch('/api/marketing/insights/instagram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organization_slug: organizationSlug }),
      })
      const json: InstagramInsightsResponse = await res.json()
      setIgData(json)
      if (!res.ok || json.error) {
        toast.error(json.error || 'Could not sync Instagram Insights.')
        return
      }
      if (!json.connected) {
        toast.info('Connect Instagram in Connected Accounts first.')
        return
      }
      toast.success(
        `Synced Instagram Insights (${(json.analytics?.reach || 0).toLocaleString()} reach · ${(json.profile?.followerCount || 0).toLocaleString()} followers)`
      )
      fetchInsights()
    } catch {
      toast.error('Failed to sync Instagram Insights.')
    } finally {
      setSyncingIg(false)
    }
  }

  const fetchFacebookInsights = useCallback(async () => {
    setLoadingFb(true)
    try {
      const res = await fetch(
        `/api/marketing/insights/facebook?org=${encodeURIComponent(organizationSlug)}`
      )
      const json = await res.json()
      if (res.ok || json.connected) {
        setFbData(json)
      }
    } catch {
      // keep main insights resilient
    } finally {
      setLoadingFb(false)
    }
  }, [organizationSlug])

  const handleSyncFacebookInsights = async () => {
    setSyncingFb(true)
    try {
      const res = await fetch('/api/marketing/insights/facebook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ organization_slug: organizationSlug }),
      })
      const json: FacebookInsightsResponse = await res.json()
      setFbData(json)
      if (!res.ok || json.error) {
        toast.error(json.error || 'Could not sync Facebook Page Insights.')
        return
      }
      if (!json.connected) {
        toast.info('Connect a Facebook Page in Connected Accounts first.')
        return
      }
      toast.success(
        `Synced Facebook Page Insights (${(json.analytics?.reach || 0).toLocaleString()} reach · ${(json.profile?.followersCount || 0).toLocaleString()} followers)`
      )
      fetchInsights()
    } catch {
      toast.error('Failed to sync Facebook Page Insights.')
    } finally {
      setSyncingFb(false)
    }
  }

  useEffect(() => {
    fetchInsights()
    fetchExperiments()
    fetchYouTubeAnalytics()
    fetchTikTokInsights()
    fetchInstagramInsights()
    fetchFacebookInsights()
  }, [
    fetchInsights,
    fetchExperiments,
    fetchYouTubeAnalytics,
    fetchTikTokInsights,
    fetchInstagramInsights,
    fetchFacebookInsights,
  ])

  const summary = data?.summary
  const northStar = data?.northStar
  const channelRows = data?.channels || []
  const activeChannelCfg =
    selectedChannel === 'all' ? null : getInsightsChannelConfig(selectedChannel)
  const activeChannelLabel =
    selectedChannel === 'all'
      ? 'All Marketing & Outreach Channels Combined'
      : activeChannelCfg?.label || selectedChannel
  const activePlaybook =
    selectedChannel === 'all' ? null : CHANNEL_PLAYBOOK_META[selectedChannel]

  return (
    <div className="space-y-6">
      {/* TOP CONTROL BAR */}
      <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 space-y-4 shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#C9A66B] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" /> Client Value &amp; Signal Read
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-0.5">
              <h3 className="text-lg font-extrabold text-white">{activeChannelLabel}</h3>
              {activePlaybook && (
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#C9A66B]/15 text-[#E5C992] border border-[#C9A66B]/30">
                  Job: {activePlaybook.platformJob}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Date Range Pills */}
            <div className="inline-flex items-center bg-slate-950 border border-slate-800 rounded-xl p-1">
              {(
                [
                  ['7d', '7D'],
                  ['30d', '30D'],
                  ['90d', '90D'],
                  ['all', 'All'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRange(key)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    range === key
                      ? 'bg-[#C9A66B] text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {ytData?.connected && (
              <button
                type="button"
                onClick={handleSyncYouTubeAnalytics}
                disabled={syncingYt}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Youtube className={`w-3.5 h-3.5 text-red-400 ${syncingYt ? 'animate-pulse' : ''}`} />
                <span>{syncingYt ? 'Syncing...' : 'Sync YouTube'}</span>
              </button>
            )}

            {ttData?.connected && (
              <button
                type="button"
                onClick={handleSyncTikTokInsights}
                disabled={syncingTt}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Film className={`w-3.5 h-3.5 text-cyan-300 ${syncingTt ? 'animate-pulse' : ''}`} />
                <span>{syncingTt ? 'Syncing...' : 'Sync TikTok'}</span>
              </button>
            )}

            {igData?.connected && (
              <button
                type="button"
                onClick={handleSyncInstagramInsights}
                disabled={syncingIg}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 border border-pink-500/35 text-pink-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Instagram className={`w-3.5 h-3.5 text-pink-400 ${syncingIg ? 'animate-pulse' : ''}`} />
                <span>{syncingIg ? 'Syncing...' : 'Sync Instagram'}</span>
              </button>
            )}

            {fbData?.connected && (
              <button
                type="button"
                onClick={handleSyncFacebookInsights}
                disabled={syncingFb}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/35 text-blue-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Globe className={`w-3.5 h-3.5 text-blue-400 ${syncingFb ? 'animate-pulse' : ''}`} />
                <span>{syncingFb ? 'Syncing...' : 'Sync Facebook'}</span>
              </button>
            )}

            {permissions.canPublishDirectly && (
              <>
                <button
                  type="button"
                  onClick={() => setLogModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#C9A66B] hover:bg-[#d8b87d] text-slate-950 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Log Signal Metrics
                </button>
                <button
                  type="button"
                  onClick={() => setExpModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#C9A66B]/15 hover:bg-[#C9A66B]/25 border border-[#C9A66B]/40 text-[#E5C992] text-xs font-bold transition-colors cursor-pointer"
                >
                  <CalendarRange className="w-3.5 h-3.5" /> + Experiment
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => {
                fetchInsights()
                fetchExperiments()
                fetchYouTubeAnalytics()
                fetchTikTokInsights()
                fetchInstagramInsights()
                fetchFacebookInsights()
              }}
              disabled={loading || loadingYt || loadingTt || loadingIg || loadingFb}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  loading || loadingYt || loadingTt || loadingIg || loadingFb ? 'animate-spin' : ''
                }`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>
        </div>

        {/* Channel Filter Selector */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-800/80">
          <button
            type="button"
            onClick={() => setSelectedChannel('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
              selectedChannel === 'all'
                ? 'bg-[#C9A66B] text-slate-950 border-[#C9A66B] shadow-md shadow-[#C9A66B]/20'
                : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
            }`}
          >
            All Channels Combined
          </button>

          {INSIGHTS_CHANNELS.map((ch) => {
            const active = selectedChannel === ch.id
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChannel(ch.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all cursor-pointer ${
                  active
                    ? ch.selectedCardClass + ' text-white'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white hover:border-slate-700'
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: ch.accentHex }}
                />
                <span>{ch.shortLabel}</span>
              </button>
            )
          })}
        </div>

        {activePlaybook && (
          <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 text-slate-300">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                <strong className="text-white">Core Signals:</strong>{' '}
                {activePlaybook.coreSignals.join(' · ')}
              </span>
            </div>
            <span className="text-slate-400 shrink-0">
              <strong className="text-slate-300">Ignored Noise:</strong> {activePlaybook.noiseIgnored}
            </span>
          </div>
        )}
      </div>

      {loading && !data ? (
        <div className="py-16 flex items-center justify-center gap-2 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin text-[#C9A66B]" /> Analyzing client value &amp; platform signals...
        </div>
      ) : (
        <>
          {/* TIER 1: NORTH-STAR VALUE STRIP */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-emerald-500/5 border border-emerald-500/30 p-4">
              <div className="flex items-center justify-between text-emerald-300 text-xs font-bold">
                <span>Booked Decision-Maker Calls</span>
                <PhoneCall className="w-4 h-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-black text-emerald-400 mt-2">
                {(northStar?.bookedCalls || 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                North Star · {northStar?.wonConversions || 0} closed won / quiet deals
              </p>
            </div>

            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-slate-300 text-xs font-semibold">
                <span>Inbound Leads &amp; Email Signups</span>
                <Users className="w-4 h-4 text-purple-400" />
              </div>
              <p className="text-2xl font-black text-white mt-2">
                {(northStar?.inboundLeadsAndSignups || 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {summary?.leads || 0} qualified CRM leads · {data?.filteredSignals.emailSignups || 0} email signups
              </p>
            </div>

            <div className="rounded-2xl bg-[#C9A66B]/5 border border-[#C9A66B]/30 p-4">
              <div className="flex items-center justify-between text-[#E5C992] text-xs font-bold">
                <span>High-Intent Commitment</span>
                <Bookmark className="w-4 h-4 text-[#C9A66B]" />
              </div>
              <p className="text-2xl font-black text-white mt-2">
                {(northStar?.highIntentSignals || 0).toLocaleString()}
              </p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Saves, Shares, Story DMs &amp; Micro-Yes (likes excluded)
              </p>
            </div>

            <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4">
              <div className="flex items-center justify-between text-slate-300 text-xs font-semibold">
                <span>Attention Held</span>
                <Activity className="w-4 h-4 text-sky-400" />
              </div>
              <p className="text-2xl font-black text-white mt-2">
                {northStar?.avgRetentionPct || 0}%
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {northStar?.avgSwipeRatePct || 0}% avg swipe stop · {(summary?.reach || 0).toLocaleString()} reach
              </p>
            </div>
          </div>

          {/* EXECUTIVE FEEDBACK-LOOP TAKEAWAYS */}
          {data?.executiveTakeaways && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {data.executiveTakeaways.map((item) => (
                <div
                  key={item.label}
                  className={`rounded-2xl p-5 border ${
                    item.tone === 'emerald'
                      ? 'bg-emerald-500/5 border-emerald-500/25'
                      : item.tone === 'gold'
                      ? 'bg-[#C9A66B]/5 border-[#C9A66B]/25'
                      : 'bg-sky-500/5 border-sky-500/25'
                  }`}
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#C9A66B]" />
                    {item.label}
                  </p>
                  <p className="text-base font-extrabold text-white mt-1.5">{item.headline}</p>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{item.detail}</p>
                </div>
              ))}
            </div>
          )}

          {/* TIER 2: VALUE PROOF PAIR (CONVERSION FUNNEL + DONUT) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <ConversionFunnelCard
              title="Attention → High-Intent → Pipeline Funnel"
              subtitle={`How ${activeChannelLabel} converts attention into qualified pipeline`}
              stages={data?.funnelStages || []}
            />
            <ValueAttributionDonut
              selectedChannel={selectedChannel}
              valueAttribution={data?.valueAttributionDonut || []}
              resolutions={data?.resolutionDonut || []}
              filteredSignals={
                data?.filteredSignals || {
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
              }
            />
          </div>

          {/* TIER 2B: DUAL-VIEW MOMENTUM & RETENTION GRAPH */}
          <MomentumAndRetentionChart
            trendSeries={data?.trendSeries || []}
            activeChannelLabel={activeChannelLabel}
          />

          {/* TIER 3: CHANNEL-SPECIFIC HIGH-SIGNAL PANELS */}
          <ChannelSignalPanels
            selectedChannel={selectedChannel}
            channels={channelRows}
            ytData={ytData}
            ttData={ttData}
            igData={igData}
            fbData={fbData}
            syncingYt={syncingYt}
            syncingTt={syncingTt}
            syncingIg={syncingIg}
            syncingFb={syncingFb}
            onSyncYt={handleSyncYouTubeAnalytics}
            onSyncTt={handleSyncTikTokInsights}
            onSyncIg={handleSyncInstagramInsights}
            onSyncFb={handleSyncFacebookInsights}
          />

          {/* TIER 3B: CLIENT VALUE SCORECARD TABLE */}
          <div className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden shadow-xl">
            <div className="p-5 border-b border-slate-800 flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-white">
                  Channel-by-Channel Client Value Scorecard
                </h4>
                <p className="text-xs text-slate-400">
                  Ranked by role, attention retention, high-intent commitment, and booked calls. Click any row to isolate.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-950/80 border-b border-slate-800 text-slate-400 uppercase tracking-wider">
                  <tr>
                    <th className="py-3.5 px-4">Channel &amp; Job</th>
                    <th className="py-3.5 px-4 text-right">Retention / Hook</th>
                    <th className="py-3.5 px-4 text-right">High-Intent</th>
                    <th className="py-3.5 px-4 text-right">Reach</th>
                    <th className="py-3.5 px-4 text-right">Clicks / Profile</th>
                    <th className="py-3.5 px-4 text-right">Leads &amp; Email</th>
                    <th className="py-3.5 px-4 text-right">Booked Calls / Won</th>
                    <th className="py-3.5 px-4 text-right">Published</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 text-slate-200">
                  {(selectedChannel === 'all' ? channelRows : data?.filteredChannels || []).map(
                    (row) => {
                      const leadsAndEmail = row.leads + row.signals.emailSignups
                      const callsAndWon =
                        row.signals.bookedCalls + row.conversions + row.signals.quietConversions
                      const trafficClicks = row.clicks + row.signals.profileVisits
                      return (
                        <tr
                          key={row.channel}
                          onClick={() =>
                            setSelectedChannel(selectedChannel === row.channel ? 'all' : row.channel)
                          }
                          className="hover:bg-slate-800/40 transition-colors cursor-pointer"
                        >
                          <td className="py-3.5 px-4 font-bold text-white">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: row.accentHex }}
                              />
                              <div>
                                <span>{row.shortLabel}</span>
                                <span className="ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                                  {row.platformRole}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <span className="font-bold text-white">
                              {row.signals.avgRetentionPct}%
                            </span>
                            {row.signals.avgSwipeRatePct > 0 && (
                              <span className="text-[10px] text-slate-400 ml-1">
                                ({row.signals.avgSwipeRatePct}% hook)
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-[#E5C992]">
                            {row.signals.highIntentTotal.toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4 text-right">{row.reach.toLocaleString()}</td>
                          <td className="py-3.5 px-4 text-right text-sky-300">
                            {trafficClicks.toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold text-purple-300">
                            {leadsAndEmail.toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4 text-right font-black text-emerald-400">
                            {callsAndWon.toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4 text-right text-slate-400">
                            {row.postsPublished}
                            {row.postsScheduled > 0 ? ` (+${row.postsScheduled})` : ''}
                          </td>
                        </tr>
                      )
                    }
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* TIER 4: EXPERIMENT & CHECKPOINT GANTT TIMELINE */}
          <ExperimentGanttStrip
            organizationSlug={organizationSlug}
            selectedChannel={selectedChannel}
            experiments={experiments}
            canEdit={permissions.canPublishDirectly}
            externalOpenAdd={expModalOpen}
            onExternalCloseAdd={() => setExpModalOpen(false)}
            onChanged={fetchExperiments}
          />
        </>
      )}

      {/* CHANNEL-AWARE LOG SIGNAL SNAPSHOT MODAL */}
      <LogSignalModal
        open={logModalOpen}
        organizationSlug={organizationSlug}
        defaultChannel={selectedChannel}
        onClose={() => setLogModalOpen(false)}
        onSaved={fetchInsights}
      />
    </div>
  )
}
