import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import { decryptToken } from '@/lib/social-crypto'

export const maxDuration = 60

const askRequestSchema = z.object({
  organization_slug: z.string().trim().min(1).default('cillah-dev'),
  question: z.string().trim().min(1, 'Please ask a question.').max(4000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      })
    )
    .max(20)
    .optional()
    .default([]),
  insights_snapshot: z.record(z.any()).optional().default({}),
})

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json()
    const parsed = askRequestSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid request.' },
        { status: 400 }
      )
    }

    const input = parsed.data
    const orgSlug = input.organization_slug.toLowerCase().trim()
    const { context, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json(
        { error: 'Server service role configuration is required.' },
        { status: 500 }
      )
    }

    const { data: settingsRow } = await db
      .from('marketing_org_ai_settings')
      .select('openai_api_key_enc, model_name, brand_system_prompt')
      .eq('organization_slug', orgSlug)
      .maybeSingle()

    const openAiKey = decryptToken(settingsRow?.openai_api_key_enc)
    if (!openAiKey) {
      return NextResponse.json(
        {
          code: 'OPENAI_KEY_MISSING',
          error:
            'No OpenAI API key is connected for this organization yet. Ask your Admin to paste an OpenAI key in AI Studio Settings.',
        },
        { status: 400 }
      )
    }

    const snapshotJson = JSON.stringify(input.insights_snapshot || {}, null, 2).slice(0, 14000)

    const systemLines = [
      'You are Cillah Insights Analyst — a plain-English business and marketing performance advisor embedded directly inside the user’s Insights & Analytics dashboard.',
      'Your job is to answer the user’s exact questions using ONLY the live dashboard data provided in LIVE_INSIGHTS_DATA below.',
      '',
      'STRICT RULES:',
      '1. Ground every number, channel comparison, and post reference strictly in LIVE_INSIGHTS_DATA. Never invent or guess metrics that are not in the snapshot.',
      '2. Explain everything in simple, clear, jargon-free business English (easy enough for a non-technical business owner or a 10-year-old to follow).',
      '3. Be honest when a metric is 0 or missing (e.g., if a channel has 0 leads so far, say so clearly and explain what the available data like views, shares, or messaging conversations shows).',
      '4. When the user asks which post performed best, cite the exact post title/caption and its Views / Shares / Saves / Likes from recentContent.',
      '5. Keep answers concise, structured with short bullets, and end with 1 clear, practical next action when helpful.',
      '',
      'LIVE_INSIGHTS_DATA (currently displayed on the user’s screen):',
      snapshotJson,
    ]

    if (settingsRow?.brand_system_prompt?.trim()) {
      systemLines.push('', 'ORGANIZATION CONTEXT:', settingsRow.brand_system_prompt.trim())
    }

    const messages = [
      { role: 'system' as const, content: systemLines.join('\n') },
      ...input.history.slice(-10).map((m) => ({
        role: m.role,
        content: m.content.slice(0, 3000),
      })),
      { role: 'user' as const, content: input.question },
    ]

    const openAiRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${openAiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: settingsRow?.model_name || 'gpt-4o-mini',
        temperature: 0.4,
        messages,
      }),
    })

    const openAiJson = await openAiRes.json().catch(() => ({}))
    if (!openAiRes.ok) {
      const apiMsg = String(openAiJson?.error?.message || '')
      let friendly = apiMsg || `OpenAI request failed (HTTP ${openAiRes.status}).`
      if (openAiRes.status === 401) {
        friendly = 'Your organization’s OpenAI API key was rejected. Please update it in AI Studio Settings.'
      } else if (openAiRes.status === 429) {
        friendly = 'OpenAI quota or billing limit reached for this organization’s key.'
      }
      return NextResponse.json(
        { error: friendly },
        { status: openAiRes.status >= 400 && openAiRes.status < 500 ? openAiRes.status : 502 }
      )
    }

    const reply = String(openAiJson?.choices?.[0]?.message?.content || '').trim()
    return NextResponse.json({
      reply: reply || 'I could not generate an answer right now. Please try again.',
    })
  } catch (err: any) {
    console.error('[Insights Ask AI Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to analyze insights with AI.' },
      { status: 500 }
    )
  }
}
