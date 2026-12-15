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
  thumbnailUrl?: string | null
  isReel?: boolean
  views: number
  likes: number
  comments: number
  shares: number
  engagements: number
}

async function fetchFacebookPostInsights(
  postId: string,
  accessToken: string
): Promise<{ views: number; engagedUsers: number }> {
  const tryFetch = async (metrics: string) => {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(
        postId
      )}/insights?metric=${metrics}&access_token=${encodeURIComponent(accessToken)}`,
      { cache: 'no-store' }
    ).catch(() => null)
    if (!res) return null
    const json = await res.json().catch(() => ({}))
    if (!res.ok || json?.error) return null
    return Array.isArray(json?.data) ? json.data : []
  }

  let rows = await tryFetch('post_media_view,post_impressions_unique,post_engaged_users')
  if (!rows) {
    rows = await tryFetch('post_impressions_unique,post_engaged_users')
  }
  if (!rows) {
    return { views: 0, engagedUsers: 0 }
  }

  let mediaViews = 0
  let impressionsUnique = 0
  let engagedUsers = 0
  for (const m of rows) {
    const val = Number(m?.values?.[0]?.value ?? 0)
    if (m?.name === 'post_media_view') mediaViews = val
    else if (m?.name === 'post_impressions_unique') impressionsUnique = val
    else if (m?.name === 'post_engaged_users') engagedUsers = val
  }
  return { views: Math.max(mediaViews, impressionsUnique), engagedUsers }
}

function normalizeFbText(text?: string | null): string {
  const cleaned = String(text || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N}\s#]/gu, '')
    .trim()
  if (!cleaned || cleaned === 'facebook post' || cleaned === 'facebook reel') return ''
  return cleaned
}

function normalizeFbUrl(url?: string | null): string {
  return String(url || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('?')[0]
    .replace(/\/+$/, '')
}

function extractIdSuffix(id: string): string {
  const s = String(id || '').trim()
  const idx = s.indexOf('_')
  return idx >= 0 ? s.slice(idx + 1) : s
}

function isSameFbPost(a: FacebookPostSummary, b: FacebookPostSummary): boolean {
  if (a.id === b.id) return true
  const sufA = extractIdSuffix(a.id)
  const sufB = extractIdSuffix(b.id)
  if (sufA && sufB && sufA === sufB) return true

  const urlA = normalizeFbUrl(a.permalinkUrl)
  const urlB = normalizeFbUrl(b.permalinkUrl)
  if (urlA && urlB && urlA === urlB) return true

  const tA = new Date(a.createdTime).getTime() || 0
  const tB = new Date(b.createdTime).getTime() || 0
  const diffMs = Math.abs(tA - tB)

  const txtA = normalizeFbText(a.message)
  const txtB = normalizeFbText(b.message)
  if (txtA && txtB && diffMs <= 24 * 60 * 60 * 1000) {
    if (
      txtA === txtB ||
      (txtA.length >= 24 && txtB.startsWith(txtA)) ||
      (txtB.length >= 24 && txtA.startsWith(txtB))
    ) {
      return true
    }
  }

  if (!txtA && !txtB && a.createdTime.slice(0, 10) === b.createdTime.slice(0, 10)) {
    const sameThumb =
      Boolean(a.thumbnailUrl && b.thumbnailUrl) && a.thumbnailUrl === b.thumbnailUrl
    const sameMetricsWithZeroViews =
      a.likes === b.likes &&
      a.comments === b.comments &&
      (a.views === 0 || b.views === 0)
    if (diffMs <= 15 * 60 * 1000 || sameThumb || sameMetricsWithZeroViews) {
      return true
    }
  }

  return false
}

function mergeFbPost(
  target: FacebookPostSummary,
  incoming: FacebookPostSummary
): FacebookPostSummary {
  const targetIsGeneric = !normalizeFbText(target.message)
  const incomingIsGeneric = !normalizeFbText(incoming.message)
  const message =
    targetIsGeneric && !incomingIsGeneric ? incoming.message : target.message

  const likes = Math.max(target.likes, incoming.likes)
  const comments = Math.max(target.comments, incoming.comments)
  const shares = Math.max(target.shares, incoming.shares)

  return {
    id: target.id,
    message,
    createdTime: target.createdTime || incoming.createdTime,
    permalinkUrl:
      incoming.isReel && incoming.permalinkUrl
        ? incoming.permalinkUrl
        : target.permalinkUrl || incoming.permalinkUrl,
    thumbnailUrl: target.thumbnailUrl || incoming.thumbnailUrl,
    isReel: Boolean(target.isReel || incoming.isReel),
    views: Math.max(target.views, incoming.views),
    likes,
    comments,
    shares,
    engagements: Math.max(
      target.engagements,
      incoming.engagements,
      likes + comments + shares
    ),
  }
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
  const postsUrl = `${graphBase}/posts?fields=id,message,created_time,permalink_url,full_picture,shares,likes.summary(true),comments.summary(true)&limit=20&access_token=${encodeURIComponent(
    accessToken
  )}`
  const reelsUrl = `${graphBase}/video_reels?fields=id,description,created_time,permalink_url,picture,views,likes.summary(true),comments.summary(true)&limit=10&access_token=${encodeURIComponent(
    accessToken
  )}`
  const primaryInsightsUrl = `${graphBase}/insights?metric=page_media_view,page_post_engagements,page_views_total&period=day&since=${sinceSec}&until=${nowSec}&access_token=${encodeURIComponent(
    accessToken
  )}`
  const messagingInsightsUrl = `${graphBase}/insights?metric=page_messages_new_conversations_unique&period=day&since=${sinceSec}&until=${nowSec}&access_token=${encodeURIComponent(
    accessToken
  )}`

  const [profileRes, postsRes, reelsRes, primaryInsightsRes, messagingRes] = await Promise.all([
    fetch(profileUrl, { cache: 'no-store' }),
    fetch(postsUrl, { cache: 'no-store' }),
    fetch(reelsUrl, { cache: 'no-store' }).catch(() => null),
    fetch(primaryInsightsUrl, { cache: 'no-store' }).catch(() => null),
    fetch(messagingInsightsUrl, { cache: 'no-store' }).catch(() => null),
  ])

  const [profileJson, postsJson, reelsJson, primaryInsightsJson, messagingJson] = await Promise.all([
    profileRes.json().catch(() => ({})),
    postsRes.json().catch(() => ({})),
    reelsRes ? reelsRes.json().catch(() => ({})) : Promise.resolve({}),
    primaryInsightsRes ? primaryInsightsRes.json().catch(() => ({})) : Promise.resolve({}),
    messagingRes ? messagingRes.json().catch(() => ({})) : Promise.resolve({}),
  ])

  let insightsJson = primaryInsightsJson
  if (insightsJson?.error) {
    const fallbackRes = await fetch(
      `${graphBase}/insights?metric=page_impressions_unique,page_post_engagements,page_views_total&period=day&since=${sinceSec}&until=${nowSec}&access_token=${encodeURIComponent(
        accessToken
      )}`,
      { cache: 'no-store' }
    ).catch(() => null)
    const fallbackJson = fallbackRes ? await fallbackRes.json().catch(() => ({})) : {}
    if (!fallbackJson?.error) {
      insightsJson = fallbackJson
    } else {
      const minimalRes = await fetch(
        `${graphBase}/insights?metric=page_post_engagements&period=day&since=${sinceSec}&until=${nowSec}&access_token=${encodeURIComponent(
          accessToken
        )}`,
        { cache: 'no-store' }
      ).catch(() => null)
      const minimalJson = minimalRes ? await minimalRes.json().catch(() => ({})) : {}
      if (!minimalJson?.error) {
        insightsJson = minimalJson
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
  const rawReels: any[] = Array.isArray(reelsJson?.data) ? reelsJson.data : []

  // Fetch per-post insights safely for latest 8 posts
  const perPostInsights = await Promise.all(
    rawPosts.slice(0, 8).map((p) => fetchFacebookPostInsights(String(p.id || ''), accessToken))
  )

  const dedupedPosts: FacebookPostSummary[] = []
  const upsertFbPost = (candidate: FacebookPostSummary) => {
    const matchIdx = dedupedPosts.findIndex((existing) =>
      isSameFbPost(existing, candidate)
    )
    if (matchIdx >= 0) {
      dedupedPosts[matchIdx] = mergeFbPost(dedupedPosts[matchIdx], candidate)
    } else {
      dedupedPosts.push(candidate)
    }
  }

  rawPosts.forEach((p, idx) => {
    const id = String(p.id || '')
    if (!id) return
    const likes = Number(p?.likes?.summary?.total_count || 0)
    const comments = Number(p?.comments?.summary?.total_count || 0)
    const shares = Number(p?.shares?.count || 0)
    const postIns = perPostInsights[idx] || { views: 0, engagedUsers: 0 }
    upsertFbPost({
      id,
      message: String(p.message || 'Facebook Post').slice(0, 120),
      createdTime: p.created_time ? String(p.created_time) : new Date().toISOString(),
      permalinkUrl: p.permalink_url || null,
      thumbnailUrl: p.full_picture || null,
      isReel: false,
      views: postIns.views,
      likes,
      comments,
      shares,
      engagements: Math.max(likes + comments + shares, postIns.engagedUsers),
    })
  })

  for (const r of rawReels) {
    const id = String(r.id || '')
    if (!id) continue
    const likes = Number(r?.likes?.summary?.total_count || 0)
    const comments = Number(r?.comments?.summary?.total_count || 0)
    const reelViews = Number(r.views || 0)
    upsertFbPost({
      id,
      message: String(r.description || 'Facebook Reel').slice(0, 120),
      createdTime: r.created_time ? String(r.created_time) : new Date().toISOString(),
      permalinkUrl: r.permalink_url || null,
      thumbnailUrl: r.picture || null,
      isReel: true,
      views: reelViews,
      likes,
      comments,
      shares: 0,
      engagements: likes + comments,
    })
  }

  const posts = dedupedPosts.sort(
    (a, b) =>
      (new Date(b.createdTime).getTime() || 0) -
      (new Date(a.createdTime).getTime() || 0)
  )

  const reachByDay = new Map<string, number>()
  const engagementsByDay = new Map<string, number>()
  let totalAccountMediaViews = 0
  let totalPageEngagements = 0
  let totalPageViews = 0

  const insightsRows: any[] = Array.isArray(insightsJson?.data) ? insightsJson.data : []
  for (const metric of insightsRows) {
    const name = String(metric?.name || '')
    const values = Array.isArray(metric?.values) ? metric.values : []
    for (const v of values) {
      const val = Number(v?.value || 0)
      const day = v?.end_time ? String(v.end_time).slice(0, 10) : ''
      if (
        name === 'page_media_view' ||
        name === 'page_impressions_unique' ||
        name === 'page_impressions'
      ) {
        totalAccountMediaViews += val
        if (day) reachByDay.set(day, (reachByDay.get(day) || 0) + val)
      } else if (name === 'page_post_engagements') {
        totalPageEngagements += val
        if (day) engagementsByDay.set(day, (engagementsByDay.get(day) || 0) + val)
      } else if (name === 'page_views_total') {
        totalPageViews += val
      }
    }
  }

  let messagingConversations = 0
  const msgRows: any[] = Array.isArray(messagingJson?.data) ? messagingJson.data : []
  for (const metric of msgRows) {
    const values = Array.isArray(metric?.values) ? metric.values : []
    for (const v of values) {
      messagingConversations += Number(v?.value || 0)
    }
  }

  const postTotals = posts.reduce(
    (acc, item) => {
      acc.views += item.views
      acc.likes += item.likes
      acc.comments += item.comments
      acc.shares += item.shares
      acc.engagements += item.engagements
      return acc
    },
    { views: 0, likes: 0, comments: 0, shares: 0, engagements: 0 }
  )

  const totalViews = Math.max(totalAccountMediaViews, postTotals.views)
  const totalReach = Math.max(totalAccountMediaViews, totalViews)
  const combinedEngagements = Math.max(postTotals.engagements, totalPageEngagements)

  let syncedDays = 0
  if (persistToMetrics) {
    const today = new Date().toISOString().slice(0, 10)
    const nowIso = new Date().toISOString()

    const byDate = new Map<
      string,
      { reach: number; engagements: number; likes: number; comments: number; shares: number }
    >()
    const ensureDay = (day: string) => {
      const existing = byDate.get(day)
      if (existing) return existing
      const created = { reach: 0, engagements: 0, likes: 0, comments: 0, shares: 0 }
      byDate.set(day, created)
      return created
    }

    for (const [day, dayReach] of reachByDay.entries()) {
      ensureDay(day).reach += dayReach
    }
    for (const [day, dayEng] of engagementsByDay.entries()) {
      ensureDay(day).engagements += dayEng
    }
    for (const item of posts) {
      const day = item.createdTime.slice(0, 10)
      if (!day) continue
      const cur = ensureDay(day)
      cur.reach = Math.max(cur.reach, item.views)
      cur.engagements = Math.max(cur.engagements, item.engagements)
      cur.likes += item.likes
      cur.comments += item.comments
      cur.shares += item.shares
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

      const latestDay = dates[dates.length - 1]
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
            ...(day === latestDay && messagingConversations > 0
              ? { story_replies_dms: messagingConversations }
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
    warning: insightsJson?.error?.message || postsErr || null,
    analytics: {
      views: totalViews,
      reach: totalReach,
      pageViews: totalPageViews,
      pageEngagements: totalPageEngagements,
      messagingConversations,
      likes: postTotals.likes,
      comments: postTotals.comments,
      shares: postTotals.shares,
      engagements: combinedEngagements,
      postsAnalyzed: posts.length,
      recentPosts: posts.slice(0, 8),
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
