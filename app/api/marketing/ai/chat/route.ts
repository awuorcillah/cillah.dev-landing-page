import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import { decryptToken } from '@/lib/social-crypto'
import { getChannelConfig } from '@/lib/marketing-config'
import {
  getActiveTikTokMcpConnection,
  refreshTikTokMcpAccessToken,
  runOpenAiChatWithTikTokMcp,
} from '@/lib/tiktok-mcp'

export const maxDuration = 60

const chatRequestSchema = z.object({
  organization_slug: z.string().trim().min(1).default('cillah-dev'),
  conversation_id: z.string().uuid().nullable().optional(),
  message: z.string().trim().min(1, 'Please enter a message or prompt.').max(6000),
  composer_context: z
    .object({
      selected_channels: z.array(z.string()).optional().default([]),
      title: z.string().optional().default(''),
      caption: z.string().optional().default(''),
      hashtags: z.string().optional().default(''),
      first_comment: z.string().optional().default(''),
      has_video: z.boolean().optional().default(false),
      media_count: z.number().optional().default(0),
    })
    .optional(),
})

function normalizeDraftPayload(raw: any) {
  if (!raw || typeof raw !== 'object') return null
  const cleanStr = (v: unknown, max: number) =>
    typeof v === 'string' && v.trim().length > 0 ? v.trim().slice(0, max) : null

  const draft = {
    title: cleanStr(raw.title, 220),
    caption: cleanStr(raw.caption, 20000),
    hashtags: cleanStr(raw.hashtags, 1000),
    first_comment: cleanStr(raw.first_comment, 2200),
    thumbnail_prompt: cleanStr(raw.thumbnail_prompt, 1500),
  }

  const hasAnyField = Object.values(draft).some(Boolean)
  return hasAnyField ? draft : null
}

function buildSystemPrompt(
  composerContext: z.infer<typeof chatRequestSchema>['composer_context'],
  brandSystemPrompt: string
): string {
  const channelLabels = (composerContext?.selected_channels || [])
    .map((id) => getChannelConfig(id)?.label || id)
    .join(', ')

  const lines: string[] = [
    'You are Cillah AI Marketing Studio — an expert social media strategist, copywriter, and creative director built directly inside the user’s Marketing Post Composer.',
    'Help the user brainstorm ideas, refine hooks, write high-converting captions, choose targeted hashtags, suggest a first comment, and craft thumbnail image prompts.',
    '',
    'CURRENT COMPOSER CONTEXT:',
    `- Selected publishing channels: ${channelLabels || 'None selected yet (general multi-channel)'}`,
    `- Video attached: ${composerContext?.has_video ? 'Yes' : 'No'} | Total media attachments: ${composerContext?.media_count ?? 0}`,
    `- Current draft title: ${composerContext?.title?.trim() || '(empty)'}`,
    `- Current draft caption: ${composerContext?.caption?.trim() ? composerContext.caption.trim().slice(0, 600) : '(empty)'}`,
    `- Current hashtags: ${composerContext?.hashtags?.trim() || '(empty)'}`,
    `- Current first comment: ${composerContext?.first_comment?.trim() || '(empty)'}`,
    '',
    'OUTPUT FORMAT (STRICT JSON ONLY):',
    'Always respond with a single valid JSON object with exactly two keys:',
    '{',
    '  "reply": "Your friendly, clear conversational response to the user (explain choices, ask follow-ups, or offer variations).",',
    '  "draft": {',
    '    "title": "Short punchy post headline/video title (or null if just brainstorming without proposing post copy)",',
    '    "caption": "Ready-to-post caption tailored to the selected channels (or null)",',
    '    "hashtags": "Space-separated hashtags starting with # (or null)",',
    '    "first_comment": "Engaging conversation-starter first comment or CTA (or null)",',
    '    "thumbnail_prompt": "Vivid visual prompt for generating a custom cover/thumbnail image (no gibberish text; describe subject, lighting, framing, colors) (or null)"',
    '  } | null',
    '}',
    '',
    'RULES:',
    '- Whenever the user asks for a caption, post idea, rewrite, hashtags, or thumbnail idea, populate "draft" with ready-to-apply values so they can click "Approve & Apply to Post" in one click.',
    '- Keep captions natural, human, and respectful of platform limits (e.g., Instagram/TikTok <= 2200 chars, LinkedIn <= 3000 chars, WhatsApp Status <= 700 chars when selected).',
    '- If the user is only asking a quick question with no post copy requested, you may set "draft" to null.',
  ]

  if (brandSystemPrompt.trim()) {
    lines.push('', 'ORGANIZATION BRAND VOICE & CUSTOM SYSTEM INSTRUCTIONS:', brandSystemPrompt.trim())
  }

  return lines.join('\n')
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json()
    const parsed = chatRequestSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid chat request.' },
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
        { error: 'Server service role configuration is required for AI Studio.' },
        { status: 500 }
      )
    }

    // 1. Load & decrypt organization's OpenAI API key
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
            'No OpenAI API key is connected for this organization yet. Ask your Organization Admin to paste their OpenAI key in AI Studio Settings or Organization Settings.',
        },
        { status: 400 }
      )
    }

    // 2. Ensure conversation exists & belongs strictly to (orgSlug, context.userId)
    let conversation: any = null
    if (input.conversation_id) {
      const { data: existingConv } = await db
        .from('marketing_ai_conversations')
        .select('id, organization_slug, user_id, title, created_at, updated_at')
        .eq('id', input.conversation_id)
        .eq('organization_slug', orgSlug)
        .eq('user_id', context.userId)
        .maybeSingle()

      if (!existingConv) {
        return NextResponse.json(
          { error: 'Conversation not found or belongs to another user.' },
          { status: 404 }
        )
      }
      conversation = existingConv
    } else {
      const autoTitle =
        input.message.replace(/\s+/g, ' ').slice(0, 58) +
        (input.message.length > 58 ? '…' : '')
      const nowIso = new Date().toISOString()
      const { data: createdConv, error: convErr } = await db
        .from('marketing_ai_conversations')
        .insert({
          organization_slug: orgSlug,
          user_id: context.userId,
          user_email: context.email,
          title: autoTitle || 'New Marketing Idea',
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select('id, organization_slug, user_id, title, created_at, updated_at')
        .single()

      if (convErr || !createdConv) {
        return NextResponse.json(
          { error: convErr?.message || 'Could not start AI conversation.' },
          { status: 500 }
        )
      }
      conversation = createdConv
    }

    // 3. Save user message
    const userNow = new Date().toISOString()
    const { data: userMessage, error: userMsgErr } = await db
      .from('marketing_ai_messages')
      .insert({
        conversation_id: conversation.id,
        organization_slug: orgSlug,
        user_id: context.userId,
        role: 'user',
        content: input.message,
        created_at: userNow,
      })
      .select('id, conversation_id, role, content, draft_payload, applied_at, created_at')
      .single()

    if (userMsgErr || !userMessage) {
      return NextResponse.json(
        { error: userMsgErr?.message || 'Failed to save message.' },
        { status: 500 }
      )
    }

    // 4. Load recent history for this private conversation
    const { data: historyRows } = await db
      .from('marketing_ai_messages')
      .select('role, content, draft_payload')
      .eq('conversation_id', conversation.id)
      .eq('user_id', context.userId)
      .order('created_at', { ascending: false })
      .limit(18)

    const orderedHistory = (historyRows || []).reverse().map((m: any) => ({
      role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content:
        m.role === 'assistant' && m.draft_payload
          ? JSON.stringify({ reply: m.content, draft: m.draft_payload })
          : String(m.content || ''),
    }))

    const systemPrompt = buildSystemPrompt(
      input.composer_context,
      String(settingsRow?.brand_system_prompt || '')
    )

    // 5. Call OpenAI Chat Completions (with live TikTok Social MCP research tools when connected)
    const modelName = settingsRow?.model_name || 'gpt-4o-mini'
    const allMessages = [{ role: 'system', content: systemPrompt }, ...orderedHistory]
    let rawText = ''
    let tiktokResearchToolsUsed: string[] = []
    let handledByMcp = false

    const mcpConn = await getActiveTikTokMcpConnection(db, orgSlug).catch(() => null)
    const mcpToken = mcpConn ? await refreshTikTokMcpAccessToken(mcpConn, db).catch(() => null) : null

    if (mcpToken) {
      try {
        const mcpResult = await runOpenAiChatWithTikTokMcp({
          openAiKey,
          model: modelName,
          temperature: 0.75,
          messages: allMessages,
          accessToken: mcpToken,
          finalJsonMode: true,
        })
        if (mcpResult.openAiError) {
          const errStatus = mcpResult.openAiError.status
          let friendly = mcpResult.openAiError.message
          if (errStatus === 401) {
            friendly =
              'Your organization’s OpenAI API key was rejected (Invalid API key). Please update it in AI Studio Settings.'
          } else if (errStatus === 429) {
            friendly =
              'OpenAI quota or billing limit reached for this organization’s key. Check billing/credits in platform.openai.com.'
          }
          return NextResponse.json(
            { error: friendly },
            { status: errStatus >= 400 && errStatus < 500 ? errStatus : 502 }
          )
        }
        rawText = mcpResult.content
        tiktokResearchToolsUsed = mcpResult.toolsUsed
        handledByMcp = true
      } catch (mcpErr) {
        console.warn('[AI Studio TikTok MCP Fallback]:', mcpErr)
      }
    }

    if (!handledByMcp) {
      const openAiRes = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${openAiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: modelName,
          temperature: 0.75,
          response_format: { type: 'json_object' },
          messages: allMessages,
        }),
      })

      const openAiJson = await openAiRes.json().catch(() => ({}))
      if (!openAiRes.ok) {
        const apiMsg = String(openAiJson?.error?.message || '')
        let friendly = apiMsg || `OpenAI request failed (HTTP ${openAiRes.status}).`
        if (openAiRes.status === 401) {
          friendly =
            'Your organization’s OpenAI API key was rejected (Invalid API key). Please update it in AI Studio Settings.'
        } else if (openAiRes.status === 429) {
          friendly =
            'OpenAI quota or billing limit reached for this organization’s key. Check billing/credits in platform.openai.com.'
        }
        return NextResponse.json({ error: friendly }, { status: openAiRes.status >= 400 && openAiRes.status < 500 ? openAiRes.status : 502 })
      }

      rawText = String(openAiJson?.choices?.[0]?.message?.content || '').trim()
    }
    let replyText = rawText || 'Here is an updated idea for your post.'
    let draftPayload: Record<string, any> | null = null

    try {
      const parsedJson = JSON.parse(rawText)
      if (typeof parsedJson?.reply === 'string' && parsedJson.reply.trim()) {
        replyText = parsedJson.reply.trim()
      }
      draftPayload = normalizeDraftPayload(parsedJson?.draft)
    } catch {
      // Fallback to raw text if JSON parsing fails
    }

    const assistantNow = new Date().toISOString()
    const { data: assistantMessage, error: asstErr } = await db
      .from('marketing_ai_messages')
      .insert({
        conversation_id: conversation.id,
        organization_slug: orgSlug,
        user_id: context.userId,
        role: 'assistant',
        content: replyText,
        draft_payload: draftPayload,
        created_at: assistantNow,
      })
      .select('id, conversation_id, role, content, draft_payload, applied_at, created_at')
      .single()

    if (asstErr || !assistantMessage) {
      return NextResponse.json(
        { error: asstErr?.message || 'Failed to save AI reply.' },
        { status: 500 }
      )
    }

    await db
      .from('marketing_ai_conversations')
      .update({ updated_at: assistantNow })
      .eq('id', conversation.id)
      .eq('user_id', context.userId)

    return NextResponse.json({
      conversation: { ...conversation, updated_at: assistantNow },
      userMessage,
      assistantMessage,
      tiktokResearchToolsUsed,
    })
  } catch (err: any) {
    console.error('[Marketing AI Chat Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Unexpected error chatting with AI Studio.' },
      { status: 500 }
    )
  }
}
