import type { InsightsChannelId } from '@/lib/marketing-insights-config'
import type { OrgInsightsGoals } from '@/lib/org-insights-goals'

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

export interface ChannelInsightRow {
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
  signupLeads?: number
  conversions: number
  spendKes: number
  signals: ChannelSignalSummary
  publishedItems?: PublishedPostSummary[]
  emailOutreachBreakdown?: EmailOutreachBreakdown
}

export interface ValueAttributionSlice {
  channel: InsightsChannelId
  label: string
  shortLabel: string
  role: string
  color: string
  value: number
  signups: number
  bookedConsultations: number
  leads: number
  bookedCalls: number
  conversions: number
  highIntent: number
}

export interface ResolutionSlice {
  name: string
  value: number
  color: string
}

export interface FunnelStageItem {
  label: string
  value: number
  isPct?: boolean
  sublabel: string
  color: string
}

export interface TrendSeriesPoint {
  date: string
  reach: number
  highIntent: number
  retentionPct: number
  engagements: number
  clicks: number
  leads: number
  bookedCalls: number
}

export interface InsightsResponse {
  range: string
  channelFilter: string
  schema_pending: boolean
  orgGoals?: OrgInsightsGoals
  summary: {
    impressions: number
    reach: number
    engagements: number
    clicks: number
    leads: number
    conversions: number
    spendKes: number
    postsPublished: number
    postsScheduled: number
    avgEngagementRate: number
    totalUniquePosts: number
    pendingApprovalCount: number
  }
  northStar: {
    bookedCalls: number
    inboundLeadsAndSignups: number
    highIntentSignals: number
    avgRetentionPct: number
    avgSwipeRatePct: number
    watchTimeMinutes: number
    wonConversions: number
  }
  filteredSignals: ChannelSignalSummary
  valueAttributionDonut: ValueAttributionSlice[]
  resolutionDonut: ResolutionSlice[]
  funnelStages: FunnelStageItem[]
  channels: ChannelInsightRow[]
  filteredChannels: ChannelInsightRow[]
  trendSeries: TrendSeriesPoint[]
  executiveTakeaways: {
    label: string
    headline: string
    detail: string
    tone: 'gold' | 'emerald' | 'sky'
  }[]
}

export interface ExperimentRecord {
  id: string
  organization_slug: string
  channel: InsightsChannelId
  title: string
  experiment_type: 'format_test' | 'delayed_wave' | 'outreach_checkpoint' | 'campaign_window'
  status: 'active' | 'checkpoint_due' | 'won' | 'iterating' | 'archived'
  start_date: string
  end_date: string
  checkpoint_date?: string | null
  hypothesis?: string | null
  outcome_note?: string | null
  created_by?: string | null
  created_at: string
  updated_at: string
}

export interface YouTubeAnalyticsResponse {
  connected: boolean
  range?: string
  startDate?: string
  endDate?: string
  syncedAt?: string
  syncedDays?: number
  error?: string
  message?: string
  channel?: {
    id: string
    title: string
    handle?: string | null
    avatarUrl?: string | null
    subscriberCount: number
    totalViews: number
    videoCount: number
  } | null
  analytics?: {
    views: number
    estimatedMinutesWatched: number
    averageViewDurationSec: number
    averageViewPercentage?: number
    likes: number
    comments: number
    shares: number
    subscribersGained: number
    subscribersLost: number
    netSubscribers: number
    engagements: number
    recentVideos?: {
      id: string
      title: string
      publishedAt: string
      thumbnailUrl?: string | null
      permalink: string
      views: number
      likes: number
      comments: number
    }[]
  } | null
}

export interface TikTokInsightsResponse {
  connected: boolean
  syncedAt?: string
  syncedDays?: number
  error?: string
  warning?: string | null
  message?: string
  profile?: {
    openId: string
    displayName: string
    username?: string | null
    avatarUrl?: string | null
    followerCount: number
    followingCount: number
    lifetimeLikes: number
    videoCount: number
  } | null
  analytics?: {
    views: number
    likes: number
    comments: number
    shares: number
    engagements: number
    videosAnalyzed: number
    recentVideos?: {
      id: string
      title: string
      createTime: string
      coverImageUrl?: string | null
      shareUrl?: string | null
      views: number
      likes: number
      comments: number
      shares: number
      engagements: number
    }[]
  } | null
}

export interface InstagramInsightsResponse {
  connected: boolean
  syncedAt?: string
  syncedDays?: number
  error?: string
  warning?: string | null
  message?: string
  profile?: {
    id: string
    displayName: string
    username?: string | null
    avatarUrl?: string | null
    followerCount: number
    followsCount: number
    mediaCount: number
  } | null
  analytics?: {
    views?: number
    reach: number
    shares?: number
    saves?: number
    profileViews?: number
    likes: number
    comments: number
    engagements: number
    postsAnalyzed: number
    recentMedia?: {
      id: string
      caption: string
      mediaType: string
      mediaProductType?: string | null
      thumbnailUrl?: string | null
      timestamp: string
      permalink?: string | null
      views: number
      reach: number
      shares: number
      saves: number
      likes: number
      comments: number
      engagements: number
    }[]
  } | null
}

export interface FacebookInsightsResponse {
  connected: boolean
  syncedAt?: string
  syncedDays?: number
  error?: string
  warning?: string | null
  message?: string
  profile?: {
    id: string
    name: string
    avatarUrl?: string | null
    fanCount: number
    followersCount: number
  } | null
  analytics?: {
    views?: number
    reach: number
    pageViews: number
    pageEngagements: number
    messagingConversations?: number
    likes: number
    comments: number
    shares: number
    engagements: number
    postsAnalyzed: number
    recentPosts?: {
      id: string
      message: string
      createdTime: string
      permalinkUrl?: string | null
      thumbnailUrl?: string | null
      isReel?: boolean
      views: number
      likes: number
      comments: number
      shares: number
      engagements: number
    }[]
  } | null
}
