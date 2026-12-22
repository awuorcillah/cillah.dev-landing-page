import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath } from 'next/cache'
import { getServiceRoleClient } from '@/lib/marketing-auth'
import {
  dispatchToConnectedSocialChannels,
  applyYouTubePostEnhancements,
  extractYouTubeVideoId,
} from '@/lib/social-publishers'
import { notifyMarketingPublishFailure } from '@/lib/marketing-failure-notify'

export const maxDuration = 300

function isAuthorizedCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const authHeader = request.headers.get('authorization') || ''
  return authHeader === `Bearer ${secret}`
}

async function runScheduledPublisher() {
  const db = getServiceRoleClient()
  if (!db) {
    return NextResponse.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY is required for scheduled publishing.' },
      { status: 500 }
    )
  }

  const nowIso = new Date().toISOString()
  const { data: duePosts, error } = await db
    .from('marketing_posts')
    .select('*')
    .eq('status', 'scheduled')
    .lte('scheduled_at', nowIso)
    .order('scheduled_at', { ascending: true })
    .limit(25)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!duePosts || duePosts.length === 0) {
    return NextResponse.json({ processed: 0, message: 'No due scheduled posts.' })
  }

  const results: { postId: string; org: string; status: string }[] = []

  for (const post of duePosts) {
    const claimIso = new Date().toISOString()
    // Atomically transition status from 'scheduled' -> 'publishing' so overlapping cron ticks cannot double-post
    const { data: claimed } = await db
      .from('marketing_posts')
      .update({ status: 'publishing', updated_at: claimIso })
      .eq('id', post.id)
      .eq('status', 'scheduled')
      .select('id')
      .maybeSingle()
    if (!claimed) continue

    const channels: string[] = Array.isArray(post.channels) ? post.channels : []
    const existingStatuses: Record<string, any> = post.channel_statuses || {}

    try {
      const channelsToDispatch = channels.filter((ch) => {
        const st = existingStatuses[ch]
        if (st?.state === 'live' || st?.state === 'dispatched') return false
        if (ch === 'youtube' && st?.state === 'scheduled' && st?.url) return false
        return true
      })

      const socialStatuses =
        channelsToDispatch.length > 0
          ? await dispatchToConnectedSocialChannels(
              db,
              post.organization_slug || 'cillah-dev',
              channelsToDispatch,
              {
                title: post.title,
                caption: post.caption,
                hashtags: post.hashtags,
                cta_url: post.cta_url,
                first_comment: post.first_comment,
                platform_options: post.platform_options,
                media_files: post.media_files || [],
              }
            )
          : {}

      const finishedIso = new Date().toISOString()
      const mergedStatuses: Record<string, any> = {
        ...existingStatuses,
        ...socialStatuses,
      }

      if (
        channels.includes('youtube') &&
        existingStatuses.youtube?.state === 'scheduled' &&
        existingStatuses.youtube?.url
      ) {
        let ytNote = existingStatuses.youtube.note || 'Published live on YouTube'
        if (post.first_comment?.trim()) {
          const ytVideoId = extractYouTubeVideoId(existingStatuses.youtube.url)
          if (ytVideoId) {
            const ytEnh = await applyYouTubePostEnhancements(
              db,
              post.organization_slug || 'cillah-dev',
              ytVideoId,
              { firstComment: post.first_comment, postComment: true }
            )
            if (ytEnh.notes.length > 0) {
              ytNote = `${ytNote} • ${ytEnh.notes.join(' • ')}`
            }
          }
        }
        mergedStatuses.youtube = {
          ...existingStatuses.youtube,
          state: 'live',
          note: ytNote,
          updated_at: finishedIso,
        }
      }

      if (channels.includes('website_articles') && post.website_slug) {
        mergedStatuses.website_articles = {
          state: 'live',
          url: `/articles/${post.website_slug}`,
          note: 'Published live to /articles',
          updated_at: finishedIso,
        }
      }
      if (channels.includes('website_use_cases') && post.website_slug) {
        mergedStatuses.website_use_cases = {
          state: 'live',
          url: `/use-cases/${post.website_slug}`,
          note: 'Published live to /use-cases',
          updated_at: finishedIso,
        }
      }

      const states = channels.map((ch) => mergedStatuses[ch]?.state)
      const anySucceeded = states.some(
        (s) => s === 'live' || s === 'dispatched' || s === 'queued_webhook'
      )
      const anyFailed = states.some((s) => s === 'failed')
      const finalStatus = !anySucceeded && anyFailed ? 'failed' : 'published'

      await db
        .from('marketing_posts')
        .update({
          status: finalStatus,
          published_at: finalStatus === 'published' ? (post.published_at || finishedIso) : null,
          channel_statuses: mergedStatuses,
          updated_at: finishedIso,
        })
        .eq('id', post.id)

      if (anyFailed) {
        await notifyMarketingPublishFailure({
          db,
          organizationSlug: post.organization_slug || 'cillah-dev',
          postId: post.id,
          postTitle: post.title,
          authorEmail: post.author_email,
          scheduledAt: post.scheduled_at,
          channelStatuses: mergedStatuses,
          source: 'scheduled_cron',
        })
      }

      if (finalStatus === 'published') {
        if (channels.includes('website_articles')) {
          revalidatePath('/articles')
          if (post.website_slug) revalidatePath(`/articles/${post.website_slug}`)
        }
        if (channels.includes('website_use_cases')) {
          revalidatePath('/use-cases')
          if (post.website_slug) revalidatePath(`/use-cases/${post.website_slug}`)
        }
      }

      results.push({
        postId: post.id,
        org: post.organization_slug,
        status: finalStatus,
      })
    } catch (dispatchErr: any) {
      const errIso = new Date().toISOString()
      await db
        .from('marketing_posts')
        .update({
          status: 'failed',
          channel_statuses: existingStatuses,
          updated_at: errIso,
        })
        .eq('id', post.id)
      await notifyMarketingPublishFailure({
        db,
        organizationSlug: post.organization_slug || 'cillah-dev',
        postId: post.id,
        postTitle: post.title,
        authorEmail: post.author_email,
        scheduledAt: post.scheduled_at,
        channelStatuses: existingStatuses,
        source: 'scheduled_cron',
        unexpectedError: dispatchErr?.message || 'unexpected error',
      })
      results.push({
        postId: post.id,
        org: post.organization_slug,
        status: `failed: ${dispatchErr?.message || 'unexpected error'}`,
      })
    }
  }

  return NextResponse.json({
    processed: results.length,
    results,
  })
}

export async function POST(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return runScheduledPublisher()
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return runScheduledPublisher()
}
