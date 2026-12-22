import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { DEFAULT_OG_IMAGE, absoluteUrl } from '@/lib/site-config'

export const dynamic = 'force-dynamic'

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

function normalizeSource(raw: string): string {
  const clean = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 40)
  if (!clean) return 'website'
  return SOURCE_ALIAS_MAP[clean] || clean
}

function resolveFunnel(rawFunnel: string): {
  canonicalFunnel: 'signup' | 'consultation' | 'audit'
  path: string
  title: string
  description: string
} | null {
  const clean = rawFunnel.toLowerCase().trim()
  if (clean === 'signup' || clean === 'sign-up') {
    return {
      canonicalFunnel: 'signup',
      path: '/signup',
      title: 'Sign Up | Cillah Client & Admin Portal',
      description:
        'Create your Cillah account to access autonomous AI inboxes, lead qualification workflows, and CRM pipeline automation.',
    }
  }
  if (
    clean === 'consultation' ||
    clean === 'consult' ||
    clean === 'book-consultation' ||
    clean === 'book'
  ) {
    return {
      canonicalFunnel: 'consultation',
      path: '/book-consultation',
      title: 'Book a Consultation | Cillah',
      description:
        'Schedule a one-on-one consultation with Cillah to map out custom web applications, autonomous WhatsApp/Instagram AI agents, and automated operations for your business.',
    }
  }
  if (clean === 'audit' || clean === 'free-audit') {
    return {
      canonicalFunnel: 'audit',
      path: '/audit',
      title: 'Free AI Automation Audit | Cillah',
      description:
        'Take our 2-minute AI automation audit to uncover lead leaks, follow-up gaps, and custom automation opportunities for your business.',
    }
  }
  return null
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ source: string; funnel: string }>
}): Promise<Metadata> {
  const { source, funnel } = await params
  const resolved = resolveFunnel(funnel)
  if (!resolved) {
    return { title: 'Not Found' }
  }

  const cleanSource = normalizeSource(source)
  const selfUrl = absoluteUrl(`/go/${cleanSource}/${resolved.canonicalFunnel}`)

  return {
    title: resolved.title,
    description: resolved.description,
    robots: {
      index: false,
      follow: false,
    },
    alternates: {
      canonical: selfUrl,
    },
    openGraph: {
      title: resolved.title,
      description: resolved.description,
      url: selfUrl,
      type: 'website',
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title: resolved.title,
      description: resolved.description,
      images: [DEFAULT_OG_IMAGE],
    },
  }
}

export default async function GoAttributionPage({
  params,
  searchParams,
}: {
  params: Promise<{ source: string; funnel: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { source, funnel } = await params
  const sp = (await searchParams) || {}
  const resolved = resolveFunnel(funnel)
  if (!resolved) {
    notFound()
  }

  const cleanSource = normalizeSource(source)
  const forwardParams = new URLSearchParams()
  forwardParams.set('src', cleanSource)
  for (const key of ['thread', 'name', 'biz', 'company', 'service', 'bottlenecks', 'phone', 'email']) {
    const raw = sp[key]
    const val = Array.isArray(raw) ? raw[0] : raw
    if (typeof val === 'string' && val.trim()) {
      forwardParams.set(key, val.trim().slice(0, 200))
    }
  }
  const targetUrl = `${resolved.path}?${forwardParams.toString()}`

  const hdrs = await headers()
  const ua = hdrs.get('user-agent') || ''
  const isPreviewBot =
    /LinkedInBot|facebookexternalhit|Facebot|Twitterbot|WhatsApp|Slackbot|TelegramBot|Discordbot|Pinterest|Embedly|SkypeUriPreview/i.test(
      ua
    )

  if (!isPreviewBot) {
    redirect(targetUrl)
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 text-white p-6">
      <div className="max-w-md text-center space-y-4">
        <h1 className="text-xl font-bold">{resolved.title}</h1>
        <p className="text-sm text-slate-300">{resolved.description}</p>
        <a
          href={targetUrl}
          className="inline-block px-5 py-2.5 rounded-xl bg-[#C9A66B] text-slate-950 font-bold text-sm"
        >
          Continue to Cillah
        </a>
      </div>
    </main>
  )
}
