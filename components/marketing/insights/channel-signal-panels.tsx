'use client'

import { useState } from 'react'
import {
  Youtube,
  Instagram,
  Film,
  Globe,
  Linkedin,
  PhoneCall,
  RefreshCw,
  AlertCircle,
  Bookmark,
  Share2,
  MessageCircle,
  Clock,
  Users,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Mail,
  CheckCircle2,
  UserPlus,
  Eye,
  Sparkles,
} from 'lucide-react'
import { CHANNEL_PLAYBOOK_META, type InsightsChannelId } from '@/lib/marketing-insights-config'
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
  ytData: YouTubeAnalyticsResponse | null
  ttData: TikTokInsightsResponse | null
  igData: InstagramInsightsResponse | null
  fbData: FacebookInsightsResponse | null
  syncingYt: boolean
  syncingTt: boolean
  syncingIg: boolean
  syncingFb: boolean
  onSyncYt: () => void
  onSyncTt: () => void
  onSyncIg: () => void
  onSyncFb: () => void
}

export function ChannelSignalPanels({
  selectedChannel,
  channels,
  ytData,
  ttData,
  igData,
  fbData,
  syncingYt,
  syncingTt,
  syncingIg,
  syncingFb,
  onSyncYt,
  onSyncTt,
  onSyncIg,
  onSyncFb,
}: ChannelSignalPanelsProps) {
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
      {/* YOUTUBE SHORTS SIGNAL PANEL */}
      {showYouTube && ytRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-red-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {ytData?.channel?.avatarUrl ? (
                <img
                  src={ytData.channel.avatarUrl}
                  alt={ytData.channel.title}
                  className="w-10 h-10 rounded-full border border-red-500/40 object-cover shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0">
                  <Youtube className="w-5 h-5 text-red-400" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-extrabold text-white truncate">
                    {ytData?.channel?.title || 'YouTube (Shorts)'} — Hook &amp; Retention Read
                  </h4>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-500/15 text-red-300 border border-red-500/30">
                    Role: {CHANNEL_PLAYBOOK_META.youtube.platformJob}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {ytData?.connected
                    ? `${(ytData.channel?.subscriberCount || 0).toLocaleString()} subscribers · ${(
                        ytData.channel?.videoCount || 0
                      ).toLocaleString()} videos`
                    : 'Track strictly the 2 signals that matter: Swipe Rate (Hook) & Audience Retention (Hold).'}
                </p>
              </div>
            </div>

            {ytData?.connected && (
              <button
                type="button"
                onClick={onSyncYt}
                disabled={syncingYt}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-200 text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingYt ? 'animate-spin' : ''}`} />
                <span>{syncingYt ? 'Syncing...' : 'Sync YouTube'}</span>
              </button>
            )}
          </div>

          {ytData?.error && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 flex items-start gap-2 text-xs text-amber-200">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{ytData.error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <BenchmarkGauge
              label="1. Swipe Rate (Viewed vs. Swiped)"
              value={ytRow.signals.avgSwipeRatePct}
              target={70}
              sublabel="Hook: Did attention stop? Low = fix opening 1–3s"
            />
            <BenchmarkGauge
              label="2. Audience Retention / Attention Rate"
              value={
                ytRow.signals.avgRetentionPct ||
                ytData?.analytics?.averageViewPercentage ||
                0
              }
              target={80}
              sublabel="Hold: Early drop = pacing or editing failure"
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Watch Time (= Distribution)</span>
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
                Avg duration:{' '}
                {ytData?.analytics?.averageViewDurationSec
                  ? formatDurationSec(ytData.analytics.averageViewDurationSec)
                  : 'Log via snapshot'}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Subscriber Conversion</span>
                <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <p className="text-lg font-black text-emerald-400 mt-1.5">
                +
                {Math.max(
                  ytRow.signals.followersGained,
                  ytData?.analytics?.netSubscribers || 0
                ).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Net subscribers gained</p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Community Posts</span>
                <MessageCircle className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="text-lg font-black text-white mt-1.5">
                {ytRow.signals.communityPostsCount}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Target: 2–3/week for depth</p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Pipeline / Calls</span>
                <PhoneCall className="w-3.5 h-3.5 text-[#C9A66B]" />
              </div>
              <p className="text-lg font-black text-white mt-1.5">
                {(ytRow.leads + ytRow.signals.bookedCalls).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {ytRow.signals.bookedCalls} booked calls · {ytRow.leads} leads
              </p>
            </div>
          </div>

          <IgnoredNoiseFootnote
            label="Muted Vanity Noise on Shorts (Likes, Comments, Shares — do not optimize)"
            text={`${CHANNEL_PLAYBOOK_META.youtube.noiseIgnored} Stability rule: never delete underperforming Shorts or post over a VPN.`}
            metrics={[
              { name: 'Likes', value: ytData?.analytics?.likes || ytRow.signals.vanityLikes },
              { name: 'Comments', value: ytData?.analytics?.comments || ytRow.signals.vanityComments },
              { name: 'Shares', value: ytData?.analytics?.shares || ytRow.signals.shares },
            ]}
          />
        </div>
      )}

      {/* INSTAGRAM 3-VIEW SIGNAL PANEL */}
      {showInstagram && igRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-pink-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {igData?.profile?.avatarUrl ? (
                <img
                  src={igData.profile.avatarUrl}
                  alt={igData.profile.displayName}
                  className="w-10 h-10 rounded-full border border-pink-500/40 object-cover shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-pink-500/15 border border-pink-500/30 flex items-center justify-center shrink-0">
                  <Instagram className="w-5 h-5 text-pink-400" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-extrabold text-white truncate">
                    {igData?.profile?.username || igData?.profile?.displayName || 'Instagram'} — Reels, Stories &amp; DM Pipeline
                  </h4>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-pink-500/15 text-pink-300 border border-pink-500/30">
                    Role: {CHANNEL_PLAYBOOK_META.instagram.platformJob}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Conversion chain: Followers → Story Replies → DMs → Buyers
                </p>
              </div>
            </div>

            {igData?.connected && (
              <button
                type="button"
                onClick={onSyncIg}
                disabled={syncingIg}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-pink-500/15 hover:bg-pink-500/25 border border-pink-500/35 text-pink-200 text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingIg ? 'animate-spin' : ''}`} />
                <span>{syncingIg ? 'Syncing...' : 'Sync Instagram'}</span>
              </button>
            )}
          </div>

          {igData?.error && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 flex items-start gap-2 text-xs text-amber-200">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{igData.error}</span>
            </div>
          )}

          {/* 3-View Split: Reels | Stories | Profile */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Reels 4 Metrics */}
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-pink-300">
                1. Reels (The Performance Read)
              </p>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <span className="text-[10px] text-slate-400">Swipe Rate (Hook)</span>
                  <p className="text-base font-black text-white mt-0.5">
                    {igRow.signals.avgSwipeRatePct}%
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <span className="text-[10px] text-slate-400">Retention (Hold)</span>
                  <p className="text-base font-black text-white mt-0.5">
                    {igRow.signals.avgRetentionPct}%
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-pink-500/25 p-2.5">
                  <span className="text-[10px] text-pink-300">Shares (&ldquo;Worth Time&rdquo;)</span>
                  <p className="text-base font-black text-white mt-0.5">
                    {igRow.signals.shares.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-[#C9A66B]/30 p-2.5">
                  <span className="text-[10px] text-[#E5C992]">Saves (&ldquo;Future Value&rdquo;)</span>
                  <p className="text-base font-black text-[#E5C992] mt-0.5">
                    {igRow.signals.saves.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            {/* Stories 10% Benchmark + Drop-off */}
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#E5C992]">
                2. Stories (10% Health Benchmark)
              </p>
              {(() => {
                const followers =
                  igRow.signals.followerCountSnapshot || igData?.profile?.followerCount || 0
                const storyPct =
                  followers > 0 && igRow.signals.storyViews > 0
                    ? Number(((igRow.signals.storyViews / followers) * 100).toFixed(1))
                    : 0
                return (
                  <BenchmarkGauge
                    label="Story Views vs. Followers"
                    value={storyPct}
                    target={10}
                    sublabel={`${igRow.signals.storyViews.toLocaleString()} views / ${followers.toLocaleString()} followers`}
                  />
                )
              })()}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <span className="text-[10px] text-slate-400">Drop-off Clarity</span>
                  <p className="text-sm font-black text-white mt-0.5">
                    {igRow.signals.avgStoryDropoffPct > 0
                      ? `${igRow.signals.avgStoryDropoffPct}% drop`
                      : 'Log drop-off'}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-emerald-500/25 p-2.5">
                  <span className="text-[10px] text-emerald-300">Replies → DMs</span>
                  <p className="text-sm font-black text-emerald-400 mt-0.5">
                    {igRow.signals.storyRepliesDms.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            {/* Profile Insights */}
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                3. Profile &amp; Bio Conversion
              </p>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <span className="text-[10px] text-slate-400">Profile Visits</span>
                  <p className="text-base font-black text-white mt-0.5">
                    {igRow.signals.profileVisits.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <span className="text-[10px] text-slate-400">Followers</span>
                  <p className="text-base font-black text-emerald-400 mt-0.5">
                    {(igData?.profile?.followerCount || igRow.signals.followerCountSnapshot || 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <span className="text-[10px] text-slate-400">28d Reach</span>
                  <p className="text-base font-black text-white mt-0.5">
                    {Math.max(igRow.reach, igData?.analytics?.reach || 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-emerald-500/25 p-2.5">
                  <span className="text-[10px] text-emerald-300">DM Calls / Leads</span>
                  <p className="text-base font-black text-emerald-400 mt-0.5">
                    {(igRow.leads + igRow.signals.bookedCalls).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          </div>

          <IgnoredNoiseFootnote
            label="Muted Surface Signals (Views alone & Likes — Instagram is DM-driven)"
            text={`${CHANNEL_PLAYBOOK_META.instagram.noiseIgnored} Archive flops instead of deleting; keep visual aesthetics & brand consistency high.`}
            metrics={[
              { name: 'Surface Likes', value: igData?.analytics?.likes || igRow.signals.vanityLikes },
              { name: 'Comments', value: igData?.analytics?.comments || igRow.signals.vanityComments },
            ]}
          />
        </div>
      )}

      {/* TIKTOK 4 CORE METRICS + 1K BIO-LINK MILESTONE */}
      {showTikTok && ttRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-cyan-400/25 p-5 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {ttData?.profile?.avatarUrl ? (
                <img
                  src={ttData.profile.avatarUrl}
                  alt={ttData.profile.displayName}
                  className="w-10 h-10 rounded-full border border-cyan-400/40 object-cover shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
                  <Film className="w-5 h-5 text-cyan-300" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-extrabold text-white truncate">
                    {ttData?.profile?.displayName || 'TikTok'} — 4 Core Signals
                  </h4>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                    Role: {CHANNEL_PLAYBOOK_META.tiktok.platformJob}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Win the first 1–3 seconds · Never delete videos (set to Private to preserve delayed test waves)
                </p>
              </div>
            </div>

            {ttData?.connected && (
              <button
                type="button"
                onClick={onSyncTt}
                disabled={syncingTt}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingTt ? 'animate-spin' : ''}`} />
                <span>{syncingTt ? 'Syncing...' : 'Sync TikTok'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-cyan-300 font-semibold">Views = Distribution</span>
              <p className="text-xl font-black text-white mt-1">
                {Math.max(ttRow.reach, ttData?.analytics?.views || 0).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Early drop = 1–3s hook failed</p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-[#E5C992] font-semibold">Watch Time = Interest</span>
              <p className="text-xl font-black text-white mt-1">
                {formatWatchMinutes(ttRow.signals.watchTimeMinutes)}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Signals curiosity &amp; depth</p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-sky-300 font-semibold">Retention = Execution</span>
              <p className="text-xl font-black text-white mt-1">
                {ttRow.signals.avgRetentionPct}%
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Holding = format worked</p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-emerald-300 font-semibold">Followers = Conversion</span>
              <p className="text-xl font-black text-emerald-400 mt-1">
                +{ttRow.signals.followersGained.toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {ttRow.signals.commentReplyVideos} comment-reply videos
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <BenchmarkGauge
              label="1,000-Follower Bio-Link Unlock Milestone"
              value={ttData?.profile?.followerCount || ttRow.signals.followerCountSnapshot || 0}
              target={1000}
              unit=""
              sublabel={
                (ttData?.profile?.followerCount || ttRow.signals.followerCountSnapshot || 0) >= 1000
                  ? 'Bio link unlocked!'
                  : 'Unlocks clickable link in bio at 1,000 followers'
              }
            />
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold text-slate-300">
                  Comment-Reply Video Accelerator
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  Replying to polarizing or curious comments is the #1 distribution lever.
                </p>
              </div>
              <span className="text-xl font-black text-cyan-300 shrink-0">
                {ttRow.signals.commentReplyVideos}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* FACEBOOK QUIET BUYERS & REPEAT VIEWS PANEL */}
      {showFacebook && fbRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-blue-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {fbData?.profile?.avatarUrl ? (
                <img
                  src={fbData.profile.avatarUrl}
                  alt={fbData.profile.name}
                  className="w-10 h-10 rounded-full border border-blue-500/40 object-cover shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0">
                  <Globe className="w-5 h-5 text-blue-400" />
                </div>
              )}
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-extrabold text-white truncate">
                    {fbData?.profile?.name || 'Facebook Page'} — Quiet Buyer &amp; Share Signals
                  </h4>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30">
                    Role: {CHANNEL_PLAYBOOK_META.facebook.platformJob}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Always run on a Page (never personal profile) · Upload natively (never auto-crosspost from IG)
                </p>
              </div>
            </div>

            {fbData?.connected && (
              <button
                type="button"
                onClick={onSyncFb}
                disabled={syncingFb}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/35 text-blue-200 text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingFb ? 'animate-spin' : ''}`} />
                <span>{syncingFb ? 'Syncing...' : 'Sync Facebook'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-slate-400 font-semibold">Reels Retention</span>
              <p className="text-xl font-black text-white mt-1">
                {fbRow.signals.avgRetentionPct}%
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Emotion holds attention</p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-blue-300 font-semibold">Shares</span>
              <p className="text-xl font-black text-white mt-1">
                {Math.max(fbRow.signals.shares, fbData?.analytics?.shares || 0).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Users share what makes sense</p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-[#E5C992] font-semibold">Repeat Views / Return Visits</span>
              <p className="text-xl font-black text-white mt-1">
                {fbRow.signals.repeatViews.toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {fbRow.signals.invitesSent.toLocaleString()} / 1,000 daily invites sent
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-emerald-500/30 p-3.5">
              <span className="text-[11px] text-emerald-300 font-semibold">Quiet Conversions</span>
              <p className="text-xl font-black text-emerald-400 mt-1">
                {(fbRow.signals.quietConversions + fbRow.conversions + fbRow.leads).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">
                Avg post dwell: {fbRow.signals.avgDwellSec}s
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-blue-500/5 border border-blue-500/20 px-4 py-2.5 text-[11px] text-blue-200/90 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
            <span>
              <strong>Client Note — Low Comments ≠ Low ROI:</strong> Facebook&apos;s established buyer audience reads longer and converts quietly via DMs/forms without commenting publicly.
            </span>
          </div>
        </div>
      )}

      {/* LINKEDIN AUTHORITY -> EMAIL REVENUE PANEL */}
      {showLinkedIn && liRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-sky-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
                <Linkedin className="w-5 h-5 text-sky-400" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-extrabold text-white">
                    LinkedIn — Authority, Saves &amp; Email Conversion
                  </h4>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30">
                    Role: {CHANNEL_PLAYBOOK_META.linkedin.platformJob}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  &ldquo;360 Brew&rdquo; ranks profile + posts + comments together · Personal Profiles (~65%) outperform Company Pages (~5%)
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl bg-[#C9A66B]/10 border border-[#C9A66B]/40 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-[#E5C992] font-bold">
                <span>Saves (#1 Signal)</span>
                <Bookmark className="w-3.5 h-3.5" />
              </div>
              <p className="text-2xl font-black text-white mt-1">
                {liRow.signals.saves.toLocaleString()}
              </p>
              <p className="text-[10px] text-[#E5C992]/80 mt-0.5">Strongest LinkedIn signal</p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Call-to-Engage Comments</span>
                <MessageCircle className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="text-xl font-black text-white mt-1">
                {liRow.signals.highIntentComments.toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                +{liRow.signals.outboundComments} manual outbound
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Read Retention (&gt;10s)</span>
                <Eye className="w-3.5 h-3.5 text-purple-400" />
              </div>
              <p className="text-xl font-black text-white mt-1">
                {liRow.signals.avgRetentionPct}%
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Hook + Hug + Open Loops</p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-emerald-500/30 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-emerald-300 font-semibold">
                <span>Email Signups (Revenue)</span>
                <Mail className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <p className="text-xl font-black text-emerald-400 mt-1">
                {liRow.signals.emailSignups.toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">Attention → Email List</p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 col-span-2 lg:col-span-1">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Inbound Calls / Leads</span>
                <PhoneCall className="w-3.5 h-3.5 text-[#C9A66B]" />
              </div>
              <p className="text-xl font-black text-white mt-1">
                {(liRow.leads + liRow.signals.bookedCalls).toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {liRow.signals.bookedCalls} booked calls
              </p>
            </div>
          </div>

          <BenchmarkGauge
            label="Daily Connection Growth Target"
            value={liRow.signals.connectionRequestsSent}
            target={20}
            unit=""
            sublabel="20 targeted connection requests/day expands guaranteed distribution"
          />

          <IgnoredNoiseFootnote
            label="Ignored on LinkedIn (Follower count alone, Likes/Views without conversion, 'Follow me for more')"
            text={CHANNEL_PLAYBOOK_META.linkedin.noiseIgnored}
            metrics={[
              { name: 'Likes', value: liRow.signals.vanityLikes },
              { name: 'Raw Reach', value: liRow.reach },
            ]}
          />
        </div>
      )}

      {/* SELLING THE FUTURE OUTREACH PANEL (EMAIL · DMs · CALLS · IRL) */}
      {showOutreach && outRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-amber-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                <PhoneCall className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-extrabold text-white">
                    Selling the Future Outreach (Email · DMs · Calls · IRL)
                  </h4>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                    North Star: Booked Decision-Maker Calls
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  &ldquo;Replies are not the goal. The goal is the conversation with the person who can decide.&rdquo;
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-emerald-300 font-bold">
                <span>Booked DM Calls</span>
                <CheckCircle2 className="w-3.5 h-3.5" />
              </div>
              <p className="text-2xl font-black text-emerald-400 mt-1">
                {outRow.signals.bookedCalls.toLocaleString()}
              </p>
              <p className="text-[10px] text-emerald-200/80 mt-0.5">North Star outcome</p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-slate-400 font-semibold">Deliverability</span>
              <p className="text-xl font-black text-white mt-1">
                {outRow.signals.avgDeliverabilityPct}%
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Check first if replies drop</p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-slate-400 font-semibold">Open Rate Diagnostic</span>
              <p className="text-xl font-black text-white mt-1">
                {outRow.signals.avgOpenRatePct}%
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Fix targeting, never get louder</p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-amber-300 font-semibold">Micro-Yes Movement</span>
              <p className="text-xl font-black text-white mt-1">
                {outRow.signals.microYesReplies.toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {outRow.signals.outreachSent > 0
                  ? `${((outRow.signals.microYesReplies / outRow.signals.outreachSent) * 100).toFixed(1)}% of ${outRow.signals.outreachSent} sent`
                  : 'Real movement only'}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 col-span-2 lg:col-span-1">
              <span className="text-[11px] text-sky-300 font-semibold">Yes Flow &amp; Recovery</span>
              <p className="text-xl font-black text-white mt-1">
                {outRow.signals.avgSameDayReplyPct}%
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                Same-day reply · {outRow.signals.noShowsRecovered} no-shows recovered
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400 font-semibold">Day 7 Checkpoint</p>
                <p className="text-[10px] text-slate-500">Escalate once if silent</p>
              </div>
              <span className="text-lg font-black text-amber-300">
                {outRow.signals.day7Escalated}
              </span>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400 font-semibold">Day 14 Checkpoint</p>
                <p className="text-[10px] text-slate-500">Binary: Booked vs. Nurture/Close</p>
              </div>
              <span className="text-lg font-black text-emerald-400">
                {outRow.signals.day14ClosedOrNurture}
              </span>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] text-slate-400 font-semibold">Resolutions (No Drift)</p>
                <p className="text-[10px] text-slate-500">Advance / Disqualify / Close Loop</p>
              </div>
              <span className="text-lg font-black text-sky-300">
                {outRow.signals.resolutionsAdvance} / {outRow.signals.resolutionsDisqualify} /{' '}
                {outRow.signals.resolutionsCloseLoop}
              </span>
            </div>
          </div>

          <IgnoredNoiseFootnote
            label="Explicitly Ignored in Outreach (Seen/read receipts, generic 'thanks', call length, politeness, 'vibe')"
            text={CHANNEL_PLAYBOOK_META.outreach.noiseIgnored}
          />
        </div>
      )}
    </div>
  )
}
