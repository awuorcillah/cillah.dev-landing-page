import {
  ACTIVE_MARKETING_CHANNELS,
  normalizeLeadSourceToChannel,
  type MarketingChannelId,
} from '@/lib/marketing-config'

export type InsightsChannelId = MarketingChannelId | 'outreach'

export interface InsightsChannelConfig {
  id: InsightsChannelId
  label: string
  shortLabel: string
  accentHex: string
  badgeClass: string
  selectedCardClass: string
}

export const OUTREACH_INSIGHTS_CHANNEL: InsightsChannelConfig = {
  id: 'outreach',
  label: 'Email Outreach (Cold & Warm)',
  shortLabel: 'Email Outreach',
  accentHex: '#F59E0B',
  badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  selectedCardClass: 'border-amber-500/70 bg-amber-500/10 ring-1 ring-amber-500/40',
}

export const INSIGHTS_CHANNELS: InsightsChannelConfig[] = [
  ...ACTIVE_MARKETING_CHANNELS.map((c) => ({
    id: c.id as InsightsChannelId,
    label: c.label,
    shortLabel: c.shortLabel,
    accentHex: c.accentHex,
    badgeClass: c.badgeClass,
    selectedCardClass: c.selectedCardClass,
  })),
  OUTREACH_INSIGHTS_CHANNEL,
]

export function getInsightsChannelConfig(id: string): InsightsChannelConfig | undefined {
  return INSIGHTS_CHANNELS.find((c) => c.id === id)
}

export function normalizeLeadSourceToInsightsChannel(
  source?: string | null
): InsightsChannelId | null {
  const s = (source || '').toLowerCase().trim()
  if (!s) return null
  if (
    s.includes('email') ||
    s.includes('outreach') ||
    s.includes('cold') ||
    s.includes('warm') ||
    s.includes('cold_call') ||
    s.includes('cold-call') ||
    s.includes('event') ||
    s.includes('forum') ||
    s.includes('irl') ||
    s.includes('zoom') ||
    s.includes('dm_outreach') ||
    s.includes('referral')
  ) {
    return 'outreach'
  }
  return normalizeLeadSourceToChannel(s)
}

export interface SignalMetricsPayload {
  swipe_rate_pct?: number
  retention_pct?: number
  watch_time_minutes?: number
  shares?: number
  saves?: number
  high_intent_comments?: number
  profile_visits?: number
  followers_gained?: number
  email_signups?: number
  booked_calls?: number
  community_posts_count?: number
  story_views?: number
  story_dropoff_pct?: number
  story_replies_dms?: number
  follower_count_snapshot?: number
  comment_reply_videos?: number
  invites_sent?: number
  repeat_views?: number
  quiet_conversions?: number
  normal_post_dwell_sec?: number
  outbound_comments?: number
  connection_requests_sent?: number
  outreach_sent?: number
  deliverability_pct?: number
  open_rate_pct?: number
  micro_yes_replies?: number
  day7_escalated?: number
  day14_closed_or_nurture?: number
  resolutions_advance?: number
  resolutions_disqualify?: number
  resolutions_close_loop?: number
  same_day_reply_pct?: number
  no_shows_recovered?: number
  vanity_likes?: number
  vanity_comments?: number
}

export type SignalMetricKey = keyof SignalMetricsPayload

export interface SignalFieldDef {
  key: SignalMetricKey
  label: string
  unit: 'pct' | 'count' | 'minutes' | 'seconds'
  hint?: string
  placeholder?: string
}

export interface SignalFieldGroup {
  title: string
  fields: SignalFieldDef[]
}

export interface ChannelPlaybookMeta {
  platformJob: string
  shortRole: string
  coreSignals: string[]
  noiseIgnored: string
  benchmarks: string[]
  logFieldGroups: SignalFieldGroup[]
}

const PERCENT_KEYS = new Set<SignalMetricKey>([
  'swipe_rate_pct',
  'retention_pct',
  'story_dropoff_pct',
  'deliverability_pct',
  'open_rate_pct',
  'same_day_reply_pct',
])

export function sanitizeSignalMetrics(raw: unknown): SignalMetricsPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const input = raw as Record<string, unknown>
  const out: SignalMetricsPayload = {}

  const validKeys: SignalMetricKey[] = [
    'swipe_rate_pct',
    'retention_pct',
    'watch_time_minutes',
    'shares',
    'saves',
    'high_intent_comments',
    'profile_visits',
    'followers_gained',
    'email_signups',
    'booked_calls',
    'community_posts_count',
    'story_views',
    'story_dropoff_pct',
    'story_replies_dms',
    'follower_count_snapshot',
    'comment_reply_videos',
    'invites_sent',
    'repeat_views',
    'quiet_conversions',
    'normal_post_dwell_sec',
    'outbound_comments',
    'connection_requests_sent',
    'outreach_sent',
    'deliverability_pct',
    'open_rate_pct',
    'micro_yes_replies',
    'day7_escalated',
    'day14_closed_or_nurture',
    'resolutions_advance',
    'resolutions_disqualify',
    'resolutions_close_loop',
    'same_day_reply_pct',
    'no_shows_recovered',
    'vanity_likes',
    'vanity_comments',
  ]

  for (const key of validKeys) {
    const val = input[key]
    if (val === undefined || val === null || val === '') continue
    const num = Number(val)
    if (!Number.isFinite(num)) continue
    if (PERCENT_KEYS.has(key)) {
      out[key] = Math.min(100, Math.max(0, Number(num.toFixed(1))))
    } else {
      out[key] = Math.max(0, Math.round(num))
    }
  }

  return out
}

export const CHANNEL_PLAYBOOK_META: Record<InsightsChannelId, ChannelPlaybookMeta> = {
  youtube: {
    platformJob: 'Depth & Attention Hold',
    shortRole: 'Depth',
    coreSignals: ['Swipe Rate (Hook)', 'Audience Retention / Attention Rate (Hold)'],
    noiseIgnored: 'Likes, comments, and shares are explicitly vanity noise on Shorts — never optimize for them.',
    benchmarks: [
      'Hold attention past the opening swipe with storytelling pacing',
      'Community posts: 2–3/week for presence & audience stabilization',
      'Never delete underperforming Shorts or post on VPN (stability penalty)',
    ],
    logFieldGroups: [
      {
        title: 'Core Shorts Signals (Only What Matters)',
        fields: [
          { key: 'swipe_rate_pct', label: 'Viewed vs Swiped (%)', unit: 'pct', hint: 'Hook: Did attention stop?', placeholder: '72' },
          { key: 'retention_pct', label: 'Audience Retention (%)', unit: 'pct', hint: 'Hold: Did viewers watch to the end?', placeholder: '85' },
          { key: 'watch_time_minutes', label: 'Watch Time (mins)', unit: 'minutes', hint: 'Drives distribution', placeholder: '420' },
          { key: 'followers_gained', label: 'Net Subscribers Gained', unit: 'count', hint: 'Subscriber conversion', placeholder: '18' },
          { key: 'community_posts_count', label: 'Community Posts', unit: 'count', hint: 'Target: 2–3/week', placeholder: '3' },
          { key: 'booked_calls', label: 'Booked Calls / Leads', unit: 'count', hint: 'Downstream pipeline', placeholder: '2' },
        ],
      },
    ],
  },
  instagram: {
    platformJob: 'Identity & DM Conversion',
    shortRole: 'Identity',
    coreSignals: [
      'Reels: Swipe Rate, Retention, Shares ("worth time"), Saves ("future value")',
      'Stories: 10% of Followers View Benchmark, Drop-offs, Replies → DMs',
    ],
    noiseIgnored: 'Views alone are noise, and likes are surface signals — Instagram is DM-driven.',
    benchmarks: [
      'Stories healthy benchmark: ≥ 1 view per 10 followers (10%)',
      'Smooth Story line = clarity; sharp drop-off = confusion',
      'Archive flops instead of deleting; avoid VPN & off-niche collabs',
    ],
    logFieldGroups: [
      {
        title: 'Reels Core Performance Read',
        fields: [
          { key: 'swipe_rate_pct', label: 'Reels Swipe / Stay Rate (%)', unit: 'pct', hint: 'Did the hook stop the scroll?', placeholder: '68' },
          { key: 'retention_pct', label: 'Reels Retention (%)', unit: 'pct', hint: 'Did attention hold?', placeholder: '74' },
          { key: 'shares', label: 'Shares ("Worth Time")', unit: 'count', hint: 'DM spread signal', placeholder: '24' },
          { key: 'saves', label: 'Saves ("Future Value")', unit: 'count', hint: 'High-intent commitment', placeholder: '31' },
        ],
      },
      {
        title: 'Stories & Profile Conversion Chain',
        fields: [
          { key: 'story_views', label: 'Story Views', unit: 'count', hint: 'Target: ≥ 10% of followers', placeholder: '350' },
          { key: 'follower_count_snapshot', label: 'Follower Snapshot', unit: 'count', hint: 'Used to calculate 10% Story health', placeholder: '3000' },
          { key: 'story_dropoff_pct', label: 'Story Drop-off Rate (%)', unit: 'pct', hint: 'Lower = clearer sequence', placeholder: '18' },
          { key: 'story_replies_dms', label: 'Story Replies → DMs', unit: 'count', hint: 'Consent into DM pipeline', placeholder: '14' },
          { key: 'profile_visits', label: 'Profile Visits', unit: 'count', hint: 'Bio & cover conversion', placeholder: '190' },
          { key: 'booked_calls', label: 'DM → Booked Calls', unit: 'count', hint: 'Followers → Replies → DMs → Buyers', placeholder: '3' },
        ],
      },
    ],
  },
  tiktok: {
    platformJob: 'Raw Attention & Discovery',
    shortRole: 'Raw Attention',
    coreSignals: ['Views (Distribution)', 'Watch Time (Interest)', 'Audience Retention (Execution)', 'Follower Growth (Conversion)'],
    noiseIgnored: 'Over-polishing or judging videos early before TikTok’s delayed test waves finish.',
    benchmarks: [
      'Win the first 1–3 seconds (early view drop = hook failed)',
      '1,000 followers unlocks the single link in bio',
      'Comment-reply videos are the #1 distribution accelerator',
    ],
    logFieldGroups: [
      {
        title: 'TikTok 4 Core Signals',
        fields: [
          { key: 'retention_pct', label: 'Audience Retention (%)', unit: 'pct', hint: 'Execution quality', placeholder: '64' },
          { key: 'watch_time_minutes', label: 'Watch Time (mins)', unit: 'minutes', hint: 'Viewer interest', placeholder: '510' },
          { key: 'followers_gained', label: 'Follower Growth (+)', unit: 'count', hint: 'Conversion strength', placeholder: '45' },
          { key: 'follower_count_snapshot', label: 'Total Followers', unit: 'count', hint: '1,000 unlocks bio link', placeholder: '820' },
          { key: 'comment_reply_videos', label: 'Comment-Reply Videos', unit: 'count', hint: 'Highest-leverage accelerator', placeholder: '4' },
          { key: 'booked_calls', label: 'Bio-Link Leads / Calls', unit: 'count', hint: 'Downstream conversions', placeholder: '2' },
        ],
      },
    ],
  },
  facebook: {
    platformJob: 'Buyers & Quiet Conversion',
    shortRole: 'Quiet Buyers',
    coreSignals: ['Reels Retention', 'Shares ("Share What Makes Sense")', 'Repeat Views via Daily Invites', 'Normal Post Dwell Time'],
    noiseIgnored: 'Low comment volume — older, higher-intent buyer audiences convert quietly without commenting.',
    benchmarks: [
      'Meta Business Suite Send Invites: up to 1,000 free invites/24h to drive repeat views',
      'Always upload natively (never auto-crosspost from Instagram)',
      '2-second readable mobile cover banner drives clicks & followers',
    ],
    logFieldGroups: [
      {
        title: 'Facebook Engines & Quiet Conversions',
        fields: [
          { key: 'retention_pct', label: 'Reels Retention (%)', unit: 'pct', hint: 'Emotion → retention → distribution', placeholder: '62' },
          { key: 'shares', label: 'Shares', unit: 'count', hint: 'Users share what makes sense', placeholder: '19' },
          { key: 'invites_sent', label: 'Daily Invites Sent', unit: 'count', hint: 'Up to 1,000/24h free invites', placeholder: '250' },
          { key: 'repeat_views', label: 'Repeat Views / Return Visits', unit: 'count', hint: 'Strong reach accelerator', placeholder: '85' },
          { key: 'normal_post_dwell_sec', label: 'Normal Post Dwell (sec)', unit: 'seconds', hint: 'Builds authority & belief', placeholder: '42' },
          { key: 'quiet_conversions', label: 'Quiet Buyer Conversions', unit: 'count', hint: 'Direct DMs/leads without comments', placeholder: '4' },
        ],
      },
    ],
  },
  linkedin: {
    platformJob: 'Authority & Inbound Leads → Email',
    shortRole: 'Authority → Email',
    coreSignals: ['Saves (Strongest Signal)', 'Inbound & Outbound Comments', 'Read/Watch Retention (>10s)', 'Inbound Leads & Email Signups'],
    noiseIgnored: 'Follower count alone, likes/views without conversion, and "follow me for more" CTAs.',
    benchmarks: [
      'Saves are #1 signal (driven by step-by-step How-To posts)',
      'Outbound commenting: 1 hr/day manually; 20 connection requests/day',
      'Test any format for 3 weeks before judging; Personal Profiles (~65%) beat Company Pages (~5%)',
    ],
    logFieldGroups: [
      {
        title: 'LinkedIn Authority & Revenue Signals',
        fields: [
          { key: 'saves', label: 'Post Saves (#1 Signal)', unit: 'count', hint: 'Strongest LinkedIn algorithm signal', placeholder: '28' },
          { key: 'high_intent_comments', label: 'Inbound Comments (Call to Engage)', unit: 'count', hint: 'Genuine questions > follow-me CTAs', placeholder: '22' },
          { key: 'outbound_comments', label: 'Outbound Comments Written', unit: 'count', hint: 'Target: 1 hr/day manual replies', placeholder: '15' },
          { key: 'retention_pct', label: 'Read / Watch Retention (%)', unit: 'pct', hint: 'Hold past first 10s (≤10 words/line)', placeholder: '66' },
          { key: 'connection_requests_sent', label: 'Connection Requests Sent', unit: 'count', hint: 'Target: 20/day', placeholder: '20' },
          { key: 'email_signups', label: 'Email List Signups', unit: 'count', hint: 'Where revenue lives', placeholder: '12' },
          { key: 'booked_calls', label: 'Inbound Booked Calls', unit: 'count', hint: 'North-Star conversion', placeholder: '3' },
        ],
      },
    ],
  },
  outreach: {
    platformJob: 'Booked Decision-Maker Calls',
    shortRole: 'Booked Calls',
    coreSignals: ['Booked Decision-Maker Calls (North Star)', 'Deliverability & Open Rate', 'Micro-Yes Reply Movement', 'Resolutions (Advance / Disqualify / Close Loop)'],
    noiseIgnored: 'Seen/read receipts, generic "thanks", conversation length, politeness, or "vibe" (positive drift = failure).',
    benchmarks: [
      'Checkpoints: Day 7 (escalate once if silent) & Day 14 (Booked vs. Nurture/Close)',
      'Yes Flow: respond same day while thread is warm',
      'No-show recovery protocol: +10 min, same day, next day → nurture',
    ],
    logFieldGroups: [
      {
        title: 'Written Outreach & Deliverability Diagnostics',
        fields: [
          { key: 'outreach_sent', label: 'Outreach Messages Sent', unit: 'count', hint: 'Cold email + social DMs sent', placeholder: '120' },
          { key: 'deliverability_pct', label: 'Deliverability Rate (%)', unit: 'pct', hint: 'Check first if replies drop', placeholder: '97' },
          { key: 'open_rate_pct', label: 'Open Rate (%)', unit: 'pct', hint: 'Diagnostic for targeting & subject lines', placeholder: '58' },
          { key: 'micro_yes_replies', label: 'Micro-Yes Movement Replies', unit: 'count', hint: 'Interest, question, referral, or timed not-now', placeholder: '16' },
          { key: 'same_day_reply_pct', label: 'Same-Day Reply Speed (%)', unit: 'pct', hint: 'Yes Flow before momentum decays', placeholder: '90' },
        ],
      },
      {
        title: 'Calls, Checkpoints & 3 Valid Resolutions',
        fields: [
          { key: 'booked_calls', label: 'Booked Decision-Maker Calls', unit: 'count', hint: 'North Star metric', placeholder: '6' },
          { key: 'resolutions_advance', label: 'Resolution: Advance', unit: 'count', hint: 'Specific, time-bound next step', placeholder: '4' },
          { key: 'resolutions_disqualify', label: 'Resolution: Disqualify', unit: 'count', hint: 'Cleanly disqualified', placeholder: '3' },
          { key: 'resolutions_close_loop', label: 'Resolution: Close the Loop', unit: 'count', hint: 'Clear closure (no positive drift)', placeholder: '2' },
          { key: 'day7_escalated', label: 'Day 7 Escalations', unit: 'count', hint: 'Escalated once if silent', placeholder: '18' },
          { key: 'day14_closed_or_nurture', label: 'Day 14 Resolved (Book/Nurture)', unit: 'count', hint: 'Binary Day 14 checkpoint', placeholder: '14' },
          { key: 'no_shows_recovered', label: 'No-Shows Recovered', unit: 'count', hint: '+10m / same day / next day', placeholder: '1' },
        ],
      },
    ],
  },
  whatsapp_status: {
    platformJob: 'Warm Pipeline Nurturing',
    shortRole: 'Warm Nurture',
    coreSignals: ['Status Replies → Conversations', 'Booked Consultations', 'Repeat Viewers'],
    noiseIgnored: 'Silent status views without DM replies or next steps.',
    benchmarks: ['Every status sequence aims to trigger direct 1-on-1 replies'],
    logFieldGroups: [
      {
        title: 'WhatsApp Status Pipeline Signals',
        fields: [
          { key: 'story_views', label: 'Status Views', unit: 'count', placeholder: '180' },
          { key: 'story_replies_dms', label: 'Direct DM Replies', unit: 'count', placeholder: '12' },
          { key: 'booked_calls', label: 'Booked Calls', unit: 'count', placeholder: '2' },
        ],
      },
    ],
  },
  website_articles: {
    platformJob: 'Organic Authority & Email Capture',
    shortRole: 'SEO / AEO',
    coreSignals: ['Read Retention / Dwell Time', 'Email List Signups', 'Booked Calls'],
    noiseIgnored: 'Raw pageviews without reader retention or email/call conversion.',
    benchmarks: ['Track reader dwell time and conversion into email list or discovery calls'],
    logFieldGroups: [
      {
        title: 'Article Authority & Conversion Signals',
        fields: [
          { key: 'normal_post_dwell_sec', label: 'Avg Read Dwell (sec)', unit: 'seconds', placeholder: '95' },
          { key: 'email_signups', label: 'Email Signups', unit: 'count', placeholder: '9' },
          { key: 'booked_calls', label: 'Booked Calls', unit: 'count', placeholder: '2' },
        ],
      },
    ],
  },
  website_use_cases: {
    platformJob: 'High-Intent Proof & Conversion',
    shortRole: 'Case Studies',
    coreSignals: ['Decision-Maker Clicks', 'Booked Calls', 'Quiet Conversions'],
    noiseIgnored: 'Surface traffic that never reaches a consultation or proposal step.',
    benchmarks: ['Use-case pages validate ROI before decision-makers book calls'],
    logFieldGroups: [
      {
        title: 'Use-Case Proof Signals',
        fields: [
          { key: 'normal_post_dwell_sec', label: 'Avg Dwell Time (sec)', unit: 'seconds', placeholder: '110' },
          { key: 'booked_calls', label: 'Booked Calls', unit: 'count', placeholder: '3' },
          { key: 'quiet_conversions', label: 'Direct Inbound Deals', unit: 'count', placeholder: '1' },
        ],
      },
    ],
  },
  x_twitter: {
    platformJob: 'Conversations & Authority',
    shortRole: 'Conversations',
    coreSignals: ['Bookmark Saves', 'High-Intent Replies', 'Booked Calls'],
    noiseIgnored: 'Impressions without profile clicks or DM conversations.',
    benchmarks: ['Focus on replies & DMs that advance into calls'],
    logFieldGroups: [
      {
        title: 'X (Twitter) Signals',
        fields: [
          { key: 'saves', label: 'Bookmarks / Saves', unit: 'count', placeholder: '10' },
          { key: 'micro_yes_replies', label: 'High-Intent DM Replies', unit: 'count', placeholder: '4' },
          { key: 'booked_calls', label: 'Booked Calls', unit: 'count', placeholder: '1' },
        ],
      },
    ],
  },
  email_newsletter: {
    platformJob: 'Email Revenue & Retention',
    shortRole: 'Email Revenue',
    coreSignals: ['Deliverability', 'Open Rate', 'Booked Calls'],
    noiseIgnored: 'List size without opens, clicks, or booked calls.',
    benchmarks: ['Email is where LinkedIn and social attention converts to revenue'],
    logFieldGroups: [
      {
        title: 'Newsletter Signals',
        fields: [
          { key: 'deliverability_pct', label: 'Deliverability (%)', unit: 'pct', placeholder: '98' },
          { key: 'open_rate_pct', label: 'Open Rate (%)', unit: 'pct', placeholder: '48' },
          { key: 'booked_calls', label: 'Booked Calls', unit: 'count', placeholder: '3' },
        ],
      },
    ],
  },
  bulk_sms: {
    platformJob: 'Direct Event & Follow-Up Alerts',
    shortRole: 'SMS Alerts',
    coreSignals: ['Delivery Rate', 'Replies', 'No-Show Recovery'],
    noiseIgnored: 'Unanswered blasts without response tracking.',
    benchmarks: ['Use for time-bound reminders and no-show recovery'],
    logFieldGroups: [
      {
        title: 'SMS Signals',
        fields: [
          { key: 'deliverability_pct', label: 'Delivery Rate (%)', unit: 'pct', placeholder: '99' },
          { key: 'no_shows_recovered', label: 'No-Shows Recovered', unit: 'count', placeholder: '2' },
        ],
      },
    ],
  },
  google_business_profile: {
    platformJob: 'Local Intent & Calls',
    shortRole: 'Local Search',
    coreSignals: ['Profile Clicks', 'Booked Calls'],
    noiseIgnored: 'Raw map views without call or website action.',
    benchmarks: ['Track calls and consultation bookings from local search'],
    logFieldGroups: [
      {
        title: 'Google Business Signals',
        fields: [
          { key: 'profile_visits', label: 'Profile Interactions', unit: 'count', placeholder: '40' },
          { key: 'booked_calls', label: 'Booked Calls', unit: 'count', placeholder: '2' },
        ],
      },
    ],
  },
}
