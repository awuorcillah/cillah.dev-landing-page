import { NextRequest, NextResponse } from 'next/server'
import {
  resolveMarketingAuth,
  getServiceRoleClient,
  isMissingTableError,
} from '@/lib/marketing-auth'
import { decryptToken } from '@/lib/social-crypto'

interface InstagramMediaSummary {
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
}

function sumMetricData(metric: any): { total: number; byDay: Map<string, number> } {
  const byDay = new Map<string, number>()
  let total = 0
  if (typeof metric?.total_value?.value === 'number') {
    total = Number(metric.total_value.value || 0)
  }
  if (Array.isArray(metric?.values)) {
    let valSum = 0
    for (const v of metric.values) {
      const val = Number(v?.value || 0)
      valSum += val
      const day = v?.end_time ? String(v.end_time).slice(0, 10) : ''
      if (day) byDay.set(day, (byDay.get(day) || 0) + val)
    }
    if (total === 0) total = valSum
  }
  return { total, byDay }
}

async function fetchMediaItemInsights(
  mediaGraphRoot: string,
  mediaId: string,
  accessToken: string
): Promise<{ views: number; reach: number; saves: number; shares: number }> {
  const tryFetch = async (metrics: string) => {
    const res = await fetch(
      `${mediaGraphRoot}/${encodeURIComponent(mediaId)}/insights?metric=${metrics}&access_token=${encodeURIComponent(
        accessToken
      )}`,
      { cache: 'no-store' }
    ).catch(() => null)
    if (!res) return null
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json?.error) return null
    return Array.isArray(json?.data) ? json.data : []
  }

  let rows = await tryFetch('views,reach,saved,shares')
  if (!rows) {
    rows = await tryFetch('reach,saved,shares')
  }
  if (!rows) {
    return { views: 0, reach: 0, saves: 0, shares: 0 }
  }

  let views = 0
  let reach = 0
  let saves = 0
  let shares = 0
  for (const m of rows) {
    const val = Number(m?.values?.[0]?.value ?? m?.total_value?.value ?? 0)
    if (m?.name === 'views') views = val
    else if (m?.name === 'reach') reach = val
    else if (m?.name === 'saved') saves = val
    else if (m?.name === 'shares') shares = val
  }
  return { views, reach, saves, shares }
}

async function fetchLiveInstagramInsights(orgSlug: string, persistToMetrics: boolean) {
  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase
  const { data: conn, error: connError } = await db
    .from('marketing_social_connections')
    .select('*')
    .eq('organization_slug', orgSlug)
    .eq('channel', 'instagram')
    .eq('status', 'connected')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (connError) {
    if (isMissingTableError(connError)) {
      return NextResponse.json({ connected: false, analytics: null, schema_pending: true })
    }
    return NextResponse.json({ error: connError.message }, { status: 500 })
  }

  if (!conn) {
    return NextResponse.json({
      connected: false,
      analytics: null,
      message: 'Connect an Instagram account in Connected Accounts to stream live Instagram Insights.',
    })
  }

  const accessToken = decryptToken(conn.access_token_enc)
  if (!accessToken) {
    return NextResponse.json(
      {
        connected: true,
        analytics: null,
        error: 'Instagram OAuth token expired or unreadable. Please reconnect Instagram in Connected Accounts.',
      },
      { status: 401 }
    )
  }

  const meta = (conn.metadata || {}) as Record<string, any>
  const isDirectIgLogin = meta.auth_method === 'instagram_login'
  const igUserId = String(meta.ig_user_id || conn.account_id)
  const mediaGraphRoot = isDirectIgLogin
    ? 'https://graph.instagram.com/v21.0'
    : 'https://graph.facebook.com/v21.0'
  const graphBase = isDirectIgLogin
    ? 'https://graph.instagram.com/v21.0/me'
    : `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}`

  const nowSec = Math.floor(Date.now() / 1000)
  const sinceSec = nowSec - 28 * 24 * 60 * 60

  const profileUrl = `${graphBase}?fields=id,username,name,followers_count,follows_count,media_count,profile_picture_url&access_token=${encodeURIComponent(
    accessToken
  )}`
  const mediaUrl = `${graphBase}/media?fields=id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp,like_count,comments_count&limit=20&access_token=${encodeURIComponent(
    accessToken
  )}`
  const reachInsightsUrl = `${graphBase}/insights?metric=reach&period=day&since=${sinceSec}&until=${nowSec}&access_token=${encodeURIComponent(
    accessToken
  )}`
  const totalValueInsightsUrl = `${graphBase}/insights?metric=profile_views,views&metric_type=total_value&period=day&since=${sinceSec}&until=${nowSec}&access_token=${encodeURIComponent(
    accessToken
  )}`

  const [profileRes, mediaRes, reachInsightsRes, totalValueRes] = await Promise.all([
    fetch(profileUrl, { cache: 'no-store' }),
    fetch(mediaUrl, { cache: 'no-store' }),
    fetch(reachInsightsUrl, { cache: 'no-store' }).catch(() => null),
    fetch(totalValueInsightsUrl, { cache: 'no-store' }).catch(() => null),
  ])

  const [profileJson, mediaJson, reachInsightsJson, totalValueJson] = await Promise.all([
    profileRes.json().catch(() => ({})),
    mediaRes.json().catch(() => ({})),
    reachInsightsRes ? reachInsightsRes.json().catch(() => ({})) : Promise.resolve({}),
    totalValueRes ? totalValueRes.json().catch(() => ({})) : Promise.resolve({}),
  ])

  const profileErr = profileJson?.error?.message || null
  const mediaErr = mediaJson?.error?.message || null

  if (!profileRes.ok && !mediaRes.ok) {
    return NextResponse.json({
      connected: true,
      profile: {
        id: igUserId,
        displayName: conn.account_name,
        username: conn.account_handle || null,
        avatarUrl: conn.account_avatar_url || null,
        followerCount: 0,
        followsCount: 0,
        mediaCount: 0,
      },
      analytics: null,
      error:
        profileErr ||
        mediaErr ||
        'Instagram permissions could not be read. Reconnect Instagram to refresh permissions.',
    })
  }

  const profile = {
    id: String(profileJson.id || igUserId),
    displayName: String(profileJson.name || conn.account_name || 'Instagram'),
    username: profileJson.username
      ? `@${String(profileJson.username).replace(/^@/, '')}`
      : conn.account_handle || null,
    avatarUrl: profileJson.profile_picture_url || conn.account_avatar_url || null,
    followerCount: Number(profileJson.followers_count || 0),
    followsCount: Number(profileJson.follows_count || 0),
    mediaCount: Number(profileJson.media_count || 0),
  }

  const rawMedia: any[] = Array.isArray(mediaJson?.data) ? mediaJson.data : []

  // Fetch per-media insights safely for up to latest 10 items
  const perMediaInsights = await Promise.all(
    rawMedia.slice(0, 10).map((m) =>
      fetchMediaItemInsights(mediaGraphRoot, String(m.id || ''), accessToken)
    )
  )

  const media: InstagramMediaSummary[] = rawMedia.map((m, i) => {
    const likes = Number(m.like_count || 0)
    const comments = Number(m.comments_count || 0)
    const itemIns = perMediaInsights[i] || { views: 0, reach: 0, saves: 0, shares: 0 }
    return {
      id: String(m.id || ''),
      caption: String(m.caption || 'Instagram Post').slice(0, 120),
      mediaType: String(m.media_type || 'IMAGE'),
      mediaProductType: m.media_product_type ? String(m.media_product_type) : null,
      thumbnailUrl: m.thumbnail_url || (m.media_type === 'IMAGE' ? m.media_url : null) || null,
      timestamp: m.timestamp ? String(m.timestamp) : new Date().toISOString(),
      permalink: m.permalink || null,
      views: itemIns.views,
      reach: itemIns.reach,
      shares: itemIns.shares,
      saves: itemIns.saves,
      likes,
      comments,
      engagements: likes + comments + itemIns.shares + itemIns.saves,
    }
  })

  let reachByDay = new Map<string, number>()
  let accountReach = 0
  const insightsRows: any[] = Array.isArray(reachInsightsJson?.data) ? reachInsightsJson.data : []
  for (const metric of insightsRows) {
    if (metric?.name === 'reach') {
      const parsed = sumMetricData(metric)
      accountReach += parsed.total
      reachByDay = parsed.byDay
    }
  }

  let accountViews = 0
  let accountProfileViews = 0
  const totalValRows: any[] = Array.isArray(totalValueJson?.data) ? totalValueJson.data : []
  for (const metric of totalValRows) {
    if (metric?.name === 'views') {
      accountViews += sumMetricData(metric).total
    } else if (metric?.name === 'profile_views') {
      accountProfileViews += sumMetricData(metric).total
    }
  }

  const totals = media.reduce(
    (acc, item) => {
      acc.views += item.views
      acc.reach += item.reach
      acc.shares += item.shares
      acc.saves += item.saves
      acc.likes += item.likes
      acc.comments += item.comments
      acc.engagements += item.engagements
      return acc
    },
    { views: 0, reach: 0, shares: 0, saves: 0, likes: 0, comments: 0, engagements: 0 }
  )

  const totalViews = Math.max(accountViews, totals.views)
  const totalReach = accountReach > 0 ? accountReach : totals.reach

  let syncedDays = 0
  if (persistToMetrics) {
    const today = new Date().toISOString().slice(0, 10)
    const nowIso = new Date().toISOString()

    const byDate = new Map<
      string,
      {
        reach: number
        views: number
        engagements: number
        shares: number
        saves: number
        likes: number
        comments: number
      }
    >()

    const ensureDay = (day: string) => {
      const existing = byDate.get(day)
      if (existing) return existing
      const created = {
        reach: 0,
        views: 0,
        engagements: 0,
        shares: 0,
        saves: 0,
        likes: 0,
        comments: 0,
      }
      byDate.set(day, created)
      return created
    }

    for (const [day, dayReach] of reachByDay.entries()) {
      ensureDay(day).reach += dayReach
    }
    for (const item of media) {
      const day = item.timestamp.slice(0, 10)
      if (!day) continue
      const cur = ensureDay(day)
      cur.views += item.views
      cur.engagements += item.engagements
      cur.shares += item.shares
      cur.saves += item.saves
      cur.likes += item.likes
      cur.comments += item.comments
    }

    if (accountProfileViews > 0 || accountViews > 0) {
      const curToday = ensureDay(today)
      curToday.views = Math.max(curToday.views, accountViews > totals.views ? accountViews - totals.views : 0)
    }

    if (byDate.size === 0 && (profile.followerCount > 0 || profile.mediaCount > 0)) {
      byDate.set(today, {
        reach: totalReach,
        views: totalViews,
        engagements: totals.engagements,
        shares: totals.shares,
        saves: totals.saves,
        likes: totals.likes,
        comments: totals.comments,
      })
    }

    const dates = Array.from(byDate.keys()).sort()
    if (dates.length > 0) {
      await db
        .from('marketing_channel_metrics')
        .delete()
        .eq('organization_slug', orgSlug)
        .eq('channel', 'instagram')
        .eq('source', 'api_sync')
        .is('post_id', null)
        .gte('metric_date', dates[0])
        .lte('metric_date', dates[dates.length - 1])

      const latestDay = dates[dates.length - 1]
      const rows = dates.map((day) => {
        const stats = byDate.get(day)!
        const effectiveReach = Math.max(stats.reach, stats.views)
        return {
          organization_slug: orgSlug,
          channel: 'instagram',
          metric_date: day,
          post_id: null,
          impressions: Math.max(stats.views, effectiveReach),
          reach: effectiveReach,
          engagements: stats.engagements,
          clicks: 0,
          leads_generated: 0,
          conversions: 0,
          spend_kes: 0,
          source: 'api_sync',
          signal_metrics: {
            shares: stats.shares,
            saves: stats.saves,
            vanity_likes: stats.likes,
            vanity_comments: stats.comments,
            ...(day === latestDay && accountProfileViews > 0
              ? { profile_visits: accountProfileViews }
              : {}),
            ...(profile.followerCount > 0 && day === latestDay
              ? { follower_count_snapshot: profile.followerCount }
              : {}),
          },
          updated_at: nowIso,
        }
      })

      const { error: insertErr } = await db.from('marketing_channel_metrics').insert(rows)
      if (!insertErr) syncedDays = rows.length
    }
  }

  return NextResponse.json({
    connected: true,
    syncedAt: new Date().toISOString(),
    syncedDays,
    profile,
    warning: reachInsightsJson?.error?.message || mediaErr || null,
    analytics: {
      views: totalViews,
      reach: totalReach,
      shares: totals.shares,
      saves: totals.saves,
      profileViews: accountProfileViews,
      likes: totals.likes,
      comments: totals.comments,
      engagements: totals.engagements,
      postsAnalyzed: media.length,
      recentMedia: media.slice(0, 8),
    },
  })
}

export async function GET(request: NextRequest) {
  try {
    const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'
    const sync = request.nextUrl.searchParams.get('sync') === 'true'
    return await fetchLiveInstagramInsights(orgSlug, sync)
  } catch (err: any) {
    console.error('[Instagram Insights GET Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to fetch Instagram Insights.' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const orgSlug = String(body.organization_slug || 'cillah-dev')
    return await fetchLiveInstagramInsights(orgSlug, true)
  } catch (err: any) {
    console.error('[Instagram Insights Sync Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to sync Instagram Insights.' },
      { status: 500 }
    )
  }
}
