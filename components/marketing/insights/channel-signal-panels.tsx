'use client'

import { useState } from 'react'
import {
  Youtube,
  Instagram,
  Film,
  Globe,
  Linkedin,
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
}

export function ChannelSignalPanels({
  selectedChannel,
  channels,
  ytData,
  ttData,
  igData,
  fbData,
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
      {/* YOUTUBE */}
      {showYouTube && ytRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-red-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex items-center gap-3 min-w-0">
            {ytData?.channel?.avatarUrl ? (
              <img
                src={ytData.channel.avatarUrl}
                alt={ytData.channel.title}
                className="w-9 h-9 rounded-full border border-red-500/40 object-cover shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-red-500/15 border border-red-500/30 flex items-center justify-center shrink-0">
                <Youtube className="w-4 h-4 text-red-400" />
              </div>
            )}
            <div className="min-w-0">
              <h4 className="text-sm font-extrabold text-white truncate">
                {ytData?.channel?.title || 'YouTube'}
              </h4>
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <BenchmarkGauge
              label="Swipe Rate"
              value={ytRow.signals.avgSwipeRatePct}
              target={70}
              sublabel="Viewed vs swiped"
            />
            <BenchmarkGauge
              label="Audience Retention"
              value={
                ytRow.signals.avgRetentionPct ||
                ytData?.analytics?.averageViewPercentage ||
                0
              }
              target={80}
              sublabel="Watched to end"
            />
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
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
                <span>New Subscribers</span>
                <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <p className="text-lg font-black text-emerald-400 mt-1.5">
                +
                {Math.max(
                  ytRow.signals.followersGained,
                  ytData?.analytics?.netSubscribers || 0
                ).toLocaleString()}
              </p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Community Posts</span>
                <MessageCircle className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <p className="text-lg font-black text-white mt-1.5">
                {ytRow.signals.communityPostsCount}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">Target: 2–3/wk</p>
            </div>

            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                <span>Leads &amp; Calls</span>
                <PhoneCall className="w-3.5 h-3.5 text-[#C9A66B]" />
              </div>
              <p className="text-lg font-black text-white mt-1.5">
                {(ytRow.leads + ytRow.signals.bookedCalls).toLocaleString()}
              </p>
            </div>
          </div>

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
            {igData?.profile?.avatarUrl ? (
              <img
                src={igData.profile.avatarUrl}
                alt={igData.profile.displayName}
                className="w-9 h-9 rounded-full border border-pink-500/40 object-cover shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-pink-500/15 border border-pink-500/30 flex items-center justify-center shrink-0">
                <Instagram className="w-4 h-4 text-pink-400" />
              </div>
            )}
            <div className="min-w-0">
              <h4 className="text-sm font-extrabold text-white truncate">
                {igData?.profile?.username || igData?.profile?.displayName || 'Instagram'}
              </h4>
              <p className="text-[11px] text-slate-400">
                {(igData?.profile?.followerCount || igRow.signals.followerCountSnapshot || 0).toLocaleString()} followers ·{' '}
                {Math.max(igRow.reach, igData?.analytics?.reach || 0).toLocaleString()} reach
              </p>
            </div>
          </div>

          {igData?.error && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 flex items-start gap-2 text-xs text-amber-200">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{igData.error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Reels */}
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-pink-300">
                Reels
              </p>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <span className="text-[10px] text-slate-400">Swipe Rate</span>
                  <p className="text-base font-black text-white mt-0.5">
                    {igRow.signals.avgSwipeRatePct}%
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <span className="text-[10px] text-slate-400">Retention</span>
                  <p className="text-base font-black text-white mt-0.5">
                    {igRow.signals.avgRetentionPct}%
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-pink-500/25 p-2.5">
                  <span className="text-[10px] text-pink-300">Shares</span>
                  <p className="text-base font-black text-white mt-0.5">
                    {igRow.signals.shares.toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-[#C9A66B]/30 p-2.5">
                  <span className="text-[10px] text-[#E5C992]">Saves</span>
                  <p className="text-base font-black text-[#E5C992] mt-0.5">
                    {igRow.signals.saves.toLocaleString()}
                  </p>
                </div>
              </div>
            </div>

            {/* Stories */}
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#E5C992]">
                Stories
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
                    label="Story Views"
                    value={storyPct}
                    target={10}
                    sublabel={`${igRow.signals.storyViews.toLocaleString()} / ${followers.toLocaleString()} followers`}
                  />
                )
              })()}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-lg bg-slate-900/90 border border-slate-800 p-2.5">
                  <span className="text-[10px] text-slate-400">Drop-off</span>
                  <p className="text-sm font-black text-white mt-0.5">
                    {igRow.signals.avgStoryDropoffPct > 0
                      ? `${igRow.signals.avgStoryDropoffPct}%`
                      : '—'}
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

            {/* Profile */}
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                Profile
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
                  <span className="text-[10px] text-slate-400">Reach</span>
                  <p className="text-base font-black text-white mt-0.5">
                    {Math.max(igRow.reach, igData?.analytics?.reach || 0).toLocaleString()}
                  </p>
                </div>
                <div className="rounded-lg bg-slate-900/90 border border-emerald-500/25 p-2.5">
                  <span className="text-[10px] text-emerald-300">Leads &amp; Calls</span>
                  <p className="text-base font-black text-emerald-400 mt-0.5">
                    {(igRow.leads + igRow.signals.bookedCalls).toLocaleString()}
                  </p>
                </div>
              </div>
            </div>
          </div>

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
            {ttData?.profile?.avatarUrl ? (
              <img
                src={ttData.profile.avatarUrl}
                alt={ttData.profile.displayName}
                className="w-9 h-9 rounded-full border border-cyan-400/40 object-cover shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center shrink-0">
                <Film className="w-4 h-4 text-cyan-300" />
              </div>
            )}
            <div className="min-w-0">
              <h4 className="text-sm font-extrabold text-white truncate">
                {ttData?.profile?.displayName || 'TikTok'}
              </h4>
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
              <span className="text-[11px] text-[#E5C992] font-semibold">Watch Time</span>
              <p className="text-xl font-black text-white mt-1">
                {formatWatchMinutes(ttRow.signals.watchTimeMinutes)}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-sky-300 font-semibold">Retention</span>
              <p className="text-xl font-black text-white mt-1">
                {ttRow.signals.avgRetentionPct}%
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-emerald-300 font-semibold">New Followers</span>
              <p className="text-xl font-black text-emerald-400 mt-1">
                +{ttRow.signals.followersGained.toLocaleString()}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <BenchmarkGauge
              label="Bio-Link Milestone (1,000 Followers)"
              value={ttData?.profile?.followerCount || ttRow.signals.followerCountSnapshot || 0}
              target={1000}
              unit=""
              sublabel="Unlocks link in bio"
            />
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold text-slate-300">Comment-Reply Videos</p>
              <span className="text-xl font-black text-cyan-300 shrink-0">
                {ttRow.signals.commentReplyVideos}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* FACEBOOK */}
      {showFacebook && fbRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-blue-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex items-center gap-3 min-w-0">
            {fbData?.profile?.avatarUrl ? (
              <img
                src={fbData.profile.avatarUrl}
                alt={fbData.profile.name}
                className="w-9 h-9 rounded-full border border-blue-500/40 object-cover shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-blue-500/15 border border-blue-500/30 flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4 text-blue-400" />
              </div>
            )}
            <div className="min-w-0">
              <h4 className="text-sm font-extrabold text-white truncate">
                {fbData?.profile?.name || 'Facebook Page'}
              </h4>
              <p className="text-[11px] text-slate-400">
                {(fbData?.profile?.followersCount || 0).toLocaleString()} followers
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-slate-400 font-semibold">Reels Retention</span>
              <p className="text-xl font-black text-white mt-1">
                {fbRow.signals.avgRetentionPct}%
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-blue-300 font-semibold">Shares</span>
              <p className="text-xl font-black text-white mt-1">
                {Math.max(fbRow.signals.shares, fbData?.analytics?.shares || 0).toLocaleString()}
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5">
              <span className="text-[11px] text-[#E5C992] font-semibold">Repeat Views</span>
              <p className="text-xl font-black text-white mt-1">
                {fbRow.signals.repeatViews.toLocaleString()}
              </p>
              <p className="text-[10px] text-slate-500 mt-0.5">
                {fbRow.signals.invitesSent.toLocaleString()} invites sent
              </p>
            </div>
            <div className="rounded-xl bg-slate-950/80 border border-emerald-500/30 p-3.5">
              <span className="text-[11px] text-emerald-300 font-semibold">Quiet Conversions</span>
              <p className="text-xl font-black text-emerald-400 mt-1">
                {(fbRow.signals.quietConversions + fbRow.conversions + fbRow.leads).toLocaleString()}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* LINKEDIN */}
      {showLinkedIn && liRow && (
        <div className="rounded-2xl bg-slate-900/80 border border-sky-500/25 p-5 space-y-4 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-500/30 flex items-center justify-center shrink-0">
              <Linkedin className="w-4 h-4 text-sky-400" />
            </div>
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
                <span>Leads &amp; Calls</span>
                <PhoneCall className="w-3.5 h-3.5 text-[#C9A66B]" />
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
                <span>Booked Calls</span>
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
