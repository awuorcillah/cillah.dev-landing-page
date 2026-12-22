'use client'

import { useState, useRef, useEffect } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import {
  UploadCloud,
  FileText,
  Film,
  Image as ImageIcon,
  X,
  Check,
  Send,
  CalendarClock,
  Save,
  Lock,
  Sparkles,
  Globe,
  ExternalLink,
  Trash2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  Smartphone,
  Laptop,
  Tablet,
  Hash,
  Link2,
  MessageSquarePlus,
  Users,
  Subtitles,
  Copy,
  SlidersHorizontal,
  Pencil,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react'
import {
  ACTIVE_MARKETING_CHANNELS,
  FUTURE_MARKETING_CHANNELS,
  formatFileSize,
  getChannelConfig,
  getDefaultInstagramCollaborators,
  slugifyTitle,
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
import MarketingAiDrawer, {
  type MarketingAiDraftPayload,
} from '@/components/marketing/marketing-ai-drawer'
import { EditPostModal } from '@/components/marketing/edit-post-modal'
import { TimezonePicker } from '@/components/marketing/timezone-picker'
import {
  formatDateInTimeZone,
  getSavedOrBrowserTimeZone,
  savePreferredTimeZone,
  zonedDateTimeLocalToIso,
} from '@/lib/timezone-utils'

interface MarketingPostComposerProps {
  organizationSlug: string
  permissions: RoleTierPermissions
  posts: MarketingPostRecord[]
  loadingPosts: boolean
  selectedChannels?: MarketingChannelId[]
  onToggleChannel?: (channelId: MarketingChannelId) => void
  connectedChannels?: string[]
  onOpenConnections?: () => void
  onPostsChanged: (opts?: { silent?: boolean }) => void
}

async function parseJsonSafe(res: Response): Promise<Record<string, any>> {
  const text = await res.text()
  if (!text) return {}
  try {
    return JSON.parse(text)
  } catch {
    return {}
  }
}

function buildTikTokClipboardText(post: MarketingPostRecord): string {
  const title = (post.title || '').trim()
  const caption = (post.caption || '').trim()
  const hashtags = (post.hashtags || '').trim()
  const omitCta = post.platform_options?.omit_cta_from_caption
  const includeCta =
    Boolean(post.cta_url?.trim()) &&
    (typeof omitCta === 'boolean' ? !omitCta : !post.first_comment?.trim())
  const cta = includeCta ? (post.cta_url || '').trim() : ''
  const includeTitle =
    Boolean(title) && (!caption || !caption.toLowerCase().includes(title.toLowerCase()))
  return [includeTitle ? title : '', caption, hashtags, cta]
    .filter(Boolean)
    .join('\n\n')
    .slice(0, 2200)
}

export default function MarketingPostComposer({
  organizationSlug,
  permissions,
  posts,
  loadingPosts,
  selectedChannels: controlledChannels,
  onToggleChannel,
  connectedChannels = [],
  onOpenConnections,
  onPostsChanged,
}: MarketingPostComposerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Uploaded files (images, videos, PDFs/docs)
  const [mediaFiles, setMediaFiles] = useState<MarketingMediaFile[]>([])
  const [directVideoFile, setDirectVideoFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadingLabel, setUploadingLabel] = useState('')
  const [mediaUploadPct, setMediaUploadPct] = useState<number>(0)
  const [ytUploadProgress, setYtUploadProgress] = useState<{
    pct: number
    uploadedBytes: number
    totalBytes: number
    statusText: string
  } | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [copiedTikTokPostId, setCopiedTikTokPostId] = useState<string | null>(null)

  // Selected Channels (controlled from Channel ▾ dropdown in MarketingHub, with empty default)
  const [localChannels, setLocalChannels] = useState<MarketingChannelId[]>([])
  const selectedChannels = controlledChannels ?? localChannels

  // Post Copy (Website slug, read time & teaser are generated automatically!)
  const [title, setTitle] = useState('')
  const [caption, setCaption] = useState('')
  const [hashtags, setHashtags] = useState('')
  const [ctaUrl, setCtaUrl] = useState('')
  const [firstComment, setFirstComment] = useState('')
  const [omitCtaFromCaption, setOmitCtaFromCaption] = useState(true)
  const [websiteCategory, setWebsiteCategory] = useState('Marketing & Automation')
  const [websiteFeatured, setWebsiteFeatured] = useState(false)

  // Smart Conditional Platform Options
  type PlatformOptionTab = 'instagram' | 'linkedin' | 'facebook' | 'youtube' | 'tiktok'
  const defaultIgCollaboratorsInput = getDefaultInstagramCollaborators(organizationSlug)
    .map((u) => `@${u}`)
    .join(', ')
  const [igFormat, setIgFormat] = useState<InstagramPostFormat>('auto')
  const [igAlsoStory, setIgAlsoStory] = useState(false)
  const [igCover, setIgCover] = useState<{ url: string; name: string } | null>(null)
  const [igCollaboratorsInput, setIgCollaboratorsInput] = useState(defaultIgCollaboratorsInput)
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

  // Publish Mode & Schedule
  const [publishMode, setPublishMode] = useState<'now' | 'schedule' | 'draft'>('now')
  const [scheduledAt, setScheduledAt] = useState('')
  const [scheduleTimeZone, setScheduleTimeZone] = useState<string>('UTC')
  const [submitting, setSubmitting] = useState(false)
  const [queueFilter, setQueueFilter] = useState<'all' | 'pending_approval' | 'scheduled' | 'published'>('all')
  const [actionPostId, setActionPostId] = useState<string | null>(null)
  const [editingPost, setEditingPost] = useState<MarketingPostRecord | null>(null)
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false)

  useEffect(() => {
    setScheduleTimeZone(getSavedOrBrowserTimeZone())
  }, [])

  useEffect(() => {
    setIgCollaboratorsInput(defaultIgCollaboratorsInput)
  }, [defaultIgCollaboratorsInput])

  const handleTimeZoneChange = (tz: string) => {
    setScheduleTimeZone(tz)
    savePreferredTimeZone(tz)
  }

  const includesWebsiteChannel =
    selectedChannels.includes('website_articles') ||
    selectedChannels.includes('website_use_cases')

  const hasAnyVideo =
    mediaFiles.some((f) => f.kind === 'video') || Boolean(directVideoFile)
  const hasAnyImage = mediaFiles.some((f) => f.kind === 'image')
  const hasAnyDoc = mediaFiles.some((f) => f.kind === 'document')
  const mediaItemCount =
    mediaFiles.filter((f) => f.kind === 'image' || f.kind === 'video').length +
    (directVideoFile && !mediaFiles.some((f) => f.kind === 'video') ? 1 : 0)
  const hasSocialChannel = selectedChannels.some(
    (ch) => ch !== 'website_articles' && ch !== 'website_use_cases'
  )
  const showFirstComment = selectedChannels.length === 0 || hasSocialChannel

  const relevantTabs: PlatformOptionTab[] = []
  if (selectedChannels.includes('instagram')) relevantTabs.push('instagram')
  if (selectedChannels.includes('linkedin')) relevantTabs.push('linkedin')
  if (selectedChannels.includes('facebook')) relevantTabs.push('facebook')
  if (selectedChannels.includes('youtube')) relevantTabs.push('youtube')
  if (selectedChannels.includes('tiktok')) relevantTabs.push('tiktok')

  const relevantTabsKey = relevantTabs.join(',')
  useEffect(() => {
    if (relevantTabs.length > 0 && !relevantTabs.includes(activePlatformTab)) {
      setActivePlatformTab(relevantTabs[0])
    }
  }, [relevantTabsKey])

  const hasActiveBackgroundPublishing = posts.some((post) => {
    const statuses = post.channel_statuses || {}
    return Object.values(statuses).some((st) => {
      if (st?.state !== 'publishing') return false
      const updatedMs = st.updated_at ? new Date(st.updated_at).getTime() : 0
      return !updatedMs || Date.now() - updatedMs < 6 * 60 * 1000
    })
  })

  useEffect(() => {
    if (!hasActiveBackgroundPublishing) return
    const timer = window.setInterval(() => {
      onPostsChanged({ silent: true })
    }, 4000)
    return () => window.clearInterval(timer)
  }, [hasActiveBackgroundPublishing, onPostsChanged])

  const tightestCharLimit = selectedChannels.reduce((min, id) => {
    const cfg = getChannelConfig(id)
    if (!cfg) return min
    return Math.min(min, cfg.supportsCaptionMax)
  }, 25000)

  const toggleChannel = (channelId: MarketingChannelId) => {
    if (onToggleChannel) {
      onToggleChannel(channelId)
    } else {
      setLocalChannels((prev) =>
        prev.includes(channelId)
          ? prev.filter((id) => id !== channelId)
          : [...prev, channelId]
      )
    }
  }

  const isVideoFile = (file: File) =>
    file.type.startsWith('video/') || /\.(mp4|mov|webm|mkv|m4v|avi)$/i.test(file.name)

  const handleUploadFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    if (!permissions.canUploadAndDraft) {
      toast.error(`Your role (${permissions.label}) has read-only Insights access.`)
      return
    }

    setUploading(true)
    setMediaUploadPct(0)
    try {
      const uploaded: MarketingMediaFile[] = []
      let attachedLargeYouTubeVideo = false

      const putFileWithProgress = (
        signedUrl: string,
        file: File,
        isSupabase: boolean
      ): Promise<{ ok: boolean; status: number; responseText: string }> =>
        new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest()
          xhr.open('PUT', signedUrl, true)
          xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream')
          if (isSupabase) {
            xhr.setRequestHeader('x-upsert', 'true')
          }
          xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable) {
              const pct = Math.min(99, Math.round((ev.loaded / ev.total) * 100))
              setMediaUploadPct(pct)
              setUploadingLabel(
                `Uploading ${file.name} (${formatFileSize(ev.loaded)} / ${formatFileSize(ev.total)})`
              )
            }
          }
          xhr.onload = () =>
            resolve({
              ok: xhr.status >= 200 && xhr.status < 300,
              status: xhr.status,
              responseText: xhr.responseText || '',
            })
          xhr.onerror = () => reject(new Error('Network error uploading file to storage.'))
          xhr.send(file)
        })

      for (const file of Array.from(fileList)) {
        const video = isVideoFile(file)

        setMediaUploadPct(0)
        setUploadingLabel(`Preparing upload for ${file.name} (${formatFileSize(file.size)})...`)

        // Step 1: Request signed upload URL (Cloudflare R2 up to 2 GB when configured, else Supabase 50 MB)
        const signRes = await fetch(
          `/api/marketing/upload?org=${encodeURIComponent(organizationSlug)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: file.name,
              content_type: file.type || 'application/octet-stream',
              size_bytes: file.size,
            }),
          }
        )
        const signJson = await signRes.json().catch(() => ({}))

        // If R2 isn't configured yet and video > 50 MB, fall back gracefully to Direct YouTube Upload!
        if (!signRes.ok && signJson.code === 'SUPABASE_VIDEO_LIMIT' && video) {
          setDirectVideoFile(file)
          attachedLargeYouTubeVideo = true
          toast.success(
            `${file.name} (${formatFileSize(file.size)}) attached for Direct YouTube Upload (add Cloudflare R2 keys to also post large videos to TikTok/IG/FB).`
          )
          continue
        }

        if (!signRes.ok || !signJson.signedUrl || !signJson.file) {
          toast.error(signJson.error || `Failed to prepare upload for ${file.name}`)
          continue
        }

        // Step 2: PUT file directly from browser to Cloudflare R2 (or Supabase Storage) with live progress!
        const putRes = await putFileWithProgress(
          signJson.signedUrl,
          file,
          signJson.provider !== 'r2'
        )

        if (!putRes.ok) {
          toast.error(
            `Storage upload failed for ${file.name} (HTTP ${putRes.status})${
              putRes.responseText ? `: ${putRes.responseText.slice(0, 120)}` : ''
            }`
          )
          continue
        }

        if (video) {
          // Keep local video reference so YouTube still streams directly with chunked resumable upload
          setDirectVideoFile(file)
        }
        setMediaUploadPct(100)
        uploaded.push(signJson.file)
      }

      if (uploaded.length > 0) {
        setMediaFiles((prev) => [...prev, ...uploaded])
        if (!attachedLargeYouTubeVideo) {
          toast.success(
            `Uploaded ${uploaded.length} file${uploaded.length > 1 ? 's' : ''} ready for publishing`
          )
        }
      }
    } catch {
      toast.error('Upload failed. Check your connection and try again.')
    } finally {
      setUploading(false)
      setUploadingLabel('')
      setMediaUploadPct(0)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const removeMediaFile = (path: string) => {
    setMediaFiles((prev) => {
      const target = prev.find((f) => f.path === path)
      if (target && directVideoFile && target.name === directVideoFile.name) {
        setDirectVideoFile(null)
      }
      return prev.filter((f) => f.path !== path)
    })
  }

  const convertImageToJpegFile = (file: File): Promise<File> =>
    new Promise((resolve) => {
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

  const uploadAuxiliaryAsset = async (
    rawFile: File,
    auxKey: string,
    options?: { convertToJpeg?: boolean }
  ): Promise<{ url: string; name: string } | null> => {
    if (!permissions.canUploadAndDraft) {
      toast.error(`Your role (${permissions.label}) has read-only Insights access.`)
      return null
    }
    setUploadingAuxKey(auxKey)
    try {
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

      toast.success(`${file.name} attached`)
      return { url: signJson.file.url, name: file.name }
    } catch {
      toast.error('Upload failed. Please try again.')
      return null
    } finally {
      setUploadingAuxKey(null)
    }
  }

  const parsedIgCollaborators = Array.from(
    new Set(
      igCollaboratorsInput
        .split(/[\s,]+/)
        .map((s) => s.trim().replace(/^@/, ''))
        .filter((s) => /^[a-zA-Z0-9._]{1,30}$/.test(s))
    )
  ).slice(0, 3)

  const buildPlatformOptionsPayload = (): MarketingPlatformOptions => {
    const opts: MarketingPlatformOptions = {
      omit_cta_from_caption: Boolean(firstComment.trim()) && omitCtaFromCaption,
      schedule_timezone: scheduleTimeZone,
    }
    if (selectedChannels.includes('instagram')) {
      opts.instagram = {
        format: igFormat,
        also_share_to_story: igFormat !== 'story' ? igAlsoStory : false,
        cover_image_url: igCover?.url || null,
        cover_image_name: igCover?.name || null,
        collaborators: parsedIgCollaborators,
        share_to_feed: igShareToFeed,
      }
    }
    if (selectedChannels.includes('linkedin')) {
      opts.linkedin = {
        format: liFormat,
        cover_image_url: liCover?.url || null,
        cover_image_name: liCover?.name || null,
        captions_srt_url: liCaptionsSrt?.url || null,
        captions_srt_name: liCaptionsSrt?.name || null,
      }
    }
    if (selectedChannels.includes('facebook')) {
      opts.facebook = {
        format: fbFormat,
        also_share_to_story: fbFormat !== 'story' ? fbAlsoStory : false,
        cover_image_url: fbCover?.url || null,
        cover_image_name: fbCover?.name || null,
      }
    }
    if (selectedChannels.includes('youtube')) {
      opts.youtube = {
        format: ytFormat,
        thumbnail_url: ytThumbnail?.url || null,
        thumbnail_name: ytThumbnail?.name || null,
      }
    }
    if (selectedChannels.includes('tiktok')) {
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

  const resetForm = () => {
    setMediaFiles([])
    setDirectVideoFile(null)
    setYtUploadProgress(null)
    setTitle('')
    setCaption('')
    setHashtags('')
    setCtaUrl('')
    setFirstComment('')
    setOmitCtaFromCaption(true)
    setIgFormat('auto')
    setIgAlsoStory(false)
    setIgCover(null)
    setIgCollaboratorsInput(defaultIgCollaboratorsInput)
    setIgShareToFeed(true)
    setLiFormat('auto')
    setLiCover(null)
    setLiCaptionsSrt(null)
    setFbFormat('auto')
    setFbAlsoStory(false)
    setFbCover(null)
    setYtFormat('auto')
    setYtThumbnail(null)
    setTtFormat('auto')
    setTtCoverSec('')
    setTtAllowComments(true)
    setTtAllowDuet(true)
    setTtAllowStitch(true)
    setWebsiteFeatured(false)
    setScheduledAt('')
    setPublishMode('now')
  }

  const uploadVideoDirectToYouTube = async (
    file: File,
    params: {
      title: string
      description: string
      hashtags: string
      ctaUrl: string
      omitCtaFromCaption: boolean
      publishMode: 'now' | 'schedule'
      scheduledAt: string | null
    }
  ): Promise<{
    videoId: string
    url: string
    channelName: string
    scheduled: boolean
    publishAt: string | null
  }> => {
    const mimeType = file.type || 'video/mp4'
    setYtUploadProgress({
      pct: 0,
      uploadedBytes: 0,
      totalBytes: file.size,
      statusText: 'Initializing direct YouTube upload session...',
    })

    // Step 1: Server initializes CORS-enabled Resumable Upload session with Google (token stays secret on server)
    const sessionRes = await fetch('/api/marketing/youtube/upload-session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        organization_slug: organizationSlug,
        title: params.title,
        description: params.description,
        hashtags: params.hashtags,
        cta_url: params.ctaUrl,
        omit_cta_from_caption: params.omitCtaFromCaption,
        mime_type: mimeType,
        size_bytes: file.size,
        publish_mode: params.publishMode,
        scheduled_at: params.scheduledAt,
        format: ytFormat,
      }),
    })
    const sessionJson = await sessionRes.json().catch(() => ({}))
    if (!sessionRes.ok || !sessionJson.uploadUrl) {
      throw new Error(sessionJson.error || 'Could not initialize direct YouTube upload session.')
    }

    const uploadUrl: string = sessionJson.uploadUrl
    const CHUNK_SIZE = 16 * 1024 * 1024 // 16 MB (exact multiple of Google's 256 KB chunk unit)
    const total = file.size
    let offset = 0
    let retries = 0

    const uploadChunk = (start: number, end: number): Promise<{ status: number; rangeHeader: string | null; responseText: string }> =>
      new Promise((resolve, reject) => {
        const chunk = file.slice(start, end + 1)
        const xhr = new XMLHttpRequest()
        xhr.open('PUT', uploadUrl, true)
        xhr.setRequestHeader('Content-Type', mimeType)
        xhr.setRequestHeader('Content-Range', `bytes ${start}-${end}/${total}`)

        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            const uploadedBytes = Math.min(total, start + ev.loaded)
            const pct = Math.min(99, Math.round((uploadedBytes / total) * 100))
            setYtUploadProgress({
              pct,
              uploadedBytes,
              totalBytes: total,
              statusText: `Streaming directly to YouTube (${formatFileSize(uploadedBytes)} / ${formatFileSize(total)})`,
            })
          }
        }

        xhr.onload = () => {
          resolve({
            status: xhr.status,
            rangeHeader: xhr.getResponseHeader('Range'),
            responseText: xhr.responseText || '',
          })
        }
        xhr.onerror = () => reject(new Error('Network error while uploading video chunk to YouTube.'))
        xhr.send(chunk)
      })

    while (offset < total) {
      const end = Math.min(offset + CHUNK_SIZE - 1, total - 1)
      try {
        const res = await uploadChunk(offset, end)

        if (res.status === 200 || res.status === 201) {
          const data = JSON.parse(res.responseText || '{}')
          if (!data.id) {
            throw new Error('YouTube completed upload but did not return a video ID.')
          }
          setYtUploadProgress({
            pct: 100,
            uploadedBytes: total,
            totalBytes: total,
            statusText: 'Upload complete! Finalizing on YouTube...',
          })
          return {
            videoId: data.id,
            url: `https://youtu.be/${data.id}`,
            channelName: sessionJson.channelName || 'YouTube',
            scheduled: Boolean(sessionJson.scheduled),
            publishAt: sessionJson.publishAt || null,
          }
        }

        if (res.status === 308) {
          retries = 0
          if (res.rangeHeader) {
            const match = res.rangeHeader.match(/bytes=0-(\d+)/)
            if (match) {
              offset = Number(match[1]) + 1
              continue
            }
          }
          offset = end + 1
          continue
        }

        if (res.status >= 500 && retries < 3) {
          retries += 1
          await new Promise((r) => setTimeout(r, 1500 * retries))
          continue
        }

        let errMsg = `YouTube upload failed (HTTP ${res.status}).`
        try {
          const parsedErr = JSON.parse(res.responseText)
          if (parsedErr?.error?.message) errMsg = parsedErr.error.message
        } catch {
          // ignore non-json
        }
        throw new Error(errMsg)
      } catch (err) {
        if (retries < 3) {
          retries += 1
          setYtUploadProgress((prev) =>
            prev
              ? { ...prev, statusText: `Connection blip — retrying chunk (${retries}/3)...` }
              : prev
          )
          await new Promise((r) => setTimeout(r, 1500 * retries))
          continue
        }
        throw err
      }
    }

    throw new Error('YouTube upload stream ended unexpectedly.')
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!permissions.canUploadAndDraft) {
      toast.error('Your role is read-only. Ask a Marketing Admin to upgrade your tier.')
      return
    }
    if (selectedChannels.length === 0) {
      toast.error('Choose at least one channel from the Channel dropdown above.')
      return
    }
    if (!title.trim() || !caption.trim()) {
      toast.error('Please enter both a headline/title and your caption or content.')
      return
    }
    let scheduledAtIso: string | null = null
    if (publishMode === 'schedule') {
      const converted = zonedDateTimeLocalToIso(scheduledAt, scheduleTimeZone)
      if (!scheduledAt || !converted) {
        toast.error('Please select a valid date and time for your scheduled post.')
        return
      }
      scheduledAtIso = converted
    } else if (publishMode === 'draft' && scheduledAt.trim()) {
      const converted = zonedDateTimeLocalToIso(scheduledAt, scheduleTimeZone)
      if (!converted) {
        toast.error('Please select a valid preferred date and time, or clear it.')
        return
      }
      scheduledAtIso = converted
    }

    const hasStoredVideo = mediaFiles.some((f) => f.kind === 'video')
    const hasAnyVideo = hasStoredVideo || Boolean(directVideoFile)
    const hasImageOrVideo = mediaFiles.some((f) => f.kind === 'image' || f.kind === 'video')
    const hasStoredImages = mediaFiles.some((f) => f.kind === 'image')

    if ((publishMode === 'now' || publishMode === 'schedule') && selectedChannels.includes('youtube') && !hasAnyVideo) {
      toast.error('YouTube requires a video file (MP4, MOV, or WebM) — images cannot be posted to YouTube.')
      return
    }
    if (publishMode === 'now' && selectedChannels.includes('tiktok')) {
      const tiktokPhotoMode = ttFormat === 'photo' || (ttFormat === 'auto' && hasStoredImages && !hasStoredVideo)
      if (ttFormat === 'photo' && !hasStoredImages) {
        toast.error('TikTok Photo Carousel requires at least one uploaded image.')
        return
      }
      if (!tiktokPhotoMode && !hasStoredVideo) {
        toast.error(
          directVideoFile && directVideoFile.size > 50 * 1024 * 1024
            ? 'Videos over 50 MB currently upload directly to YouTube only. Uncheck TikTok or upload a shorter clip.'
            : 'TikTok Video requires an uploaded video file (MP4 or MOV) — or switch TikTok format to Photo Carousel.'
        )
        return
      }
    }
    if (publishMode === 'now' && selectedChannels.includes('instagram')) {
      if (!hasImageOrVideo) {
        toast.error(
          directVideoFile && directVideoFile.size > 50 * 1024 * 1024
            ? 'Videos over 50 MB currently upload directly to YouTube only. Uncheck Instagram or attach an image/clip under 50 MB.'
            : 'Instagram requires at least one uploaded image or video.'
        )
        return
      }
      if (igFormat === 'reel' && !hasStoredVideo) {
        toast.error('Instagram Reel format requires an uploaded video.')
        return
      }
      if (igFormat === 'carousel' && mediaFiles.filter((f) => f.kind === 'image' || f.kind === 'video').length < 2) {
        toast.error('Instagram Carousel requires at least 2 uploaded photos or videos.')
        return
      }
    }
    if (publishMode === 'now' && selectedChannels.includes('facebook')) {
      if (fbFormat === 'reel' && !hasStoredVideo) {
        toast.error('Facebook Reel format requires an uploaded video — or switch Facebook format to Feed Post.')
        return
      }
      if (fbFormat === 'story' && !hasImageOrVideo) {
        toast.error('Facebook Story format requires at least one uploaded photo or video.')
        return
      }
    }
    if (publishMode === 'now' && selectedChannels.includes('linkedin')) {
      if (liFormat === 'video' && !hasStoredVideo) {
        toast.error('LinkedIn Video format requires an uploaded video.')
        return
      }
      if (liFormat === 'document' && !hasAnyDoc) {
        toast.error('LinkedIn Document format requires an uploaded PDF or document.')
        return
      }
      if (liFormat === 'image' && !hasStoredImages) {
        toast.error('LinkedIn Image format requires at least one uploaded image.')
        return
      }
    }

    // Automatically compute SEO slug, teaser & read time so the user never deals with technical fields!
    const cleanCaption = caption.trim()
    const wordCount = cleanCaption.split(/\s+/).filter(Boolean).length
    const autoReadTime = `${Math.max(1, Math.ceil(wordCount / 200))} min read`
    const autoTeaser =
      cleanCaption.replace(/[#*_`>-]/g, '').replace(/\s+/g, ' ').slice(0, 155) +
      (cleanCaption.length > 155 ? '...' : '')

    setSubmitting(true)
    try {
      let prepublishedStatuses:
        | Record<string, { state: 'live' | 'scheduled'; url?: string; note?: string; updated_at: string }>
        | undefined
      let finalMediaFiles = [...mediaFiles]

      // Direct Browser-to-YouTube Resumable Upload (supports 285 MB -> 256 GB with live progress bar!)
      const shouldDirectUploadYouTube =
        selectedChannels.includes('youtube') &&
        Boolean(directVideoFile) &&
        ((publishMode === 'now' && permissions.canPublishDirectly) ||
          (publishMode === 'schedule' && permissions.canSchedule))

      if (shouldDirectUploadYouTube && directVideoFile) {
        try {
          const ytRes = await uploadVideoDirectToYouTube(directVideoFile, {
            title: title.trim(),
            description: cleanCaption,
            hashtags: hashtags.trim(),
            ctaUrl: ctaUrl.trim(),
            omitCtaFromCaption: Boolean(firstComment.trim()) && omitCtaFromCaption,
            publishMode: publishMode === 'schedule' ? 'schedule' : 'now',
            scheduledAt: scheduledAtIso,
          })

          prepublishedStatuses = {
            youtube: {
              state: ytRes.scheduled ? 'scheduled' : 'live',
              url: ytRes.url,
              note: ytRes.scheduled
                ? `Uploaded & scheduled on YouTube (${ytRes.channelName})`
                : `Uploaded live to YouTube (${ytRes.channelName})`,
              updated_at: new Date().toISOString(),
            },
          }

          if (!finalMediaFiles.some((f) => f.kind === 'video')) {
            finalMediaFiles.push({
              name: directVideoFile.name,
              url: ytRes.url,
              path: `youtube-direct/${ytRes.videoId}`,
              mime_type: directVideoFile.type || 'video/mp4',
              size_bytes: directVideoFile.size,
              kind: 'video',
            })
          }
        } catch (ytErr: any) {
          toast.error(ytErr?.message || 'Direct YouTube upload failed.')
          setYtUploadProgress(null)
          return
        }
      }

      const res = await fetch('/api/marketing/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          title: title.trim(),
          caption: cleanCaption,
          hashtags: hashtags.trim(),
          cta_url: ctaUrl.trim(),
          first_comment: firstComment.trim() || null,
          platform_options: buildPlatformOptionsPayload(),
          channels: selectedChannels,
          media_files: finalMediaFiles,
          publish_mode: publishMode,
          scheduled_at: scheduledAtIso,
          website_slug: slugifyTitle(title),
          website_teaser: autoTeaser,
          website_category: websiteCategory,
          website_read_time: autoReadTime,
          website_featured: websiteFeatured,
          prepublished_channel_statuses: prepublishedStatuses,
        }),
      })

      const json = await parseJsonSafe(res)
      if (!res.ok) {
        toast.error(
          json.error || `Server error (HTTP ${res.status}) while saving post. Check Post History below.`
        )
        onPostsChanged({ silent: true })
        return
      }

      if (json.roleNotice) {
        toast.info(json.roleNotice)
      } else if (json.publishingAsync) {
        toast.success(
          `Post saved! Publishing across ${selectedChannels.length} channel${selectedChannels.length > 1 ? 's' : ''} in the background — watch live status below.`
        )
      } else if (publishMode === 'now') {
        const statuses = (json.post?.channel_statuses || {}) as Record<
          string,
          { state?: string; note?: string; url?: string }
        >
        const failedEntries = Object.entries(statuses).filter(([, s]) => s?.state === 'failed')
        const liveEntries = Object.entries(statuses).filter(([, s]) => s?.state === 'live')

        if (failedEntries.length > 0 && liveEntries.length === 0) {
          const [ch, st] = failedEntries[0]
          toast.error(`${getChannelConfig(ch)?.label || ch}: ${st?.note || 'Publishing failed.'}`)
        } else if (failedEntries.length > 0) {
          const failedList = failedEntries
            .map(([ch, st]) => `${getChannelConfig(ch)?.shortLabel || ch}: ${st?.note || 'Failed'}`)
            .join(' • ')
          toast.warning(`Published to ${liveEntries.length} channel(s), but failed on: ${failedList}`)
        } else {
          toast.success(
            `Published live across ${selectedChannels.length} channel${selectedChannels.length > 1 ? 's' : ''}!`
          )
        }
      } else if (publishMode === 'schedule') {
        toast.success(
          `Scheduled for ${formatDateInTimeZone(scheduledAtIso, scheduleTimeZone)} across ${selectedChannels.length} channel${selectedChannels.length > 1 ? 's' : ''}.`
        )
      } else {
        toast.success('Submitted for approval! Waiting for a Marketing Admin to review and approve.')
      }

      resetForm()
      onPostsChanged()
    } catch {
      toast.error('Connection interrupted while saving post — refreshing Post History to check status.')
      onPostsChanged({ silent: true })
    } finally {
      setSubmitting(false)
      setYtUploadProgress(null)
    }
  }

  const handleQueueAction = async (
    postId: string,
    action:
      | 'approve_and_publish'
      | 'approve_and_schedule'
      | 'publish_now'
      | 'retry_failed_channels'
      | 'move_to_draft'
  ) => {
    setActionPostId(postId)
    try {
      const res = await fetch(
        `/api/marketing/posts?org=${encodeURIComponent(organizationSlug)}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: postId, action }),
        }
      )
      const json = await parseJsonSafe(res)
      if (!res.ok) {
        toast.error(json.error || `Action failed (HTTP ${res.status}).`)
        onPostsChanged({ silent: true })
        return
      }
      toast.success(
        action === 'move_to_draft'
          ? 'Moved back to Awaiting Approval.'
          : action === 'approve_and_schedule'
          ? 'Post approved and scheduled!'
          : action === 'retry_failed_channels'
          ? json.publishingAsync
            ? 'Retrying failed channels in the background — watch live statuses below.'
            : 'Failed channels retried!'
          : json.publishingAsync
          ? 'Publishing started in the background — watch live channel statuses below.'
          : 'Post published successfully!'
      )
      onPostsChanged()
    } catch {
      toast.error('Failed to update post — refreshing Post History.')
      onPostsChanged({ silent: true })
    } finally {
      setActionPostId(null)
    }
  }

  const handleDeletePost = async (postId: string) => {
    setActionPostId(postId)
    try {
      const res = await fetch(
        `/api/marketing/posts?id=${encodeURIComponent(postId)}&org=${encodeURIComponent(organizationSlug)}`,
        { method: 'DELETE' }
      )
      const json = await parseJsonSafe(res)
      if (!res.ok) {
        toast.error(json.error || `Could not delete post (HTTP ${res.status}).`)
        return
      }
      toast.success('Post deleted.')
      onPostsChanged()
    } catch {
      toast.error('Failed to delete post.')
    } finally {
      setActionPostId(null)
    }
  }

  const handleApplyAiDraft = (draft: MarketingAiDraftPayload) => {
    const appliedParts: string[] = []

    if (draft.title && draft.title.trim()) {
      setTitle(draft.title.trim())
      appliedParts.push('Title')
    }
    if (draft.caption && draft.caption.trim()) {
      setCaption(draft.caption.trim())
      appliedParts.push('Caption')
    }
    if (draft.hashtags && draft.hashtags.trim()) {
      setHashtags(draft.hashtags.trim())
      appliedParts.push('Hashtags')
    }
    if (draft.first_comment && draft.first_comment.trim()) {
      setFirstComment(draft.first_comment.trim())
      appliedParts.push('First Comment')
    }
    if (draft.thumbnail_url && draft.thumbnail_url.trim()) {
      const thumbAsset = {
        url: draft.thumbnail_url.trim(),
        name: draft.thumbnail_name || 'ai-thumbnail.png',
      }
      setIgCover(thumbAsset)
      setFbCover(thumbAsset)
      setLiCover(thumbAsset)
      setYtThumbnail(thumbAsset)

      const hasVideoAttached =
        mediaFiles.some((f) => f.kind === 'video') || Boolean(directVideoFile)
      const hasImageAttached = mediaFiles.some((f) => f.kind === 'image')
      if (!hasVideoAttached && !hasImageAttached) {
        setMediaFiles((prev) => [
          ...prev,
          {
            name: thumbAsset.name,
            url: thumbAsset.url,
            path: `ai-generated/${thumbAsset.name}`,
            mime_type: 'image/png',
            size_bytes: 0,
            kind: 'image',
          },
        ])
      }
      appliedParts.push('Thumbnail')
    }

    if (appliedParts.length > 0) {
      toast.success(
        `Applied ${appliedParts.join(', ')} to your post — review and click Post Now when ready!`
      )
    } else {
      toast.info('Nothing to apply from this message.')
    }
  }

  const awaitingApprovalCount = posts.filter(
    (p) => p.status === 'pending_approval' || p.status === 'draft'
  ).length

  const postsWithFailedChannels = posts.filter((p) =>
    Object.values(p.channel_statuses || {}).some((st) => st?.state === 'failed')
  )

  const filteredQueue = posts.filter((p) => {
    if (queueFilter === 'all') return true
    if (queueFilter === 'pending_approval') {
      return p.status === 'pending_approval' || p.status === 'draft'
    }
    return p.status === queueFilter
  })

  const submitButtonLabel = () => {
    if (!permissions.canUploadAndDraft) return 'Insights-Only Role (Locked)'
    if (publishMode === 'draft') return 'Submit for Approval'
    if (!permissions.canPublishDirectly) return 'Submit for Admin Approval'
    if (publishMode === 'schedule') {
      return `Schedule to ${selectedChannels.length} Channel${selectedChannels.length === 1 ? '' : 's'}`
    }
    return `Post Now to ${selectedChannels.length} Channel${selectedChannels.length === 1 ? '' : 's'}`
  }

  return (
    <div className="space-y-8">
      {/* Read-only notice for Analysts */}
      {!permissions.canUploadAndDraft && (
        <div className="rounded-2xl border border-purple-500/30 bg-purple-500/10 p-5 flex items-start gap-3">
          <Lock className="w-5 h-5 text-purple-300 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-purple-200">
              Posting Restricted — {permissions.label} Tier
            </p>
            <p className="text-xs text-slate-300 mt-1">
              Your current marketing role grants read-only access to Insights. Contact your Marketing Admin if you need Publisher or Content Creator permissions.
            </p>
          </div>
        </div>
      )}

      {/* STREAMLINED COMPOSER + SIDE-BY-SIDE AI STUDIO */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          {selectedChannels.map((chId) => {
            const cfg = getChannelConfig(chId)
            if (!cfg) return null
            return (
              <span
                key={chId}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0F1422] border border-white/10 text-[11px] font-semibold text-slate-200"
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: cfg.accentHex }}
                />
                {cfg.label}
                <button
                  type="button"
                  onClick={() => toggleChannel(chId)}
                  className="text-slate-400 hover:text-white cursor-pointer"
                  aria-label={`Remove ${cfg.label}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            )
          })}
        </div>

        <button
          type="button"
          onClick={() => setAiDrawerOpen((prev) => !prev)}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer shrink-0 ${
            aiDrawerOpen
              ? 'bg-[#C9A66B] text-[#090B12] border-[#E5C687] shadow-lg shadow-[#C9A66B]/20'
              : 'bg-[#0F1422] hover:bg-[#151C30] text-[#E5C992] border-[#C9A66B]/45'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{aiDrawerOpen ? 'Hide ChatGPT AI Studio' : 'ChatGPT AI Studio'}</span>
        </button>
      </div>

      <div
        className={
          aiDrawerOpen
            ? 'lg:grid lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_460px] lg:gap-5 lg:items-start space-y-5 lg:space-y-0'
            : ''
        }
      >
        <form onSubmit={handleSubmit} className="space-y-5 min-w-0">

        {/* UPLOAD MEDIA + WRITE TITLE & CAPTION RIGHT BELOW */}
        <section className="rounded-2xl bg-[#0F1422] border border-white/[0.08] p-4 sm:p-6 space-y-5 shadow-xl">
          {/* Upload Media */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Upload Media</h3>
              <span className="text-[11px] text-slate-500">
                Direct YouTube video (multi-GB) • Images/PDFs (up to 50 MB)
              </span>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              disabled={!permissions.canUploadAndDraft || uploading}
              accept="image/*,video/*,.pdf,.doc,.docx,.ppt,.pptx,.txt,.md"
              onChange={(e) => handleUploadFiles(e.target.files)}
              className="hidden"
            />

            <div
              onClick={() => {
                if (permissions.canUploadAndDraft && !uploading) {
                  fileInputRef.current?.click()
                }
              }}
              onDragOver={(e) => {
                e.preventDefault()
                if (permissions.canUploadAndDraft) setIsDragging(true)
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault()
                setIsDragging(false)
                if (permissions.canUploadAndDraft) {
                  handleUploadFiles(e.dataTransfer.files)
                }
              }}
              className={`rounded-xl border-2 border-dashed p-5 text-center transition-all ${
                !permissions.canUploadAndDraft
                  ? 'border-slate-800 bg-slate-950/40 opacity-50 cursor-not-allowed'
                  : isDragging
                  ? 'border-[#C9A66B] bg-[#C9A66B]/10 cursor-pointer'
                  : 'border-slate-700/80 hover:border-[#C9A66B]/60 bg-slate-950/60 hover:bg-slate-950 cursor-pointer'
              }`}
            >
              {uploading ? (
                <div className="flex flex-col items-center gap-2.5 text-[#C9A66B] max-w-md mx-auto">
                  <Loader2 className="w-7 h-7 animate-spin" />
                  <p className="text-xs font-semibold">
                    {uploadingLabel || 'Uploading...'}
                    {mediaUploadPct > 0 ? ` • ${mediaUploadPct}%` : ''}
                  </p>
                  {mediaUploadPct > 0 && (
                    <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#C9A66B] to-emerald-400 transition-all duration-200"
                        style={{ width: `${mediaUploadPct}%` }}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex flex-col items-center gap-1.5">
                  <div className="w-10 h-10 rounded-xl bg-[#C9A66B]/15 border border-[#C9A66B]/30 flex items-center justify-center text-[#C9A66B]">
                    <UploadCloud className="w-5 h-5" />
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-white">
                    Tap to upload photos, videos, or documents
                  </p>
                </div>
              )}
            </div>

            {(mediaFiles.length > 0 ||
              (!uploading &&
                directVideoFile &&
                selectedChannels.includes('youtube') &&
                !mediaFiles.some((f) => f.kind === 'video'))) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {!uploading &&
                  directVideoFile &&
                  selectedChannels.includes('youtube') &&
                  !mediaFiles.some((f) => f.kind === 'video') && (
                  <div className="flex items-center gap-3 p-2.5 rounded-xl bg-red-500/10 border border-red-500/35">
                    <div className="w-11 h-11 rounded-lg bg-red-500/20 border border-red-500/35 flex items-center justify-center text-red-300 shrink-0">
                      <Film className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-white truncate">
                        {directVideoFile.name}
                      </p>
                      <p className="text-[10px] text-red-300 font-semibold">
                        Direct to YouTube &bull; {formatFileSize(directVideoFile.size)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDirectVideoFile(null)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      aria-label={`Remove ${directVideoFile.name}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {mediaFiles.map((file) => (
                  <div
                    key={file.path}
                    className="flex items-center gap-3 p-2.5 rounded-xl bg-slate-950 border border-slate-800"
                  >
                    {file.kind === 'image' ? (
                      <img
                        src={file.url}
                        alt={file.name}
                        className="w-11 h-11 rounded-lg object-cover border border-slate-800 shrink-0"
                      />
                    ) : file.kind === 'video' ? (
                      <div className="w-11 h-11 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300 shrink-0">
                        <Film className="w-5 h-5" />
                      </div>
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-[#C9A66B]/15 border border-[#C9A66B]/30 flex items-center justify-center text-[#C9A66B] shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-slate-100 truncate">{file.name}</p>
                      <p className="text-[10px] text-slate-400 capitalize">
                        {file.kind} &bull; {formatFileSize(file.size_bytes)}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeMediaFile(file.path)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                      aria-label={`Remove ${file.name}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {selectedChannels.includes('instagram') &&
              mediaFiles.some(
                (f) => f.kind === 'video' && f.size_bytes > 100 * 1024 * 1024
              ) && (() => {
                const largeVid = mediaFiles.find(
                  (f) => f.kind === 'video' && f.size_bytes > 100 * 1024 * 1024
                )!
                const sizeMb = Math.round(largeVid.size_bytes / (1024 * 1024))
                return (
                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200">
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      <strong>Large video ({sizeMb} MB):</strong> Instagram Reels recommends{' '}
                      <strong>≤100 MB MP4 (H.264)</strong>. Larger files take 2–3 minutes to process on Meta and have a higher chance of timing out.
                    </span>
                  </div>
                )
              })()}
          </div>

          {/* Title / Headline & Caption directly below Upload Media */}
          <div className="space-y-3.5 pt-2 border-t border-white/[0.06]">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Title / Headline <span className="text-[#C9A66B]">*</span>
              </label>
              <input
                type="text"
                required
                disabled={!permissions.canUploadAndDraft}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Write your post title or headline..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]/70 transition-colors"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Caption / Content <span className="text-[#C9A66B]">*</span>
                </label>
                <span
                  className={`text-[11px] font-mono ${
                    caption.length > tightestCharLimit ? 'text-amber-400' : 'text-slate-500'
                  }`}
                >
                  {caption.length.toLocaleString()} chars
                </span>
              </div>
              <textarea
                rows={includesWebsiteChannel ? 6 : 4}
                required
                disabled={!permissions.canUploadAndDraft}
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Write your caption or post content here..."
                className="w-full rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]/70 transition-colors leading-relaxed"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="relative">
                <Hash className="w-3.5 h-3.5 text-[#C9A66B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  disabled={!permissions.canUploadAndDraft}
                  value={hashtags}
                  onChange={(e) => setHashtags(e.target.value)}
                  placeholder="Hashtags (optional)"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-9 pr-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]/70"
                />
              </div>

              <div className="relative">
                <Link2 className="w-3.5 h-3.5 text-[#C9A66B] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="url"
                  disabled={!permissions.canUploadAndDraft}
                  value={ctaUrl}
                  onChange={(e) => setCtaUrl(e.target.value)}
                  placeholder="Link / CTA URL (optional)"
                  className="w-full rounded-xl bg-slate-950 border border-slate-800 pl-9 pr-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]/70"
                />
              </div>
            </div>

            {/* First Comment (clean, universal reach-saver for links & CTAs) */}
            {showFirstComment && (
              <div className="rounded-xl bg-slate-950/80 border border-white/[0.07] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                    <MessageSquarePlus className="w-3.5 h-3.5 text-[#C9A66B]" />
                    <span>First Comment</span>
                    <span className="text-[11px] font-normal text-slate-500">
                      (optional · auto-posts on LinkedIn, IG, FB &amp; YouTube)
                    </span>
                  </label>
                  {selectedChannels.includes('tiktok') && firstComment.trim() && (
                    <span className="text-[10px] text-cyan-300/90">
                      TikTok: 1-click copy after publish
                    </span>
                  )}
                </div>

                <textarea
                  rows={2}
                  disabled={!permissions.canUploadAndDraft}
                  value={firstComment}
                  onChange={(e) => setFirstComment(e.target.value)}
                  placeholder="Drop your booking link, extra context, or call-to-action as the first comment..."
                  className="w-full rounded-lg bg-[#0B0D14] border border-slate-800/90 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]/60 leading-relaxed"
                />

                {firstComment.trim() && ctaUrl.trim() && (
                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer select-none">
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
            )}

            {/* Smart Conditional Platform Fine-Tuning (only rendered when relevant) */}
            {relevantTabs.length > 0 && (() => {
              const anyExistingCover = igCover || liCover || fbCover || ytThumbnail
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

              return (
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
                              disabled={!permissions.canUploadAndDraft}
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
                              disabled={!permissions.canUploadAndDraft}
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
                                'ig-cover',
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
                              disabled={!permissions.canUploadAndDraft}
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
                            'li-cover',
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
                                  uploadingAuxKey === 'li-srt' ? 'opacity-60 pointer-events-none' : ''
                                }`}
                              >
                                {uploadingAuxKey === 'li-srt' ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />
                                ) : (
                                  <Subtitles className="w-3.5 h-3.5 text-sky-400" />
                                )}
                                <span>
                                  {uploadingAuxKey === 'li-srt' ? 'Uploading .srt...' : 'Attach .srt file'}
                                </span>
                                <input
                                  type="file"
                                  accept=".srt,.vtt,text/plain"
                                  className="hidden"
                                  disabled={!permissions.canUploadAndDraft || uploadingAuxKey === 'li-srt'}
                                  onChange={async (e) => {
                                    const file = e.target.files?.[0]
                                    e.target.value = ''
                                    if (!file) return
                                    const res = await uploadAuxiliaryAsset(file, 'li-srt')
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
                              disabled={!permissions.canUploadAndDraft}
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
                            'fb-cover',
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
                              disabled={!permissions.canUploadAndDraft}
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
                        'yt-thumb',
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
                              disabled={!permissions.canUploadAndDraft}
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
                              disabled={!permissions.canUploadAndDraft}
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
              )
            })()}

            {/* Effortless 1-line Website Auto-Publish Notice (No URL slug / technical fields!) */}
            {includesWebsiteChannel && (
              <div className="rounded-xl bg-[#C9A66B]/10 border border-[#C9A66B]/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-2 text-[#E5C992] font-medium">
                  <Globe className="w-4 h-4 shrink-0" />
                  Publishes automatically to cillah.dev (link &amp; summary auto-generated)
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
          </div>
        </section>

        {/* STEP 4: SCHEDULE OR POST NOW */}
        <section className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 sm:p-6 space-y-5 shadow-xl">
          <div className="flex items-center gap-3">
            <span className="w-7 h-7 rounded-full bg-[#C9A66B]/20 border border-[#C9A66B]/40 text-[#E5C992] text-xs font-extrabold flex items-center justify-center">
              4
            </span>
            <div>
              <h3 className="text-base font-bold text-white">Schedule or Post Now</h3>
              <p className="text-xs text-slate-400">
                {permissions.canPublishDirectly
                  ? 'Your role allows immediate publishing and scheduling across all selected platforms.'
                  : permissions.canUploadAndDraft
                  ? 'Content Creator mode: your post will be queued for Marketing Admin approval before going live.'
                  : 'Read-only Analyst role.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              disabled={!permissions.canUploadAndDraft}
              onClick={() => setPublishMode('now')}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                publishMode === 'now'
                  ? 'border-[#C9A66B] bg-[#C9A66B]/15 ring-1 ring-[#C9A66B]/40'
                  : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Send className="w-4 h-4 text-[#C9A66B]" />
                <span>{permissions.canPublishDirectly ? 'Post Now' : 'Submit to Publish'}</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                {permissions.canPublishDirectly
                  ? 'Publish live immediately to selected platforms.'
                  : 'Send to Marketing Admin for 1-click publish.'}
              </p>
            </button>

            <button
              type="button"
              disabled={!permissions.canUploadAndDraft}
              onClick={() => setPublishMode('schedule')}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                publishMode === 'schedule'
                  ? 'border-sky-500 bg-sky-500/15 ring-1 ring-sky-500/40'
                  : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <CalendarClock className="w-4 h-4 text-sky-400" />
                <span>Schedule Post</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Pick an exact date, time &amp; location timezone.
              </p>
            </button>

            <button
              type="button"
              disabled={!permissions.canUploadAndDraft}
              onClick={() => setPublishMode('draft')}
              className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                publishMode === 'draft'
                  ? 'border-amber-500 bg-amber-500/15 ring-1 ring-amber-500/40'
                  : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <ShieldCheck className="w-4 h-4 text-amber-400" />
                <span>Awaiting Approval</span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1">
                Upload finished content and hold it for Marketing Admin approval.
              </p>
            </button>
          </div>

          {publishMode === 'schedule' && (
            <div className="rounded-xl bg-slate-950 border border-sky-500/30 p-4 space-y-2.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-300 shrink-0">
                  <Clock className="w-4 h-4" />
                  <span>Schedule Date &amp; Time:</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="datetime-local"
                    required
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-400"
                  />
                  <TimezonePicker
                    value={scheduleTimeZone}
                    onChange={handleTimeZoneChange}
                    accent="sky"
                  />
                </div>
              </div>
              {scheduledAt && zonedDateTimeLocalToIso(scheduledAt, scheduleTimeZone) && (
                <p className="text-[11px] text-slate-400">
                  Will publish at{' '}
                  <span className="text-sky-300 font-medium">
                    {formatDateInTimeZone(
                      zonedDateTimeLocalToIso(scheduledAt, scheduleTimeZone),
                      scheduleTimeZone
                    )}
                  </span>
                </p>
              )}
            </div>
          )}

          {publishMode === 'draft' && (
            <div className="rounded-xl bg-slate-950 border border-amber-500/30 p-4 space-y-2.5">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-amber-300 shrink-0">
                  <Clock className="w-4 h-4" />
                  <span>Preferred Publish Date &amp; Time (Optional):</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
                  />
                  <TimezonePicker
                    value={scheduleTimeZone}
                    onChange={handleTimeZoneChange}
                    accent="amber"
                  />
                  {scheduledAt && (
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
              <p className="text-[11px] text-slate-400">
                Leave blank for immediate publish on approval, or suggest a schedule slot in your chosen timezone.
              </p>
            </div>
          )}

          {ytUploadProgress && (
            <div className="rounded-xl bg-slate-950 border border-red-500/35 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-white flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-red-400" />
                  <span>{ytUploadProgress.statusText}</span>
                </span>
                <span className="font-mono font-extrabold text-[#E5C992]">
                  {ytUploadProgress.pct}%
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-red-500 via-[#C9A66B] to-emerald-400 transition-all duration-300"
                  style={{ width: `${ytUploadProgress.pct}%` }}
                />
              </div>
              <p className="text-[11px] text-slate-400">
                Keep this tab open until upload hits 100% — streaming directly to YouTube in 16 MB chunks.
              </p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-800">
            <div className="text-xs text-slate-400">
              Active Tier:{' '}
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${permissions.badgeClass}`}
              >
                {permissions.label}
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting || !permissions.canUploadAndDraft || selectedChannels.length === 0}
              className={`inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                !permissions.canUploadAndDraft
                  ? 'bg-slate-800 text-slate-400'
                  : !permissions.canPublishDirectly && publishMode !== 'draft'
                  ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 shadow-lg shadow-sky-500/20'
                  : 'bg-[#C9A66B] hover:bg-[#d8b87d] text-slate-950 shadow-lg shadow-[#C9A66B]/25'
              }`}
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : !permissions.canUploadAndDraft ? (
                <Lock className="w-4 h-4" />
              ) : publishMode === 'schedule' ? (
                <CalendarClock className="w-4 h-4" />
              ) : publishMode === 'draft' ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{submitting ? 'Processing...' : submitButtonLabel()}</span>
            </button>
          </div>
        </section>
      </form>

        {aiDrawerOpen && (
          <>
            <div className="hidden lg:block lg:sticky lg:top-4 lg:h-[calc(100vh-120px)]">
              <MarketingAiDrawer
                organizationSlug={organizationSlug}
                open={aiDrawerOpen}
                onClose={() => setAiDrawerOpen(false)}
                selectedChannels={selectedChannels}
                currentDraft={{
                  title,
                  caption,
                  hashtags,
                  firstComment,
                  hasVideo: hasAnyVideo,
                  mediaCount: mediaFiles.length + (directVideoFile ? 1 : 0),
                }}
                canApplyToComposer={permissions.canUploadAndDraft}
                onApplyDraft={handleApplyAiDraft}
              />
            </div>
            <div className="lg:hidden fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex justify-end">
              <div className="w-full max-w-md h-full p-2">
                <MarketingAiDrawer
                  organizationSlug={organizationSlug}
                  open={aiDrawerOpen}
                  onClose={() => setAiDrawerOpen(false)}
                  selectedChannels={selectedChannels}
                  currentDraft={{
                    title,
                    caption,
                    hashtags,
                    firstComment,
                    hasVideo: hasAnyVideo,
                    mediaCount: mediaFiles.length + (directVideoFile ? 1 : 0),
                  }}
                  canApplyToComposer={permissions.canUploadAndDraft}
                  onApplyDraft={handleApplyAiDraft}
                />
              </div>
            </div>
          </>
        )}
      </div>

      {/* PUBLISHING QUEUE & APPROVAL HISTORY */}
      <section className="rounded-2xl bg-slate-900/80 border border-slate-800 overflow-hidden shadow-xl">
        {postsWithFailedChannels.length > 0 && (
          <div className="px-5 py-3.5 bg-red-500/10 border-b border-red-500/30 flex items-start gap-3 text-xs text-red-200">
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-red-200">
                ⚠️ {postsWithFailedChannels.length} post
                {postsWithFailedChannels.length === 1 ? '' : 's'} have failed channel deliveries
              </p>
              <p className="text-red-200/80 mt-0.5">
                Click <strong>Retry Failed Channels</strong> on the affected post below to push only the failed channel(s) live without re-posting channels that already succeeded.
              </p>
            </div>
          </div>
        )}
        <div className="p-5 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-white">Publishing Queue &amp; Post History</h3>
            <p className="text-xs text-slate-400">
              Track live website articles, scheduled campaigns, and pending creator approvals.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'All'],
                ['pending_approval', 'Awaiting Approval'],
                ['scheduled', 'Scheduled'],
                ['published', 'Published'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setQueueFilter(key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  queueFilter === key
                    ? 'bg-[#C9A66B]/20 text-[#E5C992] border border-[#C9A66B]/40'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                <span>{label}</span>
                {key === 'pending_approval' && awaitingApprovalCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/35">
                    {awaitingApprovalCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>

        {loadingPosts ? (
          <div className="py-12 flex items-center justify-center gap-2 text-slate-400 text-sm">
            <Loader2 className="w-5 h-5 animate-spin text-[#C9A66B]" /> Loading campaign queue...
          </div>
        ) : filteredQueue.length === 0 ? (
          <div className="py-12 text-center px-4">
            <ImageIcon className="w-9 h-9 text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-semibold text-slate-300">No posts in this view yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Use the guided composer above to upload media, choose channels, and publish or schedule.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {filteredQueue.map((post) => {
              const busy = actionPostId === post.id
              const failedChannelIds = Object.entries(post.channel_statuses || {})
                .filter(([, st]) => st?.state === 'failed')
                .map(([ch]) => ch)
              const hasPartialFailure =
                post.status === 'published' && failedChannelIds.length > 0
              const hasArticleLive =
                post.status === 'published' &&
                post.channels.includes('website_articles') &&
                post.website_slug
              const hasUseCaseLive =
                post.status === 'published' &&
                post.channels.includes('website_use_cases') &&
                post.website_slug

              return (
                <div
                  key={post.id}
                  className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-800/30 transition-colors"
                >
                  <div className="space-y-2 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {(() => {
                        const isAwaiting =
                          post.status === 'pending_approval' || post.status === 'draft'
                        return (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                              hasPartialFailure
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                                : post.status === 'published'
                                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                : post.status === 'scheduled'
                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                                : isAwaiting
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                : post.status === 'failed'
                                ? 'bg-red-500/15 text-red-300 border-red-500/30'
                                : 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}
                          >
                            {hasPartialFailure ? (
                              <AlertCircle className="w-3 h-3" />
                            ) : post.status === 'published' ? (
                              <CheckCircle2 className="w-3 h-3" />
                            ) : post.status === 'failed' ? (
                              <AlertCircle className="w-3 h-3" />
                            ) : (
                              <Clock className="w-3 h-3" />
                            )}
                            <span>
                              {hasPartialFailure
                                ? `Published (${failedChannelIds.length} failed)`
                                : isAwaiting
                                ? 'Awaiting Approval'
                                : post.status.replace('_', ' ')}
                            </span>
                          </span>
                        )
                      })()}

                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-950 border border-slate-800 text-[11px] text-slate-300">
                        <span className="text-slate-400">Author:</span>
                        <span className="font-semibold text-white">
                          {post.author_name || post.author_email}
                        </span>
                        {post.author_name &&
                          post.author_email &&
                          post.author_name.toLowerCase() !== post.author_email.toLowerCase() && (
                            <span className="text-slate-500">({post.author_email})</span>
                          )}
                      </span>

                      {post.approved_by ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300">
                          <ShieldCheck className="w-3 h-3 shrink-0" />
                          <span>
                            Approved by: <strong>{post.approved_by}</strong>
                            {post.approved_at
                              ? ` · ${new Date(post.approved_at).toLocaleString()}`
                              : ''}
                          </span>
                        </span>
                      ) : (
                        (post.status === 'pending_approval' || post.status === 'draft') && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-300">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>Approved by: Pending Admin Approval</span>
                          </span>
                        )
                      )}

                      {post.scheduled_at &&
                        (post.status === 'pending_approval' || post.status === 'draft') && (
                          <span className="text-[11px] text-sky-300 font-medium">
                            Preferred slot:{' '}
                            {formatDateInTimeZone(
                              post.scheduled_at,
                              post.platform_options?.schedule_timezone || scheduleTimeZone
                            )}
                          </span>
                        )}

                      {post.scheduled_at && post.status === 'scheduled' && (
                        <span className="text-[11px] text-sky-300 font-medium">
                          Scheduled:{' '}
                          {formatDateInTimeZone(
                            post.scheduled_at,
                            post.platform_options?.schedule_timezone || scheduleTimeZone
                          )}
                        </span>
                      )}

                      {post.published_at && post.status === 'published' && (
                        <span className="text-[11px] text-slate-500">
                          Published: {new Date(post.published_at).toLocaleString()}
                        </span>
                      )}
                    </div>

                    <h4 className="text-sm font-bold text-white truncate">{post.title}</h4>
                    <p className="text-xs text-slate-400 line-clamp-2">{post.caption}</p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      {post.channels.map((chId) => {
                        const cfg = getChannelConfig(chId)
                        return (
                          <span
                            key={chId}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              cfg?.badgeClass || 'bg-slate-800 text-slate-300 border-slate-700'
                            }`}
                          >
                            {cfg?.shortLabel || chId}
                          </span>
                        )
                      })}

                      {Array.isArray(post.media_files) && post.media_files.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-950 border border-slate-800 text-slate-300">
                          {post.media_files.length} attachment{post.media_files.length > 1 ? 's' : ''}
                        </span>
                      )}

                      {Boolean(post.platform_options?.instagram?.collaborators?.length) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-pink-500/15 border border-pink-500/30 text-pink-300">
                          <Users className="w-2.5 h-2.5" />
                          {(post.platform_options?.instagram?.collaborators || [])
                            .map((h) => (h.startsWith('@') ? h : `@${h}`))
                            .join(', ')}
                        </span>
                      )}

                      {Boolean(post.first_comment?.trim()) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-950 border border-slate-800 text-slate-300">
                          <MessageSquarePlus className="w-2.5 h-2.5 text-[#C9A66B]" /> First comment
                        </span>
                      )}

                      {Boolean(
                        post.platform_options?.instagram?.cover_image_url ||
                          post.platform_options?.facebook?.cover_image_url ||
                          post.platform_options?.linkedin?.cover_image_url ||
                          post.platform_options?.youtube?.thumbnail_url
                      ) && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-950 border border-slate-800 text-slate-300">
                          <ImageIcon className="w-2.5 h-2.5 text-[#C9A66B]" /> Custom cover
                        </span>
                      )}
                    </div>

                    {/* Per-Channel Delivery Results (Live Links + Exact Failure Reasons) */}
                    {(post.channels.includes('tiktok') ||
                      (post.channel_statuses && Object.keys(post.channel_statuses).length > 0)) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1.5">
                        {post.channels.includes('tiktok') &&
                          post.channel_statuses?.tiktok?.state !== 'live' && (
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(buildTikTokClipboardText(post))
                                  setCopiedTikTokPostId(post.id)
                                  setTimeout(() => {
                                    setCopiedTikTokPostId((prev) => (prev === post.id ? null : prev))
                                  }, 2500)
                                  toast.success(
                                    'TikTok title, caption & hashtags copied! Paste in the TikTok app.'
                                  )
                                } catch {
                                  toast.error('Could not copy to clipboard.')
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/45 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/30 cursor-pointer transition-colors"
                            >
                              {copiedTikTokPostId === post.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-300" /> Copied for TikTok
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" /> Copy TikTok Caption &amp; Hashtags
                                </>
                              )}
                            </button>
                          )}
                        {post.first_comment && post.channels.includes('tiktok') && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(post.first_comment || '')
                                toast.success('First comment copied for TikTok!')
                              } catch {
                                toast.error('Could not copy to clipboard.')
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" /> Copy First Comment
                          </button>
                        )}
                        {Array.from(
                          new Set([
                            ...post.channels,
                            ...Object.keys(post.channel_statuses || {}),
                          ])
                        ).map((chId) => {
                          const st = post.channel_statuses?.[chId]
                          if (!st) return null
                          const cfg = getChannelConfig(chId)
                          const label = cfg?.shortLabel || chId
                          const hasBrandLogo =
                            chId !== 'website_articles' && chId !== 'website_use_cases'
                          if (st.state === 'publishing') {
                            return (
                              <span
                                key={chId}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#C9A66B]/15 border border-[#C9A66B]/35 text-[11px] font-semibold text-[#E5C992]"
                              >
                                {hasBrandLogo && (
                                  <MarketingChannelLogo channel={chId} className="w-3.5 h-3.5" />
                                )}
                                <Loader2 className="w-3 h-3 animate-spin shrink-0" />
                                <span>{label}: Publishing…</span>
                              </span>
                            )
                          }
                          if (st.state === 'failed') {
                            return (
                              <span
                                key={chId}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/30 text-[11px] text-red-300"
                              >
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  <strong>{label} failed:</strong> {st.note || 'Upload error'}
                                </span>
                              </span>
                            )
                          }
                          if (st.state === 'dispatched') {
                            const content = (
                              <>
                                {hasBrandLogo ? (
                                  <MarketingChannelLogo channel={chId} className="w-3.5 h-3.5" />
                                ) : (
                                  <Send className="w-3 h-3 shrink-0" />
                                )}
                                <span>
                                  <strong>{label}:</strong> {st.note || 'Dispatched'}
                                </span>
                              </>
                            )
                            return st.url && st.url.startsWith('http') ? (
                              <a
                                key={chId}
                                href={st.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={st.url}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/35 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/25"
                              >
                                {content}
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <span
                                key={chId}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/35 text-[11px] font-semibold text-sky-300"
                              >
                                {content}
                              </span>
                            )
                          }
                          if (st.state === 'queued_webhook') {
                            return (
                              <span
                                key={chId}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] text-slate-300"
                              >
                                <Clock className="w-3 h-3 shrink-0 text-slate-400" />
                                <span>
                                  <strong>{label}:</strong> {st.note || 'Queued'}
                                </span>
                              </span>
                            )
                          }
                          if ((st.state === 'live' || st.state === 'scheduled') && st.url) {
                            const isExternal = st.url.startsWith('http')
                            return isExternal ? (
                              <a
                                key={chId}
                                href={st.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={st.url}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/25 transition-colors"
                              >
                                {hasBrandLogo && (
                                  <MarketingChannelLogo channel={chId} className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {st.state === 'scheduled'
                                    ? `View Scheduled on ${label}`
                                    : `View Live on ${label}`}
                                </span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ) : (
                              <Link
                                key={chId}
                                href={st.url}
                                target="_blank"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C9A66B]/15 border border-[#C9A66B]/35 text-[11px] font-bold text-[#E5C992] hover:bg-[#C9A66B]/25"
                              >
                                <ExternalLink className="w-3 h-3" /> View Live {label}
                              </Link>
                            )
                          }
                          if (st.state === 'live') {
                            return (
                              <span
                                key={chId}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-bold text-emerald-300"
                              >
                                {hasBrandLogo ? (
                                  <MarketingChannelLogo channel={chId} className="w-3.5 h-3.5" />
                                ) : (
                                  <CheckCircle2 className="w-3 h-3" />
                                )}
                                <span>{label}: Live</span>
                              </span>
                            )
                          }
                          return null
                        })}
                      </div>
                    )}

                    {(hasArticleLive || hasUseCaseLive) &&
                      !post.channel_statuses?.website_articles?.url &&
                      !post.channel_statuses?.website_use_cases?.url && (
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        {hasArticleLive && (
                          <Link
                            href={`/articles/${post.website_slug}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#C9A66B] hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> View Live Article
                          </Link>
                        )}
                        {hasUseCaseLive && (
                          <Link
                            href={`/use-cases/${post.website_slug}`}
                            target="_blank"
                            className="inline-flex items-center gap-1 text-xs font-semibold text-purple-300 hover:underline"
                          >
                            <ExternalLink className="w-3.5 h-3.5" /> View Live Use Case
                          </Link>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Queue Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {post.status !== 'published' &&
                      (post.status === 'scheduled'
                        ? permissions.canSchedule
                        : permissions.canUploadAndDraft) && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setEditingPost(post)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                      )}

                    {(post.status === 'pending_approval' || post.status === 'draft') &&
                      permissions.canApprove && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleQueueAction(post.id, 'approve_and_publish')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Publish
                          </button>
                          {post.scheduled_at && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleQueueAction(post.id, 'approve_and_schedule')}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-300 text-xs font-bold cursor-pointer"
                            >
                              <CalendarClock className="w-3.5 h-3.5" /> Approve &amp; Schedule
                            </button>
                          )}
                        </>
                      )}

                    {failedChannelIds.length > 0 && permissions.canPublishDirectly && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQueueAction(post.id, 'retry_failed_channels')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200 text-xs font-bold cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Retry Failed Channels
                      </button>
                    )}

                    {post.status === 'scheduled' &&
                      permissions.canPublishDirectly && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleQueueAction(post.id, 'publish_now')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C9A66B]/20 hover:bg-[#C9A66B]/30 border border-[#C9A66B]/40 text-[#E5C992] text-xs font-bold cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" /> Publish Now
                        </button>
                      )}

                    {post.status === 'failed' &&
                      failedChannelIds.length === 0 &&
                      permissions.canPublishDirectly && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleQueueAction(post.id, 'publish_now')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C9A66B]/20 hover:bg-[#C9A66B]/30 border border-[#C9A66B]/40 text-[#E5C992] text-xs font-bold cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" /> Retry Publish
                        </button>
                      )}

                    {permissions.canUploadAndDraft && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDeletePost(post.id)}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer"
                        title="Delete post"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <EditPostModal
        post={editingPost}
        organizationSlug={organizationSlug}
        permissions={permissions}
        onClose={() => setEditingPost(null)}
        onSaved={() => onPostsChanged()}
      />
    </div>
  )
}
