import https from 'https'
import { decryptToken, encryptToken } from '@/lib/social-crypto'
import { getR2PublicBaseUrl } from '@/lib/r2-storage'
import {
  getDefaultInstagramCollaborators,
  type ChannelDeliveryStatus,
  type MarketingMediaFile,
  type MarketingPlatformOptions,
} from '@/lib/marketing-config'

export interface SocialConnectionRow {
  id: string
  organization_slug: string
  provider: 'meta' | 'linkedin' | 'youtube' | 'tiktok' | 'whatsapp' | 'gmail' | 'outlook'
  channel:
    | 'instagram'
    | 'facebook'
    | 'linkedin'
    | 'youtube'
    | 'tiktok'
    | 'whatsapp_status'
    | 'gmail'
    | 'outlook'
  account_id: string
  account_name: string
  account_handle?: string | null
  account_avatar_url?: string | null
  access_token_enc: string
  refresh_token_enc?: string | null
  token_expires_at?: string | null
  metadata?: Record<string, any> | null
  status: string
}

export interface PublishPostInput {
  title: string
  caption: string
  hashtags?: string | null
  cta_url?: string | null
  first_comment?: string | null
  platform_options?: MarketingPlatformOptions | null
  media_files: MarketingMediaFile[]
}

function shouldIncludeCtaInCaption(post: PublishPostInput): boolean {
  if (!post.cta_url?.trim()) return false
  const omit = post.platform_options?.omit_cta_from_caption
  if (typeof omit === 'boolean') return !omit
  return !post.first_comment?.trim()
}

function buildFullCopy(post: PublishPostInput): string {
  const parts = [post.caption.trim()]
  if (post.hashtags?.trim()) parts.push(post.hashtags.trim())
  if (shouldIncludeCtaInCaption(post)) parts.push(post.cta_url!.trim())
  return parts.filter(Boolean).join('\n\n')
}

export function buildTikTokCaption(post: PublishPostInput, maxLen = 2200): string {
  const title = (post.title || '').trim()
  const caption = (post.caption || '').trim()
  const hashtags = (post.hashtags || '').trim()
  const cta = shouldIncludeCtaInCaption(post) ? (post.cta_url || '').trim() : ''
  const includeTitle =
    Boolean(title) && (!caption || !caption.toLowerCase().includes(title.toLowerCase()))
  return [includeTitle ? title : '', caption, hashtags, cta]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, maxLen)
}

export async function refreshYouTubeAccessToken(
  conn: SocialConnectionRow,
  db: any
): Promise<string | null> {
  const current = decryptToken(conn.access_token_enc)
  const expiresAt = conn.token_expires_at ? new Date(conn.token_expires_at).getTime() : 0
  if (current && (!expiresAt || expiresAt > Date.now() + 60_000)) {
    return current
  }

  const refreshToken = decryptToken(conn.refresh_token_enc)
  const clientId = process.env.YOUTUBE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.YOUTUBE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET
  if (!refreshToken || !clientId || !clientSecret) return current

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  })
  const data = await res.json()
  if (!res.ok || !data.access_token) return current

  const nextExpires = data.expires_in
    ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString()
    : null

  await db
    .from('marketing_social_connections')
    .update({
      access_token_enc: encryptToken(data.access_token),
      token_expires_at: nextExpires,
      status: 'connected',
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', conn.id)

  return data.access_token
}

export async function refreshTikTokAccessToken(
  conn: SocialConnectionRow,
  db: any
): Promise<string | null> {
  const current = decryptToken(conn.access_token_enc)
  const expiresAt = conn.token_expires_at ? new Date(conn.token_expires_at).getTime() : 0
  if (current && (!expiresAt || expiresAt > Date.now() + 60_000)) {
    return current
  }

  const refreshToken = decryptToken(conn.refresh_token_enc)
  const isTikTokBusiness = conn.metadata?.auth_method === 'tiktok_business'

  if (isTikTokBusiness) {
    const appId = process.env.TIKTOK_BUSINESS_APP_ID?.trim()
    const appSecret = process.env.TIKTOK_BUSINESS_APP_SECRET?.trim()
    if (!refreshToken || !appId || !appSecret) return current

    const res = await fetch('https://business-api.tiktok.com/open_api/v1.3/tt_user/oauth2/token/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: appId,
        client_secret: appSecret,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
    })
    const raw = await res.json().catch(() => ({}))
    const tokenData = raw?.data || raw
    if (
      !res.ok ||
      (raw?.code !== undefined && Number(raw.code) !== 0) ||
      !tokenData?.access_token
    ) {
      return current
    }

    const nextExpires = tokenData.expires_in
      ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
      : null

    await db
      .from('marketing_social_connections')
      .update({
        access_token_enc: encryptToken(String(tokenData.access_token)),
        refresh_token_enc: tokenData.refresh_token
          ? encryptToken(String(tokenData.refresh_token))
          : conn.refresh_token_enc,
        token_expires_at: nextExpires,
        status: 'connected',
        last_error: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', conn.id)

    return String(tokenData.access_token)
  }

  const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim()
  const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim()
  if (!refreshToken || !clientKey || !clientSecret) return current

  const res = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_key: clientKey,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  })
  const data = await res.json()
  if (!res.ok || !data.access_token) return current

  const nextExpires = data.expires_in
    ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString()
    : null

  await db
    .from('marketing_social_connections')
    .update({
      access_token_enc: encryptToken(data.access_token),
      refresh_token_enc: data.refresh_token
        ? encryptToken(data.refresh_token)
        : conn.refresh_token_enc,
      token_expires_at: nextExpires,
      status: 'connected',
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', conn.id)

  return data.access_token
}

async function publishFacebookStory(
  pageId: string,
  token: string,
  firstImage?: MarketingMediaFile,
  firstVideo?: MarketingMediaFile
): Promise<{ ok: boolean; postId?: string; note: string }> {
  const graphBase = `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}`
  try {
    if (firstImage && (!firstVideo || firstImage)) {
      const photoRes = await fetch(`${graphBase}/photos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: firstImage.url,
          published: false,
          access_token: token,
        }),
      })
      const photoData = await photoRes.json().catch(() => ({}))
      if (!photoRes.ok || !photoData?.id) {
        return {
          ok: false,
          note: photoData?.error?.message || 'Facebook Story photo upload failed.',
        }
      }
      const storyRes = await fetch(`${graphBase}/photo_stories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          photo_id: photoData.id,
          access_token: token,
        }),
      })
      const storyData = await storyRes.json().catch(() => ({}))
      if (!storyRes.ok || storyData?.error) {
        return {
          ok: false,
          note: storyData?.error?.message || 'Facebook photo_stories publish failed.',
        }
      }
      return {
        ok: true,
        postId: String(storyData.post_id || storyData.id || photoData.id),
        note: 'Published to Facebook Page Story',
      }
    }

    if (firstVideo) {
      const startRes = await fetch(`${graphBase}/video_stories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          upload_phase: 'start',
          access_token: token,
        }),
      })
      const startData = await startRes.json().catch(() => ({}))
      const videoId = String(startData?.video_id || '')
      const uploadUrl = String(
        startData?.upload_url ||
          (videoId ? `https://rupload.facebook.com/video-upload/v21.0/${videoId}` : '')
      )
      if (!startRes.ok || !videoId || !uploadUrl) {
        return {
          ok: false,
          note: startData?.error?.message || 'Facebook video story init failed.',
        }
      }

      const uploadRes = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: `OAuth ${token}`,
          file_url: firstVideo.url,
        },
      })
      const uploadData = await uploadRes.json().catch(() => ({}))
      if (!uploadRes.ok || uploadData?.error) {
        return {
          ok: false,
          note: uploadData?.error?.message || 'Facebook video story upload failed.',
        }
      }

      const finishRes = await fetch(`${graphBase}/video_stories`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          upload_phase: 'finish',
          video_id: videoId,
          access_token: token,
        }),
      })
      const finishData = await finishRes.json().catch(() => ({}))
      if (!finishRes.ok || finishData?.error) {
        return {
          ok: false,
          note: finishData?.error?.message || 'Facebook video story finish failed.',
        }
      }
      return {
        ok: true,
        postId: String(finishData?.post_id || videoId),
        note: 'Published to Facebook Page Story',
      }
    }

    return {
      ok: false,
      note: 'Facebook Stories require an uploaded photo or video.',
    }
  } catch (err: any) {
    return {
      ok: false,
      note: err?.message || 'Facebook Story request failed.',
    }
  }
}

async function publishFacebookReel(
  pageId: string,
  token: string,
  videoUrl: string,
  description: string
): Promise<{ ok: boolean; videoId?: string; error?: string }> {
  const graphBase = `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}`
  try {
    const startRes = await fetch(`${graphBase}/video_reels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        upload_phase: 'start',
        access_token: token,
      }),
    })
    const startData = await startRes.json().catch(() => ({}))
    const videoId = String(startData?.video_id || '')
    const uploadUrl = String(
      startData?.upload_url ||
        (videoId ? `https://rupload.facebook.com/video-upload/v21.0/${videoId}` : '')
    )
    if (!startRes.ok || !videoId || !uploadUrl) {
      return {
        ok: false,
        error: startData?.error?.message || `Reels init failed (HTTP ${startRes.status})`,
      }
    }

    const uploadRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        Authorization: `OAuth ${token}`,
        file_url: videoUrl,
      },
    })
    const uploadData = await uploadRes.json().catch(() => ({}))
    if (!uploadRes.ok || uploadData?.error || uploadData?.success === false) {
      return {
        ok: false,
        error: uploadData?.error?.message || `Reels upload failed (HTTP ${uploadRes.status})`,
      }
    }

    const finishRes = await fetch(`${graphBase}/video_reels`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        upload_phase: 'finish',
        video_id: videoId,
        video_state: 'PUBLISHED',
        description,
        access_token: token,
      }),
    })
    const finishData = await finishRes.json().catch(() => ({}))
    if (!finishRes.ok || finishData?.error) {
      return {
        ok: false,
        error: finishData?.error?.message || `Reels publish failed (HTTP ${finishRes.status})`,
      }
    }

    return { ok: true, videoId: String(finishData?.video_id || videoId) }
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Facebook Reels upload failed.' }
  }
}

async function publishToFacebook(
  conn: SocialConnectionRow,
  post: PublishPostInput
): Promise<ChannelDeliveryStatus> {
  const now = new Date().toISOString()
  const token = decryptToken(conn.access_token_enc)
  if (!token) {
    return { state: 'failed', note: 'Facebook Page token missing or unreadable.', updated_at: now }
  }

  const pageId = conn.account_id
  const message = buildFullCopy(post)
  const images = post.media_files.filter((f) => f.kind === 'image')
  const firstImage = images[0]
  const firstVideo = post.media_files.find((f) => f.kind === 'video')
  const fbOpts = post.platform_options?.facebook
  const requestedFormat = fbOpts?.format || 'auto'
  const effectiveFormat: 'reel' | 'post' | 'story' =
    requestedFormat === 'auto' ? (firstVideo ? 'reel' : 'post') : requestedFormat

  if (effectiveFormat === 'story') {
    if (!firstImage && !firstVideo) {
      return {
        state: 'failed',
        note: 'Facebook Stories require an uploaded photo or video.',
        updated_at: now,
      }
    }
    const storyResult = await publishFacebookStory(pageId, token, firstImage, firstVideo)
    if (!storyResult.ok) {
      return { state: 'failed', note: storyResult.note, updated_at: now }
    }
    return {
      state: 'live',
      url: `https://www.facebook.com/${encodeURIComponent(pageId)}`,
      note: `Published live to Facebook Story (${conn.account_name})`,
      updated_at: now,
    }
  }

  if (effectiveFormat === 'reel' && !firstVideo) {
    return {
      state: 'failed',
      note: 'Facebook Reels require an uploaded video.',
      updated_at: now,
    }
  }

  let postId: string | undefined
  let postedAsVideo = false
  const extras: string[] = []

  if (effectiveFormat === 'reel' && firstVideo) {
    const reelRes = await publishFacebookReel(pageId, token, firstVideo.url, message)
    if (reelRes.ok && reelRes.videoId) {
      postId = reelRes.videoId
      postedAsVideo = true
      extras.push('Published as Facebook Reel')
    } else {
      // Fallback to Page Video post if Meta rejects Reels API
      const fallbackRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/videos`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            access_token: token,
            file_url: firstVideo.url,
            description: message,
            title: post.title,
          }),
        }
      )
      const fallbackData = await fallbackRes.json().catch(() => ({}))
      if (!fallbackRes.ok || fallbackData.error) {
        return {
          state: 'failed',
          note:
            fallbackData?.error?.message ||
            reelRes.error ||
            'Facebook Reels and Video upload failed.',
          updated_at: now,
        }
      }
      postId = String(fallbackData.post_id || fallbackData.id || '')
      postedAsVideo = true
      extras.push('Reels API unavailable — posted as Page Video')
    }
  } else if (firstVideo) {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/videos`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          access_token: token,
          file_url: firstVideo.url,
          description: message,
          title: post.title,
        }),
      }
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.error) {
      return {
        state: 'failed',
        note: data?.error?.message || 'Facebook Graph API video publish failed.',
        updated_at: now,
      }
    }
    postId = String(data.post_id || data.id || '')
    postedAsVideo = true
  } else if (images.length > 1) {
    const mediaFbIds: string[] = []
    for (const img of images.slice(0, 10)) {
      const pRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/photos`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: img.url,
            published: false,
            access_token: token,
          }),
        }
      )
      const pData = await pRes.json().catch(() => ({}))
      if (!pRes.ok || !pData?.id) {
        return {
          state: 'failed',
          note: pData?.error?.message || 'Facebook multi-image upload failed.',
          updated_at: now,
        }
      }
      mediaFbIds.push(String(pData.id))
    }

    const feedRes = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/feed`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          attached_media: mediaFbIds.map((media_fbid) => ({ media_fbid })),
          access_token: token,
        }),
      }
    )
    const feedData = await feedRes.json().catch(() => ({}))
    if (!feedRes.ok || feedData.error) {
      return {
        state: 'failed',
        note: feedData?.error?.message || 'Facebook multi-photo post publish failed.',
        updated_at: now,
      }
    }
    postId = String(feedData.post_id || feedData.id || '')
    extras.push(`${mediaFbIds.length} photos attached`)
  } else {
    let endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/feed`
    const payload: Record<string, string> = { access_token: token }

    if (firstImage) {
      endpoint = `https://graph.facebook.com/v21.0/${encodeURIComponent(pageId)}/photos`
      payload.url = firstImage.url
      payload.caption = message
    } else {
      payload.message = message
      if (post.cta_url) payload.link = post.cta_url
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.error) {
      return {
        state: 'failed',
        note: data?.error?.message || 'Facebook Graph API publish failed.',
        updated_at: now,
      }
    }
    postId = String(data.post_id || data.id || '')
  }

  if (postedAsVideo && fbOpts?.cover_image_url && postId) {
    try {
      const thumbRes = await fetch(fbOpts.cover_image_url)
      if (thumbRes.ok) {
        const thumbBuf = await thumbRes.arrayBuffer()
        const form = new FormData()
        form.append('source', new Blob([thumbBuf], { type: 'image/jpeg' }), 'cover.jpg')
        form.append('is_preferred', 'true')
        form.append('access_token', token)
        const fbThumbRes = await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(String(postId))}/thumbnails`,
          { method: 'POST', body: form }
        )
        if (fbThumbRes.ok) {
          extras.push('Cover image applied')
        } else {
          const thumbErr = await fbThumbRes.json().catch(() => ({}))
          extras.push(`Cover skipped (${thumbErr?.error?.message || fbThumbRes.status})`)
        }
      }
    } catch {
      extras.push('Cover skipped')
    }
  }

  if (post.first_comment?.trim() && postId) {
    try {
      const cRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(String(postId))}/comments`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: post.first_comment.trim(),
            access_token: token,
          }),
        }
      )
      if (cRes.ok) {
        extras.push('First comment posted')
      } else {
        const cErr = await cRes.json().catch(() => ({}))
        extras.push(`First comment skipped (${cErr?.error?.message || cRes.status})`)
      }
    } catch {
      extras.push('First comment skipped')
    }
  }

  if (fbOpts?.also_share_to_story && (firstImage || firstVideo)) {
    const storyRes = await publishFacebookStory(pageId, token, firstImage, firstVideo)
    extras.push(
      storyRes.ok ? 'Shared to Page Story' : `Page Story skipped (${storyRes.note})`
    )
  }

  let exactFbUrl: string | undefined
  if (postId) {
    try {
      const permRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(String(postId))}?fields=permalink_url&access_token=${encodeURIComponent(token)}`
      )
      const permData = await permRes.json().catch(() => ({}))
      const rawPermalink =
        typeof permData?.permalink_url === 'string' ? permData.permalink_url.trim() : ''
      if (rawPermalink) {
        exactFbUrl = rawPermalink.startsWith('http')
          ? rawPermalink
          : `https://www.facebook.com${rawPermalink.startsWith('/') ? '' : '/'}${rawPermalink}`
      }
    } catch {}
  }

  const fallbackFbUrl = postId
    ? postedAsVideo
      ? `https://www.facebook.com/${encodeURIComponent(pageId)}/videos/${encodeURIComponent(String(postId))}/`
      : `https://www.facebook.com/${encodeURIComponent(String(postId))}`
    : undefined

  return {
    state: 'live',
    url: exactFbUrl || fallbackFbUrl,
    note: `Published live to Facebook Page (${conn.account_name})${extras.length ? ` • ${extras.join(' • ')}` : ''}`,
    updated_at: now,
  }
}

async function pollIgContainerReady(
  containerHost: string,
  token: string,
  containerId: string,
  isVideo: boolean
): Promise<{ ok: boolean; stillProcessing?: boolean; statusCode?: string; error?: string }> {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
  const maxAttempts = isVideo ? 45 : 10
  const pollIntervalMs = isVideo ? 4000 : 1500
  let lastStatusCode = ''
  let lastStatusDetail = ''

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    await sleep(pollIntervalMs)
    const statusRes = await fetch(
      `${containerHost}/${encodeURIComponent(
        containerId
      )}?fields=status_code,status&access_token=${encodeURIComponent(token)}`
    ).catch(() => null)
    const statusData = statusRes ? await statusRes.json().catch(() => ({})) : {}
    const statusCode = String(statusData?.status_code || '').toUpperCase()
    if (statusCode) lastStatusCode = statusCode
    if (statusData?.status) lastStatusDetail = String(statusData.status)

    if (statusCode === 'FINISHED' || statusCode === 'PUBLISHED') {
      return { ok: true, statusCode }
    }
    if (statusCode === 'ERROR' || statusCode === 'EXPIRED') {
      const detail = lastStatusDetail ? ` (${lastStatusDetail})` : ''
      return {
        ok: false,
        statusCode,
        error: `Instagram media container processing failed${detail}.`,
      }
    }
  }

  const waitedSec = Math.round((maxAttempts * pollIntervalMs) / 1000)
  const detailSuffix = lastStatusDetail ? ` (${lastStatusDetail})` : ''
  return {
    ok: false,
    stillProcessing: true,
    statusCode: lastStatusCode || 'IN_PROGRESS',
    error: `Instagram media container is still processing after ${waitedSec}s (status: ${lastStatusCode || 'IN_PROGRESS'}${detailSuffix}).`,
  }
}

async function pollAndPublishIgContainer(
  graphBase: string,
  containerHost: string,
  token: string,
  containerId: string,
  isVideo: boolean
): Promise<{ ok: boolean; publishedId?: string; error?: string }> {
  const pollRes = await pollIgContainerReady(containerHost, token, containerId, isVideo)
  if (!pollRes.ok && !pollRes.stillProcessing) {
    return { ok: false, error: pollRes.error }
  }

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
  const publishContainer = async () => {
    const res = await fetch(`${graphBase}/media_publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        creation_id: containerId,
        access_token: token,
      }),
    })
    const data = await res.json().catch(() => ({}))
    return { ok: res.ok, data }
  }

  const isNotReadyError = (data: any) => {
    const code = Number(data?.error?.code || 0)
    const subcode = Number(data?.error?.error_subcode || 0)
    const msg = String(data?.error?.message || '')
    return (
      code === 9007 ||
      subcode === 2207027 ||
      /not available|not ready|in progress/i.test(msg)
    )
  }

  const retryDelays = [5000, 8000, 12000, 15000, 20000]
  let publishResult = await publishContainer()
  for (const delayMs of retryDelays) {
    if (publishResult.ok && publishResult.data?.id) break
    if (!isNotReadyError(publishResult.data)) {
      break
    }
    await sleep(delayMs)
    publishResult = await publishContainer()
  }

  if (!publishResult.ok || !publishResult.data?.id) {
    const rawErr =
      publishResult.data?.error?.message ||
      pollRes.error ||
      'Instagram media_publish failed.'
    if (isNotReadyError(publishResult.data) || pollRes.stillProcessing) {
      return {
        ok: false,
        error: `${rawErr} — Instagram took too long processing this media. Click Retry Failed Channels, or for videos >100 MB re-export under 100 MB (H.264 MP4).`,
      }
    }
    return {
      ok: false,
      error: rawErr,
    }
  }

  return { ok: true, publishedId: String(publishResult.data.id) }
}

async function publishToInstagram(
  conn: SocialConnectionRow,
  post: PublishPostInput
): Promise<ChannelDeliveryStatus> {
  const now = new Date().toISOString()
  const token = decryptToken(conn.access_token_enc)
  if (!token) {
    return { state: 'failed', note: 'Instagram access token missing.', updated_at: now }
  }

  const mediaItems = post.media_files
    .filter((f) => f.kind === 'image' || f.kind === 'video')
    .slice(0, 10)
  const firstVideo = post.media_files.find((f) => f.kind === 'video')
  const firstImage = post.media_files.find((f) => f.kind === 'image')

  if (mediaItems.length === 0) {
    return {
      state: 'failed',
      note: 'Instagram requires at least one uploaded image or video.',
      updated_at: now,
    }
  }

  const igOpts = post.platform_options?.instagram
  const requestedFormat = igOpts?.format || 'auto'
  const effectiveFormat: 'reel' | 'post' | 'carousel' | 'story' =
    requestedFormat === 'auto'
      ? firstVideo && mediaItems.length === 1
        ? 'reel'
        : mediaItems.length >= 2
        ? 'carousel'
        : firstVideo
        ? 'reel'
        : 'post'
      : requestedFormat

  if (effectiveFormat === 'reel' && !firstVideo) {
    return {
      state: 'failed',
      note: 'Instagram Reels require an uploaded video.',
      updated_at: now,
    }
  }
  if (effectiveFormat === 'carousel' && mediaItems.length < 2) {
    return {
      state: 'failed',
      note: 'Instagram Carousel requires at least 2 uploaded photos or videos.',
      updated_at: now,
    }
  }

  const igUserId = conn.account_id
  const caption = buildFullCopy(post).slice(0, 2200)
  const isDirectIgLogin =
    conn.metadata?.auth_method === 'instagram_login' ||
    String(conn.metadata?.api_base || '').includes('graph.instagram.com') ||
    token.startsWith('IG')
  const graphBase = isDirectIgLogin
    ? 'https://graph.instagram.com/v21.0/me'
    : `https://graph.facebook.com/v21.0/${encodeURIComponent(igUserId)}`
  const containerHost = isDirectIgLogin
    ? 'https://graph.instagram.com/v21.0'
    : 'https://graph.facebook.com/v21.0'

  const ownHandle = (conn.account_handle || '').trim().replace(/^@/, '').toLowerCase()
  const normalizeCollaborators = (handles: string[]): string[] => {
    const seen = new Set<string>()
    const result: string[] = []
    for (const raw of handles) {
      const clean = String(raw).trim().replace(/^@/, '')
      const lower = clean.toLowerCase()
      if (!/^[a-zA-Z0-9._]{1,30}$/.test(clean)) continue
      if (ownHandle && lower === ownHandle) continue
      if (seen.has(lower)) continue
      seen.add(lower)
      result.push(clean)
      if (result.length >= 3) break
    }
    return result
  }

  const orgDefaultCollaborators = normalizeCollaborators(
    getDefaultInstagramCollaborators(conn.organization_slug)
  )
  const validCollaborators = normalizeCollaborators([
    ...orgDefaultCollaborators,
    ...(igOpts?.collaborators || []),
  ])
  const collaboratorsMatchDefaults =
    orgDefaultCollaborators.length > 0 &&
    validCollaborators.length === orgDefaultCollaborators.length &&
    validCollaborators.every(
      (u, idx) => u.toLowerCase() === orgDefaultCollaborators[idx].toLowerCase()
    )
  const isCollaboratorError = (errMsg: string) =>
    /collaborator|invalid parameter|invalid user id|unsupported/i.test(errMsg)

  const extras: string[] = []
  let publishedId = ''
  let isReelLike = false

  if (effectiveFormat === 'story') {
    const storyMedia = firstVideo || firstImage!
    const storyRes = await fetch(`${graphBase}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        media_type: 'STORIES',
        access_token: token,
        ...(storyMedia.kind === 'video'
          ? { video_url: storyMedia.url }
          : { image_url: storyMedia.url }),
      }),
    })
    const storyData = await storyRes.json().catch(() => ({}))
    if (!storyRes.ok || !storyData.id) {
      return {
        state: 'failed',
        note: storyData?.error?.message || 'Instagram Story container creation failed.',
        updated_at: now,
      }
    }
    const pubStory = await pollAndPublishIgContainer(
      graphBase,
      containerHost,
      token,
      String(storyData.id),
      storyMedia.kind === 'video'
    )
    if (!pubStory.ok || !pubStory.publishedId) {
      return {
        state: 'failed',
        note: pubStory.error || 'Instagram Story publish failed.',
        updated_at: new Date().toISOString(),
      }
    }
    return {
      state: 'live',
      url: conn.account_handle
        ? `https://www.instagram.com/${conn.account_handle.replace(/^@/, '')}/`
        : undefined,
      note: `Published live as Instagram Story (${conn.account_handle || conn.account_name})`,
      updated_at: now,
    }
  }

  if (effectiveFormat === 'carousel') {
    const childIds: string[] = []
    for (const item of mediaItems) {
      const childBody: Record<string, any> = {
        is_carousel_item: true,
        access_token: token,
      }
      if (item.kind === 'video') {
        childBody.media_type = 'VIDEO'
        childBody.video_url = item.url
      } else {
        childBody.image_url = item.url
      }
      const childRes = await fetch(`${graphBase}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(childBody),
      })
      const childData = await childRes.json().catch(() => ({}))
      if (!childRes.ok || !childData.id) {
        return {
          state: 'failed',
          note: childData?.error?.message || 'Instagram carousel item creation failed.',
          updated_at: now,
        }
      }
      if (item.kind === 'video') {
        const pollChild = await pollIgContainerReady(
          containerHost,
          token,
          String(childData.id),
          true
        )
        if (!pollChild.ok) {
          return {
            state: 'failed',
            note: pollChild.error || 'Instagram carousel video failed.',
            updated_at: new Date().toISOString(),
          }
        }
      }
      childIds.push(String(childData.id))
    }

    const parentBody: Record<string, any> = {
      media_type: 'CAROUSEL',
      children: childIds,
      caption,
      access_token: token,
    }
    if (validCollaborators.length > 0) {
      parentBody.collaborators = validCollaborators
      extras.push(`Collaborators invited (${validCollaborators.map((u) => `@${u}`).join(', ')})`)
    }

    let parentRes = await fetch(`${graphBase}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parentBody),
    })
    let parentData = await parentRes.json().catch(() => ({}))

    if (
      (!parentRes.ok || !parentData.id) &&
      validCollaborators.length > 0 &&
      isCollaboratorError(String(parentData?.error?.message || ''))
    ) {
      const idx = extras.findIndex((e) => e.startsWith('Collaborators invited'))
      if (idx !== -1) extras.splice(idx, 1)

      if (orgDefaultCollaborators.length > 0 && !collaboratorsMatchDefaults) {
        parentRes = await fetch(`${graphBase}/media`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...parentBody,
            collaborators: orgDefaultCollaborators,
          }),
        })
        parentData = await parentRes.json().catch(() => ({}))
        if (parentRes.ok && parentData.id) {
          extras.push(
            `Collaborators invited (${orgDefaultCollaborators.map((u) => `@${u}`).join(', ')})`
          )
        }
      }

      if (
        (!parentRes.ok || !parentData.id) &&
        isCollaboratorError(String(parentData?.error?.message || ''))
      ) {
        const { collaborators: _ignored, ...fallbackParent } = parentBody
        parentRes = await fetch(`${graphBase}/media`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fallbackParent),
        })
        parentData = await parentRes.json().catch(() => ({}))
        extras.push('Collaborators skipped by Meta')
      }
    }

    if (!parentRes.ok || !parentData.id) {
      return {
        state: 'failed',
        note: parentData?.error?.message || 'Instagram carousel container creation failed.',
        updated_at: now,
      }
    }

    const pub = await pollAndPublishIgContainer(
      graphBase,
      containerHost,
      token,
      String(parentData.id),
      mediaItems.some((m) => m.kind === 'video')
    )
    if (!pub.ok || !pub.publishedId) {
      return {
        state: 'failed',
        note: pub.error || 'Instagram carousel publish failed.',
        updated_at: new Date().toISOString(),
      }
    }
    publishedId = pub.publishedId
    extras.push(`Carousel (${childIds.length} slides)`)
  } else {
    const useVideoContainer = Boolean(firstVideo && (effectiveFormat === 'reel' || !firstImage))
    isReelLike = useVideoContainer

    const containerBody: Record<string, any> = {
      caption,
      access_token: token,
    }
    if (useVideoContainer && firstVideo) {
      containerBody.media_type = 'REELS'
      containerBody.video_url = firstVideo.url
      if (igOpts?.cover_image_url) {
        containerBody.cover_url = igOpts.cover_image_url
        extras.push('Cover applied')
      }
      if (effectiveFormat === 'post') {
        containerBody.share_to_feed = true
      } else if (typeof igOpts?.share_to_feed === 'boolean') {
        containerBody.share_to_feed = igOpts.share_to_feed
      }
    } else if (firstImage) {
      containerBody.image_url = firstImage.url
    }

    if (validCollaborators.length > 0) {
      containerBody.collaborators = validCollaborators
      extras.push(`Collaborators invited (${validCollaborators.map((u) => `@${u}`).join(', ')})`)
    }

    let createRes = await fetch(`${graphBase}/media`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(containerBody),
    })
    let createData = await createRes.json().catch(() => ({}))

    if (
      (!createRes.ok || !createData.id) &&
      validCollaborators.length > 0 &&
      isCollaboratorError(String(createData?.error?.message || ''))
    ) {
      const idx = extras.findIndex((e) => e.startsWith('Collaborators invited'))
      if (idx !== -1) extras.splice(idx, 1)

      if (orgDefaultCollaborators.length > 0 && !collaboratorsMatchDefaults) {
        createRes = await fetch(`${graphBase}/media`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...containerBody,
            collaborators: orgDefaultCollaborators,
          }),
        })
        createData = await createRes.json().catch(() => ({}))
        if (createRes.ok && createData.id) {
          extras.push(
            `Collaborators invited (${orgDefaultCollaborators.map((u) => `@${u}`).join(', ')})`
          )
        }
      }

      if (
        (!createRes.ok || !createData.id) &&
        isCollaboratorError(String(createData?.error?.message || ''))
      ) {
        const { collaborators: _ignored, ...fallbackBody } = containerBody
        createRes = await fetch(`${graphBase}/media`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(fallbackBody),
        })
        createData = await createRes.json().catch(() => ({}))
        extras.push('Collaborators skipped by Meta')
      }
    }

    if (!createRes.ok || !createData.id) {
      return {
        state: 'failed',
        note: createData?.error?.message || 'Instagram container creation failed.',
        updated_at: now,
      }
    }

    const pub = await pollAndPublishIgContainer(
      graphBase,
      containerHost,
      token,
      String(createData.id),
      useVideoContainer
    )
    if (!pub.ok || !pub.publishedId) {
      return {
        state: 'failed',
        note: pub.error || 'Instagram media_publish failed.',
        updated_at: new Date().toISOString(),
      }
    }
    publishedId = pub.publishedId
    if (useVideoContainer && effectiveFormat === 'reel') {
      extras.push('Published as Reel')
    }
  }

  if (post.first_comment?.trim() && publishedId) {
    try {
      const commentRes = await fetch(
        `${containerHost}/${encodeURIComponent(publishedId)}/comments`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: post.first_comment.trim().slice(0, 2200),
            access_token: token,
          }),
        }
      )
      if (commentRes.ok) {
        extras.push('First comment posted')
      } else {
        const cErr = await commentRes.json().catch(() => ({}))
        extras.push(`First comment skipped (${cErr?.error?.message || commentRes.status})`)
      }
    } catch {
      extras.push('First comment skipped')
    }
  }

  if (igOpts?.also_share_to_story && (firstImage || firstVideo)) {
    try {
      const storyMedia = firstVideo || firstImage!
      const sRes = await fetch(`${graphBase}/media`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          media_type: 'STORIES',
          access_token: token,
          ...(storyMedia.kind === 'video'
            ? { video_url: storyMedia.url }
            : { image_url: storyMedia.url }),
        }),
      })
      const sData = await sRes.json().catch(() => ({}))
      if (sRes.ok && sData.id) {
        const sPub = await pollAndPublishIgContainer(
          graphBase,
          containerHost,
          token,
          String(sData.id),
          storyMedia.kind === 'video'
        )
        extras.push(
          sPub.ok ? 'Also shared to IG Story' : `IG Story skipped (${sPub.error || 'publish failed'})`
        )
      } else {
        extras.push(`IG Story skipped (${sData?.error?.message || sRes.status})`)
      }
    } catch {
      extras.push('IG Story skipped')
    }
  }

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
  let exactIgUrl: string | undefined
  for (let pAttempt = 0; pAttempt < 2; pAttempt += 1) {
    try {
      const permRes = await fetch(
        `${containerHost}/${encodeURIComponent(publishedId)}?fields=permalink,shortcode&access_token=${encodeURIComponent(token)}`
      )
      const permData = await permRes.json().catch(() => ({}))
      if (permRes.ok && typeof permData?.permalink === 'string' && permData.permalink.startsWith('http')) {
        exactIgUrl = permData.permalink
        break
      }
      if (permRes.ok && typeof permData?.shortcode === 'string' && permData.shortcode) {
        exactIgUrl = isReelLike
          ? `https://www.instagram.com/reel/${permData.shortcode}/`
          : `https://www.instagram.com/p/${permData.shortcode}/`
        break
      }
    } catch {}
    if (pAttempt === 0) await sleep(1500)
  }

  return {
    state: 'live',
    url:
      exactIgUrl ||
      (conn.account_handle
        ? `https://www.instagram.com/${conn.account_handle.replace(/^@/, '')}/`
        : undefined),
    note: `Published live to Instagram (${conn.account_handle || conn.account_name})${extras.length ? ` • ${extras.join(' • ')}` : ''}`,
    updated_at: now,
  }
}

function stripMarkdownStars(raw: string): string {
  return raw
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
}

function escapeLinkedInLittleText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/([()\[\]{}<>@*_~|])/g, '\\$1')
}

function getCandidateLinkedInVersions(): string[] {
  const candidates: string[] = []
  const envVer = (process.env.LINKEDIN_API_VERSION || '').trim()
  if (envVer) candidates.push(envVer)

  const now = new Date()
  for (const monthsBack of [2, 4, 6]) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - monthsBack, 1))
    const ym = `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}`
    candidates.push(ym)
  }
  candidates.push('202601', '202511')
  return Array.from(new Set(candidates))
}

async function linkedinRestFetch(
  url: string,
  token: string,
  init: { method?: 'GET' | 'POST'; body?: unknown } = {}
): Promise<{ res: Response; text: string; json: any; version: string }> {
  const versions = getCandidateLinkedInVersions()
  let lastResult: { res: Response; text: string; json: any; version: string } | null = null

  for (const version of versions) {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      'X-Restli-Protocol-Version': '2.0.0',
      'Linkedin-Version': version,
    }
    if (init.body !== undefined) {
      headers['Content-Type'] = 'application/json'
    }

    const res = await fetch(url, {
      method: init.method || 'GET',
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    })
    const text = await res.text()
    let json: any = null
    try {
      json = text ? JSON.parse(text) : {}
    } catch {
      json = null
    }

    lastResult = { res, text, json, version }
    const isVersionError =
      res.status === 426 ||
      /NONEXISTENT_VERSION|version.*not.*exist|invalid.*linkedin-version/i.test(text)
    if (!isVersionError) {
      return lastResult
    }
  }

  return lastResult!
}

function isLinkedInHostUrl(rawUrl: string): boolean {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase()
    return host === 'linkedin.com' || host.endsWith('.linkedin.com')
  } catch {
    return false
  }
}

async function publishToLinkedIn(
  conn: SocialConnectionRow,
  post: PublishPostInput
): Promise<ChannelDeliveryStatus> {
  const now = new Date().toISOString()
  const token = decryptToken(conn.access_token_enc)
  if (!token) {
    return { state: 'failed', note: 'LinkedIn access token missing.', updated_at: now }
  }

  const authorUrn =
    conn.metadata?.linkedin_author_urn ||
    (conn.account_id.startsWith('urn:') ? conn.account_id : `urn:li:person:${conn.account_id}`)

  const fullCopy = buildFullCopy(post)
  const titleTrimmed = (post.title || '').trim()
  const rawCombined =
    titleTrimmed &&
    fullCopy &&
    !fullCopy.toLowerCase().startsWith(titleTrimmed.toLowerCase())
      ? `${titleTrimmed}\n\n${fullCopy}`
      : fullCopy || titleTrimmed

  const cleanedText = stripMarkdownStars(rawCombined).slice(0, 2900)
  const commentary = escapeLinkedInLittleText(cleanedText)
  const cleanTitle = stripMarkdownStars(titleTrimmed || 'Media').slice(0, 200)

  const firstVideo = post.media_files.find((f) => f.kind === 'video')
  const firstDocument = post.media_files.find((f) => f.kind === 'document')
  const images = post.media_files.filter((f) => f.kind === 'image').slice(0, 9)
  const liOpts = post.platform_options?.linkedin
  const liFormat = liOpts?.format || 'auto'
  const linkedinExtras: string[] = []

  if (liFormat === 'video' && !firstVideo) {
    return {
      state: 'failed',
      note: 'LinkedIn Video format requires an uploaded video.',
      updated_at: now,
    }
  }
  if (liFormat === 'document' && !firstDocument) {
    return {
      state: 'failed',
      note: 'LinkedIn Document format requires an uploaded PDF or document.',
      updated_at: now,
    }
  }
  if (liFormat === 'image' && images.length === 0) {
    return {
      state: 'failed',
      note: 'LinkedIn Image format requires at least one uploaded image.',
      updated_at: now,
    }
  }

  const effectiveLiMode: 'text' | 'video' | 'document' | 'image' | 'article' =
    liFormat !== 'auto'
      ? liFormat
      : firstVideo
      ? 'video'
      : firstDocument
      ? 'document'
      : images.length > 0
      ? 'image'
      : 'article'

  let content: Record<string, any> | undefined

  // 1. Video upload flow via LinkedIn REST Videos API
  if (effectiveLiMode === 'video' && firstVideo) {
    const mediaRes = await fetch(firstVideo.url)
    if (!mediaRes.ok) {
      return {
        state: 'failed',
        note: `Could not download video for LinkedIn upload (HTTP ${mediaRes.status}).`,
        updated_at: now,
      }
    }
    const videoBuffer = Buffer.from(await mediaRes.arrayBuffer())
    if (videoBuffer.byteLength === 0) {
      return { state: 'failed', note: 'Uploaded video file is empty.', updated_at: now }
    }

    let thumbBuffer: Buffer | null = null
    if (liOpts?.cover_image_url) {
      try {
        const tRes = await fetch(liOpts.cover_image_url)
        if (tRes.ok) {
          const buf = Buffer.from(await tRes.arrayBuffer())
          if (buf.byteLength > 0) thumbBuffer = buf
        }
      } catch {}
    }

    let srtBuffer: Buffer | null = null
    if (liOpts?.captions_srt_url) {
      try {
        const sRes = await fetch(liOpts.captions_srt_url)
        if (sRes.ok) {
          const buf = Buffer.from(await sRes.arrayBuffer())
          if (buf.byteLength > 0) srtBuffer = buf
        }
      } catch {}
    }

    const initCall = await linkedinRestFetch(
      'https://api.linkedin.com/rest/videos?action=initializeUpload',
      token,
      {
        method: 'POST',
        body: {
          initializeUploadRequest: {
            owner: authorUrn,
            fileSizeBytes: videoBuffer.byteLength,
            uploadCaptions: Boolean(srtBuffer),
            uploadThumbnail: Boolean(thumbBuffer),
          },
        },
      }
    )

    const initVal = initCall.json?.value
    const videoUrn = String(initVal?.video || '')
    const uploadToken = String(initVal?.uploadToken || '')
    const instructions: Array<{
      uploadUrl: string
      firstByte: number
      lastByte: number
    }> = Array.isArray(initVal?.uploadInstructions) ? initVal.uploadInstructions : []

    if (!initCall.res.ok || !videoUrn || instructions.length === 0) {
      return {
        state: 'failed',
        note: `LinkedIn video init failed (${initCall.res.status}): ${initCall.text.slice(0, 180)}`,
        updated_at: now,
      }
    }

    const uploadedPartIds: string[] = []
    for (const inst of instructions) {
      const chunk = videoBuffer.subarray(inst.firstByte, inst.lastByte + 1)
      const putHeaders: Record<string, string> = {
        'Content-Type': 'application/octet-stream',
      }
      if (isLinkedInHostUrl(inst.uploadUrl)) {
        putHeaders.Authorization = `Bearer ${token}`
      }
      const putRes = await fetch(inst.uploadUrl, {
        method: 'PUT',
        headers: putHeaders,
        body: new Uint8Array(chunk),
      })
      if (!putRes.ok) {
        const putErr = await putRes.text().catch(() => '')
        return {
          state: 'failed',
          note: `LinkedIn video chunk upload failed (${putRes.status}): ${putErr.slice(0, 160)}`,
          updated_at: now,
        }
      }
      const etag = putRes.headers.get('etag')
      if (etag) uploadedPartIds.push(etag)
    }

    if (thumbBuffer && initVal?.thumbnailUploadUrl) {
      try {
        const thumbHeaders: Record<string, string> = { 'Content-Type': 'image/jpeg' }
        if (isLinkedInHostUrl(initVal.thumbnailUploadUrl)) {
          thumbHeaders.Authorization = `Bearer ${token}`
        }
        const thumbPut = await fetch(initVal.thumbnailUploadUrl, {
          method: 'PUT',
          headers: thumbHeaders,
          body: new Uint8Array(thumbBuffer),
        })
        if (thumbPut.ok) linkedinExtras.push('Cover image applied')
      } catch {}
    }

    if (srtBuffer && initVal?.captionsUploadUrl) {
      try {
        const capHeaders: Record<string, string> = { 'Content-Type': 'text/plain' }
        if (isLinkedInHostUrl(initVal.captionsUploadUrl)) {
          capHeaders.Authorization = `Bearer ${token}`
        }
        const capPut = await fetch(initVal.captionsUploadUrl, {
          method: 'PUT',
          headers: capHeaders,
          body: new Uint8Array(srtBuffer),
        })
        if (capPut.ok) linkedinExtras.push('SRT captions attached')
      } catch {}
    }

    const finalizeCall = await linkedinRestFetch(
      'https://api.linkedin.com/rest/videos?action=finalizeUpload',
      token,
      {
        method: 'POST',
        body: {
          finalizeUploadRequest: {
            video: videoUrn,
            uploadToken,
            uploadedPartIds,
          },
        },
      }
    )

    if (!finalizeCall.res.ok) {
      return {
        state: 'failed',
        note: `LinkedIn video finalize failed (${finalizeCall.res.status}): ${finalizeCall.text.slice(0, 180)}`,
        updated_at: now,
      }
    }

    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await sleep(2000)
      const statusCall = await linkedinRestFetch(
        `https://api.linkedin.com/rest/videos/${encodeURIComponent(videoUrn)}`,
        token,
        { method: 'GET' }
      )
      const videoStatus = String(statusCall.json?.status || '').toUpperCase()
      if (videoStatus === 'AVAILABLE') break
      if (videoStatus === 'PROCESSING_FAILED') {
        return {
          state: 'failed',
          note: 'LinkedIn rejected or failed while processing the uploaded video.',
          updated_at: new Date().toISOString(),
        }
      }
    }

    content = {
      media: {
        id: videoUrn,
        title: cleanTitle,
      },
    }
  } else if (effectiveLiMode === 'document' && firstDocument) {
    // 2. Document / PDF Carousel upload flow via LinkedIn REST Documents API
    const docRes = await fetch(firstDocument.url)
    if (!docRes.ok) {
      return {
        state: 'failed',
        note: `Could not download document for LinkedIn upload (HTTP ${docRes.status}).`,
        updated_at: now,
      }
    }
    const docBuffer = Buffer.from(await docRes.arrayBuffer())
    if (docBuffer.byteLength === 0) {
      return { state: 'failed', note: 'Uploaded document file is empty.', updated_at: now }
    }

    const initCall = await linkedinRestFetch(
      'https://api.linkedin.com/rest/documents?action=initializeUpload',
      token,
      {
        method: 'POST',
        body: {
          initializeUploadRequest: {
            owner: authorUrn,
          },
        },
      }
    )

    const initVal = initCall.json?.value
    const documentUrn = String(initVal?.document || '')
    const uploadUrl = String(initVal?.uploadUrl || '')
    if (!initCall.res.ok || !documentUrn || !uploadUrl) {
      return {
        state: 'failed',
        note: `LinkedIn document init failed (${initCall.res.status}): ${initCall.text.slice(0, 180)}`,
        updated_at: now,
      }
    }

    const putHeaders: Record<string, string> = {
      'Content-Type': firstDocument.mime_type || 'application/pdf',
    }
    if (isLinkedInHostUrl(uploadUrl)) {
      putHeaders.Authorization = `Bearer ${token}`
    }
    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: putHeaders,
      body: new Uint8Array(docBuffer),
    })
    if (!putRes.ok) {
      const putErr = await putRes.text().catch(() => '')
      return {
        state: 'failed',
        note: `LinkedIn document upload failed (${putRes.status}): ${putErr.slice(0, 160)}`,
        updated_at: now,
      }
    }

    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await sleep(1500)
      const statusCall = await linkedinRestFetch(
        `https://api.linkedin.com/rest/documents/${encodeURIComponent(documentUrn)}`,
        token,
        { method: 'GET' }
      )
      const docStatus = String(statusCall.json?.status || '').toUpperCase()
      if (docStatus === 'AVAILABLE') break
      if (docStatus === 'PROCESSING_FAILED' || docStatus === 'FAILED') {
        return {
          state: 'failed',
          note: 'LinkedIn rejected or failed while processing the uploaded document.',
          updated_at: new Date().toISOString(),
        }
      }
    }

    const docTitle = stripMarkdownStars(
      titleTrimmed || firstDocument.name.replace(/\.[^.]+$/, '') || 'Document'
    ).slice(0, 200)
    content = {
      media: {
        id: documentUrn,
        title: docTitle,
      },
    }
  } else if (effectiveLiMode === 'image' && images.length > 0) {
    // 2. Image / Multi-Image upload flow via LinkedIn REST Images API
    const imageUrns: string[] = []
    for (const img of images) {
      const imgRes = await fetch(img.url)
      if (!imgRes.ok) {
        return {
          state: 'failed',
          note: `Could not download image for LinkedIn upload (HTTP ${imgRes.status}).`,
          updated_at: now,
        }
      }
      const imgBuffer = Buffer.from(await imgRes.arrayBuffer())
      const initCall = await linkedinRestFetch(
        'https://api.linkedin.com/rest/images?action=initializeUpload',
        token,
        {
          method: 'POST',
          body: {
            initializeUploadRequest: {
              owner: authorUrn,
            },
          },
        }
      )
      const initVal = initCall.json?.value
      const imageUrn = String(initVal?.image || '')
      const uploadUrl = String(initVal?.uploadUrl || '')
      if (!initCall.res.ok || !imageUrn || !uploadUrl) {
        return {
          state: 'failed',
          note: `LinkedIn image init failed (${initCall.res.status}): ${initCall.text.slice(0, 180)}`,
          updated_at: now,
        }
      }

      const putHeaders: Record<string, string> = {
        'Content-Type': img.mime_type || 'image/jpeg',
      }
      if (isLinkedInHostUrl(uploadUrl)) {
        putHeaders.Authorization = `Bearer ${token}`
      }
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        headers: putHeaders,
        body: new Uint8Array(imgBuffer),
      })
      if (!putRes.ok) {
        const putErr = await putRes.text().catch(() => '')
        return {
          state: 'failed',
          note: `LinkedIn image upload failed (${putRes.status}): ${putErr.slice(0, 160)}`,
          updated_at: now,
        }
      }
      imageUrns.push(imageUrn)
    }

    if (imageUrns.length === 1) {
      content = {
        media: {
          id: imageUrns[0],
          altText: cleanTitle,
        },
      }
    } else if (imageUrns.length > 1) {
      content = {
        multiImage: {
          images: imageUrns.map((id) => ({
            id,
            altText: cleanTitle,
          })),
        },
      }
    }
  } else if (
    (effectiveLiMode === 'text' || effectiveLiMode === 'article') &&
    post.cta_url &&
    shouldIncludeCtaInCaption(post)
  ) {
    // 3. Article CTA link fallback
    content = {
      article: {
        source: post.cta_url,
        title: stripMarkdownStars(titleTrimmed || post.cta_url).slice(0, 200),
      },
    }
  }

  // 4. Create the post via LinkedIn REST Posts API
  const postPayload: Record<string, any> = {
    author: authorUrn,
    commentary,
    visibility: 'PUBLIC',
    distribution: {
      feedDistribution: 'MAIN_FEED',
      targetEntities: [],
      thirdPartyDistributionChannels: [],
    },
    lifecycleState: 'PUBLISHED',
    isReshareDisabledByAuthor: false,
  }
  if (content) {
    postPayload.content = content
  }

  const postCall = await linkedinRestFetch('https://api.linkedin.com/rest/posts', token, {
    method: 'POST',
    body: postPayload,
  })

  if (!postCall.res.ok) {
    return {
      state: 'failed',
      note: `LinkedIn API error (${postCall.res.status}): ${postCall.text.slice(0, 180)}`,
      updated_at: new Date().toISOString(),
    }
  }

  const postUrn =
    postCall.res.headers.get('x-restli-id') ||
    (typeof postCall.json?.id === 'string' ? postCall.json.id : '')
  if (post.first_comment?.trim() && postUrn) {
    const commentBody = {
      actor: authorUrn,
      object: postUrn,
      message: {
        text: stripMarkdownStars(post.first_comment.trim()).slice(0, 1250),
      },
    }
    try {
      let commentOk = false
      let commentErrDetail = ''
      const restComment = await linkedinRestFetch(
        `https://api.linkedin.com/rest/socialActions/${encodeURIComponent(postUrn)}/comments`,
        token,
        { method: 'POST', body: commentBody }
      )
      if (restComment.res.ok) {
        commentOk = true
      } else {
        commentErrDetail = String(restComment.res.status)
        if ([400, 403, 404].includes(restComment.res.status)) {
          const v2Res = await fetch(
            `https://api.linkedin.com/v2/socialActions/${encodeURIComponent(postUrn)}/comments`,
            {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${token}`,
                'X-Restli-Protocol-Version': '2.0.0',
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(commentBody),
            }
          )
          if (v2Res.ok) {
            commentOk = true
          } else {
            commentErrDetail = String(v2Res.status)
          }
        }
      }
      linkedinExtras.push(commentOk ? 'First comment posted' : `First comment skipped (${commentErrDetail})`)
    } catch {
      linkedinExtras.push('First comment skipped')
    }
  }

  return {
    state: 'live',
    url: postUrn ? `https://www.linkedin.com/feed/update/${postUrn}/` : undefined,
    note: `Published live to LinkedIn (${conn.account_name})${linkedinExtras.length ? ` • ${linkedinExtras.join(' • ')}` : ''}`,
    updated_at: new Date().toISOString(),
  }
}

export function extractYouTubeVideoId(url?: string | null): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    if (u.hostname.includes('youtu.be')) {
      return u.pathname.replace(/^\//, '').split('/')[0] || null
    }
    if (u.searchParams.get('v')) return u.searchParams.get('v')
    const shortsMatch = u.pathname.match(/\/shorts\/([^/?]+)/)
    if (shortsMatch?.[1]) return shortsMatch[1]
  } catch {}
  return null
}

export async function applyYouTubePostEnhancements(
  db: any,
  organizationSlug: string,
  videoId: string,
  opts: {
    thumbnailUrl?: string | null
    firstComment?: string | null
    postComment?: boolean
  }
): Promise<{ thumbnailApplied: boolean; commentPosted: boolean; notes: string[] }> {
  const notes: string[] = []
  let thumbnailApplied = false
  let commentPosted = false

  if (!videoId || (!opts.thumbnailUrl && !(opts.postComment && opts.firstComment?.trim()))) {
    return { thumbnailApplied, commentPosted, notes }
  }

  const { data: conn } = await db
    .from('marketing_social_connections')
    .select('*')
    .eq('organization_slug', organizationSlug)
    .eq('channel', 'youtube')
    .eq('status', 'connected')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!conn) return { thumbnailApplied, commentPosted, notes }

  const token = await refreshYouTubeAccessToken(conn as SocialConnectionRow, db)
  if (!token) return { thumbnailApplied, commentPosted, notes }

  if (opts.thumbnailUrl) {
    try {
      const imgRes = await fetch(opts.thumbnailUrl)
      if (imgRes.ok) {
        const imgBuf = await imgRes.arrayBuffer()
        const contentType = imgRes.headers.get('content-type') || 'image/jpeg'
        const thumbRes = await fetch(
          `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(
            videoId
          )}&uploadType=media`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': contentType.startsWith('image/') ? contentType : 'image/jpeg',
            },
            body: imgBuf,
          }
        )
        if (thumbRes.ok) {
          thumbnailApplied = true
          notes.push('Thumbnail applied')
        } else {
          const tErr = await thumbRes.json().catch(() => ({}))
          notes.push(`Thumbnail skipped (${tErr?.error?.message || thumbRes.status})`)
        }
      }
    } catch {
      notes.push('Thumbnail skipped')
    }
  }

  if (opts.postComment && opts.firstComment?.trim()) {
    try {
      const commentRes = await fetch(
        'https://www.googleapis.com/youtube/v3/commentThreads?part=snippet',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            snippet: {
              videoId,
              topLevelComment: {
                snippet: {
                  textOriginal: opts.firstComment.trim().slice(0, 10000),
                },
              },
            },
          }),
        }
      )
      if (commentRes.ok) {
        commentPosted = true
        notes.push('First comment posted')
      } else {
        const cErr = await commentRes.json().catch(() => ({}))
        notes.push(`First comment skipped (${cErr?.error?.message || commentRes.status})`)
      }
    } catch {
      notes.push('First comment skipped')
    }
  }

  return { thumbnailApplied, commentPosted, notes }
}

export async function updateYouTubeScheduledVideo(
  db: any,
  organizationSlug: string,
  videoId: string,
  opts: {
    title: string
    caption: string
    hashtags?: string | null
    ctaUrl?: string | null
    firstComment?: string | null
    omitCtaFromCaption?: boolean
    scheduledAt?: string | null
    thumbnailUrl?: string | null
  }
): Promise<{ updated: boolean; notes: string[] }> {
  const notes: string[] = []
  let updated = false

  if (!videoId) {
    return { updated, notes }
  }

  try {
    const { data: conn } = await db
      .from('marketing_social_connections')
      .select('*')
      .eq('organization_slug', organizationSlug)
      .eq('channel', 'youtube')
      .eq('status', 'connected')
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (!conn) return { updated, notes }

    const token = await refreshYouTubeAccessToken(conn as SocialConnectionRow, db)
    if (!token) return { updated, notes }

    const getRes = await fetch(
      `https://www.googleapis.com/youtube/v3/videos?part=snippet,status&id=${encodeURIComponent(
        videoId
      )}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    )
    const getJson = await getRes.json().catch(() => ({}))
    const existingItem = Array.isArray(getJson?.items) ? getJson.items[0] : null
    const categoryId = String(existingItem?.snippet?.categoryId || '22')
    const privacyStatus = String(existingItem?.status?.privacyStatus || 'private')

    const fullDescription = buildFullCopy({
      title: opts.title,
      caption: opts.caption,
      hashtags: opts.hashtags,
      cta_url: opts.ctaUrl,
      first_comment: opts.firstComment,
      platform_options: { omit_cta_from_caption: opts.omitCtaFromCaption },
      media_files: [],
    }).slice(0, 5000)

    const tags = (opts.hashtags || '')
      .split(/[\s,#]+/)
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 15)

    const statusPayload: Record<string, any> = { privacyStatus }
    if (privacyStatus === 'private' && opts.scheduledAt) {
      const schedDate = new Date(opts.scheduledAt)
      if (!Number.isNaN(schedDate.getTime()) && schedDate.getTime() > Date.now() + 60_000) {
        statusPayload.publishAt = schedDate.toISOString()
      }
    }

    const putRes = await fetch(
      'https://www.googleapis.com/youtube/v3/videos?part=snippet,status',
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify({
          id: videoId,
          snippet: {
            title: opts.title.slice(0, 100),
            description: fullDescription,
            tags,
            categoryId,
          },
          status: statusPayload,
        }),
      }
    )

    if (putRes.ok) {
      updated = true
      notes.push('YouTube video metadata synced')
    } else {
      const putErr = await putRes.json().catch(() => ({}))
      const errMsg = putErr?.error?.message || `HTTP ${putRes.status}`
      notes.push(`YouTube sync skipped (${errMsg})`)
    }

    if (opts.thumbnailUrl) {
      const thumbRes = await applyYouTubePostEnhancements(db, organizationSlug, videoId, {
        thumbnailUrl: opts.thumbnailUrl,
        postComment: false,
      })
      if (thumbRes.notes.length > 0) {
        notes.push(...thumbRes.notes)
      }
    }
  } catch (err: any) {
    notes.push(`YouTube sync skipped (${err?.message || 'network error'})`)
  }

  return { updated, notes }
}

async function publishToYouTube(
  conn: SocialConnectionRow,
  post: PublishPostInput,
  db: any
): Promise<ChannelDeliveryStatus> {
  const now = new Date().toISOString()
  const firstVideo = post.media_files.find((f) => f.kind === 'video')
  if (!firstVideo) {
    return {
      state: 'failed',
      note: 'YouTube requires an uploaded video file (MP4/MOV/WebM).',
      updated_at: now,
    }
  }

  const token = await refreshYouTubeAccessToken(conn, db)
  if (!token) {
    return { state: 'failed', note: 'YouTube OAuth token missing or expired.', updated_at: now }
  }

  const videoRes = await fetch(firstVideo.url)
  if (!videoRes.ok) {
    return { state: 'failed', note: 'Could not download uploaded video for YouTube.', updated_at: now }
  }
  const videoBytes = await videoRes.arrayBuffer()
  const mimeType = firstVideo.mime_type || 'video/mp4'

  const ytFormat = post.platform_options?.youtube?.format || 'auto'
  let fullDescription = buildFullCopy(post)
  if (ytFormat === 'short' && !/#shorts\b/i.test(fullDescription)) {
    fullDescription = fullDescription ? `${fullDescription}\n\n#Shorts` : '#Shorts'
  }
  const rawYtTags = (post.hashtags || '')
    .split(/[\s,#]+/)
    .map((t) => t.trim())
    .filter(Boolean)
  if (
    ytFormat === 'short' &&
    !rawYtTags.some((t) => t.toLowerCase() === 'shorts')
  ) {
    rawYtTags.unshift('Shorts')
  }

  const metadata = {
    snippet: {
      title: post.title.slice(0, 100),
      description: fullDescription.slice(0, 5000),
      tags: rawYtTags.slice(0, 15),
    },
    status: {
      privacyStatus: 'public',
    },
  }

  // Step 1: Initialize a YouTube Resumable Upload session (reliable for videos up to 50 MB+)
  const initRes = await fetch(
    'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(videoBytes.byteLength),
        'X-Upload-Content-Type': mimeType,
      },
      body: JSON.stringify(metadata),
    }
  )

  const uploadLocation = initRes.headers.get('location')
  if (!initRes.ok || !uploadLocation) {
    const errJson = await initRes.json().catch(() => ({}))
    return {
      state: 'failed',
      note: errJson?.error?.message || `YouTube upload init failed (HTTP ${initRes.status}).`,
      updated_at: now,
    }
  }

  // Step 2: Upload the raw video bytes directly to Google's resumable upload URI
  const uploadRes = await fetch(uploadLocation, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': mimeType,
      'Content-Length': String(videoBytes.byteLength),
    },
    body: videoBytes,
  })

  const data = await uploadRes.json().catch(() => ({}))
  if (!uploadRes.ok || !data.id) {
    return {
      state: 'failed',
      note: data?.error?.message || `YouTube video upload failed (HTTP ${uploadRes.status}).`,
      updated_at: now,
    }
  }

  const enhancement = await applyYouTubePostEnhancements(
    db,
    conn.organization_slug,
    String(data.id),
    {
      thumbnailUrl: post.platform_options?.youtube?.thumbnail_url,
      firstComment: post.first_comment,
      postComment: true,
    }
  )

  if (ytFormat === 'short') {
    enhancement.notes.unshift('YouTube Short')
  }

  return {
    state: 'live',
    url: `https://youtu.be/${data.id}`,
    note: `Uploaded live to YouTube (${conn.account_name})${enhancement.notes.length ? ` • ${enhancement.notes.join(' • ')}` : ''}`,
    updated_at: now,
  }
}

async function resolveTikTokPublishedUrl(
  token: string,
  publishId: string | undefined,
  accountHandle: string | null | undefined,
  useDirectPost: boolean
): Promise<string | undefined> {
  const cleanHandle = accountHandle
    ? accountHandle.startsWith('@')
      ? accountHandle
      : `@${accountHandle}`
    : undefined
  const profileUrl = cleanHandle ? `https://www.tiktok.com/${cleanHandle}` : undefined
  if (!useDirectPost || !publishId) return profileUrl

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await sleep(2000)
    try {
      const statusRes = await fetch('https://open.tiktokapis.com/v2/post/publish/status/fetch/', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify({ publish_id: publishId }),
      })
      const statusJson = await statusRes.json().catch(() => ({}))
      const rawIds = statusJson?.data?.publicaly_available_post_id
      const videoId = Array.isArray(rawIds)
        ? rawIds[0]
        : typeof rawIds === 'string' || typeof rawIds === 'number'
        ? rawIds
        : null
      if (videoId && cleanHandle) {
        return `https://www.tiktok.com/${cleanHandle}/video/${String(videoId)}`
      }
      const statusStr = String(statusJson?.data?.status || '').toUpperCase()
      if (statusStr === 'FAILED') break
    } catch {}
  }
  return profileUrl
}

async function publishToTikTokBusiness(
  conn: SocialConnectionRow,
  post: PublishPostInput,
  token: string,
  effectiveTtFormat: 'video' | 'photo',
  firstVideo: MarketingMediaFile | undefined,
  images: MarketingMediaFile[]
): Promise<ChannelDeliveryStatus> {
  const now = new Date().toISOString()
  const businessId = String(
    conn.metadata?.business_id || conn.metadata?.tiktok_open_id || conn.account_id
  )
  const ttOpts = post.platform_options?.tiktok
  const cleanHandle = conn.account_handle
    ? conn.account_handle.startsWith('@')
      ? conn.account_handle
      : '@' + conn.account_handle
    : undefined
  const profileUrl = cleanHandle ? 'https://www.tiktok.com/' + cleanHandle : undefined

  if (effectiveTtFormat === 'photo') {
    const res = await fetch('https://business-api.tiktok.com/open_api/v1.3/business/photo/publish/', {
      method: 'POST',
      headers: {
        'Access-Token': token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        business_id: businessId,
        photo_images: images.slice(0, 35).map((i) => i.url),
        photo_cover_index: 0,
        post_info: {
          title: post.title.trim().slice(0, 90),
          caption: buildFullCopy(post).slice(0, 4000),
          privacy_level: 'PUBLIC_TO_EVERYONE',
          disable_comment: ttOpts?.allow_comments === false,
        },
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || (data?.code !== undefined && Number(data.code) !== 0)) {
      return {
        state: 'failed',
        note: data?.message || `TikTok Business Photo publish failed (HTTP ${res.status}).`,
        updated_at: now,
      }
    }
    return {
      state: 'live',
      url: profileUrl,
      note:
        'Published Photo Carousel directly to TikTok Business (' +
        conn.account_name +
        ') with title, caption & hashtags',
      updated_at: now,
    }
  }

  if (!firstVideo) {
    return {
      state: 'failed',
      note: 'TikTok requires an uploaded vertical video (MP4/MOV).',
      updated_at: now,
    }
  }

  const postInfo: Record<string, any> = {
    caption: buildTikTokCaption(post, 2200),
    privacy_level: 'PUBLIC_TO_EVERYONE',
    disable_comment: ttOpts?.allow_comments === false,
    disable_duet: ttOpts?.allow_duet === false,
    disable_stitch: ttOpts?.allow_stitch === false,
  }
  if (
    typeof ttOpts?.cover_timestamp_sec === 'number' &&
    !Number.isNaN(ttOpts.cover_timestamp_sec) &&
    ttOpts.cover_timestamp_sec >= 0
  ) {
    postInfo.video_cover_timestamp_ms = Math.round(ttOpts.cover_timestamp_sec * 1000)
  }

  const res = await fetch('https://business-api.tiktok.com/open_api/v1.3/business/video/publish/', {
    method: 'POST',
    headers: {
      'Access-Token': token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      business_id: businessId,
      video_url: firstVideo.url,
      post_info: postInfo,
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || (data?.code !== undefined && Number(data.code) !== 0)) {
    return {
      state: 'failed',
      note: data?.message || `TikTok Business video publish failed (HTTP ${res.status}).`,
      updated_at: now,
    }
  }

  const postUrl =
    data?.data?.item_id && cleanHandle
      ? 'https://www.tiktok.com/' + cleanHandle + '/video/' + String(data.data.item_id)
      : profileUrl

  return {
    state: 'live',
    url: postUrl,
    note:
      'Published directly to TikTok Business (' +
      conn.account_name +
      ') with title, caption & hashtags',
    updated_at: now,
  }
}

async function publishToTikTok(
  conn: SocialConnectionRow,
  post: PublishPostInput,
  db: any
): Promise<ChannelDeliveryStatus> {
  const now = new Date().toISOString()
  const images = post.media_files.filter((f) => f.kind === 'image')
  const firstVideo = post.media_files.find((f) => f.kind === 'video')
  const ttOpts = post.platform_options?.tiktok
  const ttFormat = ttOpts?.format || 'auto'
  const effectiveTtFormat: 'video' | 'photo' =
    ttFormat === 'auto' ? (firstVideo ? 'video' : images.length > 0 ? 'photo' : 'video') : ttFormat

  if (effectiveTtFormat === 'photo' && images.length === 0) {
    return {
      state: 'failed',
      note: 'TikTok Photo Carousel requires at least one uploaded image.',
      updated_at: now,
    }
  }
  if (effectiveTtFormat === 'video' && !firstVideo) {
    return {
      state: 'failed',
      note: 'TikTok requires an uploaded vertical video (MP4/MOV).',
      updated_at: now,
    }
  }

  const token = await refreshTikTokAccessToken(conn, db)
  if (!token) {
    return { state: 'failed', note: 'TikTok OAuth token missing or expired.', updated_at: now }
  }

  if (conn.metadata?.auth_method === 'tiktok_business') {
    return publishToTikTokBusiness(conn, post, token, effectiveTtFormat, firstVideo, images)
  }

  const useDirectPost = process.env.TIKTOK_DIRECT_POST_APPROVED === 'true'

  if (effectiveTtFormat === 'photo') {
    const photoPayload = {
      post_info: {
        title: post.title.trim().slice(0, 90),
        description: buildFullCopy(post).slice(0, 4000),
        privacy_level: useDirectPost ? 'PUBLIC_TO_EVERYONE' : 'SELF_ONLY',
        disable_comment: ttOpts?.allow_comments === false,
        auto_add_music: true,
      },
      source_info: {
        source: 'PULL_FROM_URL',
        photo_cover_index: 0,
        photo_images: images.slice(0, 35).map((i) => i.url),
      },
      post_mode: useDirectPost ? 'DIRECT_POST' : 'MEDIA_UPLOAD',
      media_type: 'PHOTO',
    }

    const photoRes = await fetch('https://open.tiktokapis.com/v2/post/publish/content/init/', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(photoPayload),
    })
    const photoData = await photoRes.json().catch(() => ({}))
    if (!photoRes.ok || (photoData.error && photoData.error.code !== 'ok')) {
      return {
        state: 'failed',
        note:
          photoData?.error?.message ||
          `TikTok Photo Carousel failed (HTTP ${photoRes.status}).`,
        updated_at: now,
      }
    }

    const tikTokUrl = await resolveTikTokPublishedUrl(
      token,
      photoData?.data?.publish_id,
      conn.account_handle,
      useDirectPost
    )
    return {
      state: useDirectPost ? 'live' : 'dispatched',
      url: tikTokUrl,
      note: useDirectPost
        ? `Published Photo Carousel directly to TikTok (${conn.account_name})`
        : `Sent Photo Carousel to TikTok Inbox/Drafts (${conn.account_name}) — open TikTok notifications to publish`,
      updated_at: now,
    }
  }

  if (!firstVideo) {
    return {
      state: 'failed',
      note: 'TikTok requires an uploaded vertical video (MP4/MOV).',
      updated_at: now,
    }
  }

  const endpoint = useDirectPost
    ? 'https://open.tiktokapis.com/v2/post/publish/video/init/'
    : 'https://open.tiktokapis.com/v2/post/publish/inbox/video/init/'

  // If the video is hosted on our verified Cloudflare R2 domain (e.g. https://media.cillah.dev/...),
  // TikTok pulls even multi-GB videos directly from R2 in ~1s with ZERO Vercel memory/bandwidth!
  const r2Base = getR2PublicBaseUrl()
  const isVerifiedR2Url = Boolean(r2Base && firstVideo.url.startsWith(r2Base))

  const buildTikTokPostInfo = (privacyLevel: string) => {
    const info: Record<string, any> = {
      title: buildTikTokCaption(post, 2200),
      privacy_level: privacyLevel,
    }
    if (
      typeof ttOpts?.cover_timestamp_sec === 'number' &&
      !Number.isNaN(ttOpts.cover_timestamp_sec) &&
      ttOpts.cover_timestamp_sec >= 0
    ) {
      info.video_cover_timestamp_ms = Math.round(ttOpts.cover_timestamp_sec * 1000)
    }
    if (ttOpts?.allow_comments === false) info.disable_comment = true
    if (ttOpts?.allow_duet === false) info.disable_duet = true
    if (ttOpts?.allow_stitch === false) info.disable_stitch = true
    return info
  }

  if (isVerifiedR2Url) {
    const pullPayload = useDirectPost
      ? {
          post_info: buildTikTokPostInfo('PUBLIC_TO_EVERYONE'),
          source_info: {
            source: 'PULL_FROM_URL',
            video_url: firstVideo.url,
          },
        }
      : {
          source_info: {
            source: 'PULL_FROM_URL',
            video_url: firstVideo.url,
          },
        }

    const pullRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(pullPayload),
    })
    const pullData = await pullRes.json().catch(() => ({}))

    if (!pullRes.ok || (pullData.error && pullData.error.code !== 'ok')) {
      const pullErrCode = String(pullData?.error?.code || '').toLowerCase()
      const pullErrMsg = String(pullData?.error?.message || '')
      const isUrlOwnershipError =
        pullErrCode === 'url_ownership_unverified' ||
        /url ownership|pull_from_url|verify.*domain/i.test(pullErrMsg)

      if (!isUrlOwnershipError) {
        return {
          state: 'failed',
          note: pullErrMsg || `TikTok Pull-from-URL failed (HTTP ${pullRes.status}).`,
          updated_at: now,
        }
      }
      // Fall through to chunked FILE_UPLOAD when TikTok has not yet activated URL ownership for this domain
    } else {
      const tikTokUrl = await resolveTikTokPublishedUrl(
        token,
        pullData?.data?.publish_id,
        conn.account_handle,
        useDirectPost
      )

      return {
        state: useDirectPost ? 'live' : 'dispatched',
        url: tikTokUrl,
        note: useDirectPost
          ? `Published directly to TikTok from Cloudflare R2 (${conn.account_name})`
          : `Sent to TikTok Inbox/Drafts via Cloudflare R2 (${conn.account_name}) — open TikTok notifications to publish`,
        updated_at: now,
      }
    }
  }

  // Fallback for non-R2 videos or unverified PULL_FROM_URL domains: stream via TikTok chunked FILE_UPLOAD over HTTP/1.1
  const videoRes = await fetch(firstVideo.url)
  if (!videoRes.ok) {
    return {
      state: 'failed',
      note: 'Could not download uploaded video for TikTok.',
      updated_at: now,
    }
  }
  const videoBytes = await videoRes.arrayBuffer()
  const videoSize = videoBytes.byteLength
  if (videoSize === 0) {
    return {
      state: 'failed',
      note: 'Uploaded video file is empty.',
      updated_at: now,
    }
  }
  const mimeType = firstVideo.mime_type || 'video/mp4'

  const MAX_SINGLE_CHUNK = 64 * 1024 * 1024 // 64 MB TikTok max standard chunk
  const MULTI_CHUNK_SIZE = 10 * 1024 * 1024 // 10 MB per chunk (between 5 MB min & 64 MB max)
  const chunkSize = videoSize <= MAX_SINGLE_CHUNK ? videoSize : MULTI_CHUNK_SIZE
  const totalChunkCount =
    videoSize <= MAX_SINGLE_CHUNK ? 1 : Math.max(1, Math.floor(videoSize / chunkSize))

  const sourceInfo = {
    source: 'FILE_UPLOAD',
    video_size: videoSize,
    chunk_size: chunkSize,
    total_chunk_count: totalChunkCount,
  }

  const payload = useDirectPost
    ? {
        post_info: buildTikTokPostInfo('PUBLIC_TO_EVERYONE'),
        source_info: sourceInfo,
      }
    : {
        source_info: sourceInfo,
      }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify(payload),
  })
  const data = await res.json().catch(() => ({}))

  if (!res.ok || (data.error && data.error.code !== 'ok') || !data.data?.upload_url) {
    return {
      state: 'failed',
      note: data?.error?.message || `TikTok Content Posting API init failed (HTTP ${res.status}).`,
      updated_at: now,
    }
  }

  // Step 2: PUT video chunks sequentially to TikTok's signed upload_url over strict HTTP/1.1 (with retry on transient 502/503/504)
  const videoBuffer = Buffer.from(videoBytes)
  const putTikTokChunk = (
    targetUrl: string,
    chunkBuf: Buffer,
    start: number,
    end: number,
    totalSize: number
  ): Promise<{ status: number; body: string }> =>
    new Promise((resolve, reject) => {
      const parsedUrl = new URL(targetUrl)
      const req = https.request(
        {
          hostname: parsedUrl.hostname,
          port: parsedUrl.port || 443,
          path: `${parsedUrl.pathname}${parsedUrl.search}`,
          method: 'PUT',
          headers: {
            'Content-Type': mimeType,
            'Content-Length': chunkBuf.length,
            'Content-Range': `bytes ${start}-${end}/${totalSize}`,
          },
        },
        (resp) => {
          let respBody = ''
          resp.on('data', (chunk) => {
            respBody += chunk.toString()
          })
          resp.on('end', () => {
            resolve({ status: resp.statusCode || 0, body: respBody })
          })
        }
      )
      req.on('error', reject)
      req.write(chunkBuf)
      req.end()
    })

  for (let chunkIdx = 0; chunkIdx < totalChunkCount; chunkIdx += 1) {
    const start = chunkIdx * chunkSize
    const end = chunkIdx === totalChunkCount - 1 ? videoSize - 1 : start + chunkSize - 1
    const chunkBuf = videoBuffer.subarray(start, end + 1)

    let putResult = { status: 0, body: '' }
    for (let attempt = 0; attempt < 3; attempt++) {
      putResult = await putTikTokChunk(data.data.upload_url, chunkBuf, start, end, videoSize)
      if (putResult.status >= 200 && putResult.status < 300) break
      if (putResult.status !== 502 && putResult.status !== 503 && putResult.status !== 504) break
      await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)))
    }

    if (putResult.status < 200 || putResult.status >= 300) {
      return {
        state: 'failed',
        note: `TikTok binary video upload failed on chunk ${chunkIdx + 1}/${totalChunkCount} (HTTP ${putResult.status})${putResult.body ? `: ${putResult.body.slice(0, 140)}` : ''}`,
        updated_at: now,
      }
    }
  }

  const tikTokUrl = await resolveTikTokPublishedUrl(
    token,
    data?.data?.publish_id,
    conn.account_handle,
    useDirectPost
  )

  return {
    state: useDirectPost ? 'live' : 'dispatched',
    url: tikTokUrl,
    note: useDirectPost
      ? `Uploaded directly to TikTok (${conn.account_name})`
      : `Sent to TikTok Inbox/Drafts (${conn.account_name}) — open TikTok app notifications to publish`,
    updated_at: now,
  }
}

async function publishToWhatsAppStatus(
  conn: SocialConnectionRow,
  post: PublishPostInput
): Promise<ChannelDeliveryStatus> {
  const now = new Date().toISOString()
  const gatewayUrl = conn.metadata?.gateway_url
  const token = decryptToken(conn.access_token_enc)

  if (!gatewayUrl || !token) {
    return {
      state: 'dispatched',
      note: 'Ready for WhatsApp Status share (connect Whapi/Evolution gateway for auto-post).',
      updated_at: now,
    }
  }

  const firstMedia = post.media_files.find((f) => f.kind === 'image' || f.kind === 'video')
  const fullCaption = buildFullCopy(post).slice(0, 700)
  const isEvolutionApi = /\/message\/sendstatus/i.test(gatewayUrl)

  const headers: Record<string, string> = isEvolutionApi
    ? {
        apikey: token,
        'Content-Type': 'application/json',
      }
    : {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      }

  const body = isEvolutionApi
    ? firstMedia
      ? {
          type: firstMedia.kind,
          content: firstMedia.url,
          caption: fullCaption,
          allContacts: true,
        }
      : {
          type: 'text',
          content: fullCaption,
          backgroundColor: '#0B141A',
          font: 1,
          allContacts: true,
        }
    : {
        caption: fullCaption,
        media: firstMedia?.url,
        media_type: firstMedia?.kind || 'text',
      }

  const res = await fetch(gatewayUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })

  if (!res.ok) {
    const errText = await res.text().catch(() => '')
    return {
      state: 'failed',
      note: `WhatsApp Status gateway error (${res.status})${errText ? `: ${errText.slice(0, 120)}` : '.'}`,
      updated_at: now,
    }
  }

  return {
    state: 'live',
    note: `Posted to WhatsApp Status (${conn.account_name})`,
    updated_at: now,
  }
}

/**
 * Publishes to every connected social channel for an organization and returns per-channel status updates.
 */
export async function dispatchToConnectedSocialChannels(
  db: any,
  organizationSlug: string,
  channels: string[],
  post: PublishPostInput,
  onChannelComplete?: (channel: string, status: ChannelDeliveryStatus) => Promise<void> | void
): Promise<Record<string, ChannelDeliveryStatus>> {
  const socialChannels = channels.filter(
    (c) => c !== 'website_articles' && c !== 'website_use_cases'
  )
  const results: Record<string, ChannelDeliveryStatus> = {}
  if (socialChannels.length === 0) return results

  const { data: connections, error } = await db
    .from('marketing_social_connections')
    .select('*')
    .eq('organization_slug', organizationSlug)
    .eq('status', 'connected')
    .in('channel', socialChannels)
    .order('updated_at', { ascending: false })

  const now = new Date().toISOString()
  const connByChannel = new Map<string, SocialConnectionRow>()
  if (!error && Array.isArray(connections)) {
    for (const c of connections) {
      if (c.channel === 'tiktok' && c.metadata?.auth_method === 'tiktok_mcp') {
        continue
      }
      const existing = connByChannel.get(c.channel)
      if (!existing) {
        connByChannel.set(c.channel, c)
      } else if (
        c.channel === 'tiktok' &&
        c.metadata?.auth_method === 'tiktok_business' &&
        existing.metadata?.auth_method !== 'tiktok_business'
      ) {
        connByChannel.set(c.channel, c)
      }
    }
  }

  await Promise.all(
    socialChannels.map(async (channel) => {
      let channelStatus: ChannelDeliveryStatus
      const conn = connByChannel.get(channel)
      if (!conn) {
        channelStatus = {
          state: 'queued_webhook',
          note: 'Account not connected yet — open Connected Accounts to link OAuth.',
          updated_at: now,
        }
      } else {
        try {
          if (channel === 'facebook') {
            channelStatus = await publishToFacebook(conn, post)
          } else if (channel === 'instagram') {
            channelStatus = await publishToInstagram(conn, post)
          } else if (channel === 'linkedin') {
            channelStatus = await publishToLinkedIn(conn, post)
          } else if (channel === 'youtube') {
            channelStatus = await publishToYouTube(conn, post, db)
          } else if (channel === 'tiktok') {
            channelStatus = await publishToTikTok(conn, post, db)
          } else if (channel === 'whatsapp_status') {
            channelStatus = await publishToWhatsAppStatus(conn, post)
          } else {
            channelStatus = {
              state: 'queued_webhook',
              note: `Channel "${channel}" is queued for webhook dispatch.`,
              updated_at: now,
            }
          }
        } catch (err: any) {
          channelStatus = {
            state: 'failed',
            note: err?.message || `Unexpected error publishing to ${channel}.`,
            updated_at: new Date().toISOString(),
          }
        }
      }

      results[channel] = channelStatus
      if (onChannelComplete) {
        try {
          await onChannelComplete(channel, channelStatus)
        } catch (cbErr) {
          console.error(`[Social Publisher onChannelComplete Error] (${channel}):`, cbErr)
        }
      }
    })
  )

  return results
}
