import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import { encryptToken } from '@/lib/social-crypto'
import { getActiveTikTokMcpConnection } from '@/lib/tiktok-mcp'

const ALLOWED_TEXT_MODELS = ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini', 'gpt-4.1'] as const
const ALLOWED_IMAGE_MODELS = ['gpt-image-1', 'dall-e-3'] as const

const saveSettingsSchema = z.object({
  organization_slug: z.string().trim().min(1).default('cillah-dev'),
  openai_api_key: z.string().trim().optional(),
  model_name: z.enum(ALLOWED_TEXT_MODELS).optional(),
  image_model: z.enum(ALLOWED_IMAGE_MODELS).optional(),
  brand_system_prompt: z.string().max(4000).optional(),
})

export async function GET(request: NextRequest) {
  try {
    const orgSlug = (request.nextUrl.searchParams.get('org') || 'cillah-dev').toLowerCase().trim()
    const { context, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json(
        { error: 'SUPABASE_SERVICE_ROLE_KEY is required for AI settings.' },
        { status: 500 }
      )
    }

    const { data, error: dbErr } = await db
      .from('marketing_org_ai_settings')
      .select('organization_slug, openai_key_last4, model_name, image_model, brand_system_prompt, updated_by, updated_at')
      .eq('organization_slug', orgSlug)
      .maybeSingle()

    if (dbErr) {
      return NextResponse.json({ error: dbErr.message }, { status: 500 })
    }

    const canManageAiSettings = Boolean(context.permissions.canManageRoles || context.isPlatformAdmin)
    const mcpConn = await getActiveTikTokMcpConnection(db, orgSlug).catch(() => null)

    return NextResponse.json({
      configured: Boolean(data?.openai_key_last4),
      keyLast4: data?.openai_key_last4 || null,
      modelName: data?.model_name || 'gpt-4o-mini',
      imageModel: data?.image_model || 'gpt-image-1',
      brandSystemPrompt: data?.brand_system_prompt || '',
      updatedBy: data?.updated_by || null,
      updatedAt: data?.updated_at || null,
      canManageAiSettings,
      tiktokMcpConnected: Boolean(mcpConn),
      tiktokMcpAccountName: mcpConn?.account_name || null,
      tiktokMcpToolCount: Number(mcpConn?.metadata?.mcp_tool_count || 0),
    })
  } catch (err: any) {
    console.error('[Marketing AI Settings GET Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to load AI settings.' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json()
    const parsed = saveSettingsSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid AI settings payload.' },
        { status: 400 }
      )
    }

    const input = parsed.data
    const orgSlug = input.organization_slug.toLowerCase().trim()
    const { context, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const canManageAiSettings = Boolean(context.permissions.canManageRoles || context.isPlatformAdmin)
    if (!canManageAiSettings) {
      return NextResponse.json(
        { error: 'Only Organization or Marketing Admins can manage the OpenAI API key and brand prompt.' },
        { status: 403 }
      )
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json(
        { error: 'SUPABASE_SERVICE_ROLE_KEY is required to encrypt and store OpenAI keys.' },
        { status: 500 }
      )
    }

    const { data: existing } = await db
      .from('marketing_org_ai_settings')
      .select('openai_api_key_enc, openai_key_last4, model_name, image_model, brand_system_prompt')
      .eq('organization_slug', orgSlug)
      .maybeSingle()

    let nextKeyEnc = existing?.openai_api_key_enc || null
    let nextKeyLast4 = existing?.openai_key_last4 || null

    if (input.openai_api_key && input.openai_api_key.length > 0) {
      if (!input.openai_api_key.startsWith('sk-') || input.openai_api_key.length < 20) {
        return NextResponse.json(
          { error: 'Please paste a valid OpenAI API key starting with "sk-".' },
          { status: 400 }
        )
      }
      nextKeyEnc = encryptToken(input.openai_api_key)
      nextKeyLast4 = input.openai_api_key.slice(-4)
    }

    const nowIso = new Date().toISOString()
    const upsertRow = {
      organization_slug: orgSlug,
      openai_api_key_enc: nextKeyEnc,
      openai_key_last4: nextKeyLast4,
      model_name: input.model_name || existing?.model_name || 'gpt-4o-mini',
      image_model: input.image_model || existing?.image_model || 'gpt-image-1',
      brand_system_prompt:
        input.brand_system_prompt !== undefined
          ? input.brand_system_prompt.trim()
          : existing?.brand_system_prompt || '',
      updated_by: context.email,
      updated_at: nowIso,
    }

    const { data: saved, error: upsertErr } = await db
      .from('marketing_org_ai_settings')
      .upsert(upsertRow, { onConflict: 'organization_slug' })
      .select('organization_slug, openai_key_last4, model_name, image_model, brand_system_prompt, updated_by, updated_at')
      .single()

    if (upsertErr) {
      return NextResponse.json({ error: upsertErr.message }, { status: 500 })
    }

    return NextResponse.json({
      configured: Boolean(saved?.openai_key_last4),
      keyLast4: saved?.openai_key_last4 || null,
      modelName: saved?.model_name || 'gpt-4o-mini',
      imageModel: saved?.image_model || 'gpt-image-1',
      brandSystemPrompt: saved?.brand_system_prompt || '',
      updatedBy: saved?.updated_by || null,
      updatedAt: saved?.updated_at || null,
      canManageAiSettings: true,
    })
  } catch (err: any) {
    console.error('[Marketing AI Settings POST Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to save AI settings.' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const orgSlug = (request.nextUrl.searchParams.get('org') || 'cillah-dev').toLowerCase().trim()
    const { context, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const canManageAiSettings = Boolean(context.permissions.canManageRoles || context.isPlatformAdmin)
    if (!canManageAiSettings) {
      return NextResponse.json(
        { error: 'Only Organization or Marketing Admins can remove the OpenAI API key.' },
        { status: 403 }
      )
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json({ error: 'Service role key unavailable.' }, { status: 500 })
    }

    const { error: updateErr } = await db
      .from('marketing_org_ai_settings')
      .update({
        openai_api_key_enc: null,
        openai_key_last4: null,
        updated_by: context.email,
        updated_at: new Date().toISOString(),
      })
      .eq('organization_slug', orgSlug)

    if (updateErr) {
      return NextResponse.json({ error: updateErr.message }, { status: 500 })
    }

    return NextResponse.json({ configured: false, keyLast4: null })
  } catch (err: any) {
    console.error('[Marketing AI Settings DELETE Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to remove OpenAI API key.' },
      { status: 500 }
    )
  }
}
