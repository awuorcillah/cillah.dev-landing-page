'use client'

import { useState, useRef, useEffect, useMemo } from 'react'
import { toast } from 'sonner'
import {
  Smile,
  Keyboard,
  Paperclip,
  Camera,
  Mic,
  Send,
  Search,
  Delete,
  Clock,
  Sparkles,
  Coffee,
  Trophy,
  Car,
  Lightbulb,
  Hash,
  Flag,
  FileText,
  Image as ImageIcon,
  Store,
  Zap,
  MapPin,
  User,
  BarChart2,
  Calendar,
  X,
  Trash2,
  Loader2,
  Plus,
  RefreshCw,
  ZapOff,
  Check,
  Sticker,
} from 'lucide-react'
import type { InboxMessageRecord, InboxReplyAttachment } from '@/lib/social-inbox'
import {
  EMOJI_CATEGORIES,
  CURATED_WHATSAPP_GIFS,
  CURATED_WHATSAPP_STICKERS,
  DEFAULT_QUICK_REPLIES,
  getRecentEmojis,
  recordRecentEmoji,
  type WhatsAppQuickReply,
} from '@/components/marketing/inbox-emoji-data'

type WaTray = 'none' | 'emoji' | 'attach'
type WaEmojiTab = 'emoji' | 'gif' | 'sticker'
type WaAttachModal = 'none' | 'catalogue' | 'quick_reply' | 'location' | 'contact' | 'poll' | 'event'
type WaCameraMode = 'video' | 'photo' | 'video_note'

interface PendingMediaFile {
  attachment: InboxReplyAttachment
  previewUrl?: string
  sizeBytes?: number
}

interface WhatsAppChatComposerProps {
  organizationSlug: string
  disabled: boolean
  sending: boolean
  text: string
  onTextChange: (val: string) => void
  replyingTo: InboxMessageRecord | null
  onCancelReply: () => void
  onSend: (payload: {
    text: string
    attachment?: InboxReplyAttachment | null
    replyTo?: InboxMessageRecord | null
  }) => Promise<void>
  onOverlayChange?: (open: boolean) => void
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

function formatBytes(bytes?: number): string {
  if (!bytes) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function removeLastGrapheme(input: string): string {
  if (!input) return ''
  try {
    if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
      const seg = new (Intl as any).Segmenter(undefined, { granularity: 'grapheme' })
      const parts = Array.from(seg.segment(input)) as Array<{ segment: string }>
      if (parts.length > 0) {
        parts.pop()
        return parts.map((p) => p.segment).join('')
      }
    }
  } catch {}
  return Array.from(input).slice(0, -1).join('')
}

function getCategoryLucideIcon(id: string) {
  switch (id) {
    case 'smileys':
      return Smile
    case 'animals':
      return Sparkles
    case 'food':
      return Coffee
    case 'activities':
      return Trophy
    case 'travel':
      return Car
    case 'objects':
      return Lightbulb
    case 'symbols':
      return Hash
    case 'flags':
      return Flag
    default:
      return Smile
  }
}

export default function WhatsAppChatComposer({
  organizationSlug,
  disabled,
  sending,
  text,
  onTextChange,
  replyingTo,
  onCancelReply,
  onSend,
  onOverlayChange,
}: WhatsAppChatComposerProps) {
  const [activeTray, setActiveTray] = useState<WaTray>('none')
  const [emojiTab, setEmojiTab] = useState<WaEmojiTab>('emoji')
  const [emojiCategory, setEmojiCategory] = useState<string>('recents')
  const [emojiSearchOpen, setEmojiSearchOpen] = useState(false)
  const [emojiSearch, setEmojiSearch] = useState('')
  const [recents, setRecents] = useState<string[]>(() => getRecentEmojis())

  const [attachModal, setAttachModal] = useState<WaAttachModal>('none')
  const [pendingMedia, setPendingMedia] = useState<PendingMediaFile | null>(null)
  const [uploadingMedia, setUploadingMedia] = useState(false)

  // Voice Note recording
  const [recording, setRecording] = useState(false)
  const [recordSeconds, setRecordSeconds] = useState(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const recordStreamRef = useRef<MediaStream | null>(null)
  const recordChunksRef = useRef<Blob[]>([])
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const recordCancelRef = useRef(false)

  // Camera overlay (Screenshot 3)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraMode, setCameraMode] = useState<WaCameraMode>('photo')
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment')
  const [cameraFlash, setCameraFlash] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [cameraRecording, setCameraRecording] = useState(false)
  const [capturedMedia, setCapturedMedia] = useState<{
    blob: Blob
    previewUrl: string
    kind: 'image' | 'video'
    filename: string
    mimeType: string
  } | null>(null)
  const [captureCaption, setCaptureCaption] = useState('')
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const cameraStreamRef = useRef<MediaStream | null>(null)
  const cameraRecorderRef = useRef<MediaRecorder | null>(null)
  const cameraChunksRef = useRef<Blob[]>([])

  // Hidden file inputs
  const docInputRef = useRef<HTMLInputElement | null>(null)
  const galleryInputRef = useRef<HTMLInputElement | null>(null)
  const stickerInputRef = useRef<HTMLInputElement | null>(null)
  const gifInputRef = useRef<HTMLInputElement | null>(null)
  const nativeCaptureRef = useRef<HTMLInputElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)

  // Rich Attachment Forms
  const [locName, setLocName] = useState('')
  const [locAddress, setLocAddress] = useState('')
  const [locLat, setLocLat] = useState('')
  const [locLng, setLocLng] = useState('')
  const [locLoading, setLocLoading] = useState(false)

  const [contactName, setContactName] = useState('')
  const [contactPhone, setContactPhone] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [contactOrg, setContactOrg] = useState('')

  const [pollQuestion, setPollQuestion] = useState('')
  const [pollOptions, setPollOptions] = useState<string[]>(['', ''])

  const [eventTitle, setEventTitle] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [eventTime, setEventTime] = useState('')
  const [eventLocation, setEventLocation] = useState('')
  const [eventDesc, setEventDesc] = useState('')

  const [catTitle, setCatTitle] = useState('')
  const [catPrice, setCatPrice] = useState('')
  const [catDesc, setCatDesc] = useState('')
  const [catUrl, setCatUrl] = useState('')

  const quickReplyStorageKey = `cillah_wa_quick_replies:${organizationSlug}`
  const [quickReplies, setQuickReplies] = useState<WhatsAppQuickReply[]>(DEFAULT_QUICK_REPLIES)
  const [newQrShortcut, setNewQrShortcut] = useState('')
  const [newQrTitle, setNewQrTitle] = useState('')
  const [newQrText, setNewQrText] = useState('')
  const [addingQr, setAddingQr] = useState(false)

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const raw = window.localStorage.getItem(quickReplyStorageKey)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed) && parsed.length > 0) {
          setQuickReplies(parsed)
        }
      }
    } catch {}
  }, [quickReplyStorageKey])

  useEffect(() => {
    onOverlayChange?.(cameraOpen || attachModal !== 'none' || activeTray !== 'none')
  }, [cameraOpen, attachModal, activeTray, onOverlayChange])

  // Auto-resize textarea like WhatsApp
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`
  }, [text])

  // Cleanup camera & mic streams on unmount
  useEffect(() => {
    return () => {
      stopCameraStream()
      stopRecordingCleanup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const uploadFileToStorage = async (file: File | Blob, filename: string, mimeType: string) => {
    setUploadingMedia(true)
    try {
      const initRes = await fetch(
        `/api/marketing/upload?org=${encodeURIComponent(organizationSlug)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename,
            content_type: mimeType,
            size_bytes: file.size,
          }),
        }
      )
      const initJson = await initRes.json().catch(() => ({}))
      if (initRes.ok && initJson.signedUrl && initJson.file?.url) {
        const putRes = await fetch(initJson.signedUrl, {
          method: 'PUT',
          headers: { 'Content-Type': mimeType },
          body: file,
        })
        if (!putRes.ok) {
          throw new Error('Could not upload file to storage.')
        }
        return initJson.file as { url: string; name: string; mime_type: string; size_bytes: number }
      }

      // Multipart fallback for small files
      if (file.size <= 4 * 1024 * 1024) {
        const fd = new FormData()
        const wrapped =
          file instanceof File ? file : new File([file], filename, { type: mimeType })
        fd.append('file', wrapped)
        const mpRes = await fetch(
          `/api/marketing/upload?org=${encodeURIComponent(organizationSlug)}`,
          { method: 'POST', body: fd }
        )
        const mpJson = await mpRes.json().catch(() => ({}))
        if (!mpRes.ok || !mpJson.file?.url) {
          throw new Error(mpJson.error || 'Upload failed.')
        }
        return mpJson.file as { url: string; name: string; mime_type: string; size_bytes: number }
      }

      throw new Error(initJson.error || 'Upload initialization failed.')
    } finally {
      setUploadingMedia(false)
    }
  }

  const handleFilePicked = async (
    file: File | undefined,
    forcedType?: 'document' | 'sticker' | 'gif'
  ) => {
    if (!file) return
    const mime = file.type || 'application/octet-stream'
    try {
      const uploaded = await uploadFileToStorage(file, file.name, mime)
      let type: 'image' | 'video' | 'audio' | 'document' | 'sticker' = 'document'
      if (forcedType === 'sticker') type = 'sticker'
      else if (forcedType === 'gif') type = mime.startsWith('video/') ? 'video' : 'image'
      else if (forcedType === 'document') type = 'document'
      else if (mime.startsWith('image/')) type = 'image'
      else if (mime.startsWith('video/')) type = 'video'
      else if (mime.startsWith('audio/')) type = 'audio'

      setPendingMedia({
        attachment: {
          type,
          url: uploaded.url,
          filename: uploaded.name,
          mime_type: uploaded.mime_type,
        },
        previewUrl:
          type === 'image' || type === 'video' || type === 'sticker'
            ? URL.createObjectURL(file)
            : undefined,
        sizeBytes: file.size,
      })
      setActiveTray('none')
    } catch (err: any) {
      toast.error(err?.message || 'Could not upload attachment.')
    }
  }

  const handleSubmitCurrent = async () => {
    if (disabled || sending || uploadingMedia) return
    const trimmed = text.trim()
    if (!trimmed && !pendingMedia) return

    const attachmentToSend = pendingMedia?.attachment || null
    const replyTarget = replyingTo
    await onSend({
      text: trimmed,
      attachment: attachmentToSend,
      replyTo: replyTarget,
    })
    onTextChange('')
    if (pendingMedia?.previewUrl) {
      URL.revokeObjectURL(pendingMedia.previewUrl)
    }
    setPendingMedia(null)
    setActiveTray('none')
    textareaRef.current?.focus()
  }

  // Voice Note recording helpers
  const stopRecordingCleanup = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current)
      recordTimerRef.current = null
    }
    if (recordStreamRef.current) {
      recordStreamRef.current.getTracks().forEach((t) => t.stop())
      recordStreamRef.current = null
    }
    mediaRecorderRef.current = null
    recordChunksRef.current = []
    setRecording(false)
    setRecordSeconds(0)
  }

  const startVoiceRecording = async () => {
    if (disabled || sending || uploadingMedia) return
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      toast.error('Microphone recording is not supported in this browser.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      recordStreamRef.current = stream
      recordChunksRef.current = []
      recordCancelRef.current = false

      const preferredTypes = [
        'audio/ogg;codecs=opus',
        'audio/mp4',
        'audio/webm;codecs=opus',
        'audio/webm',
      ]
      const mimeType =
        typeof MediaRecorder !== 'undefined'
          ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || ''
          : ''

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data)
        }
      }

      recorder.onstop = async () => {
        const cancelled = recordCancelRef.current
        const finalMime = recorder.mimeType || mimeType || 'audio/ogg'
        const blob = new Blob(recordChunksRef.current, { type: finalMime })
        stopRecordingCleanup()
        if (cancelled || blob.size === 0) return

        const ext = finalMime.includes('ogg')
          ? 'ogg'
          : finalMime.includes('mp4')
          ? 'm4a'
          : 'webm'
        const fname = `voice-note-${Date.now()}.${ext}`
        try {
          const uploaded = await uploadFileToStorage(blob, fname, finalMime)
          await onSend({
            text: '',
            attachment: {
              type: 'audio',
              url: uploaded.url,
              filename: fname,
              mime_type: finalMime,
            },
            replyTo: replyingTo,
          })
        } catch (err: any) {
          toast.error(err?.message || 'Could not send voice note.')
        }
      }

      recorder.start()
      setActiveTray('none')
      setRecording(true)
      setRecordSeconds(0)
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1)
      }, 1000)
    } catch {
      toast.error('Microphone access denied. Allow mic permission to record voice notes.')
    }
  }

  const finishVoiceRecording = (cancel: boolean) => {
    recordCancelRef.current = cancel
    const rec = mediaRecorderRef.current
    if (rec && rec.state !== 'inactive') {
      rec.stop()
    } else {
      stopRecordingCleanup()
    }
  }

  // Camera overlay helpers (Screenshot 3)
  const stopCameraStream = () => {
    if (cameraRecorderRef.current && cameraRecorderRef.current.state !== 'inactive') {
      try {
        cameraRecorderRef.current.stop()
      } catch {}
    }
    cameraRecorderRef.current = null
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((t) => t.stop())
      cameraStreamRef.current = null
    }
    setCameraRecording(false)
  }

  const startCameraStream = async (facing: 'environment' | 'user', withAudio: boolean) => {
    stopCameraStream()
    setCameraError(null)
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera preview is unavailable on this device. Tap Gallery or Use Device Camera below.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing },
        audio: withAudio,
      })
      cameraStreamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => {})
      }
    } catch {
      setCameraError('Camera permission denied or unavailable. Use Gallery or Device Camera below.')
    }
  }

  const openCamera = () => {
    setActiveTray('none')
    setCapturedMedia(null)
    setCaptureCaption('')
    setCameraOpen(true)
    startCameraStream(cameraFacing, cameraMode !== 'photo')
  }

  const closeCamera = () => {
    stopCameraStream()
    if (capturedMedia?.previewUrl) {
      URL.revokeObjectURL(capturedMedia.previewUrl)
    }
    setCapturedMedia(null)
    setCaptureCaption('')
    setCameraOpen(false)
  }

  const switchCameraFacing = () => {
    const next = cameraFacing === 'environment' ? 'user' : 'environment'
    setCameraFacing(next)
    startCameraStream(next, cameraMode !== 'photo')
  }

  const switchCameraMode = (mode: WaCameraMode) => {
    setCameraMode(mode)
    if (!capturedMedia) {
      startCameraStream(cameraFacing, mode !== 'photo')
    }
  }

  const toggleFlash = async () => {
    const next = !cameraFlash
    setCameraFlash(next)
    const track = cameraStreamRef.current?.getVideoTracks?.()[0]
    if (track && 'applyConstraints' in track) {
      try {
        await (track as any).applyConstraints({ advanced: [{ torch: next }] })
      } catch {
        // Torch not supported on desktop webcams
      }
    }
  }

  const handleShutter = () => {
    if (cameraMode === 'photo') {
      const vid = videoRef.current
      if (!vid || !cameraStreamRef.current) {
        nativeCaptureRef.current?.click()
        return
      }
      const canvas = document.createElement('canvas')
      canvas.width = vid.videoWidth || 1280
      canvas.height = vid.videoHeight || 720
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.drawImage(vid, 0, 0, canvas.width, canvas.height)
      canvas.toBlob(
        (blob) => {
          if (!blob) return
          const url = URL.createObjectURL(blob)
          setCapturedMedia({
            blob,
            previewUrl: url,
            kind: 'image',
            filename: `whatsapp-photo-${Date.now()}.jpg`,
            mimeType: 'image/jpeg',
          })
          stopCameraStream()
        },
        'image/jpeg',
        0.9
      )
      return
    }

    // Video or Video note recording
    if (cameraRecording) {
      cameraRecorderRef.current?.stop()
      setCameraRecording(false)
      return
    }
    if (!cameraStreamRef.current) {
      nativeCaptureRef.current?.click()
      return
    }
    cameraChunksRef.current = []
    const preferred = ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm']
    const mime =
      typeof MediaRecorder !== 'undefined'
        ? preferred.find((t) => MediaRecorder.isTypeSupported(t)) || ''
        : ''
    const rec = mime
      ? new MediaRecorder(cameraStreamRef.current, { mimeType: mime })
      : new MediaRecorder(cameraStreamRef.current)
    cameraRecorderRef.current = rec
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) cameraChunksRef.current.push(ev.data)
    }
    rec.onstop = () => {
      const finalMime = rec.mimeType || mime || 'video/webm'
      const blob = new Blob(cameraChunksRef.current, { type: finalMime })
      if (blob.size > 0) {
        const ext = finalMime.includes('mp4') ? 'mp4' : 'webm'
        setCapturedMedia({
          blob,
          previewUrl: URL.createObjectURL(blob),
          kind: 'video',
          filename: `whatsapp-${cameraMode}-${Date.now()}.${ext}`,
          mimeType: finalMime,
        })
      }
      stopCameraStream()
    }
    rec.start()
    setCameraRecording(true)
  }

  const sendCapturedMedia = async () => {
    if (!capturedMedia || uploadingMedia || sending) return
    try {
      const uploaded = await uploadFileToStorage(
        capturedMedia.blob,
        capturedMedia.filename,
        capturedMedia.mimeType
      )
      await onSend({
        text: captureCaption.trim(),
        attachment: {
          type: capturedMedia.kind,
          url: uploaded.url,
          filename: uploaded.name,
          mime_type: uploaded.mime_type,
          caption: captureCaption.trim() || undefined,
        },
        replyTo: replyingTo,
      })
      closeCamera()
    } catch (err: any) {
      toast.error(err?.message || 'Could not send captured media.')
    }
  }

  // Emoji search filtering
  const searchedEmojis = useMemo(() => {
    const q = emojiSearch.trim().toLowerCase()
    if (!q) return null
    const out: string[] = []
    const seen = new Set<string>()
    for (const cat of EMOJI_CATEGORIES) {
      for (const e of cat.emojis) {
        if (e.keywords.includes(q) && !seen.has(e.char)) {
          seen.add(e.char)
          out.push(e.char)
        }
      }
    }
    return out
  }, [emojiSearch])

  const filteredGifs = useMemo(() => {
    const q = emojiSearch.trim().toLowerCase()
    if (!q) return CURATED_WHATSAPP_GIFS
    return CURATED_WHATSAPP_GIFS.filter(
      (g) => g.label.toLowerCase().includes(q) || g.keywords.includes(q)
    )
  }, [emojiSearch])

  const filteredStickers = useMemo(() => {
    const q = emojiSearch.trim().toLowerCase()
    if (!q) return CURATED_WHATSAPP_STICKERS
    return CURATED_WHATSAPP_STICKERS.filter(
      (s) => s.label.toLowerCase().includes(q) || s.keywords.includes(q)
    )
  }, [emojiSearch])

  const insertEmoji = (emoji: string) => {
    setRecents(recordRecentEmoji(emoji))
    onTextChange(`${text}${emoji}`)
  }

  const handleUseCurrentLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      toast.error('Geolocation is not available in this browser.')
      return
    }
    setLocLoading(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocLat(String(pos.coords.latitude.toFixed(6)))
        setLocLng(String(pos.coords.longitude.toFixed(6)))
        if (!locName.trim()) setLocName('Current Location')
        setLocLoading(false)
      },
      () => {
        setLocLoading(false)
        toast.error('Could not access GPS location. Enter coordinates manually.')
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }

  const saveQuickReplies = (next: WhatsAppQuickReply[]) => {
    setQuickReplies(next)
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(quickReplyStorageKey, JSON.stringify(next))
      } catch {}
    }
  }

  const handleAddQuickReply = () => {
    const shortcut = newQrShortcut.trim()
    const body = newQrText.trim()
    if (!shortcut || !body) {
      toast.error('Enter a shortcut and message text.')
      return
    }
    const cleanShortcut = shortcut.startsWith('/') ? shortcut : `/${shortcut}`
    const next: WhatsAppQuickReply[] = [
      {
        id: `qr-${Date.now()}`,
        shortcut: cleanShortcut,
        title: newQrTitle.trim() || cleanShortcut,
        text: body,
      },
      ...quickReplies,
    ]
    saveQuickReplies(next)
    setNewQrShortcut('')
    setNewQrTitle('')
    setNewQrText('')
    setAddingQr(false)
    toast.success(`Saved quick reply ${cleanShortcut}`)
  }

  const hasSendableContent = Boolean(text.trim() || pendingMedia)
  const attachTiles: Array<{
    id: 'document' | 'gallery' | 'catalogue' | 'quick_reply' | 'location' | 'contact' | 'poll' | 'event'
    label: string
    icon: typeof FileText
    iconColor: string
    onClick: () => void
  }> = [
    {
      id: 'document',
      label: 'Document',
      icon: FileText,
      iconColor: 'text-[#8B6EFF]',
      onClick: () => docInputRef.current?.click(),
    },
    {
      id: 'gallery',
      label: 'Gallery',
      icon: ImageIcon,
      iconColor: 'text-[#0088FF]',
      onClick: () => galleryInputRef.current?.click(),
    },
    {
      id: 'catalogue',
      label: 'Catalogue',
      icon: Store,
      iconColor: 'text-[#9CA8AF]',
      onClick: () => {
        setActiveTray('none')
        setAttachModal('catalogue')
      },
    },
    {
      id: 'quick_reply',
      label: 'Quick Reply',
      icon: Zap,
      iconColor: 'text-[#F5B700]',
      onClick: () => {
        setActiveTray('none')
        setAttachModal('quick_reply')
      },
    },
    {
      id: 'location',
      label: 'Location',
      icon: MapPin,
      iconColor: 'text-[#1FA855]',
      onClick: () => {
        setActiveTray('none')
        setAttachModal('location')
      },
    },
    {
      id: 'contact',
      label: 'Contact',
      icon: User,
      iconColor: 'text-[#00A8E8]',
      onClick: () => {
        setActiveTray('none')
        setAttachModal('contact')
      },
    },
    {
      id: 'poll',
      label: 'Poll',
      icon: BarChart2,
      iconColor: 'text-[#FFBC38]',
      onClick: () => {
        setActiveTray('none')
        setAttachModal('poll')
      },
    },
    {
      id: 'event',
      label: 'Event',
      icon: Calendar,
      iconColor: 'text-[#FF2E74]',
      onClick: () => {
        setActiveTray('none')
        setAttachModal('event')
      },
    },
  ]

  return (
    <div className="bg-[#0B141A] border-t border-white/[0.06] select-none">
      {/* Hidden file pickers */}
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          handleFilePicked(f, 'document')
        }}
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          handleFilePicked(f)
        }}
      />
      <input
        ref={stickerInputRef}
        type="file"
        accept="image/webp,image/png"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          handleFilePicked(f, 'sticker')
        }}
      />
      <input
        ref={gifInputRef}
        type="file"
        accept="image/gif,video/mp4"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          handleFilePicked(f, 'gif')
        }}
      />
      <input
        ref={nativeCaptureRef}
        type="file"
        accept={cameraMode === 'photo' ? 'image/*' : 'video/*'}
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (!f) return
          const kind = f.type.startsWith('video/') ? 'video' : 'image'
          setCapturedMedia({
            blob: f,
            previewUrl: URL.createObjectURL(f),
            kind,
            filename: f.name || `capture-${Date.now()}`,
            mimeType: f.type || (kind === 'video' ? 'video/mp4' : 'image/jpeg'),
          })
          stopCameraStream()
        }}
      />

      {/* Quoted Reply Preview Bar */}
      {replyingTo && (
        <div className="px-3 pt-2">
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#1F2C34] border-l-4 border-[#00A884] px-3 py-2">
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#00A884] truncate">
                {replyingTo.sender_name}
              </p>
              <p className="text-[11px] text-[#AEBAC1] truncate">{replyingTo.body}</p>
            </div>
            <button
              type="button"
              onClick={onCancelReply}
              className="p-1 rounded-full text-[#8696A0] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Cancel reply"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Pending Media Preview */}
      {pendingMedia && (
        <div className="px-3 pt-2">
          <div className="flex items-center justify-between gap-3 rounded-xl bg-[#1F2C34] border border-white/10 p-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {pendingMedia.previewUrl &&
              (pendingMedia.attachment.type === 'image' ||
                pendingMedia.attachment.type === 'sticker') ? (
                <img
                  src={pendingMedia.previewUrl}
                  alt="Preview"
                  className="w-11 h-11 rounded-lg object-cover bg-black/40 shrink-0"
                />
              ) : pendingMedia.previewUrl && pendingMedia.attachment.type === 'video' ? (
                <video
                  src={pendingMedia.previewUrl}
                  className="w-11 h-11 rounded-lg object-cover bg-black/40 shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-lg bg-[#7F66FF]/20 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5 text-[#8B6EFF]" />
                </div>
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#E9EDEF] truncate">
                  {('filename' in pendingMedia.attachment && pendingMedia.attachment.filename) ||
                    pendingMedia.attachment.type}
                </p>
                <p className="text-[10px] text-[#8696A0]">
                  {pendingMedia.attachment.type.toUpperCase()}
                  {pendingMedia.sizeBytes ? ` • ${formatBytes(pendingMedia.sizeBytes)}` : ''}
                  {' • Add a caption below'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (pendingMedia.previewUrl) URL.revokeObjectURL(pendingMedia.previewUrl)
                setPendingMedia(null)
              }}
              className="p-1.5 rounded-full text-[#8696A0] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Remove attachment"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Uploading indicator */}
      {uploadingMedia && (
        <div className="px-4 pt-2 flex items-center gap-2 text-[11px] text-[#00A884]">
          <Loader2 className="w-3.5 h-3.5 animate-spin" />
          <span>Uploading media...</span>
        </div>
      )}

      {/* Screenshot 1 Main Pill Row */}
      <div className="px-2.5 py-2 flex items-end gap-2">
        {recording ? (
          <div className="flex-1 flex items-center justify-between gap-3 h-[46px] px-3.5 rounded-full bg-[#1F2C34] border border-red-500/40">
            <div className="flex items-center gap-2.5">
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
              <span className="text-sm font-semibold text-white tabular-nums">
                {formatDuration(recordSeconds)}
              </span>
              <span className="text-[11px] text-[#8696A0] hidden sm:inline">
                Recording voice note...
              </span>
            </div>
            <button
              type="button"
              onClick={() => finishVoiceRecording(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-red-500/25 text-red-300 text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Cancel</span>
            </button>
          </div>
        ) : (
          <div className="flex-1 flex items-end gap-1.5 min-h-[46px] px-2.5 py-1.5 rounded-[26px] bg-[#1F2C34]">
            {/* Left Emoji / Keyboard Toggle */}
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setActiveTray((prev) => (prev === 'emoji' ? 'none' : 'emoji'))
              }}
              className="h-8 w-8 rounded-full flex items-center justify-center text-[#8696A0] hover:text-[#E9EDEF] transition-colors cursor-pointer shrink-0 disabled:opacity-40"
              aria-label={activeTray === 'emoji' ? 'Switch to keyboard' : 'Open emojis, GIFs and stickers'}
            >
              {activeTray === 'emoji' ? (
                <Keyboard className="w-5 h-5" />
              ) : (
                <Smile className="w-5 h-5" />
              )}
            </button>

            {/* Message Input */}
            <textarea
              ref={textareaRef}
              rows={1}
              disabled={disabled}
              value={text}
              onFocus={() => {
                // Keep emoji tray open only if user explicitly toggled it; let typing work smoothly
              }}
              onChange={(e) => onTextChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleSubmitCurrent()
                }
              }}
              placeholder={disabled ? 'Read-only Analyst mode' : 'Message'}
              className="flex-1 bg-transparent resize-none py-1.5 text-[14px] leading-snug text-[#E9EDEF] placeholder-[#8696A0] focus:outline-none max-h-[120px] select-text disabled:opacity-50"
            />

            {/* Right Paperclip Attach Icon */}
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setActiveTray((prev) => (prev === 'attach' ? 'none' : 'attach'))
              }}
              className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 disabled:opacity-40 ${
                activeTray === 'attach'
                  ? 'text-[#00A884] bg-white/10'
                  : 'text-[#8696A0] hover:text-[#E9EDEF]'
              }`}
              aria-label="Attach file or option"
            >
              <Paperclip className="w-5 h-5 -rotate-45" />
            </button>

            {/* Right Camera Icon (hidden when typing text, just like WhatsApp) */}
            {!text.trim() && (
              <button
                type="button"
                disabled={disabled}
                onClick={openCamera}
                className="h-8 w-8 rounded-full flex items-center justify-center text-[#8696A0] hover:text-[#E9EDEF] transition-colors cursor-pointer shrink-0 disabled:opacity-40"
                aria-label="Open camera"
              >
                <Camera className="w-5 h-5" />
              </button>
            )}
          </div>
        )}

        {/* Outer Right Circular Button: White Mic (empty) / Emerald Send (with content or recording) */}
        {recording ? (
          <button
            type="button"
            onClick={() => finishVoiceRecording(false)}
            className="h-[46px] w-[46px] rounded-full bg-[#00A884] hover:bg-[#06CF9C] text-[#0B141A] flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer shrink-0"
            aria-label="Send voice note"
          >
            <Send className="w-5 h-5" />
          </button>
        ) : hasSendableContent ? (
          <button
            type="button"
            disabled={disabled || sending || uploadingMedia}
            onClick={handleSubmitCurrent}
            className="h-[46px] w-[46px] rounded-full bg-[#00A884] hover:bg-[#06CF9C] text-[#0B141A] flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer shrink-0 disabled:opacity-40"
            aria-label="Send message"
          >
            {sending || uploadingMedia ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : (
              <Send className="w-5 h-5" />
            )}
          </button>
        ) : (
          <button
            type="button"
            disabled={disabled || uploadingMedia}
            onClick={startVoiceRecording}
            className="h-[46px] w-[46px] rounded-full bg-white hover:bg-slate-100 text-[#0B141A] flex items-center justify-center shadow-lg transition-transform active:scale-95 cursor-pointer shrink-0 disabled:opacity-40"
            aria-label="Record voice note"
            title="Record voice note"
          >
            <Mic className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Screenshot 2: Emoji / GIF / Sticker Tray */}
      {activeTray === 'emoji' && (
        <div className="bg-[#111B21] border-t border-white/[0.06] flex flex-col">
          {/* Drag pill indicator */}
          <div className="flex justify-center pt-2 pb-1">
            <span className="w-9 h-1 rounded-full bg-white/25" />
          </div>

          {/* Header: Search | [Emoji | GIF | Sticker] | Backspace */}
          <div className="px-3 pb-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setEmojiSearchOpen((o) => !o)
                if (emojiSearchOpen) setEmojiSearch('')
              }}
              className={`h-8 w-8 rounded-full flex items-center justify-center cursor-pointer ${
                emojiSearchOpen ? 'bg-white/15 text-[#00A884]' : 'text-[#8696A0] hover:text-white'
              }`}
              aria-label="Search"
            >
              <Search className="w-4 h-4" />
            </button>

            <div className="inline-flex items-center rounded-full bg-[#182229] border border-white/10 p-0.5">
              {(
                [
                  { id: 'emoji', icon: Smile, label: 'Emoji' },
                  { id: 'gif', icon: null, label: 'GIF' },
                  { id: 'sticker', icon: Sticker, label: 'Sticker' },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon
                const active = emojiTab === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setEmojiTab(tab.id)}
                    className={`h-7 px-5 rounded-full flex items-center justify-center text-[11px] font-bold tracking-wide transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2A3942] text-[#E9EDEF] border border-white/10'
                        : 'text-[#8696A0] hover:text-[#E9EDEF] border border-transparent'
                    }`}
                  >
                    {Icon ? <Icon className="w-4 h-4" /> : tab.label}
                  </button>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => onTextChange(removeLastGrapheme(text))}
              className="h-8 w-8 rounded-full flex items-center justify-center text-[#8696A0] hover:text-white cursor-pointer"
              aria-label="Delete last character"
            >
              <Delete className="w-4 h-4" />
            </button>
          </div>

          {emojiSearchOpen && (
            <div className="px-3 pb-2">
              <input
                type="text"
                value={emojiSearch}
                onChange={(e) => setEmojiSearch(e.target.value)}
                placeholder={`Search ${emojiTab === 'emoji' ? 'emojis' : emojiTab === 'gif' ? 'GIFs' : 'stickers'}...`}
                className="w-full h-8 px-3 rounded-lg bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
              />
            </div>
          )}

          {/* Tray Content */}
          {emojiTab === 'emoji' && (
            <>
              <div className="h-[225px] overflow-y-auto px-3 pb-2 space-y-3 [scrollbar-width:thin]">
                {searchedEmojis ? (
                  searchedEmojis.length === 0 ? (
                    <p className="text-center text-xs text-[#8696A0] py-10">No matching emojis</p>
                  ) : (
                    <div className="grid grid-cols-8 gap-1">
                      {searchedEmojis.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => insertEmoji(em)}
                          className="h-9 flex items-center justify-center rounded-lg hover:bg-white/10 text-2xl active:scale-90 transition-transform cursor-pointer"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )
                ) : (
                  <>
                    <div>
                      <p className="text-[11px] font-semibold text-[#8696A0] mb-1.5 px-1">
                        Recents
                      </p>
                      <div className="grid grid-cols-8 gap-1">
                        {recents.map((em, i) => (
                          <button
                            key={`wa-rec-${em}-${i}`}
                            type="button"
                            onClick={() => insertEmoji(em)}
                            className="h-9 flex items-center justify-center rounded-lg hover:bg-white/10 text-2xl active:scale-90 transition-transform cursor-pointer"
                          >
                            {em}
                          </button>
                        ))}
                      </div>
                    </div>

                    {EMOJI_CATEGORIES.filter((cat) =>
                      emojiCategory === 'recents' ? true : cat.id === emojiCategory
                    ).map((cat) => (
                      <div key={cat.id}>
                        <p className="text-[11px] font-semibold text-[#8696A0] mb-1.5 px-1">
                          {cat.label}
                        </p>
                        <div className="grid grid-cols-8 gap-1">
                          {cat.emojis.map((item) => (
                            <button
                              key={`${cat.id}-${item.char}`}
                              type="button"
                              onClick={() => insertEmoji(item.char)}
                              className="h-9 flex items-center justify-center rounded-lg hover:bg-white/10 text-2xl active:scale-90 transition-transform cursor-pointer"
                            >
                              {item.char}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>

              {/* Bottom Category Bar (Screenshot 2) */}
              <div className="flex items-center justify-between px-2 py-1.5 border-t border-white/[0.06] bg-[#0E161B]">
                <button
                  type="button"
                  onClick={() => setEmojiCategory('recents')}
                  className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                    emojiCategory === 'recents'
                      ? 'bg-[#2A3942] text-[#E9EDEF]'
                      : 'text-[#8696A0] hover:text-white'
                  }`}
                  title="Recents"
                >
                  <Clock className="w-4 h-4" />
                </button>
                {EMOJI_CATEGORIES.map((cat) => {
                  const Icon = getCategoryLucideIcon(cat.id)
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setEmojiCategory(cat.id)}
                      className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        emojiCategory === cat.id
                          ? 'bg-[#2A3942] text-[#E9EDEF]'
                          : 'text-[#8696A0] hover:text-white'
                      }`}
                      title={cat.label}
                    >
                      <Icon className="w-4 h-4" />
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {emojiTab === 'gif' && (
            <div className="h-[225px] overflow-y-auto px-3 pb-3 space-y-2.5 [scrollbar-width:thin]">
              <button
                type="button"
                onClick={() => gifInputRef.current?.click()}
                className="w-full py-2 px-3 rounded-xl bg-[#1F2C34] hover:bg-[#2A3942] border border-white/10 text-xs font-semibold text-[#00A884] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Upload GIF / MP4 loop</span>
              </button>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {filteredGifs.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={async () => {
                      await onSend({ text: g.messageText, replyTo: replyingTo })
                      setActiveTray('none')
                    }}
                    className={`h-20 rounded-xl bg-gradient-to-br ${g.gradient} p-2.5 flex flex-col items-center justify-center gap-1 text-white shadow-md hover:opacity-95 active:scale-95 transition-all cursor-pointer`}
                  >
                    <span className="text-2xl">{g.emoji}</span>
                    <span className="text-[11px] font-black tracking-wide">{g.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {emojiTab === 'sticker' && (
            <div className="h-[225px] overflow-y-auto px-3 pb-3 space-y-2.5 [scrollbar-width:thin]">
              <button
                type="button"
                onClick={() => stickerInputRef.current?.click()}
                className="w-full py-2 px-3 rounded-xl bg-[#1F2C34] hover:bg-[#2A3942] border border-white/10 text-xs font-semibold text-[#00A884] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Upload custom WebP sticker</span>
              </button>
              <div className="grid grid-cols-4 gap-2">
                {filteredStickers.map((stk) => (
                  <button
                    key={stk.id}
                    type="button"
                    onClick={async () => {
                      await onSend({ text: `${stk.emoji} ${stk.label}`, replyTo: replyingTo })
                      setActiveTray('none')
                    }}
                    className={`rounded-2xl ${stk.bg} border border-white/10 py-3 px-1 flex flex-col items-center justify-center gap-1 hover:bg-white/15 active:scale-95 transition-all cursor-pointer`}
                  >
                    <span className="text-3xl leading-none">{stk.emoji}</span>
                    <span className="text-[10px] font-bold text-[#E9EDEF]">{stk.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Screenshot 4: Attachment Sheet (2x4 Grid + Camera Shortcut Strip) */}
      {activeTray === 'attach' && (
        <div className="bg-[#111B21] border-t border-white/[0.06] px-4 pb-4 pt-2 space-y-4">
          <div className="flex justify-center">
            <span className="w-9 h-1 rounded-full bg-white/25" />
          </div>

          <div className="grid grid-cols-4 gap-y-5 gap-x-2">
            {attachTiles.map((tile) => {
              const Icon = tile.icon
              return (
                <button
                  key={tile.id}
                  type="button"
                  onClick={tile.onClick}
                  className="flex flex-col items-center gap-2 group cursor-pointer"
                >
                  <div className="w-[62px] h-[38px] rounded-full bg-[#1C2A32] border border-white/[0.07] group-hover:bg-[#24343E] flex items-center justify-center transition-colors">
                    <Icon className={`w-5 h-5 ${tile.iconColor}`} />
                  </div>
                  <span className="text-[11px] font-medium text-[#AEBAC1] group-hover:text-white leading-tight text-center">
                    {tile.label}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Bottom quick camera / gallery strip matching Screenshot 4 */}
          <div className="grid grid-cols-4 gap-2 pt-1">
            <button
              type="button"
              onClick={openCamera}
              className="h-[68px] rounded-xl bg-[#1C2A32] hover:bg-[#24343E] border border-white/[0.08] flex flex-col items-center justify-center gap-1.5 text-[#E9EDEF] cursor-pointer"
            >
              <Camera className="w-5 h-5 text-white" />
              <span className="text-[11px] font-medium text-[#AEBAC1]">Camera</span>
            </button>
            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="col-span-3 h-[68px] rounded-xl bg-[#1C2A32] hover:bg-[#24343E] border border-dashed border-white/15 flex items-center justify-center gap-2 text-xs text-[#AEBAC1] hover:text-white cursor-pointer"
            >
              <ImageIcon className="w-4 h-4 text-[#0088FF]" />
              <span>Pick photos or videos from Gallery</span>
            </button>
          </div>
        </div>
      )}

      {/* Rich Attachment Composer Modals (Location, Contact, Poll, Event, Catalogue, Quick Reply) */}
      {attachModal !== 'none' && (
        <div
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-[#111B21] border border-white/15 shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between bg-[#1F2C34]">
              <h4 className="text-sm font-bold text-[#E9EDEF] capitalize">
                {attachModal === 'quick_reply' ? 'Quick Replies' : `Send ${attachModal}`}
              </h4>
              <button
                type="button"
                onClick={() => setAttachModal('none')}
                className="p-1.5 rounded-full text-[#8696A0] hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
              {attachModal === 'location' && (
                <>
                  <button
                    type="button"
                    disabled={locLoading}
                    onClick={handleUseCurrentLocation}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#1FA855]/20 hover:bg-[#1FA855]/30 border border-[#1FA855]/45 text-[#4ADE80] text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {locLoading ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <MapPin className="w-4 h-4" />
                    )}
                    <span>Use Current Location</span>
                  </button>
                  <input
                    type="text"
                    value={locName}
                    onChange={(e) => setLocName(e.target.value)}
                    placeholder="Place name (e.g. Westlands Office)"
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <input
                    type="text"
                    value={locAddress}
                    onChange={(e) => setLocAddress(e.target.value)}
                    placeholder="Address (optional)"
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={locLat}
                      onChange={(e) => setLocLat(e.target.value)}
                      placeholder="Latitude (e.g. -1.2921)"
                      className="h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                    />
                    <input
                      type="text"
                      value={locLng}
                      onChange={(e) => setLocLng(e.target.value)}
                      placeholder="Longitude (e.g. 36.8219)"
                      className="h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={sending || !locLat.trim() || !locLng.trim()}
                    onClick={async () => {
                      const lat = Number(locLat)
                      const lng = Number(locLng)
                      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
                        toast.error('Enter valid numeric latitude and longitude.')
                        return
                      }
                      await onSend({
                        text: '',
                        attachment: {
                          type: 'location',
                          latitude: lat,
                          longitude: lng,
                          name: locName.trim() || undefined,
                          address: locAddress.trim() || undefined,
                        },
                        replyTo: replyingTo,
                      })
                      setAttachModal('none')
                      setLocName('')
                      setLocAddress('')
                      setLocLat('')
                      setLocLng('')
                    }}
                    className="w-full h-10 rounded-xl bg-[#00A884] hover:bg-[#06CF9C] text-[#0B141A] text-xs font-black cursor-pointer disabled:opacity-40"
                  >
                    Send Location
                  </button>
                </>
              )}

              {attachModal === 'contact' && (
                <>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Full name *"
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <input
                    type="tel"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="Phone number * (e.g. +254712345678)"
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <input
                    type="email"
                    value={contactEmail}
                    onChange={(e) => setContactEmail(e.target.value)}
                    placeholder="Email (optional)"
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <input
                    type="text"
                    value={contactOrg}
                    onChange={(e) => setContactOrg(e.target.value)}
                    placeholder="Company / Organization (optional)"
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <button
                    type="button"
                    disabled={sending || !contactName.trim() || !contactPhone.trim()}
                    onClick={async () => {
                      await onSend({
                        text: '',
                        attachment: {
                          type: 'contact',
                          name: contactName.trim(),
                          phone: contactPhone.trim(),
                          email: contactEmail.trim() || undefined,
                          org: contactOrg.trim() || undefined,
                        },
                        replyTo: replyingTo,
                      })
                      setAttachModal('none')
                      setContactName('')
                      setContactPhone('')
                      setContactEmail('')
                      setContactOrg('')
                    }}
                    className="w-full h-10 rounded-xl bg-[#00A884] hover:bg-[#06CF9C] text-[#0B141A] text-xs font-black cursor-pointer disabled:opacity-40"
                  >
                    Send Contact
                  </button>
                </>
              )}

              {attachModal === 'poll' && (
                <>
                  <input
                    type="text"
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Ask a question..."
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold text-[#8696A0]">
                      Options (up to 3 send as quick buttons; 4–5 send as list)
                    </p>
                    {pollOptions.map((opt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) =>
                            setPollOptions((prev) =>
                              prev.map((o, i) => (i === idx ? e.target.value : o))
                            )
                          }
                          placeholder={`Option ${idx + 1}`}
                          className="flex-1 h-9 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                        />
                        {pollOptions.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setPollOptions((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 text-[#8696A0] hover:text-rose-400 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}
                    {pollOptions.length < 5 && (
                      <button
                        type="button"
                        onClick={() => setPollOptions((prev) => [...prev, ''])}
                        className="text-xs font-semibold text-[#00A884] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add option
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={
                      sending ||
                      !pollQuestion.trim() ||
                      pollOptions.filter((o) => o.trim()).length < 2
                    }
                    onClick={async () => {
                      await onSend({
                        text: '',
                        attachment: {
                          type: 'poll',
                          question: pollQuestion.trim(),
                          options: pollOptions.map((o) => o.trim()).filter(Boolean),
                        },
                        replyTo: replyingTo,
                      })
                      setAttachModal('none')
                      setPollQuestion('')
                      setPollOptions(['', ''])
                    }}
                    className="w-full h-10 rounded-xl bg-[#00A884] hover:bg-[#06CF9C] text-[#0B141A] text-xs font-black cursor-pointer disabled:opacity-40"
                  >
                    Send Poll
                  </button>
                </>
              )}

              {attachModal === 'event' && (
                <>
                  <input
                    type="text"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="Event title * (e.g. Property Viewing)"
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={eventDate}
                      onChange={(e) => setEventDate(e.target.value)}
                      className="h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white focus:outline-none focus:border-[#00A884] select-text"
                    />
                    <input
                      type="time"
                      value={eventTime}
                      onChange={(e) => setEventTime(e.target.value)}
                      className="h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white focus:outline-none focus:border-[#00A884] select-text"
                    />
                  </div>
                  <input
                    type="text"
                    value={eventLocation}
                    onChange={(e) => setEventLocation(e.target.value)}
                    placeholder="Location or meeting link"
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <textarea
                    rows={2}
                    value={eventDesc}
                    onChange={(e) => setEventDesc(e.target.value)}
                    placeholder="Details / notes (optional)"
                    className="w-full p-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text resize-none"
                  />
                  <button
                    type="button"
                    disabled={sending || !eventTitle.trim() || !eventDate}
                    onClick={async () => {
                      await onSend({
                        text: '',
                        attachment: {
                          type: 'event',
                          title: eventTitle.trim(),
                          date: eventDate,
                          time: eventTime || undefined,
                          location: eventLocation.trim() || undefined,
                          description: eventDesc.trim() || undefined,
                        },
                        replyTo: replyingTo,
                      })
                      setAttachModal('none')
                      setEventTitle('')
                      setEventDate('')
                      setEventTime('')
                      setEventLocation('')
                      setEventDesc('')
                    }}
                    className="w-full h-10 rounded-xl bg-[#00A884] hover:bg-[#06CF9C] text-[#0B141A] text-xs font-black cursor-pointer disabled:opacity-40"
                  >
                    Send Event
                  </button>
                </>
              )}

              {attachModal === 'catalogue' && (
                <>
                  <input
                    type="text"
                    value={catTitle}
                    onChange={(e) => setCatTitle(e.target.value)}
                    placeholder="Item / Property / Service title *"
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <input
                    type="text"
                    value={catPrice}
                    onChange={(e) => setCatPrice(e.target.value)}
                    placeholder="Price (e.g. KES 85,000)"
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <textarea
                    rows={2}
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    placeholder="Short description (optional)"
                    className="w-full p-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text resize-none"
                  />
                  <input
                    type="url"
                    value={catUrl}
                    onChange={(e) => setCatUrl(e.target.value)}
                    placeholder="Link URL (optional)"
                    className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] focus:outline-none focus:border-[#00A884] select-text"
                  />
                  <button
                    type="button"
                    disabled={sending || !catTitle.trim()}
                    onClick={async () => {
                      await onSend({
                        text: '',
                        attachment: {
                          type: 'catalogue',
                          title: catTitle.trim(),
                          price: catPrice.trim() || undefined,
                          description: catDesc.trim() || undefined,
                          url: catUrl.trim() || undefined,
                        },
                        replyTo: replyingTo,
                      })
                      setAttachModal('none')
                      setCatTitle('')
                      setCatPrice('')
                      setCatDesc('')
                      setCatUrl('')
                    }}
                    className="w-full h-10 rounded-xl bg-[#00A884] hover:bg-[#06CF9C] text-[#0B141A] text-xs font-black cursor-pointer disabled:opacity-40"
                  >
                    Send Catalogue Item
                  </button>
                </>
              )}

              {attachModal === 'quick_reply' && (
                <div className="space-y-2.5">
                  {quickReplies.map((qr) => (
                    <div
                      key={qr.id}
                      className="rounded-xl bg-[#1F2C34] border border-white/10 p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-[#F5B700]">
                          {qr.shortcut}
                          <span className="text-[#8696A0] font-normal ml-1.5">{qr.title}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            saveQuickReplies(quickReplies.filter((x) => x.id !== qr.id))
                          }
                          className="text-[#8696A0] hover:text-rose-400 cursor-pointer"
                          title="Delete quick reply"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-xs text-[#E9EDEF] leading-relaxed">{qr.text}</p>
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            onTextChange(text ? `${text} ${qr.text}` : qr.text)
                            setAttachModal('none')
                            textareaRef.current?.focus()
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white cursor-pointer"
                        >
                          Insert
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setAttachModal('none')
                            await onSend({ text: qr.text, replyTo: replyingTo })
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#00A884] hover:bg-[#06CF9C] text-[11px] font-bold text-[#0B141A] cursor-pointer"
                        >
                          Send Now
                        </button>
                      </div>
                    </div>
                  ))}

                  {addingQr ? (
                    <div className="rounded-xl bg-[#0B141A] border border-white/10 p-3 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={newQrShortcut}
                          onChange={(e) => setNewQrShortcut(e.target.value)}
                          placeholder="/shortcut"
                          className="h-9 px-2.5 rounded-lg bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] select-text"
                        />
                        <input
                          type="text"
                          value={newQrTitle}
                          onChange={(e) => setNewQrTitle(e.target.value)}
                          placeholder="Label"
                          className="h-9 px-2.5 rounded-lg bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] select-text"
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={newQrText}
                        onChange={(e) => setNewQrText(e.target.value)}
                        placeholder="Quick reply message..."
                        className="w-full p-2.5 rounded-lg bg-[#1F2C34] border border-white/10 text-xs text-white placeholder-[#8696A0] resize-none select-text"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAddingQr(false)}
                          className="px-3 py-1.5 rounded-lg text-xs text-[#8696A0] hover:text-white cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={handleAddQuickReply}
                          className="px-3 py-1.5 rounded-lg bg-[#00A884] text-[#0B141A] text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Save
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingQr(true)}
                      className="w-full py-2.5 rounded-xl border border-dashed border-white/20 text-xs font-semibold text-[#00A884] hover:bg-white/[0.04] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" /> Add Quick Reply
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Screenshot 3: Full-Screen Camera Modal */}
      {cameraOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black flex flex-col justify-between"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Top bar: X & Flash */}
          <div className="flex items-center justify-between p-4 z-10">
            <button
              type="button"
              onClick={closeCamera}
              className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              aria-label="Close camera"
            >
              <X className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={toggleFlash}
              className="h-10 w-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              aria-label="Toggle flash"
            >
              {cameraFlash ? (
                <Zap className="w-5 h-5 text-amber-300" />
              ) : (
                <ZapOff className="w-5 h-5" />
              )}
            </button>
          </div>

          {/* Live Viewfinder OR Captured Preview */}
          <div className="flex-1 flex items-center justify-center relative overflow-hidden">
            {capturedMedia ? (
              capturedMedia.kind === 'image' ? (
                <img
                  src={capturedMedia.previewUrl}
                  alt="Captured"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <video
                  src={capturedMedia.previewUrl}
                  controls
                  autoPlay
                  playsInline
                  className="max-h-full max-w-full object-contain"
                />
              )
            ) : cameraError ? (
              <div className="px-6 text-center space-y-3 max-w-sm">
                <Camera className="w-10 h-10 text-slate-500 mx-auto" />
                <p className="text-xs text-slate-300 leading-relaxed">{cameraError}</p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => nativeCaptureRef.current?.click()}
                    className="px-4 py-2 rounded-full bg-[#00A884] text-[#0B141A] text-xs font-bold cursor-pointer"
                  >
                    Use Device Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      closeCamera()
                      galleryInputRef.current?.click()
                    }}
                    className="px-4 py-2 rounded-full bg-white/15 text-white text-xs font-bold cursor-pointer"
                  >
                    Open Gallery
                  </button>
                </div>
              </div>
            ) : (
              <video
                ref={videoRef}
                playsInline
                muted
                className={`w-full h-full object-cover ${
                  cameraMode === 'video_note' ? 'rounded-full max-w-[300px] max-h-[300px] border-4 border-white/40' : ''
                }`}
              />
            )}
          </div>

          {/* Bottom Controls */}
          {capturedMedia ? (
            <div className="p-4 bg-black/85 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  URL.revokeObjectURL(capturedMedia.previewUrl)
                  setCapturedMedia(null)
                  setCaptureCaption('')
                  startCameraStream(cameraFacing, cameraMode !== 'photo')
                }}
                className="h-11 px-4 rounded-full bg-white/15 text-white text-xs font-bold cursor-pointer shrink-0"
              >
                Retake
              </button>
              <input
                type="text"
                value={captureCaption}
                onChange={(e) => setCaptureCaption(e.target.value)}
                placeholder="Add a caption..."
                className="flex-1 h-11 px-4 rounded-full bg-[#1F2C34] text-sm text-white placeholder-[#8696A0] focus:outline-none select-text"
              />
              <button
                type="button"
                disabled={uploadingMedia || sending}
                onClick={sendCapturedMedia}
                className="h-11 w-11 rounded-full bg-[#00A884] hover:bg-[#06CF9C] text-[#0B141A] flex items-center justify-center cursor-pointer shrink-0 disabled:opacity-40"
              >
                {uploadingMedia || sending ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </button>
            </div>
          ) : (
            <div className="px-6 pb-7 pt-4 bg-gradient-to-t from-black via-black/90 to-transparent space-y-5">
              <div className="flex items-center justify-between max-w-sm mx-auto">
                <button
                  type="button"
                  onClick={() => {
                    closeCamera()
                    galleryInputRef.current?.click()
                  }}
                  className="h-12 w-12 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
                  aria-label="Pick from gallery"
                >
                  <ImageIcon className="w-5 h-5" />
                </button>

                {/* Big circular shutter button matching Screenshot 3 */}
                <button
                  type="button"
                  onClick={handleShutter}
                  className="h-[74px] w-[74px] rounded-full border-4 border-white flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
                  aria-label={cameraMode === 'photo' ? 'Take photo' : cameraRecording ? 'Stop recording' : 'Start recording'}
                >
                  <span
                    className={`transition-all ${
                      cameraRecording
                        ? 'w-7 h-7 rounded-md bg-red-500'
                        : cameraMode === 'photo'
                        ? 'w-[58px] h-[58px] rounded-full bg-white'
                        : 'w-[58px] h-[58px] rounded-full bg-red-500'
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={switchCameraFacing}
                  className="h-12 w-12 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
                  aria-label="Flip camera"
                >
                  <RefreshCw className="w-5 h-5" />
                </button>
              </div>

              {/* Mode Pills: Video | Photo | Video note */}
              <div className="flex items-center justify-center gap-3">
                {(
                  [
                    { id: 'video', label: 'Video' },
                    { id: 'photo', label: 'Photo' },
                    { id: 'video_note', label: 'Video note' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => switchCameraMode(m.id)}
                    className={`px-4 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      cameraMode === m.id
                        ? 'bg-[#1F2C34] text-white'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
