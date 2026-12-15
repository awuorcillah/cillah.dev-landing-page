'use client'

const ATTRIBUTION_STORAGE_KEY = 'cillah_attribution_src'

const SOURCE_ALIAS_MAP: Record<string, string> = {
  ig: 'instagram',
  insta: 'instagram',
  instagram: 'instagram',
  fb: 'facebook',
  meta: 'facebook',
  facebook: 'facebook',
  yt: 'youtube',
  youtube: 'youtube',
  tt: 'tiktok',
  tiktok: 'tiktok',
  li: 'linkedin',
  linkedin: 'linkedin',
  wa: 'whatsapp',
  whatsapp: 'whatsapp',
  email: 'email',
  outreach: 'outreach',
}

function normalizeSourceSlug(raw: string): string {
  const clean = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 40)
  if (!clean) return ''
  return SOURCE_ALIAS_MAP[clean] || clean
}

function detectReferrerSource(): string {
  if (typeof document === 'undefined' || !document.referrer) return ''
  const ref = document.referrer.toLowerCase()
  if (ref.includes('instagram.com')) return 'instagram'
  if (ref.includes('linkedin.com')) return 'linkedin'
  if (ref.includes('facebook.com') || ref.includes('fb.com') || ref.includes('l.facebook.com')) {
    return 'facebook'
  }
  if (ref.includes('youtube.com') || ref.includes('youtu.be')) return 'youtube'
  if (ref.includes('tiktok.com')) return 'tiktok'
  if (ref.includes('whatsapp.com') || ref.includes('wa.me')) return 'whatsapp'
  return ''
}

export function resolveAttributionSource(
  search?: string | URLSearchParams | null
): string {
  let explicit = ''

  if (search) {
    try {
      const params =
        typeof search === 'string' ? new URLSearchParams(search) : search
      const raw =
        params.get('src') ||
        params.get('utm_source') ||
        params.get('ref') ||
        ''
      explicit = normalizeSourceSlug(raw)
    } catch {
      // ignore malformed search string
    }
  } else if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search)
      const raw =
        params.get('src') ||
        params.get('utm_source') ||
        params.get('ref') ||
        ''
      explicit = normalizeSourceSlug(raw)
    } catch {
      // ignore
    }
  }

  if (explicit) {
    try {
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, explicit)
      }
    } catch {}
    return explicit
  }

  if (typeof window !== 'undefined') {
    try {
      const stored = window.sessionStorage.getItem(ATTRIBUTION_STORAGE_KEY)
      if (stored) return normalizeSourceSlug(stored) || 'website'
    } catch {}

    const fromRef = detectReferrerSource()
    if (fromRef) {
      try {
        window.sessionStorage.setItem(ATTRIBUTION_STORAGE_KEY, fromRef)
      } catch {}
      return fromRef
    }
  }

  return 'website'
}

export function trackCampaignClick(
  funnel: 'book_consultation' | 'saas_signup',
  source: string
): void {
  if (typeof window === 'undefined') return
  const cleanSource = normalizeSourceSlug(source) || 'website'
  const dedupKey = `cillah_click_logged:${funnel}:${cleanSource}`

  try {
    if (window.sessionStorage.getItem(dedupKey)) return
    window.sessionStorage.setItem(dedupKey, '1')
  } catch {}

  const destinationUrl = `${window.location.pathname}${window.location.search}`

  fetch('/api/marketing/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({
      event: 'click',
      funnel,
      source: cleanSource,
      destination_url: destinationUrl,
    }),
  }).catch(() => {})
}

export function trackAttributedLead(payload: {
  funnel: 'book_consultation' | 'saas_signup'
  source: string
  fullName: string
  email: string
  phone?: string
  companyName?: string
  estimatedValue?: number
  note?: string
}): void {
  if (typeof window === 'undefined') return
  const cleanSource = normalizeSourceSlug(payload.source) || 'website'
  if (!payload.email?.trim()) return

  fetch('/api/marketing/track', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    keepalive: true,
    body: JSON.stringify({
      event: 'lead',
      ...payload,
      source: cleanSource,
    }),
  }).catch(() => {})
}
