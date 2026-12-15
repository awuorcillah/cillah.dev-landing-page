import { NextRequest, NextResponse } from 'next/server'
import {
  resolveMarketingAuth,
  getServiceRoleClient,
  isMissingTableError,
} from '@/lib/marketing-auth'
import { decryptToken } from '@/lib/social-crypto'

interface FacebookPostSummary {
  id: string
  message: string
  createdTime: string
  permalinkUrl?: string | null
  likes: number
  comments: number
  shares: number
  engagements: number
}

async function fetchLiveFacebookInsights(orgSlug: string, persistToMetrics: boolean) {
  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase
  const { data: conn, error: connError } = await db
    .from('marketing_social_connections')
    .select('*')
    .eq('organization_slug', orgSlug)
    .eq('channel', 'facebook')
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
      message: 'Connect a Facebook Page in Connected Accounts to stream live Facebook Page Insights.',
    })
  }

  const accessToken = decryptToken(conn.access_token_enc)
  if (!accessToken) {
    return NextResponse.json(
      {
        connected: true,
        analytics: null,
        error: 'Facebook Page token expired or unreadable. Please reconnect Facebook Page in Connected Accounts.',
      },
      { status: 401 }
    )
  }

  const meta = (conn.metadata || {}) as Record<string, any>
  const pageId = String(meta.fb_page_id || conn.account_id)
  const graphBase = `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}`

  const nowSec = Math.floor(Date.now() / 1000)
  const sinceSec = nowSec - 28 * 24 * 60 * 60

  const profileUrl = `${graphBase}?fields=id,name,fan_count,followers_count,picture{url}&access_token=${encodeURIComponent(
    accessToken
  )}`
  const postsUrl = `${graphBase}/posts?fields=id,message,created_time,permalink_url,shares,likes.summary(true),comments.summary(true)&limit=20&access_token=${encodeURIComponent(
    accessToken
  )}`
  const primaryInsightsUrl = `${graphBase}/insights?metric=page_impressions_unique,page_post_engagements,page_views_total&period=day&since=${sinceSec}&until=${nowSec}&access_token=${encodeURIComponent(
    accessToken
  )}`

  const [profileRes, postsRes, primaryInsightsRes] = await Promise.all([
    fetch(profileUrl, { cache: 'no-store' }),
    fetch(postsUrl, { cache: 'no-store' }),
    fetch(primaryInsightsUrl, { cache: 'no-store' }).catch(() => null),
  ])

  const [profileJson, postsJson, primaryInsightsJson] = await Promise.all([
    profileRes.json().catch(() => ({})),
    postsRes.json().catch(() => ({})),
    primaryInsightsRes ? primaryInsightsRes.json().catch(() => ({})) : Promise.resolve({}),
  ])

  let insightsJson = primaryInsightsJson
  if (insightsJson?.error) {
    const fallbackInsightsRes = await fetch(
      `${graphBase}/insights?metric=page_impressions,page_post_engagements&period=day&since=${sinceSec}&until=${nowSec}&access_token=${encodeURIComponent(
        accessToken
      )}`,
      { cache: 'no-store' }
    ).catch(() => null)
    if (fallbackInsightsRes) {
      const fbJson = await fallbackInsightsRes.json().catch(() => ({}))
      if (!fbJson?.error) {
        insightsJson = fbJson
      }
    }
  }

  const profileErr = profileJson?.error?.message || null
  const postsErr = postsJson?.error?.message || null

  if (!profileRes.ok && !postsRes.ok) {
    return NextResponse.json({
      connected: true,
      profile: {
        id: pageId,
        name: conn.account_name || 'Facebook Page',
        avatarUrl: conn.account_avatar_url || null,
        fanCount: 0,
        followersCount: 0,
      },
      analytics: null,
      error:
        profileErr ||
        postsErr ||
        'Facebook Page permissions could not be read. Reconnect Facebook Page to refresh permissions.',
    })
  }

  const profile = {
    id: String(profileJson.id || pageId),
    name: String(profileJson.name || conn.account_name || 'Facebook Page'),
    avatarUrl: profileJson?.picture?.data?.url || conn.account_avatar_url || null,
    fanCount: Number(profileJson.fan_count || 0),
    followersCount: Number(profileJson.followers_count || profileJson.fan_count || 0),
  }

  const rawPosts: any[] = Array.isArray(postsJson?.data) ? postsJson.data : []
  const posts: FacebookPostSummary[] = rawPosts.map((p) => {
    const likes = Number(p?.likes?.summary?.total_count || 0)
    const comments = Number(p?.comments?.summary?.total_count || 0)
    const shares = Number(p?.shares?.count || 0)
    return {
      id: String(p.id || ''),
      message: String(p.message || 'Facebook Post').slice(0, 120),
      createdTime: p.created_time ? String(p.created_time) : new Date().toISOString(),
      permalinkUrl: p.permalink_url || null,
      likes,
      comments,
      shares,
      engagements: likes + comments + shares,
    }
  })

  const reachByDay = new Map<string, number>()
  const engagementsByDay = new Map<string, number>()
  let totalReach = 0
  let totalPageEngagements = 0
  let totalPageViews = 0

  const insightsRows: any[] = Array.isArray(insightsJson?.data) ? insightsJson.data : []
  for (const metric of insightsRows) {
    const name = String(metric?.name || '')
    const values = Array.isArray(metric?.values) ? metric.values : []
    for (const v of values) {
      const val = Number(v?.value || 0)
      const day = v?.end_time ? String(v.end_time).slice(0, 10) : ''
      if (name === 'page_impressions_unique' || name === 'page_impressions') {
        totalReach += val
        if (day) reachByDay.set(day, (reachByDay.get(day) || 0) + val)
      } else if (name === 'page_post_engagements') {
        totalPageEngagements += val
        if (day) engagementsByDay.set(day, (engagementsByDay.get(day) || 0) + val)
      } else if (name === 'page_views_total') {
        totalPageViews += val
      }
    }
  }

  const postTotals = posts.reduce(
    (acc, item) => {
      acc.likes += item.likes
      acc.comments += item.comments
      acc.shares += item.shares
      acc.engagements += item.engagements
      return acc
    },
    { likes: 0, comments: 0, shares: 0, engagements: 0 }
  )

  const combinedEngagements = Math.max(postTotals.engagements, totalPageEngagements)

  let syncedDays = 0
  if (persistToMetrics) {
    const today = new Date().toISOString().slice(0, 10)
    const nowIso = new Date().toISOString()

    const byDate = new Map<string, { reach: number; engagements: number; likes: number; comments: number; shares: number }>()
    for (const [day, dayReach] of reachByDay.entries()) {
      const cur = byDate.get(day) || { reach: 0, engagements: 0, likes: 0, comments: 0, shares: 0 }
      cur.reach += dayReach
      byDate.set(day, cur)
    }
    for (const [day, dayEng] of engagementsByDay.entries()) {
      const cur = byDate.get(day) || { reach: 0, engagements: 0, likes: 0, comments: 0, shares: 0 }
      cur.engagements += dayEng
      byDate.set(day, cur)
    }
    for (const item of posts) {
      const day = item.createdTime.slice(0, 10)
      if (!day) continue
      const cur = byDate.get(day) || { reach: 0, engagements: 0, likes: 0, comments: 0, shares: 0 }
      cur.engagements = Math.max(cur.engagements, item.engagements)
      cur.likes += item.likes
      cur.comments += item.comments
      cur.shares += item.shares
      byDate.set(day, cur)
    }

    if (byDate.size === 0 && (profile.followersCount > 0 || posts.length > 0)) {
      byDate.set(today, {
        reach: totalReach,
        engagements: combinedEngagements,
        likes: postTotals.likes,
        comments: postTotals.comments,
        shares: postTotals.shares,
      })
    }

    const dates = Array.from(byDate.keys()).sort()
    if (dates.length > 0) {
      await db
        .from('marketing_channel_metrics')
        .delete()
        .eq('organization_slug', orgSlug)
        .eq('channel', 'facebook')
        .eq('source', 'api_sync')
        .is('post_id', null)
        .gte('metric_date', dates[0])
        .lte('metric_date', dates[dates.length - 1])

      const rows = dates.map((day) => {
        const stats = byDate.get(day)!
        return {
          organization_slug: orgSlug,
          channel: 'facebook',
          metric_date: day,
          post_id: null,
          impressions: stats.reach,
          reach: stats.reach,
          engagements: stats.engagements,
          clicks: 0,
          leads_generated: 0,
          conversions: 0,
          spend_kes: 0,
          source: 'api_sync',
          signal_metrics: {
            shares: stats.shares,
            vanity_likes: stats.likes,
            vanity_comments: stats.comments,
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
    warning: insightsJson?.error?.message || postsErr || null,
    analytics: {
      reach: totalReach,
      pageViews: totalPageViews,
      pageEngagements: totalPageEngagements,
      likes: postTotals.likes,
      comments: postTotals.comments,
      shares: postTotals.shares,
      engagements: combinedEngagements,
      postsAnalyzed: posts.length,
      recentPosts: posts.slice(0, 5),
    },
  })
}

export async function GET(request: NextRequest) {
  try {
    const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'
    const sync = request.nextUrl.searchParams.get('sync') === 'true'
    return await fetchLiveFacebookInsights(orgSlug, sync)
  } catch (err: any) {
    console.error('[Facebook Insights GET Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to fetch Facebook Page Insights.' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const orgSlug = String(body.organization_slug || 'cillah-dev')
    return await fetchLiveFacebookInsights(orgSlug, true)
  } catch (err: any) {
    console.error('[Facebook Insights Sync Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to sync Facebook Page Insights.' },
      { status: 500 }
    )
  }
}
