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
  timestamp: string
  permalink?: string | null
  likes: number
  comments: number
  engagements: number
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
  const graphBase = isDirectIgLogin
    ? 'https://graph.instagram.com/v21.0/me'
    : `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}`

  const nowSec = Math.floor(Date.now() / 1000)
  const sinceSec = nowSec - 28 * 24 * 60 * 60

  const profileUrl = `${graphBase}?fields=id,username,name,followers_count,follows_count,media_count,profile_picture_url&access_token=${encodeURIComponent(
    accessToken
  )}`
  const mediaUrl = `${graphBase}/media?fields=id,caption,media_type,permalink,timestamp,like_count,comments_count&limit=20&access_token=${encodeURIComponent(
    accessToken
  )}`
  const insightsUrl = `${graphBase}/insights?metric=reach&period=day&since=${sinceSec}&until=${nowSec}&access_token=${encodeURIComponent(
    accessToken
  )}`

  const [profileRes, mediaRes, insightsRes] = await Promise.all([
    fetch(profileUrl, { cache: 'no-store' }),
    fetch(mediaUrl, { cache: 'no-store' }),
    fetch(insightsUrl, { cache: 'no-store' }).catch(() => null),
  ])

  const [profileJson, mediaJson, insightsJson] = await Promise.all([
    profileRes.json().catch(() => ({})),
    mediaRes.json().catch(() => ({})),
    insightsRes ? insightsRes.json().catch(() => ({})) : Promise.resolve({}),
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
  const media: InstagramMediaSummary[] = rawMedia.map((m) => {
    const likes = Number(m.like_count || 0)
    const comments = Number(m.comments_count || 0)
    return {
      id: String(m.id || ''),
      caption: String(m.caption || 'Instagram Post').slice(0, 120),
      mediaType: String(m.media_type || 'IMAGE'),
      timestamp: m.timestamp ? String(m.timestamp) : new Date().toISOString(),
      permalink: m.permalink || null,
      likes,
      comments,
      engagements: likes + comments,
    }
  })

  const reachByDay = new Map<string, number>()
  let totalReach = 0
  const insightsRows: any[] = Array.isArray(insightsJson?.data) ? insightsJson.data : []
  for (const metric of insightsRows) {
    if (metric?.name === 'reach' && Array.isArray(metric?.values)) {
      for (const v of metric.values) {
        const val = Number(v?.value || 0)
        totalReach += val
        const day = v?.end_time ? String(v.end_time).slice(0, 10) : ''
        if (day) {
          reachByDay.set(day, (reachByDay.get(day) || 0) + val)
        }
      }
    }
  }

  const totals = media.reduce(
    (acc, item) => {
      acc.likes += item.likes
      acc.comments += item.comments
      acc.engagements += item.engagements
      return acc
    },
    { likes: 0, comments: 0, engagements: 0 }
  )

  let syncedDays = 0
  if (persistToMetrics) {
    const today = new Date().toISOString().slice(0, 10)
    const nowIso = new Date().toISOString()

    const byDate = new Map<string, { reach: number; engagements: number; likes: number; comments: number }>()
    for (const [day, dayReach] of reachByDay.entries()) {
      const cur = byDate.get(day) || { reach: 0, engagements: 0, likes: 0, comments: 0 }
      cur.reach += dayReach
      byDate.set(day, cur)
    }
    for (const item of media) {
      const day = item.timestamp.slice(0, 10)
      if (!day) continue
      const cur = byDate.get(day) || { reach: 0, engagements: 0, likes: 0, comments: 0 }
      cur.engagements += item.engagements
      cur.likes += item.likes
      cur.comments += item.comments
      byDate.set(day, cur)
    }

    if (byDate.size === 0 && (profile.followerCount > 0 || profile.mediaCount > 0)) {
      byDate.set(today, {
        reach: totalReach,
        engagements: totals.engagements,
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

      const rows = dates.map((day) => {
        const stats = byDate.get(day)!
        return {
          organization_slug: orgSlug,
          channel: 'instagram',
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
            vanity_likes: stats.likes,
            vanity_comments: stats.comments,
            ...(profile.followerCount > 0 && day === dates[dates.length - 1]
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
    warning: insightsJson?.error?.message || mediaErr || null,
    analytics: {
      reach: totalReach,
      likes: totals.likes,
      comments: totals.comments,
      engagements: totals.engagements,
      postsAnalyzed: media.length,
      recentMedia: media.slice(0, 5),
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
