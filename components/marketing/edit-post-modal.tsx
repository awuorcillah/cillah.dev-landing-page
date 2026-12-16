'use client'

import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  X,
  Clock,
  Hash,
  Link2,
  MessageSquarePlus,
  Users,
  Subtitles,
  SlidersHorizontal,
  Image as ImageIcon,
  Film,
  FileText,
  UploadCloud,
  Globe,
  Loader2,
  Save,
  Check,
} from 'lucide-react'
import {
  ACTIVE_MARKETING_CHANNELS,
  formatFileSize,
  getChannelConfig,
  type MarketingChannelId,
  type MarketingMediaFile,
  type MarketingPlatformOptions,
  type MarketingPostRecord,
  type RoleTierPermissions,
  type InstagramPostFormat,
  type FacebookPostFormat,
  type LinkedInPostFormat,
  type YouTubePostFormat,
  type TikTokPostFormat,
} from '@/lib/marketing-config'
import { MarketingChannelLogo } from '@/components/marketing/channel-brand-logo'
import { TimezonePicker } from '@/components/marketing/timezone-picker'
import {
  formatDateInTimeZone,
  getSavedOrBrowserTimeZone,
  isoToZonedDateTimeLocal,
  savePreferredTimeZone,
  zonedDateTimeLocalToIso,
} from '@/lib/timezone-utils'

interface EditPostModalProps {
  post: MarketingPostRecord | null
  organizationSlug: string
  permissions: RoleTierPermissions
  onClose: () => void
  onSaved: () => void
}

type PlatformOptionTab = 'instagram' | 'linkedin' | 'facebook' | 'youtube' | 'tiktok'

function convertImageToJpegFile(file: File): Promise<File> {
  return new Promise((resolve) => {
    if (file.type === 'image/jpeg') {
      resolve(file)
      return
    }
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth || 1080
        canvas.height = img.naturalHeight || 1920
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          URL.revokeObjectURL(objectUrl)
          resolve(file)
          return
        }
        ctx.fillStyle = '#0E0F12'
        ctx.fillRect(0, 0, canvas.width, canvas.height)
        ctx.drawImage(img, 0, 0)
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl)
            if (!blob) {
              resolve(file)
              return
            }
            const jpegName = file.name.replace(/\.[^.]+$/, '') + '.jpg'
            resolve(new File([blob], jpegName, { type: 'image/jpeg' }))
          },
          'image/jpeg',
          0.92
        )
      } catch {
        URL.revokeObjectURL(objectUrl)
        resolve(file)
      }
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      resolve(file)
    }
    img.src = objectUrl
  })
}

export function EditPostModal({
  post,
  organizationSlug,
  permissions,
  onClose,
  onSaved,
}: EditPostModalProps) {
  const [title, setTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [hashtags, setHashtags] = useState('')
  const [ctaUrl, setCtaUrl] = useState('')
  const [firstComment, setFirstComment] = useState('')
  const [omitCtaFromCaption, setOmitCtaFromCaption] = useState(true)
  const [channels, setChannels] = useState<MarketingChannelId[]>([])
  const [scheduledAt, setScheduledAt] = useState('')
  const [scheduleTimeZone, setScheduleTimeZone] = useState<string>(() => getSavedOrBrowserTimeZone())
  const [mediaFiles, setMediaFiles] = useState<MarketingMediaFile[]>([])
  const [websiteFeatured, setWebsiteFeatured] = useState(false)

  // Platform Fine-Tuning
  const [igFormat, setIgFormat] = useState<InstagramPostFormat>('auto')
  const [igAlsoStory, setIgAlsoStory] = useState(false)
  const [igCollaboratorsInput, setIgCollaboratorsInput] = useState('')
  const [igCover, setIgCover] = useState<{ url: string; name: string } | null>(null)
  const [igShareToFeed, setIgShareToFeed] = useState(true)
  const [liFormat, setLiFormat] = useState<LinkedInPostFormat>('auto')
  const [liCover, setLiCover] = useState<{ url: string; name: string } | null>(null)
  const [liCaptionsSrt, setLiCaptionsSrt] = useState<{ url: string; name: string } | null>(null)
  const [fbFormat, setFbFormat] = useState<FacebookPostFormat>('auto')
  const [fbAlsoStory, setFbAlsoStory] = useState(false)
  const [fbCover, setFbCover] = useState<{ url: string; name: string } | null>(null)
  const [ytFormat, setYtFormat] = useState<YouTubePostFormat>('auto')
  const [ytThumbnail, setYtThumbnail] = useState<{ url: string; name: string } | null>(null)
  const [ttFormat, setTtFormat] = useState<TikTokPostFormat>('auto')
  const [ttCoverSec, setTtCoverSec] = useState('')
  const [ttAllowComments, setTtAllowComments] = useState(true)
  const [ttAllowDuet, setTtAllowDuet] = useState(true)
  const [ttAllowStitch, setTtAllowStitch] = useState(true)
  const [activePlatformTab, setActivePlatformTab] = useState<PlatformOptionTab>('instagram')

  const [uploadingAuxKey, setUploadingAuxKey] = useState<string | null>(null)
  const [uploadingMedia, setUploadingMedia] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!post) return
    const opts = post.platform_options || {}
    setTitle(post.title || '')
    setCaption(post.caption || '')
    setHashtags(post.hashtags || '')
    setCtaUrl(post.cta_url || '')
    setFirstComment(post.first_comment || '')
    setOmitCtaFromCaption(
      typeof opts.omit_cta_from_caption === 'boolean'
        ? opts.omit_cta_from_caption
        : true
    )
    setChannels(Array.isArray(post.channels) ? [...post.channels] : [])
    const initialTz = opts.schedule_timezone || getSavedOrBrowserTimeZone()
    setScheduleTimeZone(initialTz)
    setScheduledAt(isoToZonedDateTimeLocal(post.scheduled_at, initialTz))
    setMediaFiles(Array.isArray(post.media_files) ? [...post.media_files] : [])
    setWebsiteFeatured(Boolean(post.website_featured))

    setIgFormat(opts.instagram?.format || 'auto')
    setIgAlsoStory(Boolean(opts.instagram?.also_share_to_story))
    const collabs = opts.instagram?.collaborators || []
    setIgCollaboratorsInput(
      collabs.map((c) => (c.startsWith('@') ? c : `@${c}`)).join(', ')
    )
    setIgCover(
      opts.instagram?.cover_image_url
        ? {
            url: opts.instagram.cover_image_url,
            name: opts.instagram.cover_image_name || 'cover.jpg',
          }
        : null
    )
    setIgShareToFeed(opts.instagram?.share_to_feed ?? true)

    setLiFormat(opts.linkedin?.format || 'auto')
    setLiCover(
      opts.linkedin?.cover_image_url
        ? {
            url: opts.linkedin.cover_image_url,
            name: opts.linkedin.cover_image_name || 'cover.jpg',
          }
        : null
    )
    setLiCaptionsSrt(
      opts.linkedin?.captions_srt_url
        ? {
            url: opts.linkedin.captions_srt_url,
            name: opts.linkedin.captions_srt_name || 'captions.srt',
          }
        : null
    )
    setFbFormat(opts.facebook?.format || 'auto')
    setFbAlsoStory(Boolean(opts.facebook?.also_share_to_story))
    setFbCover(
      opts.facebook?.cover_image_url
        ? {
            url: opts.facebook.cover_image_url,
            name: opts.facebook.cover_image_name || 'cover.jpg',
          }
        : null
    )
    setYtFormat(opts.youtube?.format || 'auto')
    setYtThumbnail(
      opts.youtube?.thumbnail_url
        ? {
            url: opts.youtube.thumbnail_url,
            name: opts.youtube.thumbnail_name || 'thumbnail.jpg',
          }
        : null
    )
    setTtFormat(opts.tiktok?.format || 'auto')
    setTtCoverSec(
      opts.tiktok?.cover_timestamp_sec != null
        ? String(opts.tiktok.cover_timestamp_sec)
        : ''
    )
    setTtAllowComments(opts.tiktok?.allow_comments ?? true)
    setTtAllowDuet(opts.tiktok?.allow_duet ?? true)
    setTtAllowStitch(opts.tiktok?.allow_stitch ?? true)
  }, [post?.id])

  const hasAnyVideo = mediaFiles.some((f) => f.kind === 'video')
  const hasAnyImage = mediaFiles.some((f) => f.kind === 'image')
  const hasAnyDoc = mediaFiles.some((f) => f.kind === 'document')
  const mediaItemCount = mediaFiles.filter((f) => f.kind === 'image' || f.kind === 'video').length
  const relevantTabs: PlatformOptionTab[] = []
  if (channels.includes('instagram')) relevantTabs.push('instagram')
  if (channels.includes('linkedin')) relevantTabs.push('linkedin')
  if (channels.includes('facebook')) relevantTabs.push('facebook')
  if (channels.includes('youtube')) relevantTabs.push('youtube')
  if (channels.includes('tiktok')) relevantTabs.push('tiktok')

  const relevantTabsKey = relevantTabs.join(',')
  useEffect(() => {
    if (relevantTabs.length > 0 && !relevantTabs.includes(activePlatformTab)) {
      setActivePlatformTab(relevantTabs[0])
    }
  }, [relevantTabsKey])

  if (!post) return null

  const isScheduled = post.status === 'scheduled'
  const isAwaitingApproval =
    post.status === 'pending_approval' || post.status === 'draft'
  const isYouTubePreUploaded =
    isScheduled &&
    channels.includes('youtube') &&
    post.channel_statuses?.youtube?.state === 'scheduled' &&
    Boolean(post.channel_statuses?.youtube?.url)

  const tightestCharLimit = channels.reduce((min, id) => {
    const cfg = getChannelConfig(id)
    if (!cfg) return min
    return Math.min(min, cfg.supportsCaptionMax)
  }, 25000)

  const parsedIgCollaborators = Array.from(
    new Set(
      igCollaboratorsInput
        .split(/[\s,]+/)
        .map((s) => s.trim().replace(/^@/, ''))
        .filter((s) => /^[a-zA-Z0-9._]{1,30}$/.test(s))
    )
  ).slice(0, 3)

  const anyExistingCover = igCover || liCover || fbCover || ytThumbnail

  const toggleChannel = (channelId: MarketingChannelId) => {
    setChannels((prev) => {
      if (prev.includes(channelId)) {
        if (prev.length === 1) {
          toast.error('At least one channel must remain selected.')
          return prev
        }
        return prev.filter((id) => id !== channelId)
      }
      return [...prev, channelId]
    })
  }

  const uploadSignedAsset = async (
    rawFile: File,
    options?: { convertToJpeg?: boolean }
  ): Promise<MarketingMediaFile | null> => {
    const file = options?.convertToJpeg
      ? await convertImageToJpegFile(rawFile)
      : rawFile
    const mimeType =
      file.type ||
      (/\.(srt|vtt)$/i.test(file.name) ? 'text/plain' : 'application/octet-stream')

    const signRes = await fetch(
      `/api/marketing/upload?org=${encodeURIComponent(organizationSlug)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: file.name,
          content_type: mimeType,
          size_bytes: file.size,
        }),
      }
    )
    const signJson = await signRes.json().catch(() => ({}))
    if (!signRes.ok || !signJson.signedUrl || !signJson.file) {
      toast.error(signJson.error || `Could not upload ${file.name}`)
      return null
    }

    const headers: Record<string, string> = { 'Content-Type': mimeType }
    if (signJson.provider !== 'r2') headers['x-upsert'] = 'true'

    const putRes = await fetch(signJson.signedUrl, {
      method: 'PUT',
      headers,
      body: file,
    })
    if (!putRes.ok) {
      toast.error(`Storage upload failed for ${file.name}`)
      return null
    }

    return signJson.file as MarketingMediaFile
  }

  const uploadAuxiliaryAsset = async (
    rawFile: File,
    auxKey: string,
    options?: { convertToJpeg?: boolean }
  ): Promise<{ url: string; name: string } | null> => {
    setUploadingAuxKey(auxKey)
    try {
      const uploaded = await uploadSignedAsset(rawFile, options)
      if (!uploaded) return null
      toast.success(`${uploaded.name} attached`)
      return { url: uploaded.url, name: uploaded.name }
    } catch {
      toast.error('Upload failed. Please try again.')
      return null
    } finally {
      setUploadingAuxKey(null)
    }
  }

  const handleAddMediaFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    setUploadingMedia(true)
    try {
      const added: MarketingMediaFile[] = []
      for (const file of Array.from(fileList)) {
        const uploaded = await uploadSignedAsset(file)
        if (uploaded) added.push(uploaded)
      }
      if (added.length > 0) {
        setMediaFiles((prev) => [...prev, ...added])
        toast.success(`Added ${added.length} file${added.length > 1 ? 's' : ''}`)
      }
    } catch {
      toast.error('Media upload failed. Please try again.')
    } finally {
      setUploadingMedia(false)
    }
  }

  const buildPlatformOptionsPayload = (): MarketingPlatformOptions => {
    const opts: MarketingPlatformOptions = {
      omit_cta_from_caption: Boolean(firstComment.trim()) && omitCtaFromCaption,
      schedule_timezone: scheduleTimeZone,
    }
    if (channels.includes('instagram')) {
      opts.instagram = {
        format: igFormat,
        also_share_to_story: igFormat !== 'story' ? igAlsoStory : false,
        cover_image_url: igCover?.url || null,
        cover_image_name: igCover?.name || null,
        collaborators: parsedIgCollaborators,
        share_to_feed: igShareToFeed,
      }
    }
    if (channels.includes('linkedin')) {
      opts.linkedin = {
        format: liFormat,
        cover_image_url: liCover?.url || null,
        cover_image_name: liCover?.name || null,
        captions_srt_url: liCaptionsSrt?.url || null,
        captions_srt_name: liCaptionsSrt?.name || null,
      }
    }
    if (channels.includes('facebook')) {
      opts.facebook = {
        format: fbFormat,
        also_share_to_story: fbFormat !== 'story' ? fbAlsoStory : false,
        cover_image_url: fbCover?.url || null,
        cover_image_name: fbCover?.name || null,
      }
    }
    if (channels.includes('youtube')) {
      opts.youtube = {
        format: ytFormat,
        thumbnail_url: ytThumbnail?.url || null,
        thumbnail_name: ytThumbnail?.name || null,
      }
    }
    if (channels.includes('tiktok')) {
      const parsedSec = ttCoverSec.trim() !== '' ? Number(ttCoverSec) : null
      opts.tiktok = {
        format: ttFormat,
        cover_timestamp_sec:
          parsedSec !== null && !Number.isNaN(parsedSec) && parsedSec >= 0 ? parsedSec : null,
        allow_comments: ttAllowComments,
        allow_duet: ttAllowDuet,
        allow_stitch: ttAllowStitch,
      }
    }
    return opts
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim() || title.trim().length < 2) {
      toast.error('Please enter a post title or headline.')
      return
    }
    if (!caption.trim() || caption.trim().length < 3) {
      toast.error('Please write your caption or content.')
      return
    }
    if (channels.length === 0) {
      toast.error('Select at least one publishing channel.')
      return
    }

    let scheduledAtIso: string | null | undefined = undefined
    if (isScheduled) {
      const converted = zonedDateTimeLocalToIso(scheduledAt, scheduleTimeZone)
      if (!scheduledAt || !converted) {
        toast.error('Please select a valid schedule date and time.')
        return
      }
      scheduledAtIso = converted
    } else if (scheduledAt.trim()) {
      const converted = zonedDateTimeLocalToIso(scheduledAt, scheduleTimeZone)
      if (!converted) {
        toast.error('Please select a valid schedule date and time.')
        return
      }
      scheduledAtIso = converted
    } else if (isAwaitingApproval) {
      scheduledAtIso = null
    }

    setSaving(true)
    try {
      const res = await fetch(
        `/api/marketing/posts?org=${encodeURIComponent(organizationSlug)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: post.id,
            action: 'update_content',
            title: title.trim(),
            caption: caption.trim(),
            hashtags: hashtags.trim() || null,
            cta_url: ctaUrl.trim() || null,
            first_comment: firstComment.trim() || null,
            channels,
            media_files: mediaFiles,
            platform_options: buildPlatformOptionsPayload(),
            website_featured: websiteFeatured,
            ...(scheduledAtIso !== undefined ? { scheduled_at: scheduledAtIso } : {}),
          }),
        }
      )

      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || `Failed to save edits (HTTP ${res.status}).`)
        return
      }

      const syncNotes: string[] = Array.isArray(json.syncNotes) ? json.syncNotes : []
      toast.success(
        syncNotes.length > 0
          ? `Post updated (${syncNotes.join(' • ')})`
          : 'Post changes saved!'
      )
      onSaved()
      onClose()
    } catch {
      toast.error('Network error saving post changes.')
    } finally {
      setSaving(false)
    }
  }

  const renderCoverPicker = (
    label: string,
    hint: string,
    auxKey: string,
    current: { url: string; name: string } | null,
    onChange: (val: { url: string; name: string } | null) => void
  ) => {
    const busy = uploadingAuxKey === auxKey
    const reusableCover = !current ? anyExistingCover : null
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-300">{label}</span>
          <span className="text-[10px] text-slate-500">{hint}</span>
        </div>
        {current ? (
          <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#0B0D14] border border-[#C9A66B]/30">
            <img
              src={current.url}
              alt={current.name}
              className="w-10 h-10 rounded object-cover border border-white/10 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-200 truncate">{current.name}</p>
              <p className="text-[10px] text-[#E5C992]">JPEG cover ready</p>
            </div>
            <button
              type="button"
              onClick={() => onChange(null)}
              className="p-1 rounded text-slate-400 hover:text-red-400 cursor-pointer"
              aria-label={`Remove ${label}`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <label
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-700 hover:border-[#C9A66B]/60 bg-[#0B0D14] text-xs text-slate-300 cursor-pointer transition-colors ${
                busy ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C9A66B]" />
              ) : (
                <ImageIcon className="w-3.5 h-3.5 text-[#C9A66B]" />
              )}
              <span>{busy ? 'Uploading cover...' : 'Upload cover image'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={!permissions.canUploadAndDraft || busy}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  const res = await uploadAuxiliaryAsset(file, auxKey, {
                    convertToJpeg: true,
                  })
                  if (res) onChange(res)
                }}
              />
            </label>
            {reusableCover && (
              <button
                type="button"
                onClick={() => onChange(reusableCover)}
                className="px-2.5 py-2 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-[11px] text-slate-300 cursor-pointer transition-colors"
              >
                Use uploaded cover
              </button>
            )}
          </div>
        )}
      </div>
    )
  }

  const tabMeta: Record<PlatformOptionTab, { label: string; configured: boolean }> = {
    instagram: {
      label: 'Instagram',
      configured: Boolean(
        igFormat !== 'auto' ||
          igAlsoStory ||
          (hasAnyVideo && igCover) ||
          parsedIgCollaborators.length > 0 ||
          (hasAnyVideo && !igShareToFeed)
      ),
    },
    linkedin: {
      label: 'LinkedIn',
      configured: Boolean(liFormat !== 'auto' || liCover || liCaptionsSrt),
    },
    facebook: {
      label: 'Facebook',
      configured: Boolean(fbFormat !== 'auto' || fbAlsoStory || fbCover),
    },
    youtube: {
      label: 'YouTube',
      configured: Boolean(ytFormat !== 'auto' || ytThumbnail),
    },
    tiktok: {
      label: 'TikTok',
      configured: Boolean(
        ttFormat !== 'auto' ||
          ttCoverSec.trim() ||
          !ttAllowComments ||
          !ttAllowDuet ||
          !ttAllowStitch
      ),
    },
  }

  const includesWebsiteChannel =
    channels.includes('website_articles') || channels.includes('website_use_cases')

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        onSubmit={handleSave}
        className="bg-slate-900 border border-slate-800 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Sticky Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0 bg-slate-900">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base font-bold text-white">
              {isScheduled
                ? 'Edit Scheduled Post'
                : isAwaitingApproval
                ? 'Edit Post (Awaiting Approval)'
                : 'Edit Post'}
            </h3>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border capitalize ${
                post.status === 'scheduled'
                  ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                  : isAwaitingApproval
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : post.status === 'failed'
                  ? 'bg-red-500/15 text-red-300 border-red-500/30'
                  : 'bg-slate-800 text-slate-300 border-slate-700'
              }`}
            >
              {isAwaitingApproval ? 'Awaiting Approval' : post.status.replace('_', ' ')}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
            aria-label="Close edit modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-6 space-y-5 overflow-y-auto flex-1 text-xs">
          {/* Schedule Date & Time */}
          {(isScheduled || isAwaitingApproval) && (
            <div
              className={`rounded-xl bg-slate-950 border p-4 space-y-2 ${
                isScheduled ? 'border-sky-500/30' : 'border-amber-500/30'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div
                  className={`flex items-center gap-2 font-semibold shrink-0 ${
                    isScheduled ? 'text-sky-300' : 'text-amber-300'
                  }`}
                >
                  <Clock className="w-4 h-4" />
                  <span>
                    {isScheduled
                      ? 'Schedule Date & Time:'
                      : 'Preferred Publish Date & Time (Optional):'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="datetime-local"
                    required={isScheduled}
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className={`rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none ${
                      isScheduled ? 'focus:border-sky-400' : 'focus:border-amber-400'
                    }`}
                  />
                  <TimezonePicker
                    value={scheduleTimeZone}
                    onChange={(tz) => {
                      setScheduleTimeZone(tz)
                      savePreferredTimeZone(tz)
                    }}
                    accent={isScheduled ? 'sky' : 'amber'}
                  />
                  {isAwaitingApproval && scheduledAt && (
                    <button
                      type="button"
                      onClick={() => setScheduledAt('')}
                      className="px-2.5 py-2 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-slate-300 hover:text-white cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              {scheduledAt && zonedDateTimeLocalToIso(scheduledAt, scheduleTimeZone) && (
                <p className="text-[11px] text-slate-400">
                  Target time:{' '}
                  <span className={isScheduled ? 'text-sky-300 font-medium' : 'text-amber-300 font-medium'}>
                    {formatDateInTimeZone(
                      zonedDateTimeLocalToIso(scheduledAt, scheduleTimeZone),
                      scheduleTimeZone
                    )}
                  </span>
                </p>
              )}
              {isYouTubePreUploaded && (
                <p className="text-[11px] text-slate-400">
                  YouTube title, description, schedule time &amp; thumbnail will also sync automatically.
                </p>
              )}
              {isAwaitingApproval && (
                <p className="text-[11px] text-slate-400">
                  Leave blank for immediate publish on approval, or set a preferred slot for the Admin to schedule.
                </p>
              )}
            </div>
          )}

          {/* Target Channels */}
          <div className="space-y-2">
            <label className="block font-semibold text-slate-300">
              Target Channels ({channels.length} selected)
            </label>
            <div className="flex flex-wrap gap-2">
              {ACTIVE_MARKETING_CHANNELS.map((ch) => {
                const selected = channels.includes(ch.id)
                const isPreUploadedYt =
                  ch.id === 'youtube' &&
                  post.channel_statuses?.youtube?.state === 'scheduled' &&
                  Boolean(post.channel_statuses?.youtube?.url)
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => toggleChannel(ch.id)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border font-semibold transition-all cursor-pointer ${
                      selected
                        ? ch.selectedCardClass
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {ch.id !== 'website_articles' && ch.id !== 'website_use_cases' ? (
                      <MarketingChannelLogo channel={ch.id} className="w-3.5 h-3.5" />
                    ) : (
                      <Globe className="w-3.5 h-3.5 text-[#C9A66B]" />
                    )}
                    <span>{ch.shortLabel}</span>
                    {isPreUploadedYt && (
                      <span className="text-[10px] px-1.5 py-0.2 rounded bg-red-500/20 text-red-300 border border-red-500/30">
                        Pre-uploaded
                      </span>
                    )}
                    {selected && <Check className="w-3 h-3" />}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Title & Caption */}
          <div className="space-y-3">
            <div>
              <label className="block font-semibold text-slate-300 mb-1">
                Title / Headline <span className="text-[#C9A66B]">*</span>
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter post title..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-300">
                  Caption / Content <span className="text-[#C9A66B]">*</span>
                </label>
                <span
                  className={`text-[11px] font-mono ${
                    caption.length > tightestCharLimit ? 'text-amber-400' : 'text-slate-500'
                  }`}
                >
                  {caption.length.toLocaleString()} / {tightestCharLimit.toLocaleString()} chars
                </span>
              </div>
              <textarea
                rows={5}
                required
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write your caption or post content here..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-300 mb-1">
                  <Hash className="w-3.5 h-3.5 text-[#C9A66B]" />
                  <span>Hashtags</span>
                </label>
                <input
                  type="text"
                  value={hashtags}
                  onChange={(e) => setHashtags(e.target.value)}
                  placeholder="#PropTech #NairobiRealEstate"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]"
                />
              </div>

              <div>
                <label className="inline-flex items-center gap-1.5 font-semibold text-slate-300 mb-1">
                  <Link2 className="w-3.5 h-3.5 text-[#C9A66B]" />
                  <span>CTA Link</span>
                </label>
                <input
                  type="text"
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  placeholder="https://www.cillah.dev/book-consultation"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]"
                />
              </div>
            </div>

            {/* First Comment */}
            <div className="space-y-2">
              <label className="inline-flex items-center gap-1.5 font-semibold text-slate-300">
                <MessageSquarePlus className="w-3.5 h-3.5 text-[#C9A66B]" />
                <span>First Comment (Optional)</span>
              </label>
              <textarea
                rows={2}
                value={firstComment}
                onChange={(e) => setFirstComment(e.target.value)}
                placeholder="Drop your CTA link or follow-up prompt in the first comment..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]"
              />
              {firstComment.trim() && (
                <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={omitCtaFromCaption}
                    onChange={(e) => setOmitCtaFromCaption(e.target.checked)}
                    className="rounded accent-[#C9A66B] w-3.5 h-3.5"
                  />
                  <span>Keep CTA link out of main caption (protects organic reach)</span>
                </label>
              )}
            </div>
          </div>

          {/* Platform Fine-Tuning Tabs */}
          {relevantTabs.length > 0 && (
            <div className="rounded-xl bg-slate-950/75 border border-white/[0.08] p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#C9A66B]" />
                  <span>Platform Fine-Tuning</span>
                </div>

                {relevantTabs.length > 1 ? (
                  <div className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#0B0D14] border border-white/[0.06] p-0.5">
                    {relevantTabs.map((tab) => {
                      const active = activePlatformTab === tab
                      const meta = tabMeta[tab]
                      return (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setActivePlatformTab(tab)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                            active
                              ? 'bg-[#C9A66B]/20 text-[#E5C992] border border-[#C9A66B]/40'
                              : 'text-slate-400 hover:text-slate-200 border border-transparent'
                          }`}
                        >
                          <span>{meta.label}</span>
                          {meta.configured && (
                            <span className="w-1.5 h-1.5 rounded-full bg-[#C9A66B]" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-[#C9A66B]/15 border border-[#C9A66B]/30 text-[11px] font-semibold text-[#E5C992]">
                    {tabMeta[relevantTabs[0]].label}
                  </span>
                )}
              </div>

              {activePlatformTab === 'instagram' && relevantTabs.includes('instagram') && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-300">
                        Instagram Format
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {igFormat === 'auto'
                          ? hasAnyVideo && mediaItemCount === 1
                            ? 'Auto: Reel'
                            : mediaItemCount >= 2
                            ? 'Auto: Carousel'
                            : 'Auto: Feed Post'
                          : igFormat === 'story'
                          ? '24-hour Story (no caption)'
                          : igFormat === 'carousel'
                          ? 'Swipeable 2–10 slide post'
                          : igFormat === 'reel'
                          ? 'Short-form video Reel'
                          : 'Single Feed Post'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'Auto' },
                          { id: 'reel', label: 'Reel' },
                          { id: 'post', label: 'Feed Post' },
                          { id: 'carousel', label: 'Carousel' },
                          { id: 'story', label: 'Story (24h)' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setIgFormat(opt.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            igFormat === opt.id
                              ? 'bg-pink-500/20 border-pink-400/60 text-pink-200'
                              : 'bg-[#0B0D14] border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {igFormat !== 'story' && (hasAnyImage || hasAnyVideo) && (
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0B0D14] border border-slate-800 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={igAlsoStory}
                        onChange={(e) => setIgAlsoStory(e.target.checked)}
                        className="rounded accent-pink-500 w-3.5 h-3.5"
                      />
                      <span>Also share to Instagram Story (24h)</span>
                    </label>
                  )}

                  {igFormat !== 'story' && (
                    <>
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
                            <Users className="w-3.5 h-3.5 text-pink-400" />
                            <span>Collaborators (up to 3)</span>
                          </label>
                          <span className="text-[10px] text-slate-500">
                            {parsedIgCollaborators.length}/3 invited
                          </span>
                        </div>
                        <input
                          type="text"
                          value={igCollaboratorsInput}
                          onChange={(e) => setIgCollaboratorsInput(e.target.value)}
                          placeholder="@cillah.ai, @partnerhandle"
                          className="w-full rounded-lg bg-[#0B0D14] border border-slate-800 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-pink-400/60"
                        />
                      </div>

                      {hasAnyVideo && (igFormat === 'auto' || igFormat === 'reel') && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start pt-1">
                          {renderCoverPicker(
                            'Reels Cover Image',
                            'Auto-converted to JPEG',
                            'edit-ig-cover',
                            igCover,
                            setIgCover
                          )}
                          <div className="space-y-1.5">
                            <span className="block text-[11px] font-semibold text-slate-300">
                              Feed Visibility
                            </span>
                            <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0B0D14] border border-slate-800 text-xs text-slate-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={igShareToFeed}
                                onChange={(e) => setIgShareToFeed(e.target.checked)}
                                className="rounded accent-pink-500 w-3.5 h-3.5"
                              />
                              <span>Share Reel to main profile grid</span>
                            </label>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

              {activePlatformTab === 'linkedin' && relevantTabs.includes('linkedin') && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-300">
                        LinkedIn Format
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {liFormat === 'auto'
                          ? hasAnyVideo
                            ? 'Auto: Video'
                            : hasAnyDoc
                            ? 'Auto: Document / PDF'
                            : hasAnyImage
                            ? 'Auto: Image'
                            : 'Auto: Text Post'
                          : liFormat === 'document'
                          ? 'Swipeable PDF carousel — strongest format for Saves'
                          : liFormat === 'text'
                          ? 'Clean text-only post (ignores attached media)'
                          : liFormat === 'image'
                          ? 'Single or multi-image carousel'
                          : 'Native LinkedIn video'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'Auto' },
                          { id: 'text', label: 'Text Post' },
                          { id: 'image', label: 'Image / Multi-Image' },
                          { id: 'video', label: 'Video' },
                          { id: 'document', label: 'Document / PDF' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setLiFormat(opt.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            liFormat === opt.id
                              ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                              : 'bg-[#0B0D14] border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {hasAnyVideo && (liFormat === 'auto' || liFormat === 'video') && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      {renderCoverPicker(
                        'Video Cover Image (optional)',
                        'Shown before autoplay',
                        'edit-li-cover',
                        liCover,
                        setLiCover
                      )}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-300">
                            Subtitles (.srt)
                          </span>
                          <span className="text-[10px] text-slate-500">Optional closed captions</span>
                        </div>
                        {liCaptionsSrt ? (
                          <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#0B0D14] border border-sky-500/30">
                            <Subtitles className="w-4 h-4 text-sky-400 shrink-0" />
                            <p className="text-xs font-medium text-slate-200 truncate flex-1">
                              {liCaptionsSrt.name}
                            </p>
                            <button
                              type="button"
                              onClick={() => setLiCaptionsSrt(null)}
                              className="p-1 rounded text-slate-400 hover:text-red-400 cursor-pointer"
                              aria-label="Remove SRT captions"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <label
                            className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-700 hover:border-sky-400/60 bg-[#0B0D14] text-xs text-slate-300 cursor-pointer transition-colors ${
                              uploadingAuxKey === 'edit-li-srt' ? 'opacity-60 pointer-events-none' : ''
                            }`}
                          >
                            {uploadingAuxKey === 'edit-li-srt' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                            ) : (
                              <Subtitles className="w-3.5 h-3.5 text-sky-400" />
                            )}
                            <span>
                              {uploadingAuxKey === 'edit-li-srt' ? 'Uploading .srt...' : 'Attach .srt file'}
                            </span>
                            <input
                              type="file"
                              accept=".srt,.vtt,text/plain"
                              className="hidden"
                              disabled={!permissions.canUploadAndDraft || uploadingAuxKey === 'edit-li-srt'}
                              onChange={async (e) => {
                                const file = e.target.files?.[0]
                                e.target.value = ''
                                if (!file) return
                                const res = await uploadAuxiliaryAsset(file, 'edit-li-srt')
                                if (res) setLiCaptionsSrt(res)
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activePlatformTab === 'facebook' && relevantTabs.includes('facebook') && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-300">
                        Facebook Format
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {fbFormat === 'auto'
                          ? hasAnyVideo
                            ? 'Auto: Reel (also shows in Feed once)'
                            : 'Auto: Feed Post'
                          : fbFormat === 'reel'
                          ? 'Native Facebook Reel (best reach)'
                          : fbFormat === 'story'
                          ? '24-hour Page Story'
                          : 'Standard Page Feed Post'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'Auto' },
                          { id: 'reel', label: 'Reel' },
                          { id: 'post', label: 'Feed Post' },
                          { id: 'story', label: 'Story (24h)' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFbFormat(opt.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            fbFormat === opt.id
                              ? 'bg-blue-500/20 border-blue-400/60 text-blue-200'
                              : 'bg-[#0B0D14] border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {fbFormat !== 'story' && (hasAnyImage || hasAnyVideo) && (
                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0B0D14] border border-slate-800 text-xs text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={fbAlsoStory}
                        onChange={(e) => setFbAlsoStory(e.target.checked)}
                        className="rounded accent-blue-500 w-3.5 h-3.5"
                      />
                      <span>Also share to Facebook Page Story (24h)</span>
                    </label>
                  )}

                  {hasAnyVideo && fbFormat !== 'story' && (
                    <div>
                      {renderCoverPicker(
                        'Facebook Video Cover (optional)',
                        'Preferred thumbnail',
                        'edit-fb-cover',
                        fbCover,
                        setFbCover
                      )}
                    </div>
                  )}
                </div>
              )}

              {activePlatformTab === 'youtube' && relevantTabs.includes('youtube') && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-300">
                        YouTube Format
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {ytFormat === 'short'
                          ? 'Adds #Shorts tag for vertical clips under 3 min'
                          : ytFormat === 'video'
                          ? 'Standard landscape/long-form YouTube video'
                          : 'Auto-detected from aspect ratio & length'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'Auto' },
                          { id: 'short', label: 'YouTube Short' },
                          { id: 'video', label: 'Standard Video (16:9)' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setYtFormat(opt.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            ytFormat === opt.id
                              ? 'bg-red-500/20 border-red-400/60 text-red-200'
                              : 'bg-[#0B0D14] border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {renderCoverPicker(
                    'Custom Thumbnail (16:9)',
                    'Under 2 MB · Auto-JPEG',
                    'edit-yt-thumb',
                    ytThumbnail,
                    setYtThumbnail
                  )}
                </div>
              )}

              {activePlatformTab === 'tiktok' && relevantTabs.includes('tiktok') && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-300">
                        TikTok Format
                      </span>
                      <span className="text-[10px] text-slate-500">
                        {ttFormat === 'auto'
                          ? !hasAnyVideo && hasAnyImage
                            ? 'Auto: Photo Carousel'
                            : 'Auto: Vertical Video'
                          : ttFormat === 'photo'
                          ? 'Swipeable photo slideshow with music'
                          : 'Vertical video post'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          { id: 'auto', label: 'Auto' },
                          { id: 'video', label: 'Video' },
                          { id: 'photo', label: 'Photo Carousel' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setTtFormat(opt.id)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                            ttFormat === opt.id
                              ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                              : 'bg-[#0B0D14] border-slate-800 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(ttFormat === 'video' || (ttFormat === 'auto' && (hasAnyVideo || !hasAnyImage))) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start pt-1">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] font-semibold text-slate-300">
                            Cover Frame (seconds)
                          </label>
                          <span className="text-[10px] text-slate-500">Default: 0s</span>
                        </div>
                        <input
                          type="number"
                          min="0"
                          step="0.5"
                          value={ttCoverSec}
                          onChange={(e) => setTtCoverSec(e.target.value)}
                          placeholder="e.g. 1.5"
                          className="w-full rounded-lg bg-[#0B0D14] border border-slate-800 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400/60"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <span className="block text-[11px] font-semibold text-slate-300">
                          Interaction Controls
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { label: 'Comments', val: ttAllowComments, set: setTtAllowComments },
                            { label: 'Duet', val: ttAllowDuet, set: setTtAllowDuet },
                            { label: 'Stitch', val: ttAllowStitch, set: setTtAllowStitch },
                          ].map((item) => (
                            <button
                              key={item.label}
                              type="button"
                              onClick={() => item.set(!item.val)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                                item.val
                                  ? 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200'
                                  : 'bg-[#0B0D14] border-slate-800 text-slate-500'
                              }`}
                            >
                              {item.val ? '✓ ' : '✕ '}
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Website Featured Flag */}
          {includesWebsiteChannel && (
            <div className="rounded-xl bg-[#C9A66B]/10 border border-[#C9A66B]/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-[#E5C992] font-medium">
                <Globe className="w-4 h-4 shrink-0" />
                Publishes automatically to cillah.dev
              </span>
              <label className="inline-flex items-center gap-1.5 text-slate-200 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={websiteFeatured}
                  onChange={(e) => setWebsiteFeatured(e.target.checked)}
                  className="rounded accent-[#C9A66B] w-3.5 h-3.5"
                />
                <span>Featured</span>
              </label>
            </div>
          )}

          {/* Attached Media */}
          <div className="rounded-xl bg-slate-950/75 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-300">
                Attached Media ({mediaFiles.length})
              </span>
              <label
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-slate-700 hover:border-[#C9A66B]/60 bg-slate-900 text-slate-200 font-semibold cursor-pointer ${
                  uploadingMedia ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                {uploadingMedia ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C9A66B]" />
                ) : (
                  <UploadCloud className="w-3.5 h-3.5 text-[#C9A66B]" />
                )}
                <span>{uploadingMedia ? 'Uploading...' : 'Add Media'}</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,video/*,.pdf,.doc,.docx,.ppt,.pptx"
                  className="hidden"
                  disabled={uploadingMedia || !permissions.canUploadAndDraft}
                  onChange={(e) => {
                    const files = e.target.files
                    void handleAddMediaFiles(files)
                    e.target.value = ''
                  }}
                />
              </label>
            </div>

            {mediaFiles.length === 0 ? (
              <p className="text-[11px] text-slate-500">No media files attached.</p>
            ) : (
              <div className="space-y-2">
                {mediaFiles.map((file, idx) => (
                  <div
                    key={`${file.path}-${idx}`}
                    className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {file.kind === 'video' ? (
                        <Film className="w-4 h-4 text-cyan-400 shrink-0" />
                      ) : file.kind === 'image' ? (
                        <ImageIcon className="w-4 h-4 text-pink-400 shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-amber-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-200 truncate">
                          {file.name}
                        </p>
                        <p className="text-[10px] text-slate-500">
                          {file.kind.toUpperCase()} · {formatFileSize(file.size_bytes)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setMediaFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-1 rounded text-slate-400 hover:text-red-400 cursor-pointer shrink-0"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-6 py-4 border-t border-slate-800 flex items-center justify-end gap-2.5 shrink-0 bg-slate-900">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="px-4 py-2 rounded-xl border border-slate-700 text-xs font-semibold text-slate-300 hover:text-white cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || uploadingMedia || Boolean(uploadingAuxKey)}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#C9A66B] hover:bg-[#d8b87d] text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50 shadow-lg shadow-[#C9A66B]/20"
          >
            {saving ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{saving ? 'Saving...' : 'Save Changes'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}
