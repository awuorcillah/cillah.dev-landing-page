import { NextRequest, NextResponse } from 'next/server'
import {
  resolveMarketingAuth,
  getServiceRoleClient,
  isMissingTableError,
} from '@/lib/marketing-auth'
import {
  CHANNEL_PLAYBOOK_META,
  INSIGHTS_CHANNELS,
  normalizeLeadSourceToInsightsChannel,
  sanitizeSignalMetrics,
  type InsightsChannelId,
  type SignalMetricsPayload,
} from '@/lib/marketing-insights-config'
import {
  getDefaultOrgInsightsGoals,
  sanitizeOrgInsightsGoals,
  type OrgInsightsGoals,
} from '@/lib/org-insights-goals'

export interface ChannelSignalSummary {
  avgSwipeRatePct: number
  avgRetentionPct: number
  watchTimeMinutes: number
  shares: number
  saves: number
  highIntentComments: number
  profileVisits: number
  followersGained: number
  emailSignups: number
  bookedCalls: number
  communityPostsCount: number
  storyViews: number
  avgStoryDropoffPct: number
  storyRepliesDms: number
  followerCountSnapshot: number
  commentReplyVideos: number
  invitesSent: number
  repeatViews: number
  quietConversions: number
  avgDwellSec: number
  outboundComments: number
  connectionRequestsSent: number
  outreachSent: number
  avgDeliverabilityPct: number
  avgOpenRatePct: number
  microYesReplies: number
  day7Escalated: number
  day14ClosedOrNurture: number
  resolutionsAdvance: number
  resolutionsDisqualify: number
  resolutionsCloseLoop: number
  avgSameDayReplyPct: number
  noShowsRecovered: number
  vanityLikes: number
  vanityComments: number
  highIntentTotal: number
}

interface ChannelSignalAccumulator {
  swipeRateSum: number
  swipeRateCount: number
  retentionSum: number
  retentionCount: number
  storyDropoffSum: number
  storyDropoffCount: number
  dwellSum: number
  dwellCount: number
  deliverabilitySum: number
  deliverabilityCount: number
  openRateSum: number
  openRateCount: number
  sameDayReplySum: number
  sameDayReplyCount: number
  watchTimeMinutes: number
  shares: number
  saves: number
  highIntentComments: number
  profileVisits: number
  followersGained: number
  emailSignups: number
  bookedCalls: number
  communityPostsCount: number
  latestStoryViews: number
  storyRepliesDms: number
  latestFollowerSnapshot: number
  commentReplyVideos: number
  invitesSent: number
  repeatViews: number
  quietConversions: number
  outboundComments: number
  connectionRequestsSent: number
  outreachSent: number
  microYesReplies: number
  day7Escalated: number
  day14ClosedOrNurture: number
  resolutionsAdvance: number
  resolutionsDisqualify: number
  resolutionsCloseLoop: number
  noShowsRecovered: number
  vanityLikes: number
  vanityComments: number
}

function createEmptyAccumulator(): ChannelSignalAccumulator {
  return {
    swipeRateSum: 0,
    swipeRateCount: 0,
    retentionSum: 0,
    retentionCount: 0,
    storyDropoffSum: 0,
    storyDropoffCount: 0,
    dwellSum: 0,
    dwellCount: 0,
    deliverabilitySum: 0,
    deliverabilityCount: 0,
    openRateSum: 0,
    openRateCount: 0,
    sameDayReplySum: 0,
    sameDayReplyCount: 0,
    watchTimeMinutes: 0,
    shares: 0,
    saves: 0,
    highIntentComments: 0,
    profileVisits: 0,
    followersGained: 0,
    emailSignups: 0,
    bookedCalls: 0,
    communityPostsCount: 0,
    latestStoryViews: 0,
    storyRepliesDms: 0,
    latestFollowerSnapshot: 0,
    commentReplyVideos: 0,
    invitesSent: 0,
    repeatViews: 0,
    quietConversions: 0,
    outboundComments: 0,
    connectionRequestsSent: 0,
    outreachSent: 0,
    microYesReplies: 0,
    day7Escalated: 0,
    day14ClosedOrNurture: 0,
    resolutionsAdvance: 0,
    resolutionsDisqualify: 0,
    resolutionsCloseLoop: 0,
    noShowsRecovered: 0,
    vanityLikes: 0,
    vanityComments: 0,
  }
}

function foldSignalIntoAcc(acc: ChannelSignalAccumulator, sig: SignalMetricsPayload) {
  if (typeof sig.swipe_rate_pct === 'number' && sig.swipe_rate_pct > 0) {
    acc.swipeRateSum += sig.swipe_rate_pct
    acc.swipeRateCount += 1
  }
  if (typeof sig.retention_pct === 'number' && sig.retention_pct > 0) {
    acc.retentionSum += sig.retention_pct
    acc.retentionCount += 1
  }
  if (typeof sig.story_dropoff_pct === 'number' && sig.story_dropoff_pct > 0) {
    acc.storyDropoffSum += sig.story_dropoff_pct
    acc.storyDropoffCount += 1
  }
  if (typeof sig.normal_post_dwell_sec === 'number' && sig.normal_post_dwell_sec > 0) {
    acc.dwellSum += sig.normal_post_dwell_sec
    acc.dwellCount += 1
  }
  if (typeof sig.deliverability_pct === 'number' && sig.deliverability_pct > 0) {
    acc.deliverabilitySum += sig.deliverability_pct
    acc.deliverabilityCount += 1
  }
  if (typeof sig.open_rate_pct === 'number' && sig.open_rate_pct > 0) {
    acc.openRateSum += sig.open_rate_pct
    acc.openRateCount += 1
  }
  if (typeof sig.same_day_reply_pct === 'number' && sig.same_day_reply_pct > 0) {
    acc.sameDayReplySum += sig.same_day_reply_pct
    acc.sameDayReplyCount += 1
  }
  acc.watchTimeMinutes += Number(sig.watch_time_minutes || 0)
  acc.shares += Number(sig.shares || 0)
  acc.saves += Number(sig.saves || 0)
  acc.highIntentComments += Number(sig.high_intent_comments || 0)
  acc.profileVisits += Number(sig.profile_visits || 0)
  acc.followersGained += Number(sig.followers_gained || 0)
  acc.emailSignups += Number(sig.email_signups || 0)
  acc.bookedCalls += Number(sig.booked_calls || 0)
  acc.communityPostsCount += Number(sig.community_posts_count || 0)
  if (typeof sig.story_views === 'number' && sig.story_views > 0) {
    acc.latestStoryViews = sig.story_views
  }
  acc.storyRepliesDms += Number(sig.story_replies_dms || 0)
  if (typeof sig.follower_count_snapshot === 'number' && sig.follower_count_snapshot > 0) {
    acc.latestFollowerSnapshot = sig.follower_count_snapshot
  }
  acc.commentReplyVideos += Number(sig.comment_reply_videos || 0)
  acc.invitesSent += Number(sig.invites_sent || 0)
  acc.repeatViews += Number(sig.repeat_views || 0)
  acc.quietConversions += Number(sig.quiet_conversions || 0)
  acc.outboundComments += Number(sig.outbound_comments || 0)
  acc.connectionRequestsSent += Number(sig.connection_requests_sent || 0)
  acc.outreachSent += Number(sig.outreach_sent || 0)
  acc.microYesReplies += Number(sig.micro_yes_replies || 0)
  acc.day7Escalated += Number(sig.day7_escalated || 0)
  acc.day14ClosedOrNurture += Number(sig.day14_closed_or_nurture || 0)
  acc.resolutionsAdvance += Number(sig.resolutions_advance || 0)
  acc.resolutionsDisqualify += Number(sig.resolutions_disqualify || 0)
  acc.resolutionsCloseLoop += Number(sig.resolutions_close_loop || 0)
  acc.noShowsRecovered += Number(sig.no_shows_recovered || 0)
  acc.vanityLikes += Number(sig.vanity_likes || 0)
  acc.vanityComments += Number(sig.vanity_comments || 0)
}

function finalizeSignals(acc: ChannelSignalAccumulator): ChannelSignalSummary {
  const avg = (sum: number, count: number) =>
    count > 0 ? Number((sum / count).toFixed(1)) : 0
  const highIntentTotal =
    acc.saves +
    acc.shares +
    acc.storyRepliesDms +
    acc.highIntentComments +
    acc.microYesReplies
  return {
    avgSwipeRatePct: avg(acc.swipeRateSum, acc.swipeRateCount),
    avgRetentionPct: avg(acc.retentionSum, acc.retentionCount),
    watchTimeMinutes: acc.watchTimeMinutes,
    shares: acc.shares,
    saves: acc.saves,
    highIntentComments: acc.highIntentComments,
    profileVisits: acc.profileVisits,
    followersGained: acc.followersGained,
    emailSignups: acc.emailSignups,
    bookedCalls: acc.bookedCalls,
    communityPostsCount: acc.communityPostsCount,
    storyViews: acc.latestStoryViews,
    avgStoryDropoffPct: avg(acc.storyDropoffSum, acc.storyDropoffCount),
    storyRepliesDms: acc.storyRepliesDms,
    followerCountSnapshot: acc.latestFollowerSnapshot,
    commentReplyVideos: acc.commentReplyVideos,
    invitesSent: acc.invitesSent,
    repeatViews: acc.repeatViews,
    quietConversions: acc.quietConversions,
    avgDwellSec: avg(acc.dwellSum, acc.dwellCount),
    outboundComments: acc.outboundComments,
    connectionRequestsSent: acc.connectionRequestsSent,
    outreachSent: acc.outreachSent,
    avgDeliverabilityPct: avg(acc.deliverabilitySum, acc.deliverabilityCount),
    avgOpenRatePct: avg(acc.openRateSum, acc.openRateCount),
    microYesReplies: acc.microYesReplies,
    day7Escalated: acc.day7Escalated,
    day14ClosedOrNurture: acc.day14ClosedOrNurture,
    resolutionsAdvance: acc.resolutionsAdvance,
    resolutionsDisqualify: acc.resolutionsDisqualify,
    resolutionsCloseLoop: acc.resolutionsCloseLoop,
    avgSameDayReplyPct: avg(acc.sameDayReplySum, acc.sameDayReplyCount),
    noShowsRecovered: acc.noShowsRecovered,
    vanityLikes: acc.vanityLikes,
    vanityComments: acc.vanityComments,
    highIntentTotal,
  }
}

export interface PublishedPostSummary {
  id: string
  title: string
  date: string
  url?: string | null
  thumbnailUrl?: string | null
}

export interface EmailOutreachTierStats {
  clicks: number
  replies: number
  signups: number
  bookedConsultations: number
}

export interface EmailOutreachBreakdown {
  cold: EmailOutreachTierStats
  warm: EmailOutreachTierStats
}

function classifyOutreachTier(source?: string | null, campaign?: string | null): 'cold' | 'warm' {
  const combined = `${source || ''} ${campaign || ''}`.toLowerCase()
  return /\bcold\b|cold[_-]/.test(combined) ? 'cold' : 'warm'
}

interface ChannelInsightRow {
  channel: InsightsChannelId
  label: string
  shortLabel: string
  accentHex: string
  platformRole: string
  postsPublished: number
  postsScheduled: number
  impressions: number
  reach: number
  engagements: number
  engagementRate: number
  clicks: number
  leads: number
  signupLeads: number
  conversions: number
  spendKes: number
  signals: ChannelSignalSummary
  publishedItems: PublishedPostSummary[]
  emailOutreachBreakdown?: EmailOutreachBreakdown
}

function getRangeCutoff(range: string): Date | null {
  const now = new Date()
  const daysMap: Record<string, number> = {
    '24h': 1,
    '7d': 7,
    '30d': 30,
    '60d': 60,
    '90d': 90,
    '180d': 180,
    '365d': 365,
  }
  const days = daysMap[range]
  if (days) {
    now.setDate(now.getDate() - days)
    return now
  }
  return null
}

function buildContextualFunnel(
  channelFilter: string,
  totals: {
    reach: number
    clicks: number
    leads: number
    signupLeads: number
    conversions: number
  },
  signals: ChannelSignalSummary,
  orgGoals: OrgInsightsGoals
) {
  const secondaryVal =
    orgGoals.preset === 'saas_agency'
      ? totals.signupLeads + signals.emailSignups
      : totals.leads + signals.emailSignups
  const primaryVal = signals.bookedCalls + totals.conversions

  if (channelFilter === 'youtube') {
    return [
      { label: 'Views / Reach', value: totals.reach, sublabel: 'People reached', color: '#38bdf8' },
      { label: 'Hook Stop (%)', value: signals.avgSwipeRatePct, isPct: true, sublabel: 'Watched vs swiped away', color: '#C9A66B' },
      { label: 'Retention (%)', value: signals.avgRetentionPct, isPct: true, sublabel: 'Watched to the end', color: '#a855f7' },
      {
        label: `Subscribers & ${orgGoals.primaryGoalLabel}`,
        value: signals.followersGained + primaryVal,
        sublabel: `${signals.followersGained} new subs · ${primaryVal} ${orgGoals.primaryGoalLabel.toLowerCase()}`,
        color: '#34d399',
      },
    ]
  }

  if (channelFilter === 'outreach') {
    const estimatedOpened =
      signals.outreachSent > 0 && signals.avgOpenRatePct > 0
        ? Math.round((signals.outreachSent * signals.avgOpenRatePct) / 100)
        : 0
    return [
      { label: 'Messages Sent', value: signals.outreachSent, sublabel: `${signals.avgDeliverabilityPct || 0}% delivered`, color: '#38bdf8' },
      { label: 'Opened', value: estimatedOpened, sublabel: `${signals.avgOpenRatePct || 0}% open rate`, color: '#C9A66B' },
      { label: 'Positive Replies', value: signals.microYesReplies, sublabel: 'Interested replies', color: '#f59e0b' },
      { label: orgGoals.primaryGoalLabel, value: primaryVal, sublabel: `${signals.resolutionsAdvance} advanced`, color: '#34d399' },
    ]
  }

  return [
    { label: 'Reach', value: Math.max(totals.reach, signals.storyViews), sublabel: 'People reached', color: '#38bdf8' },
    { label: 'Saves', value: signals.saves, sublabel: 'Saved for later', color: '#E5C992' },
    { label: 'Shares', value: signals.shares, sublabel: 'Shared with others', color: '#E1306C' },
    { label: 'DMs / Messages', value: signals.storyRepliesDms, sublabel: 'Direct conversations started', color: '#f59e0b' },
    { label: orgGoals.secondaryGoalLabel, value: secondaryVal, sublabel: `${totals.clicks.toLocaleString()} link clicks`, color: '#a855f7' },
    { label: orgGoals.primaryGoalLabel, value: primaryVal, sublabel: `${totals.conversions} ${orgGoals.wonLabel}`, color: '#34d399' },
  ]
}

export async function GET(request: NextRequest) {
  const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'
  const channelFilter = request.nextUrl.searchParams.get('channel') || 'all'
  const range = request.nextUrl.searchParams.get('range') || '30d'

  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase
  const cutoff = getRangeCutoff(range)
  const cutoffIso = cutoff ? cutoff.toISOString() : null
  const cutoffDate = cutoff ? cutoff.toISOString().split('T')[0] : null

  const { data: orgRow } = await db
    .from('organizations')
    .select('id')
    .eq('slug', orgSlug)
    .maybeSingle()

  let orgStaffEmails: string[] | null = null
  if (orgRow?.id) {
    const { data: staffRows } = await db
      .from('staff_members')
      .select('email')
      .eq('org_id', orgRow.id)
      .eq('is_active', true)

    const excluded =
      orgSlug !== 'cillah-dev'
        ? new Set(['atulah@cillah.dev', 'awuorcillah@gmail.com'])
        : new Set<string>()

    orgStaffEmails = (staffRows || [])
      .map((s: any) => String(s.email || '').trim().toLowerCase())
      .filter((e: string) => Boolean(e) && !excluded.has(e))
  }

  const [postsRes, metricsRes, leadsRes, clicksRes] = await Promise.all([
    (() => {
      let q = db
        .from('marketing_posts')
        .select('id, title, channels, status, published_at, scheduled_at, created_at, media_files, channel_statuses, website_slug')
        .eq('organization_slug', orgSlug)
        .order('created_at', { ascending: false })
      if (cutoffIso) q = q.gte('created_at', cutoffIso)
      return q
    })(),
    (() => {
      let q = db
        .from('marketing_channel_metrics')
        .select('*')
        .eq('organization_slug', orgSlug)
        .order('metric_date', { ascending: true })
      if (cutoffDate) q = q.gte('metric_date', cutoffDate)
      return q
    })(),
    (() => {
      if (orgStaffEmails !== null && orgStaffEmails.length === 0) {
        return Promise.resolve({ data: [], error: null })
      }
      let q = db
        .from('sales_leads')
        .select('id, source, stage, created_at')
        .order('created_at', { ascending: false })
      if (orgStaffEmails && orgStaffEmails.length > 0) {
        q = q.in('assigned_agent_email', orgStaffEmails)
      }
      if (cutoffIso) q = q.gte('created_at', cutoffIso)
      return q
    })(),
    (() => {
      let q = db
        .from('campaign_clicks')
        .select('id, source, campaign_name, clicked_at')
        .order('clicked_at', { ascending: false })
      if (cutoffIso) q = q.gte('clicked_at', cutoffIso)
      return q
    })(),
  ])

  let orgGoals = getDefaultOrgInsightsGoals(orgSlug)
  try {
    const { data: aiSettingsRow, error: aiSettingsErr } = await db
      .from('marketing_org_ai_settings')
      .select('insights_goals')
      .eq('organization_slug', orgSlug)
      .maybeSingle()
    if (!aiSettingsErr && aiSettingsRow?.insights_goals) {
      orgGoals = sanitizeOrgInsightsGoals(aiSettingsRow.insights_goals, orgSlug)
    }
  } catch {
    // fallback to org defaults
  }

  const schemaPending =
    isMissingTableError(postsRes.error) || isMissingTableError(metricsRes.error)

  const posts = postsRes.error ? [] : postsRes.data || []
  const metrics = metricsRes.error ? [] : metricsRes.data || []
  const leads = leadsRes.error ? [] : leadsRes.data || []
  const clicks = clicksRes.error ? [] : clicksRes.data || []

  const channelMap = new Map<
    InsightsChannelId,
    Omit<ChannelInsightRow, 'signals'> & { acc: ChannelSignalAccumulator }
  >()
  for (const ch of INSIGHTS_CHANNELS) {
    channelMap.set(ch.id, {
      channel: ch.id,
      label: ch.label,
      shortLabel: ch.shortLabel,
      accentHex: ch.accentHex,
      platformRole: CHANNEL_PLAYBOOK_META[ch.id].shortRole,
      postsPublished: 0,
      postsScheduled: 0,
      impressions: 0,
      reach: 0,
      engagements: 0,
      engagementRate: 0,
      clicks: 0,
      leads: 0,
      signupLeads: 0,
      conversions: 0,
      spendKes: 0,
      publishedItems: [] as PublishedPostSummary[],
      acc: createEmptyAccumulator(),
    })
  }

  for (const post of posts) {
    const postChannels: string[] = Array.isArray(post.channels) ? post.channels : []
    for (const chId of postChannels) {
      const row = channelMap.get(chId as InsightsChannelId)
      if (!row) continue
      if (post.status === 'published') {
        row.postsPublished += 1
        if (row.publishedItems.length < 20) {
          const mediaArr = Array.isArray((post as any).media_files) ? (post as any).media_files : []
          const firstImage = mediaArr.find((m: any) => m?.kind === 'image' && m?.url)
          const slug = (post as any).website_slug
          const chStatusUrl = (post as any).channel_statuses?.[chId]?.url
          const resolvedUrl =
            chStatusUrl ||
            (chId === 'website_articles' && slug
              ? `/articles/${slug}`
              : chId === 'website_use_cases' && slug
              ? `/use-cases/${slug}`
              : null)
          row.publishedItems.push({
            id: String(post.id),
            title: String(post.title || 'Untitled Post'),
            date: String(post.published_at || post.created_at || ''),
            url: resolvedUrl,
            thumbnailUrl: firstImage ? String(firstImage.url) : null,
          })
        }
      }
      if (post.status === 'scheduled') row.postsScheduled += 1
    }
  }

  const trendByDate = new Map<
    string,
    {
      date: string
      reach: number
      highIntent: number
      retentionSum: number
      retentionCount: number
      engagements: number
      clicks: number
      leads: number
      bookedCalls: number
    }
  >()

  const getOrInitTrendDay = (day: string) => {
    const existing = trendByDate.get(day)
    if (existing) return existing
    const created = {
      date: day,
      reach: 0,
      highIntent: 0,
      retentionSum: 0,
      retentionCount: 0,
      engagements: 0,
      clicks: 0,
      leads: 0,
      bookedCalls: 0,
    }
    trendByDate.set(day, created)
    return created
  }

  for (const m of metrics) {
    const chId = m.channel as InsightsChannelId
    const row = channelMap.get(chId)
    const sig = sanitizeSignalMetrics((m as any).signal_metrics)

    if (row) {
      row.impressions += Number(m.impressions || 0)
      row.reach += Number(m.reach || 0)
      row.engagements += Number(m.engagements || 0)
      row.clicks += Number(m.clicks || 0)
      row.leads += Number(m.leads_generated || 0)
      row.conversions += Number(m.conversions || 0)
      row.spendKes += Number(m.spend_kes || 0)
      foldSignalIntoAcc(row.acc, sig)
    }

    if (channelFilter === 'all' || channelFilter === chId) {
      const day = String(m.metric_date || '').slice(0, 10)
      if (day) {
        const current = getOrInitTrendDay(day)
        const rowHighIntent =
          Number(sig.saves || 0) +
          Number(sig.shares || 0) +
          Number(sig.story_replies_dms || 0) +
          Number(sig.high_intent_comments || 0) +
          Number(sig.micro_yes_replies || 0)
        current.reach += Number(m.reach || 0)
        current.engagements += Number(m.engagements || 0)
        current.clicks += Number(m.clicks || 0)
        current.leads += Number(m.leads_generated || 0)
        current.highIntent += rowHighIntent
        current.bookedCalls += Number(sig.booked_calls || 0)
        if (typeof sig.retention_pct === 'number' && sig.retention_pct > 0) {
          current.retentionSum += sig.retention_pct
          current.retentionCount += 1
        }
      }
    }
  }

  const emailOutreachBreakdown: EmailOutreachBreakdown = {
    cold: { clicks: 0, replies: 0, signups: 0, bookedConsultations: 0 },
    warm: { clicks: 0, replies: 0, signups: 0, bookedConsultations: 0 },
  }

  // Fold live CRM sales_leads attributed to each channel (excluding spam & trash)
  for (const lead of leads) {
    const stage = String(lead.stage || '').toLowerCase()
    if (stage === 'trash' || stage === 'spam') continue

    const mapped = normalizeLeadSourceToInsightsChannel(lead.source)
    if (!mapped) continue

    const row = channelMap.get(mapped)
    const srcLower = String(lead.source || '').toLowerCase()
    const isSignupSource = srcLower.includes('signup')
    const isQualifiedCallStage = stage === 'viewing' || stage === 'hot_lead' || stage === 'closed_won'
    if (row) {
      row.leads += 1
      if (isSignupSource) row.signupLeads += 1
      if (stage === 'closed_won') row.conversions += 1
      if (isQualifiedCallStage && !isSignupSource) row.acc.bookedCalls += 1
    }
    if (mapped === 'outreach') {
      const tier = classifyOutreachTier(lead.source)
      if (isSignupSource) {
        emailOutreachBreakdown[tier].signups += 1
      } else if (isQualifiedCallStage || stage === 'closed_won') {
        emailOutreachBreakdown[tier].bookedConsultations += 1
      } else if (orgGoals.preset !== 'saas_agency') {
        emailOutreachBreakdown[tier].signups += 1
      }
    }

    if (channelFilter === 'all' || channelFilter === mapped) {
      const day = String(lead.created_at || '').slice(0, 10)
      if (day) {
        const current = getOrInitTrendDay(day)
        current.leads += 1
        if (isQualifiedCallStage) current.bookedCalls += 1
      }
    }
  }

  for (const click of clicks) {
    const mapped = normalizeLeadSourceToInsightsChannel(click.source)
    if (!mapped) continue
    const row = channelMap.get(mapped)
    if (row) row.clicks += 1
    if (mapped === 'outreach') {
      const tier = classifyOutreachTier(click.source, click.campaign_name)
      emailOutreachBreakdown[tier].clicks += 1
    }

    if (channelFilter === 'all' || channelFilter === mapped) {
      const day = String(click.clicked_at || '').slice(0, 10)
      if (day) {
        const current = getOrInitTrendDay(day)
        current.clicks += 1
      }
    }
  }

  const allChannelsBreakdown: ChannelInsightRow[] = Array.from(channelMap.values()).map((r) => {
    const signals = finalizeSignals(r.acc)
    return {
      channel: r.channel,
      label: r.label,
      shortLabel: r.shortLabel,
      accentHex: r.accentHex,
      platformRole: r.platformRole,
      postsPublished: r.postsPublished,
      postsScheduled: r.postsScheduled,
      impressions: r.impressions,
      reach: r.reach,
      engagements: r.engagements,
      engagementRate:
        r.reach > 0
          ? Number(((r.engagements / r.reach) * 100).toFixed(1))
          : r.impressions > 0
          ? Number(((r.engagements / r.impressions) * 100).toFixed(1))
          : 0,
      clicks: r.clicks,
      leads: r.leads,
      signupLeads: r.signupLeads,
      conversions: r.conversions,
      spendKes: r.spendKes,
      signals,
      publishedItems: r.publishedItems,
      ...(r.channel === 'outreach' ? { emailOutreachBreakdown } : {}),
    }
  })

  const filteredChannels =
    channelFilter === 'all'
      ? allChannelsBreakdown
      : allChannelsBreakdown.filter((c) => c.channel === channelFilter)

  // Aggregate combined totals & signals for the filtered view
  const filteredAcc = createEmptyAccumulator()
  for (const m of metrics) {
    const chId = m.channel as InsightsChannelId
    if (channelFilter === 'all' || channelFilter === chId) {
      foldSignalIntoAcc(filteredAcc, sanitizeSignalMetrics((m as any).signal_metrics))
    }
  }
  for (const lead of leads) {
    const stage = String(lead.stage || '').toLowerCase()
    if (stage === 'trash' || stage === 'spam') continue
    const mapped = normalizeLeadSourceToInsightsChannel(lead.source)
    if (!mapped) continue
    if (channelFilter === 'all' || channelFilter === mapped) {
      const isSignupSource = String(lead.source || '').toLowerCase().includes('signup')
      if ((stage === 'viewing' || stage === 'hot_lead' || stage === 'closed_won') && !isSignupSource) {
        filteredAcc.bookedCalls += 1
      }
    }
  }
  const filteredSignals = finalizeSignals(filteredAcc)

  const totals = filteredChannels.reduce(
    (acc, item) => ({
      impressions: acc.impressions + item.impressions,
      reach: acc.reach + item.reach,
      engagements: acc.engagements + item.engagements,
      clicks: acc.clicks + item.clicks,
      leads: acc.leads + item.leads,
      signupLeads: acc.signupLeads + item.signupLeads,
      conversions: acc.conversions + item.conversions,
      spendKes: acc.spendKes + item.spendKes,
      postsPublished: acc.postsPublished + item.postsPublished,
      postsScheduled: acc.postsScheduled + item.postsScheduled,
    }),
    {
      impressions: 0,
      reach: 0,
      engagements: 0,
      clicks: 0,
      leads: 0,
      signupLeads: 0,
      conversions: 0,
      spendKes: 0,
      postsPublished: 0,
      postsScheduled: 0,
    }
  )

  const avgEngagementRate =
    totals.reach > 0
      ? Number(((totals.engagements / totals.reach) * 100).toFixed(1))
      : totals.impressions > 0
      ? Number(((totals.engagements / totals.impressions) * 100).toFixed(1))
      : 0

  const trendSeries = Array.from(trendByDate.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => ({
      date: d.date,
      reach: d.reach,
      highIntent: d.highIntent,
      retentionPct: d.retentionCount > 0 ? Number((d.retentionSum / d.retentionCount).toFixed(1)) : 0,
      engagements: d.engagements,
      clicks: d.clicks,
      leads: d.leads,
      bookedCalls: d.bookedCalls,
    }))

  const northStar = {
    bookedCalls: filteredSignals.bookedCalls,
    inboundLeadsAndSignups: totals.leads + filteredSignals.emailSignups,
    highIntentSignals: filteredSignals.highIntentTotal,
    avgRetentionPct: filteredSignals.avgRetentionPct,
    avgSwipeRatePct: filteredSignals.avgSwipeRatePct,
    watchTimeMinutes: filteredSignals.watchTimeMinutes,
    wonConversions: totals.conversions + filteredSignals.quietConversions,
  }

  const CRM_ATTRIBUTION_BRAND_COLORS: Record<string, string> = {
    instagram: '#E1306C',
    whatsapp_status: '#25D366',
    tiktok: '#111114',
    facebook: '#1877F2',
    linkedin: '#0A66C2',
    youtube: '#FF0000',
    outreach: '#F59E0B',
  }

  const valueAttributionDonut = allChannelsBreakdown
    .map((c) => {
      const signups =
        orgGoals.preset === 'saas_agency'
          ? (c.signupLeads || 0) + c.signals.emailSignups
          : c.leads + c.signals.emailSignups
      const bookedConsultations =
        Math.max(c.signals.bookedCalls, c.conversions) + c.signals.quietConversions
      const totalCrm = signups + bookedConsultations
      return {
        channel: c.channel,
        label: c.label,
        shortLabel: c.shortLabel,
        role: c.platformRole,
        color: CRM_ATTRIBUTION_BRAND_COLORS[c.channel] || c.accentHex,
        value: totalCrm,
        signups,
        bookedConsultations,
        leads: c.leads + c.signals.emailSignups,
        bookedCalls: c.signals.bookedCalls,
        conversions: c.conversions + c.signals.quietConversions,
        highIntent: c.signals.highIntentTotal,
      }
    })
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value)

  const resolutionDonut = [
    { name: 'Advance', value: filteredSignals.resolutionsAdvance, color: '#34d399' },
    { name: 'Disqualify', value: filteredSignals.resolutionsDisqualify, color: '#f59e0b' },
    { name: 'Close the Loop', value: filteredSignals.resolutionsCloseLoop, color: '#38bdf8' },
  ]

  const funnelStages = buildContextualFunnel(channelFilter, totals, filteredSignals, orgGoals)

  const topLeadChannel = [...allChannelsBreakdown].sort(
    (a, b) =>
      b.leads + b.signals.bookedCalls + b.signals.emailSignups -
      (a.leads + a.signals.bookedCalls + a.signals.emailSignups)
  )[0]
  const topHighIntentChannel = [...allChannelsBreakdown].sort(
    (a, b) => b.signals.highIntentTotal - a.signals.highIntentTotal
  )[0]
  const pendingApprovalCount = posts.filter((p) => p.status === 'pending_approval').length
  const totalUniquePosts = posts.length

  const executiveTakeaways: {
    label: string
    headline: string
    detail: string
    tone: 'gold' | 'emerald' | 'sky'
  }[] = [
    {
      label: 'Top Pipeline & Call Driver',
      headline:
        topLeadChannel &&
        topLeadChannel.leads + topLeadChannel.signals.bookedCalls + topLeadChannel.signals.emailSignups > 0
          ? `${topLeadChannel.shortLabel} (${
              topLeadChannel.leads + topLeadChannel.signals.emailSignups
            } leads · ${topLeadChannel.signals.bookedCalls} calls)`
          : 'Ready for Signal & Call Attribution',
      detail:
        topLeadChannel && topLeadChannel.leads + topLeadChannel.signals.bookedCalls > 0
          ? `${topLeadChannel.label} (${topLeadChannel.platformRole}) is driving the strongest decision-maker movement into your CRM.`
          : 'Spam & trash leads are excluded automatically. Log channel signals or connect channels to prove real pipeline ROI.',
      tone: 'emerald',
    },
    {
      label: 'Attention & Commitment Read',
      headline:
        filteredSignals.avgRetentionPct > 0 || filteredSignals.highIntentTotal > 0
          ? `${filteredSignals.avgRetentionPct}% Retention · ${filteredSignals.highIntentTotal.toLocaleString()} High-Intent Signals`
          : topHighIntentChannel && topHighIntentChannel.signals.highIntentTotal > 0
          ? `${topHighIntentChannel.shortLabel} Leads Commitment`
          : 'Log Hook, Retention & Saves',
      detail:
        filteredSignals.highIntentTotal > 0
          ? `${filteredSignals.saves} saves, ${filteredSignals.shares} shares, ${filteredSignals.storyRepliesDms} story DMs, and ${filteredSignals.microYesReplies} micro-yes replies — vanity likes excluded.`
          : 'Use "Log Signal Metrics" to track Swipe Rate, Retention, Saves, Shares, Story 10% views, and Outreach Micro-Yes movement.',
      tone: 'gold',
    },
    {
      label: 'Feedback Loop & Cadence',
      headline:
        pendingApprovalCount > 0
          ? `${pendingApprovalCount} Post${pendingApprovalCount === 1 ? '' : 's'} Awaiting Approval`
          : `${totals.postsScheduled} Scheduled • ${totals.postsPublished} Published`,
      detail:
        pendingApprovalCount > 0
          ? 'Review pending creator submissions in the Queue to keep 3-week LinkedIn tests and short-form cadence consistent.'
          : `${totalUniquePosts} campaign${totalUniquePosts === 1 ? '' : 's'} tracked in this window. Never judge tests early before delayed waves finish.`,
      tone: 'sky',
    },
  ]

  return NextResponse.json({
    range,
    channelFilter,
    schema_pending: schemaPending,
    orgGoals,
    summary: {
      ...totals,
      avgEngagementRate,
      totalUniquePosts,
      pendingApprovalCount,
    },
    northStar,
    filteredSignals,
    valueAttributionDonut,
    resolutionDonut,
    funnelStages,
    channels: allChannelsBreakdown,
    filteredChannels,
    trendSeries,
    executiveTakeaways,
  })
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const orgSlug = body.organization_slug || 'cillah-dev'
    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)

    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    if (!context.permissions.canPublishDirectly) {
      return NextResponse.json(
        { error: 'Only Marketing Admins and Publishers can log channel metrics.' },
        { status: 403 }
      )
    }

    const channel = String(body.channel || '').trim()
    const validIds = INSIGHTS_CHANNELS.map((c) => c.id)
    if (!validIds.includes(channel as InsightsChannelId)) {
      return NextResponse.json({ error: 'Invalid marketing channel.' }, { status: 400 })
    }

    const signalMetrics = sanitizeSignalMetrics(body.signal_metrics)
    const highIntentEngagements =
      Number(signalMetrics.saves || 0) +
      Number(signalMetrics.shares || 0) +
      Number(signalMetrics.story_replies_dms || 0) +
      Number(signalMetrics.high_intent_comments || 0) +
      Number(signalMetrics.micro_yes_replies || 0)

    const derivedLeads =
      Number(body.leads_generated || 0) > 0
        ? Number(body.leads_generated)
        : Number(signalMetrics.email_signups || 0) + Number(signalMetrics.quiet_conversions || 0)

    const derivedConversions =
      Number(body.conversions || 0) > 0
        ? Number(body.conversions)
        : Number(signalMetrics.resolutions_advance || 0)

    const derivedReach =
      Number(body.reach || 0) > 0
        ? Number(body.reach)
        : Number(signalMetrics.story_views || 0) || Number(signalMetrics.outreach_sent || 0)

    const derivedEngagements =
      Number(body.engagements || 0) > 0 ? Number(body.engagements) : highIntentEngagements

    const db = getServiceRoleClient() || supabase
    const { data, error: insertError } = await db
      .from('marketing_channel_metrics')
      .insert({
        organization_slug: orgSlug,
        channel,
        metric_date: body.metric_date || new Date().toISOString().split('T')[0],
        impressions: Math.max(0, Number(body.impressions || derivedReach || 0)),
        reach: Math.max(0, derivedReach),
        engagements: Math.max(0, derivedEngagements),
        clicks: Math.max(0, Number(body.clicks || signalMetrics.profile_visits || 0)),
        leads_generated: Math.max(0, derivedLeads),
        conversions: Math.max(0, derivedConversions),
        spend_kes: Math.max(0, Number(body.spend_kes || 0)),
        signal_metrics: signalMetrics,
        source: 'manual',
      })
      .select('*')
      .single()

    if (insertError) {
      if (isMissingTableError(insertError)) {
        return NextResponse.json(
          {
            error: 'Run supabase/marketing_insights_signals_migration.sql in Supabase SQL Editor first.',
            schema_pending: true,
          },
          { status: 503 }
        )
      }
      return NextResponse.json({ error: insertError.message }, { status: 500 })
    }

    return NextResponse.json({ metric: data }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to record metrics.' },
      { status: 500 }
    )
  }
}
