import { NextRequest, NextResponse } from 'next/server'
import {
  resolveMarketingAuth,
  getServiceRoleClient,
  isMissingTableError,
} from '@/lib/marketing-auth'
import {
  refreshYouTubeAccessToken,
  type SocialConnectionRow,
} from '@/lib/social-publishers'

interface YouTubeDailyRow {
  date: string
  views: number
  estimatedMinutesWatched: number
  averageViewDurationSec: number
  averageViewPercentage: number
  likes: number
  comments: number
  shares: number
  subscribersGained: number
  subscribersLost: number
  engagements: number
}

function getDateWindow(range: string): { startDate: string; endDate: string } {
  const end = new Date()
  const start = new Date(end)
  const daysMap: Record<string, number> = {
    '24h': 1,
    '7d': 7,
    '30d': 30,
    '60d': 60,
    '90d': 90,
    '180d': 180,
    '365d': 365,
    all: 365,
  }
  start.setDate(end.getDate() - (daysMap[range] ?? 30))
  return {
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
  }
}

async function fetchLiveYouTubeAnalytics(
  orgSlug: string,
  range: string,
  persistToMetrics: boolean
) {
  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase
  const { data: conn, error: connError } = await db
    .from('marketing_social_connections')
    .select('*')
    .eq('organization_slug', orgSlug)
    .eq('channel', 'youtube')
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
      message: 'Connect a YouTube channel in Connected Accounts to stream live YouTube Analytics.',
    })
  }

  const accessToken = await refreshYouTubeAccessToken(conn as SocialConnectionRow, db)
  if (!accessToken) {
    return NextResponse.json(
      {
        connected: true,
        analytics: null,
        error: 'YouTube OAuth token expired or unreadable. Please reconnect YouTube in Connected Accounts.',
      },
      { status: 401 }
    )
  }

  const { startDate, endDate } = getDateWindow(range)

  const buildAnalyticsUrl = (includeAvgPct: boolean) => {
    const url = new URL('https://youtubeanalytics.googleapis.com/v2/reports')
    url.searchParams.set('ids', 'channel==MINE')
    url.searchParams.set('startDate', startDate)
    url.searchParams.set('endDate', endDate)
    url.searchParams.set(
      'metrics',
      includeAvgPct
        ? 'views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,shares,subscribersGained,subscribersLost'
        : 'views,estimatedMinutesWatched,averageViewDuration,likes,comments,shares,subscribersGained,subscribersLost'
    )
    url.searchParams.set('dimensions', 'day')
    url.searchParams.set('sort', 'day')
    return url.toString()
  }

  const channelUrl =
    'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics,contentDetails&mine=true'

  const [initialAnalyticsRes, channelRes] = await Promise.all([
    fetch(buildAnalyticsUrl(true), {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }),
    fetch(channelUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }),
  ])

  let analyticsRes = initialAnalyticsRes
  let analyticsJson = await initialAnalyticsRes.json().catch(() => ({}))
  const channelJson = await channelRes.json().catch(() => ({}))

  // Fallback cleanly if YouTube Analytics rejects averageViewPercentage on this channel/query
  if ((!analyticsRes.ok || analyticsJson?.error) && String(analyticsJson?.error?.message || '').toLowerCase().includes('averageviewpercentage')) {
    analyticsRes = await fetch(buildAnalyticsUrl(false), {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    })
    analyticsJson = await analyticsRes.json().catch(() => ({}))
  }

  const ytChannel = channelJson?.items?.[0]
  const uploadsPlaylistId: string | null =
    ytChannel?.contentDetails?.relatedPlaylists?.uploads || null
  const channelSummary = {
    id: ytChannel?.id || conn.account_id,
    title: ytChannel?.snippet?.title || conn.account_name,
    handle: ytChannel?.snippet?.customUrl || conn.account_handle || null,
    avatarUrl: ytChannel?.snippet?.thumbnails?.default?.url || conn.account_avatar_url || null,
    subscriberCount: Number(ytChannel?.statistics?.subscriberCount || 0),
    totalViews: Number(ytChannel?.statistics?.viewCount || 0),
    videoCount: Number(ytChannel?.statistics?.videoCount || 0),
  }

  let recentVideos: {
    id: string
    title: string
    publishedAt: string
    thumbnailUrl?: string | null
    permalink: string
    views: number
    likes: number
    comments: number
  }[] = []

  if (uploadsPlaylistId) {
    try {
      const plRes = await fetch(
        `https://www.googleapis.com/youtube/v3/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(
          uploadsPlaylistId
        )}&maxResults=8`,
        { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
      )
      const plJson = await plRes.json().catch(() => ({}))
      const plItems: any[] = Array.isArray(plJson?.items) ? plJson.items : []
      const videoIds = plItems
        .map((it) => String(it?.contentDetails?.videoId || ''))
        .filter(Boolean)

      if (videoIds.length > 0) {
        const vidRes = await fetch(
          `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&id=${encodeURIComponent(
            videoIds.join(',')
          )}`,
          { headers: { Authorization: `Bearer ${accessToken}` }, cache: 'no-store' }
        )
        const vidJson = await vidRes.json().catch(() => ({}))
        const vidItems: any[] = Array.isArray(vidJson?.items) ? vidJson.items : []
        recentVideos = vidItems.map((v) => ({
          id: String(v.id || ''),
          title: String(v?.snippet?.title || 'YouTube Video'),
          publishedAt: String(v?.snippet?.publishedAt || ''),
          thumbnailUrl:
            v?.snippet?.thumbnails?.medium?.url ||
            v?.snippet?.thumbnails?.default?.url ||
            null,
          permalink: `https://youtu.be/${v.id}`,
          views: Number(v?.statistics?.viewCount || 0),
          likes: Number(v?.statistics?.likeCount || 0),
          comments: Number(v?.statistics?.commentCount || 0),
        }))
      }
    } catch {
      // keep analytics resilient if playlist/videos fetch fails
    }
  }

  if (!analyticsRes.ok || analyticsJson?.error) {
    const apiMessage =
      analyticsJson?.error?.message ||
      `YouTube Analytics API returned HTTP ${analyticsRes.status}.`
    return NextResponse.json({
      connected: true,
      channel: channelSummary,
      analytics: null,
      error: apiMessage,
      range,
      startDate,
      endDate,
    })
  }

  const headers: string[] = Array.isArray(analyticsJson.columnHeaders)
    ? analyticsJson.columnHeaders.map((h: any) => String(h.name || ''))
    : []
  const rawRows: any[][] = Array.isArray(analyticsJson.rows) ? analyticsJson.rows : []

  const idx = (name: string) => headers.indexOf(name)
  const avgPctIdx = idx('averageViewPercentage')
  const daily: YouTubeDailyRow[] = rawRows
    .map((r) => {
      const date = String(r[idx('day')] || '')
      const views = Number(r[idx('views')] || 0)
      const estimatedMinutesWatched = Number(r[idx('estimatedMinutesWatched')] || 0)
      const averageViewDurationSec = Number(r[idx('averageViewDuration')] || 0)
      const averageViewPercentage = avgPctIdx >= 0 ? Number(r[avgPctIdx] || 0) : 0
      const likes = Number(r[idx('likes')] || 0)
      const comments = Number(r[idx('comments')] || 0)
      const shares = Number(r[idx('shares')] || 0)
      const subscribersGained = Number(r[idx('subscribersGained')] || 0)
      const subscribersLost = Number(r[idx('subscribersLost')] || 0)
      return {
        date,
        views,
        estimatedMinutesWatched,
        averageViewDurationSec,
        averageViewPercentage,
        likes,
        comments,
        shares,
        subscribersGained,
        subscribersLost,
        engagements: Math.max(0, likes + comments + shares),
      }
    })
    .filter((row) => Boolean(row.date))

  const totals = daily.reduce(
    (acc, row) => {
      acc.views += row.views
      acc.estimatedMinutesWatched += row.estimatedMinutesWatched
      acc.likes += row.likes
      acc.comments += row.comments
      acc.shares += row.shares
      acc.subscribersGained += row.subscribersGained
      acc.subscribersLost += row.subscribersLost
      acc.engagements += row.engagements
      if (row.views > 0) {
        acc.weightedDurationSum += row.averageViewDurationSec * row.views
        acc.durationWeight += row.views
        if (row.averageViewPercentage > 0) {
          acc.weightedPctSum += row.averageViewPercentage * row.views
          acc.pctWeight += row.views
        }
      }
      return acc
    },
    {
      views: 0,
      estimatedMinutesWatched: 0,
      likes: 0,
      comments: 0,
      shares: 0,
      subscribersGained: 0,
      subscribersLost: 0,
      engagements: 0,
      weightedDurationSum: 0,
      durationWeight: 0,
      weightedPctSum: 0,
      pctWeight: 0,
    }
  )

  const averageViewDurationSec =
    totals.durationWeight > 0
      ? Math.round(totals.weightedDurationSum / totals.durationWeight)
      : 0

  const averageViewPercentage =
    totals.pctWeight > 0
      ? Number((totals.weightedPctSum / totals.pctWeight).toFixed(1))
      : 0

  const recentVideosTotalViews = recentVideos.reduce((acc, v) => acc + v.views, 0)
  const effectiveViews = Math.max(
    totals.views,
    recentVideosTotalViews,
    channelSummary.totalViews
  )

  let syncedDays = 0
  if (persistToMetrics && (daily.length > 0 || recentVideosTotalViews > 0)) {
    const today = new Date().toISOString().slice(0, 10)
    const nowIso = new Date().toISOString()

    const insertRows = daily.map((row) => ({
      organization_slug: orgSlug,
      channel: 'youtube',
      metric_date: row.date,
      post_id: null,
      impressions: row.views,
      reach: row.views,
      engagements: row.engagements,
      clicks: 0,
      leads_generated: 0,
      conversions: 0,
      spend_kes: 0,
      source: 'api_sync',
      signal_metrics: {
        watch_time_minutes: Math.round(row.estimatedMinutesWatched),
        ...(row.averageViewPercentage > 0
          ? { retention_pct: Number(row.averageViewPercentage.toFixed(1)) }
          : {}),
        followers_gained: Math.max(0, row.subscribersGained - row.subscribersLost),
        vanity_likes: row.likes,
        vanity_comments: row.comments,
        shares: row.shares,
      },
      updated_at: nowIso,
    }))

    // During YouTube Analytics 24-48h lag, record today's real-time Data API views delta
    const extraViews = Math.max(0, effectiveViews - totals.views)
    if (extraViews > 0) {
      const todayIdx = insertRows.findIndex((r) => r.metric_date === today)
      if (todayIdx >= 0) {
        insertRows[todayIdx].reach += extraViews
        insertRows[todayIdx].impressions += extraViews
      } else {
        insertRows.push({
          organization_slug: orgSlug,
          channel: 'youtube',
          metric_date: today,
          post_id: null,
          impressions: extraViews,
          reach: extraViews,
          engagements: 0,
          clicks: 0,
          leads_generated: 0,
          conversions: 0,
          spend_kes: 0,
          source: 'api_sync',
          signal_metrics: {
            watch_time_minutes: 0,
            followers_gained: 0,
            vanity_likes: 0,
            vanity_comments: 0,
            shares: 0,
          },
          updated_at: nowIso,
        })
      }
    }

    const dates = insertRows.map((d) => d.metric_date).sort()
    const minDate = dates[0]
    const maxDate = dates[dates.length - 1]

    // Replace existing automated daily YouTube snapshots in this window cleanly (preserving manual signal logs & post-linked rows)
    await db
      .from('marketing_channel_metrics')
      .delete()
      .eq('organization_slug', orgSlug)
      .eq('channel', 'youtube')
      .eq('source', 'api_sync')
      .is('post_id', null)
      .gte('metric_date', minDate)
      .lte('metric_date', maxDate)

    const { error: insertErr } = await db
      .from('marketing_channel_metrics')
      .insert(insertRows)

    if (!insertErr) {
      syncedDays = insertRows.length
    }
  }

  return NextResponse.json({
    connected: true,
    range,
    startDate,
    endDate,
    syncedAt: new Date().toISOString(),
    syncedDays,
    channel: channelSummary,
    analytics: {
      views: effectiveViews,
      estimatedMinutesWatched: Math.round(totals.estimatedMinutesWatched),
      averageViewDurationSec,
      averageViewPercentage,
      likes: totals.likes,
      comments: totals.comments,
      shares: totals.shares,
      subscribersGained: totals.subscribersGained,
      subscribersLost: totals.subscribersLost,
      netSubscribers: totals.subscribersGained - totals.subscribersLost,
      engagements: totals.engagements,
      daily,
      recentVideos,
    },
  })
}

export async function GET(request: NextRequest) {
  try {
    const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'
    const range = request.nextUrl.searchParams.get('range') || '30d'
    const sync = request.nextUrl.searchParams.get('sync') === 'true'
    return await fetchLiveYouTubeAnalytics(orgSlug, range, sync)
  } catch (err: any) {
    console.error('[YouTube Analytics GET Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to fetch YouTube Analytics.' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const orgSlug = String(body.organization_slug || 'cillah-dev')
    const range = String(body.range || '30d')
    return await fetchLiveYouTubeAnalytics(orgSlug, range, true)
  } catch (err: any) {
    console.error('[YouTube Analytics Sync Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to sync YouTube Analytics.' },
      { status: 500 }
    )
  }
}
