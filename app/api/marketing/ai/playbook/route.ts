import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import {
  getOrgOpenAiConfig,
  getOrgPlaybook,
  mergePlaybookConfig,
  PLAYBOOK_TEMPLATES,
  type AiPlaybookConfig,
  type PlaybookTemplateId,
} from '@/lib/ai-agent-playbook'

export async function GET(request: NextRequest) {
  try {
    const orgSlug = (request.nextUrl.searchParams.get('org') || 'cillah-dev').toLowerCase().trim()
    const { context, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json({ error: 'Database service unavailable.' }, { status: 500 })
    }

    const [playbook, openaiCfg, aiSettingsRes, waConnsRes, orgRowRes] = await Promise.all([
      getOrgPlaybook(db, orgSlug),
      getOrgOpenAiConfig(db, orgSlug),
      db
        .from('marketing_org_ai_settings')
        .select('openai_key_last4, model_name')
        .eq('organization_slug', orgSlug)
        .maybeSingle(),
      db
        .from('marketing_social_connections')
        .select('id, account_id, account_name, account_handle, metadata')
        .eq('organization_slug', orgSlug)
        .eq('provider', 'whatsapp')
        .eq('status', 'connected')
        .order('updated_at', { ascending: false }),
      db.from('organizations').select('id').eq('slug', orgSlug).maybeSingle(),
    ])

    let salesReps: Array<{
      id: string
      full_name: string
      email: string
      role: string
      last_assigned_at: string | null
    }> = []

    const orgId =
      orgRowRes.data?.id ||
      (orgSlug === 'cillah-dev' ? 'a1b2c3d4-e5f6-7890-abcd-222222222222' : null)

    if (orgId) {
      const { data: reps } = await db
        .from('staff_members')
        .select('id, full_name, email, role, last_assigned_at')
        .eq('org_id', orgId)
        .eq('is_active', true)
        .ilike('role', '%sales%')
        .order('last_assigned_at', { ascending: true, nullsFirst: true })

      salesReps = (reps || []).map((r: any) => ({
        id: String(r.id),
        full_name: String(r.full_name || r.email),
        email: String(r.email),
        role: String(r.role || 'sales'),
        last_assigned_at: r.last_assigned_at || null,
      }))
    }

    const waList = Array.isArray(waConnsRes.data) ? waConnsRes.data : []
    const primaryWa = waList[0] || null

    return NextResponse.json({
      playbook,
      hasOpenAiKey: Boolean(openaiCfg.apiKey),
      openAiKeySource: openaiCfg.source,
      keyLast4: aiSettingsRes.data?.openai_key_last4 || null,
      modelName: aiSettingsRes.data?.model_name || openaiCfg.model,
      whatsappConnected: Boolean(primaryWa),
      whatsappAccountName: primaryWa?.account_name || primaryWa?.account_handle || null,
      whatsappAiAutoReply: Boolean(primaryWa?.metadata?.ai_auto_reply === true),
      salesReps,
      canEdit: Boolean(
        context.permissions.canPublishDirectly ||
          context.permissions.canManageRoles ||
          context.isPlatformAdmin
      ),
    })
  } catch (err: any) {
    console.error('[AI Playbook GET Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to load AI Agent playbook.' },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const orgSlug = String(body.organization_slug || 'cillah-dev').toLowerCase().trim()
    const { context, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const canEdit = Boolean(
      context.permissions.canPublishDirectly ||
        context.permissions.canManageRoles ||
        context.isPlatformAdmin
    )
    if (!canEdit) {
      return NextResponse.json(
        { error: 'You do not have permission to edit the AI Agent playbook.' },
        { status: 403 }
      )
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json({ error: 'Database service unavailable.' }, { status: 500 })
    }

    const tplId = (
      body.template_id && body.template_id in PLAYBOOK_TEMPLATES
        ? body.template_id
        : 'cillah_agency'
    ) as PlaybookTemplateId
    const baseConfig = PLAYBOOK_TEMPLATES[tplId].config
    const mergedConfig = mergePlaybookConfig(
      baseConfig,
      (body.config || {}) as Partial<AiPlaybookConfig>
    )
    const enabled = Boolean(body.enabled)
    const channels = {
      whatsapp: body.channels?.whatsapp !== false,
      instagram: Boolean(body.channels?.instagram),
      facebook: Boolean(body.channels?.facebook),
      email: Boolean(body.channels?.email),
    }
    const nowIso = new Date().toISOString()

    const { data: saved, error: upsertErr } = await db
      .from('marketing_ai_playbooks')
      .upsert(
        {
          organization_slug: orgSlug,
          enabled,
          channels,
          template_id: tplId,
          config: mergedConfig,
          updated_by: context.email,
          updated_at: nowIso,
        },
        { onConflict: 'organization_slug' }
      )
      .select('*')
      .single()

    if (upsertErr) {
      return NextResponse.json({ error: upsertErr.message }, { status: 500 })
    }

    // Keep WhatsApp connection metadata.ai_auto_reply synced so toggles take effect immediately
    const { data: waRows } = await db
      .from('marketing_social_connections')
      .select('id, metadata')
      .eq('organization_slug', orgSlug)
      .eq('provider', 'whatsapp')
      .eq('status', 'connected')

    for (const row of waRows || []) {
      const nextMeta = {
        ...((row.metadata || {}) as Record<string, any>),
        ai_auto_reply: enabled && channels.whatsapp,
      }
      await db
        .from('marketing_social_connections')
        .update({ metadata: nextMeta, updated_at: nowIso })
        .eq('id', row.id)
    }

    return NextResponse.json({
      playbook: saved,
      whatsappAiAutoReply: enabled && channels.whatsapp,
    })
  } catch (err: any) {
    console.error('[AI Playbook PUT Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to save AI Agent playbook.' },
      { status: 500 }
    )
  }
}
