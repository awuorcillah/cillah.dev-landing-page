import { NextRequest, NextResponse, after } from 'next/server'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'
import {
  resolveMarketingAuth,
  getServiceRoleClient,
  isMissingTableError,
} from '@/lib/marketing-auth'
import {
  ACTIVE_MARKETING_CHANNELS,
  slugifyTitle,
  type ChannelDeliveryStatus,
  type MarketingChannelId,
  type MarketingPostStatus,
} from '@/lib/marketing-config'
import {
  dispatchToConnectedSocialChannels,
  applyYouTubePostEnhancements,
  extractYouTubeVideoId,
  updateYouTubeScheduledVideo,
} from '@/lib/social-publishers'
import {
  notifyMarketingPublishFailure,
  type PublishFailureSource,
} from '@/lib/marketing-failure-notify'

export const maxDuration = 300

const validChannelIds = ACTIVE_MARKETING_CHANNELS.map((c) => c.id)

const mediaFileSchema = z.object({
  name: z.string().min(1),
  url: z.string().url(),
  path: z.string().min(1),
  mime_type: z.string().min(1),
  size_bytes: z.number().nonnegative(),
  kind: z.enum(['image', 'video', 'document']),
})

const channelStatusOverrideSchema = z.object({
  state: z.enum([
    'live',
    'publishing',
    'scheduled',
    'queued_webhook',
    'dispatched',
    'pending_approval',
    'draft',
    'failed',
  ]),
  url: z.string().optional(),
  note: z.string().optional(),
  updated_at: z.string(),
})

const platformOptionsSchema = z
  .object({
    omit_cta_from_caption: z.boolean().optional(),
    schedule_timezone: z.string().max(100).nullable().optional(),
    instagram: z
      .object({
        format: z.enum(['auto', 'reel', 'post', 'carousel', 'story']).optional(),
        also_share_to_story: z.boolean().optional(),
        cover_image_url: z.string().url().nullable().optional(),
        cover_image_name: z.string().nullable().optional(),
        collaborators: z.array(z.string()).max(3).optional(),
        share_to_feed: z.boolean().optional(),
      })
      .optional(),
    linkedin: z
      .object({
        format: z.enum(['auto', 'text', 'image', 'video', 'document']).optional(),
        cover_image_url: z.string().url().nullable().optional(),
        cover_image_name: z.string().nullable().optional(),
        captions_srt_url: z.string().url().nullable().optional(),
        captions_srt_name: z.string().nullable().optional(),
      })
      .optional(),
    facebook: z
      .object({
        format: z.enum(['auto', 'reel', 'post', 'story']).optional(),
        also_share_to_story: z.boolean().optional(),
        cover_image_url: z.string().url().nullable().optional(),
        cover_image_name: z.string().nullable().optional(),
      })
      .optional(),
    youtube: z
      .object({
        format: z.enum(['auto', 'short', 'video']).optional(),
        thumbnail_url: z.string().url().nullable().optional(),
        thumbnail_name: z.string().nullable().optional(),
      })
      .optional(),
    tiktok: z
      .object({
        format: z.enum(['auto', 'video', 'photo']).optional(),
        cover_timestamp_sec: z.number().min(0).max(3600).nullable().optional(),
        allow_comments: z.boolean().optional(),
        allow_duet: z.boolean().optional(),
        allow_stitch: z.boolean().optional(),
      })
      .optional(),
  })
  .optional()

const createPostSchema = z.object({
  organization_slug: z.string().default('cillah-dev'),
  title: z.string().trim().min(2, 'Please provide a post title or headline').max(220),
  caption: z.string().trim().min(3, 'Please write your caption or content'),
  hashtags: z.string().optional().default(''),
  cta_url: z.string().optional().default(''),
  first_comment: z.string().max(2200).nullable().optional(),
  platform_options: platformOptionsSchema.nullable().optional(),
  channels: z
    .array(z.string())
    .min(1, 'Select at least one publishing channel')
    .refine(
      (list) => list.every((ch) => validChannelIds.includes(ch as MarketingChannelId)),
      'One or more selected channels are not supported'
    ),
  media_files: z.array(mediaFileSchema).optional().default([]),
  publish_mode: z.enum(['now', 'schedule', 'draft']).default('now'),
  scheduled_at: z.string().nullable().optional(),
  website_slug: z.string().optional().default(''),
  website_teaser: z.string().optional().default(''),
  website_category: z.string().optional().default('Marketing & Automation'),
  website_read_time: z.string().optional().default('4 min read'),
  website_featured: z.boolean().optional().default(false),
  prepublished_channel_statuses: z.record(z.string(), channelStatusOverrideSchema).optional(),
})

const patchPostSchema = z.object({
  id: z.string().uuid(),
  action: z.enum([
    'approve_and_publish',
    'approve_and_schedule',
    'publish_now',
    'retry_failed_channels',
    'move_to_draft',
    'update_content',
  ]),
  scheduled_at: z.string().nullable().optional(),
  title: z.string().trim().min(2, 'Please provide a post title or headline').max(220).optional(),
  caption: z.string().trim().min(3, 'Please write your caption or content').optional(),
  hashtags: z.string().nullable().optional(),
  cta_url: z.string().nullable().optional(),
  first_comment: z.string().max(2200).nullable().optional(),
  platform_options: platformOptionsSchema.nullable().optional(),
  channels: z
    .array(z.string())
    .min(1, 'Select at least one publishing channel')
    .refine(
      (list) => list.every((ch) => validChannelIds.includes(ch as MarketingChannelId)),
      'One or more selected channels are not supported'
    )
    .optional(),
  media_files: z.array(mediaFileSchema).optional(),
  website_featured: z.boolean().optional(),
})

function formatApproverIdentity(fullName?: string | null, email?: string | null): string | null {
  const cleanName = (fullName || '').trim()
  const cleanEmail = (email || '').trim()
  if (cleanName && cleanEmail && cleanName.toLowerCase() !== cleanEmail.toLowerCase()) {
    return `${cleanName} (${cleanEmail})`
  }
  return cleanName || cleanEmail || null
}

function buildChannelStatuses(
  channels: string[],
  finalStatus: MarketingPostStatus,
  websiteSlug: string | null,
  webhookConfigured: boolean
): Record<string, ChannelDeliveryStatus> {
  const now = new Date().toISOString()
  const statuses: Record<string, ChannelDeliveryStatus> = {}

  for (const channel of channels) {
    const isWebsiteArticle = channel === 'website_articles'
    const isWebsiteUseCase = channel === 'website_use_cases'

    if (finalStatus === 'draft') {
      statuses[channel] = { state: 'draft', note: 'Saved as draft', updated_at: now }
    } else if (finalStatus === 'pending_approval') {
      statuses[channel] = {
        state: 'pending_approval',
        note: 'Awaiting Marketing Admin approval',
        updated_at: now,
      }
    } else if (finalStatus === 'scheduled') {
      statuses[channel] = {
        state: 'scheduled',
        url: isWebsiteArticle && websiteSlug
          ? `/articles/${websiteSlug}`
          : isWebsiteUseCase && websiteSlug
          ? `/use-cases/${websiteSlug}`
          : undefined,
        note: 'Scheduled in publishing queue',
        updated_at: now,
      }
    } else if (finalStatus === 'published') {
      if (isWebsiteArticle && websiteSlug) {
        statuses[channel] = {
          state: 'live',
          url: `/articles/${websiteSlug}`,
          note: 'Published live to /articles',
          updated_at: now,
        }
      } else if (isWebsiteUseCase && websiteSlug) {
        statuses[channel] = {
          state: 'live',
          url: `/use-cases/${websiteSlug}`,
          note: 'Published live to /use-cases',
          updated_at: now,
        }
      } else {
        statuses[channel] = {
          state: 'publishing',
          note: webhookConfigured
            ? 'Publishing to channel & n8n webhook...'
            : 'Publishing to channel...',
          updated_at: now,
        }
      }
    }
  }

  return statuses
}

async function runSocialDispatchWithPersistence(params: {
  db: any
  postId: string
  organizationSlug: string
  channelsToDispatch: string[]
  postRecord: any
  initialStatuses: Record<string, ChannelDeliveryStatus>
  directYtVideoId?: string | null
  postCommentOnYt?: boolean
  source?: PublishFailureSource
}): Promise<Record<string, ChannelDeliveryStatus>> {
  const {
    db,
    postId,
    organizationSlug,
    channelsToDispatch,
    postRecord,
    initialStatuses,
    directYtVideoId,
    postCommentOnYt = true,
    source = 'publish_now',
  } = params

  const latestStatuses: Record<string, ChannelDeliveryStatus> = { ...initialStatuses }
  let writeChain = Promise.resolve()

  const persistPatch = (patch: Record<string, ChannelDeliveryStatus>) => {
    writeChain = writeChain
      .then(async () => {
        Object.assign(latestStatuses, patch)
        const { error } = await db
          .from('marketing_posts')
          .update({
            channel_statuses: { ...latestStatuses },
            updated_at: new Date().toISOString(),
          })
          .eq('id', postId)
        if (error) {
          console.error('[Marketing Channel Status Update Error]:', error.message)
        }
      })
      .catch((err) => {
        console.error('[Marketing Channel Status Persist Error]:', err)
      })
    return writeChain
  }

  const ytEnhancementTask =
    directYtVideoId &&
    (postRecord.platform_options?.youtube?.thumbnail_url ||
      (postCommentOnYt && postRecord.first_comment?.trim()))
      ? (async () => {
          try {
            const ytEnhancement = await applyYouTubePostEnhancements(
              db,
              organizationSlug,
              directYtVideoId,
              {
                thumbnailUrl: postRecord.platform_options?.youtube?.thumbnail_url,
                firstComment: postRecord.first_comment,
                postComment: postCommentOnYt,
              }
            )
            if (ytEnhancement.notes.length > 0 && latestStatuses.youtube) {
              await persistPatch({
                youtube: {
                  ...latestStatuses.youtube,
                  note: `${latestStatuses.youtube.note || 'YouTube'} • ${ytEnhancement.notes.join(' • ')}`,
                  updated_at: new Date().toISOString(),
                },
              })
            }
          } catch (err) {
            console.error('[YouTube Post Enhancement Error]:', err)
          }
        })()
      : Promise.resolve()

  const socialChannelsToDispatch = channelsToDispatch.filter(
    (ch) => ch !== 'website_articles' && ch !== 'website_use_cases'
  )

  try {
    await Promise.all([
      ytEnhancementTask,
      socialChannelsToDispatch.length > 0
        ? dispatchToConnectedSocialChannels(
            db,
            organizationSlug,
            socialChannelsToDispatch,
            {
              title: postRecord.title,
              caption: postRecord.caption,
              hashtags: postRecord.hashtags,
              cta_url: postRecord.cta_url,
              first_comment: postRecord.first_comment,
              platform_options: postRecord.platform_options,
              media_files: postRecord.media_files || [],
            },
            async (channel, status) => {
              await persistPatch({ [channel]: status })
            }
          )
        : Promise.resolve(),
      postRecord.status === 'published'
        ? dispatchSocialWebhookIfConfigured(postRecord)
        : Promise.resolve(false),
    ])
  } catch (err) {
    console.error('[Marketing Background Dispatch Error]:', err)
  } finally {
    const stuckPatch: Record<string, ChannelDeliveryStatus> = {}
    const nowIso = new Date().toISOString()
    for (const ch of socialChannelsToDispatch) {
      if (latestStatuses[ch]?.state === 'publishing') {
        stuckPatch[ch] = {
          state: 'failed',
          note: 'Publishing did not finish within the server execution window.',
          updated_at: nowIso,
        }
      }
    }
    if (Object.keys(stuckPatch).length > 0) {
      await persistPatch(stuckPatch)
    }
    await writeChain
  }

  if (Object.values(latestStatuses).some((st) => st?.state === 'failed')) {
    await notifyMarketingPublishFailure({
      db,
      organizationSlug,
      postId,
      postTitle: postRecord.title || 'Marketing Post',
      authorEmail: postRecord.author_email,
      scheduledAt: postRecord.scheduled_at,
      channelStatuses: latestStatuses,
      source,
    })
  }

  return latestStatuses
}

async function dispatchSocialWebhookIfConfigured(post: any) {
  const webhookUrl = process.env.MARKETING_PUBLISH_WEBHOOK_URL
  if (!webhookUrl) return false

  const socialChannels = (post.channels || []).filter(
    (c: string) => c !== 'website_articles' && c !== 'website_use_cases'
  )
  if (socialChannels.length === 0) return false

  try {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'marketing_post.publish',
        post_id: post.id,
        organization_slug: post.organization_slug,
        title: post.title,
        caption: post.caption,
        hashtags: post.hashtags,
        cta_url: post.cta_url,
        channels: socialChannels,
        media_files: post.media_files,
        status: post.status,
        scheduled_at: post.scheduled_at,
        author_email: post.author_email,
        published_at: post.published_at,
      }),
    })
    return true
  } catch (err) {
    console.error('[Marketing Webhook Dispatch Error]:', err)
    return false
  }
}

export async function GET(request: NextRequest) {
  const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'
  const statusFilter = request.nextUrl.searchParams.get('status') || 'all'
  const channelFilter = request.nextUrl.searchParams.get('channel') || 'all'

  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase
  let query = db
    .from('marketing_posts')
    .select('*')
    .eq('organization_slug', orgSlug)
    .order('created_at', { ascending: false })
    .limit(100)

  if (statusFilter !== 'all') {
    query = query.eq('status', statusFilter)
  }
  if (channelFilter !== 'all') {
    query = query.contains('channels', [channelFilter])
  }

  const { data: posts, error: dbError } = await query

  if (dbError) {
    if (isMissingTableError(dbError)) {
      return NextResponse.json({
        posts: [],
        roleContext: context,
        schema_pending: true,
        message: 'Run supabase/marketing_hub_schema.sql in Supabase SQL Editor to activate persistent posts.',
      })
    }
    return NextResponse.json({ error: dbError.message }, { status: 500 })
  }

  return NextResponse.json({
    posts: posts || [],
    roleContext: context,
    schema_pending: false,
  })
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json()
    const parsed = createPostSchema.safeParse(rawBody)

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid post payload' },
        { status: 400 }
      )
    }

    const input = parsed.data
    const { context, supabase, error, status } = await resolveMarketingAuth(input.organization_slug)

    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    if (!context.permissions.canUploadAndDraft) {
      return NextResponse.json(
        {
          error: `Role "${context.permissions.label}" is read-only (Insights only) and cannot create or publish posts.`,
        },
        { status: 403 }
      )
    }

    if (input.publish_mode === 'schedule' && !input.scheduled_at) {
      return NextResponse.json(
        { error: 'Please select a date and time for your scheduled post.' },
        { status: 400 }
      )
    }

    // Server-side RBAC enforcement:
    // Content Creators cannot directly publish or schedule — automatically routed to pending_approval
    let finalStatus: MarketingPostStatus = 'pending_approval'
    let roleNotice: string | null = null

    if (input.publish_mode === 'draft') {
      finalStatus = 'pending_approval'
    } else if (input.publish_mode === 'now') {
      if (context.permissions.canPublishDirectly) {
        finalStatus = 'published'
      } else {
        finalStatus = 'pending_approval'
        roleNotice = 'Submitted for Marketing Admin approval (Content Creator tier).'
      }
    } else if (input.publish_mode === 'schedule') {
      if (context.permissions.canSchedule) {
        finalStatus = 'scheduled'
      } else {
        finalStatus = 'pending_approval'
        roleNotice = 'Scheduled post submitted for Marketing Admin approval.'
      }
    }

    let parsedScheduledAtIso: string | null = null
    if (input.scheduled_at && input.scheduled_at.trim()) {
      const d = new Date(input.scheduled_at)
      if (!Number.isNaN(d.getTime())) {
        parsedScheduledAtIso = d.toISOString()
      } else if (input.publish_mode === 'schedule') {
        return NextResponse.json(
          { error: 'Please select a valid date and time for your scheduled post.' },
          { status: 400 }
        )
      }
    }

    const includesWebsite =
      input.channels.includes('website_articles') ||
      input.channels.includes('website_use_cases')

    const websiteSlug = includesWebsite
      ? slugifyTitle(input.website_slug || input.title)
      : null

    const webhookConfigured = Boolean(process.env.MARKETING_PUBLISH_WEBHOOK_URL)
    const nowIso = new Date().toISOString()
    const baseChannelStatuses = buildChannelStatuses(
      input.channels,
      finalStatus,
      websiteSlug,
      webhookConfigured
    )
    const prepublishedStatuses =
      (finalStatus === 'published' || finalStatus === 'scheduled') &&
      input.prepublished_channel_statuses
        ? input.prepublished_channel_statuses
        : {}
    const channelStatuses: Record<string, ChannelDeliveryStatus> = {
      ...baseChannelStatuses,
      ...prepublishedStatuses,
    }

    const db = getServiceRoleClient() || supabase
    const insertPayload = {
      organization_slug: input.organization_slug,
      author_id: context.userId,
      author_email: context.email,
      author_name: context.fullName,
      title: input.title,
      caption: input.caption,
      hashtags: input.hashtags || null,
      cta_url: input.cta_url || null,
      first_comment: input.first_comment?.trim() || null,
      platform_options: input.platform_options || {},
      channels: input.channels,
      media_files: input.media_files,
      status: finalStatus,
      publish_mode: input.publish_mode,
      scheduled_at: parsedScheduledAtIso,
      published_at: finalStatus === 'published' ? nowIso : null,
      approved_by:
        finalStatus === 'published' || finalStatus === 'scheduled'
          ? formatApproverIdentity(context.fullName, context.email)
          : null,
      approved_at: finalStatus === 'published' || finalStatus === 'scheduled' ? nowIso : null,
      website_slug: websiteSlug,
      website_teaser:
        input.website_teaser ||
        (includesWebsite ? input.caption.slice(0, 180) : null),
      website_category: input.website_category || 'Marketing & Automation',
      website_read_time: input.website_read_time || '4 min read',
      website_featured: Boolean(input.website_featured),
      channel_statuses: channelStatuses,
      updated_at: nowIso,
    }

    const { data: created, error: insertError } = await db
      .from('marketing_posts')
      .insert(insertPayload)
      .select('*')
      .single()

    if (insertError) {
      if (isMissingTableError(insertError)) {
        return NextResponse.json(
          {
            error:
              'Marketing database tables are not created yet. Run supabase/marketing_hub_schema.sql in your Supabase SQL Editor first.',
            schema_pending: true,
          },
          { status: 503 }
        )
      }
      return NextResponse.json({ error: insertError.message }, { status: 500 })
    }

    let finalPost = created
    const directYtVideoId = extractYouTubeVideoId(prepublishedStatuses.youtube?.url)
    const remainingSocialChannels =
      finalStatus === 'published'
        ? input.channels.filter(
            (ch) =>
              ch !== 'website_articles' &&
              ch !== 'website_use_cases' &&
              !prepublishedStatuses[ch]
          )
        : []
    const needsYtEnhancement = Boolean(
      directYtVideoId &&
        (finalStatus === 'published' || finalStatus === 'scheduled') &&
        (created.platform_options?.youtube?.thumbnail_url ||
          (finalStatus === 'published' && created.first_comment?.trim()))
    )

    if (finalStatus === 'published') {
      if (input.channels.includes('website_articles')) {
        revalidatePath('/articles')
        if (websiteSlug) revalidatePath(`/articles/${websiteSlug}`)
      }
      if (input.channels.includes('website_use_cases')) {
        revalidatePath('/use-cases')
        if (websiteSlug) revalidatePath(`/use-cases/${websiteSlug}`)
      }
    }

    const hasBackgroundWork = remainingSocialChannels.length > 0 || needsYtEnhancement
    let publishingAsync = false

    if (hasBackgroundWork) {
      const serviceDb = getServiceRoleClient()
      const dispatchParams = {
        db: serviceDb || db,
        postId: created.id,
        organizationSlug: input.organization_slug,
        channelsToDispatch: remainingSocialChannels,
        postRecord: created,
        initialStatuses: created.channel_statuses || {},
        directYtVideoId: needsYtEnhancement ? directYtVideoId : null,
        postCommentOnYt: finalStatus === 'published',
      }

      if (serviceDb) {
        publishingAsync = remainingSocialChannels.length > 0
        after(async () => {
          await runSocialDispatchWithPersistence(dispatchParams)
        })
      } else {
        const mergedStatuses = await runSocialDispatchWithPersistence(dispatchParams)
        finalPost = {
          ...created,
          channel_statuses: mergedStatuses,
          updated_at: new Date().toISOString(),
        }
      }
    } else if (finalStatus === 'published') {
      await dispatchSocialWebhookIfConfigured(created)
    }

    return NextResponse.json(
      {
        post: finalPost,
        roleNotice,
        publishingAsync,
      },
      { status: 201 }
    )
  } catch (err: any) {
    console.error('[Marketing Create Post Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to save marketing post.' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const rawBody = await request.json()
    const parsed = patchPostSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid update payload' },
        { status: 400 }
      )
    }

    const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'
    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const { id, action, scheduled_at } = parsed.data
    const db = getServiceRoleClient() || supabase

    const { data: existing, error: fetchError } = await db
      .from('marketing_posts')
      .select('*')
      .eq('id', id)
      .eq('organization_slug', orgSlug)
      .single()

    if (fetchError || !existing) {
      return NextResponse.json({ error: 'Post not found.' }, { status: 404 })
    }

    if (action === 'update_content') {
      if (existing.status === 'published') {
        return NextResponse.json(
          { error: 'Published posts cannot be edited.' },
          { status: 400 }
        )
      }

      if (!context.permissions.canUploadAndDraft) {
        return NextResponse.json(
          { error: `Role "${context.permissions.label}" cannot edit posts.` },
          { status: 403 }
        )
      }

      if (existing.status === 'scheduled' && !context.permissions.canSchedule) {
        return NextResponse.json(
          { error: 'Only Marketing Admins or Publishers can edit scheduled posts.' },
          { status: 403 }
        )
      }

      if (existing.status !== 'scheduled') {
        const isOwner = existing.author_email?.toLowerCase() === context.email
        if (
          !isOwner &&
          !context.permissions.canPublishDirectly &&
          !context.permissions.canApprove
        ) {
          return NextResponse.json(
            { error: 'You do not have permission to edit this post.' },
            { status: 403 }
          )
        }
      }

      const data = parsed.data
      const nowIso = new Date().toISOString()
      const nextTitle = data.title !== undefined ? data.title : existing.title
      const nextCaption = data.caption !== undefined ? data.caption : existing.caption
      const nextHashtags =
        data.hashtags !== undefined ? (data.hashtags?.trim() || null) : existing.hashtags
      const nextCtaUrl =
        data.cta_url !== undefined ? (data.cta_url?.trim() || null) : existing.cta_url
      const nextFirstComment =
        data.first_comment !== undefined
          ? (data.first_comment?.trim() || null)
          : existing.first_comment
      const nextPlatformOptions =
        data.platform_options !== undefined
          ? (data.platform_options ?? {})
          : (existing.platform_options ?? {})
      const nextChannels: string[] =
        data.channels !== undefined
          ? data.channels
          : Array.isArray(existing.channels)
          ? existing.channels
          : []
      const nextMediaFiles =
        data.media_files !== undefined
          ? data.media_files
          : Array.isArray(existing.media_files)
          ? existing.media_files
          : []
      const nextWebsiteFeatured =
        data.website_featured !== undefined
          ? data.website_featured
          : Boolean(existing.website_featured)

      let nextScheduledAt: string | null = existing.scheduled_at || null
      if (scheduled_at !== undefined) {
        if (scheduled_at && scheduled_at.trim()) {
          const parsedDate = new Date(scheduled_at)
          if (Number.isNaN(parsedDate.getTime())) {
            return NextResponse.json(
              { error: 'Please select a valid date and time for your scheduled post.' },
              { status: 400 }
            )
          }
          nextScheduledAt = parsedDate.toISOString()
        } else if (existing.status !== 'scheduled') {
          nextScheduledAt = null
        }
      }

      const includesWebsite =
        nextChannels.includes('website_articles') || nextChannels.includes('website_use_cases')
      const nextWebsiteSlug = includesWebsite
        ? existing.website_slug || slugifyTitle(nextTitle)
        : existing.website_slug || null
      const wordCount = nextCaption.trim().split(/\s+/).filter(Boolean).length
      const nextWebsiteReadTime = includesWebsite
        ? `${Math.max(1, Math.ceil(wordCount / 200))} min read`
        : existing.website_read_time || '4 min read'
      const nextWebsiteTeaser = includesWebsite
        ? nextCaption.replace(/[#*_`>-]/g, '').replace(/\s+/g, ' ').slice(0, 155) +
          (nextCaption.length > 155 ? '...' : '')
        : existing.website_teaser || null

      const existingStatuses: Record<string, ChannelDeliveryStatus> =
        existing.channel_statuses || {}
      const builtStatuses = buildChannelStatuses(
        nextChannels,
        existing.status as MarketingPostStatus,
        nextWebsiteSlug,
        Boolean(process.env.MARKETING_PUBLISH_WEBHOOK_URL)
      )
      for (const ch of nextChannels) {
        if (existingStatuses[ch]?.url || existingStatuses[ch]?.state === 'live') {
          builtStatuses[ch] = existingStatuses[ch]
        }
      }

      const { data: updated, error: updateError } = await db
        .from('marketing_posts')
        .update({
          title: nextTitle,
          caption: nextCaption,
          hashtags: nextHashtags,
          cta_url: nextCtaUrl,
          first_comment: nextFirstComment,
          platform_options: nextPlatformOptions,
          channels: nextChannels,
          media_files: nextMediaFiles,
          scheduled_at: nextScheduledAt,
          website_slug: nextWebsiteSlug,
          website_teaser: nextWebsiteTeaser,
          website_read_time: nextWebsiteReadTime,
          website_featured: nextWebsiteFeatured,
          channel_statuses: builtStatuses,
          updated_at: nowIso,
        })
        .eq('id', id)
        .eq('organization_slug', orgSlug)
        .select('*')
        .single()

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 })
      }

      let syncNotes: string[] = []
      if (
        existing.status === 'scheduled' &&
        nextChannels.includes('youtube') &&
        existingStatuses.youtube?.state === 'scheduled'
      ) {
        const ytVideoId = extractYouTubeVideoId(existingStatuses.youtube?.url)
        if (ytVideoId) {
          const prevThumbUrl = existing.platform_options?.youtube?.thumbnail_url || null
          const nextThumbUrl = nextPlatformOptions?.youtube?.thumbnail_url || null
          const ytSync = await updateYouTubeScheduledVideo(db, orgSlug, ytVideoId, {
            title: nextTitle,
            caption: nextCaption,
            hashtags: nextHashtags,
            ctaUrl: nextCtaUrl,
            firstComment: nextFirstComment,
            omitCtaFromCaption: Boolean(nextPlatformOptions?.omit_cta_from_caption),
            scheduledAt: nextScheduledAt,
            thumbnailUrl: nextThumbUrl && nextThumbUrl !== prevThumbUrl ? nextThumbUrl : null,
          })
          syncNotes = ytSync.notes
        }
      }

      return NextResponse.json({ post: updated, syncNotes })
    }

    if (
      (action === 'approve_and_publish' || action === 'approve_and_schedule') &&
      !context.permissions.canApprove
    ) {
      return NextResponse.json(
        { error: 'Only Marketing Admins can approve pending posts.' },
        { status: 403 }
      )
    }

    if (
      (existing.status === 'pending_approval' || existing.status === 'draft') &&
      action === 'publish_now' &&
      !context.permissions.canApprove
    ) {
      return NextResponse.json(
        { error: 'Only Marketing Admins can approve and publish posts awaiting approval.' },
        { status: 403 }
      )
    }

    if (
      (action === 'publish_now' || action === 'retry_failed_channels') &&
      !context.permissions.canPublishDirectly
    ) {
      return NextResponse.json(
        { error: 'Only Marketing Admins or Publishers can publish directly.' },
        { status: 403 }
      )
    }

    const nowIso = new Date().toISOString()
    let nextStatus: MarketingPostStatus = existing.status
    const updates: Record<string, any> = { updated_at: nowIso }
    const approverIdentity = formatApproverIdentity(context.fullName, context.email)

    const existingChannels: string[] = Array.isArray(existing.channels) ? existing.channels : []
    const existingStatuses: Record<string, ChannelDeliveryStatus> = existing.channel_statuses || {}

    if (action === 'retry_failed_channels') {
      const channelsToRetry = existingChannels.filter((ch) => {
        if (ch === 'website_articles' || ch === 'website_use_cases') {
          return existingStatuses[ch]?.state === 'failed'
        }
        const st = existingStatuses[ch]
        if (!st) return true
        if (st.state === 'live' || st.state === 'dispatched') return false
        if (ch === 'youtube' && st.state === 'scheduled' && st.url) return false
        return st.state === 'failed' || st.state === 'publishing'
      })

      if (channelsToRetry.length === 0) {
        return NextResponse.json(
          { error: 'No failed channels to retry on this post.' },
          { status: 400 }
        )
      }

      nextStatus = 'published'
      updates.status = 'published'
      updates.published_at = existing.published_at || nowIso
      updates.approved_by = existing.approved_by || approverIdentity
      updates.approved_at = existing.approved_at || nowIso

      const builtRetryStatuses: Record<string, ChannelDeliveryStatus> = { ...existingStatuses }
      for (const ch of channelsToRetry) {
        if (ch === 'website_articles' && existing.website_slug) {
          builtRetryStatuses[ch] = {
            state: 'live',
            url: `/articles/${existing.website_slug}`,
            note: 'Published live to /articles',
            updated_at: nowIso,
          }
        } else if (ch === 'website_use_cases' && existing.website_slug) {
          builtRetryStatuses[ch] = {
            state: 'live',
            url: `/use-cases/${existing.website_slug}`,
            note: 'Published live to /use-cases',
            updated_at: nowIso,
          }
        } else {
          builtRetryStatuses[ch] = {
            state: 'publishing',
            note: 'Retrying publish...',
            updated_at: nowIso,
          }
        }
      }
      updates.channel_statuses = builtRetryStatuses

      const { data: updated, error: updateError } = await db
        .from('marketing_posts')
        .update(updates)
        .eq('id', id)
        .select('*')
        .single()

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 })
      }

      if (channelsToRetry.includes('website_articles')) {
        revalidatePath('/articles')
        if (updated.website_slug) revalidatePath(`/articles/${updated.website_slug}`)
      }
      if (channelsToRetry.includes('website_use_cases')) {
        revalidatePath('/use-cases')
        if (updated.website_slug) revalidatePath(`/use-cases/${updated.website_slug}`)
      }

      const socialChannelsToRetry = channelsToRetry.filter(
        (ch) => ch !== 'website_articles' && ch !== 'website_use_cases'
      )

      let finalUpdated = updated
      let publishingAsync = false
      if (socialChannelsToRetry.length > 0) {
        const serviceDb = getServiceRoleClient()
        const dispatchParams = {
          db: serviceDb || db,
          postId: updated.id,
          organizationSlug: updated.organization_slug || orgSlug,
          channelsToDispatch: socialChannelsToRetry,
          postRecord: updated,
          initialStatuses: builtRetryStatuses,
          source: 'retry_failed_channels' as const,
        }
        if (serviceDb) {
          publishingAsync = true
          after(async () => {
            await runSocialDispatchWithPersistence(dispatchParams)
          })
        } else {
          const mergedStatuses = await runSocialDispatchWithPersistence(dispatchParams)
          finalUpdated = {
            ...updated,
            channel_statuses: mergedStatuses,
            updated_at: new Date().toISOString(),
          }
        }
      }

      return NextResponse.json({ post: finalUpdated, publishingAsync })
    }

    if (action === 'approve_and_publish' || action === 'publish_now') {
      nextStatus = 'published'
      updates.status = 'published'
      updates.published_at = nowIso
      updates.approved_by = approverIdentity
      updates.approved_at = nowIso
    } else if (action === 'approve_and_schedule') {
      const targetSchedule = scheduled_at?.trim() ? scheduled_at : existing.scheduled_at
      if (!targetSchedule) {
        return NextResponse.json(
          { error: 'Set a schedule date and time before approving to schedule.' },
          { status: 400 }
        )
      }
      const parsedScheduleDate = new Date(targetSchedule)
      if (Number.isNaN(parsedScheduleDate.getTime())) {
        return NextResponse.json(
          { error: 'Please select a valid schedule date and time.' },
          { status: 400 }
        )
      }
      nextStatus = 'scheduled'
      updates.status = 'scheduled'
      updates.scheduled_at = parsedScheduleDate.toISOString()
      updates.approved_by = approverIdentity
      updates.approved_at = nowIso
    } else if (action === 'move_to_draft') {
      nextStatus = 'pending_approval'
      updates.status = 'pending_approval'
      updates.approved_by = null
      updates.approved_at = null
    }

    const builtStatuses = buildChannelStatuses(
      existingChannels,
      nextStatus,
      existing.website_slug,
      Boolean(process.env.MARKETING_PUBLISH_WEBHOOK_URL)
    )
    if (nextStatus === 'published') {
      for (const ch of existingChannels) {
        const prev = existingStatuses[ch]
        if (
          prev?.state === 'live' ||
          prev?.state === 'dispatched' ||
          (ch === 'youtube' && prev?.state === 'scheduled' && prev?.url)
        ) {
          builtStatuses[ch] = prev
        }
      }
    }
    updates.channel_statuses = builtStatuses

    const { data: updated, error: updateError } = await db
      .from('marketing_posts')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single()

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    let finalUpdated = updated
    let publishingAsync = false
    if (nextStatus === 'published') {
      if ((updated.channels || []).includes('website_articles')) {
        revalidatePath('/articles')
        if (updated.website_slug) revalidatePath(`/articles/${updated.website_slug}`)
      }
      if ((updated.channels || []).includes('website_use_cases')) {
        revalidatePath('/use-cases')
        if (updated.website_slug) revalidatePath(`/use-cases/${updated.website_slug}`)
      }

      const channelsToDispatch = existingChannels.filter(
        (ch) =>
          ch !== 'website_articles' &&
          ch !== 'website_use_cases' &&
          builtStatuses[ch]?.state === 'publishing'
      )

      if (channelsToDispatch.length > 0) {
        const serviceDb = getServiceRoleClient()
        const dispatchParams = {
          db: serviceDb || db,
          postId: updated.id,
          organizationSlug: updated.organization_slug || orgSlug,
          channelsToDispatch,
          postRecord: updated,
          initialStatuses: builtStatuses,
        }
        if (serviceDb) {
          publishingAsync = true
          after(async () => {
            await runSocialDispatchWithPersistence(dispatchParams)
          })
        } else {
          const mergedStatuses = await runSocialDispatchWithPersistence(dispatchParams)
          finalUpdated = {
            ...updated,
            channel_statuses: mergedStatuses,
            updated_at: new Date().toISOString(),
          }
        }
      } else {
        await dispatchSocialWebhookIfConfigured(updated)
      }
    }

    return NextResponse.json({ post: finalUpdated, publishingAsync })
  } catch (err: any) {
    console.error('[Marketing Patch Post Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to update post.' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get('id')
  const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'

  if (!id) {
    return NextResponse.json({ error: 'Post id is required.' }, { status: 400 })
  }

  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase
  const { data: existing } = await db
    .from('marketing_posts')
    .select('id, author_email, channels, website_slug')
    .eq('id', id)
    .maybeSingle()

  if (!existing) {
    return NextResponse.json({ error: 'Post not found.' }, { status: 404 })
  }

  const isOwner = existing.author_email?.toLowerCase() === context.email
  if (!isOwner && !context.permissions.canManageRoles) {
    return NextResponse.json(
      { error: 'Only the post author or a Marketing Admin can delete this post.' },
      { status: 403 }
    )
  }

  const { error: deleteError } = await db.from('marketing_posts').delete().eq('id', id)
  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 500 })
  }

  if ((existing.channels || []).includes('website_articles')) revalidatePath('/articles')
  if ((existing.channels || []).includes('website_use_cases')) revalidatePath('/use-cases')

  return NextResponse.json({ deleted: true, id })
}
