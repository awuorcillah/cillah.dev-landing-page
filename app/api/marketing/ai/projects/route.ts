import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import { getOrgOpenAiConfig } from '@/lib/ai-agent-playbook'
import {
  createBlankProjectData,
  WORKFLOW_TEMPLATES,
  type ProjectObjective,
  type ProjectType,
} from '@/lib/ai-workflow-types'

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

    const [projectsRes, openaiCfg, aiSettingsRes, connsRes, orgRowRes] = await Promise.all([
      db
        .from('marketing_ai_projects')
        .select('*')
        .eq('organization_slug', orgSlug)
        .order('updated_at', { ascending: false }),
      getOrgOpenAiConfig(db, orgSlug),
      db
        .from('marketing_org_ai_settings')
        .select('openai_key_last4, model_name')
        .eq('organization_slug', orgSlug)
        .maybeSingle(),
      db
        .from('marketing_social_connections')
        .select('id, channel, provider, account_id, account_name, account_handle, status, metadata')
        .eq('organization_slug', orgSlug)
        .eq('status', 'connected'),
      db.from('organizations').select('id').eq('slug', orgSlug).maybeSingle(),
    ])

    let projects = Array.isArray(projectsRes.data) ? projectsRes.data : []

    // Auto-seed the complete Cillah WhatsApp Agent visual workflow for cillah-dev on first open
    if (projects.length === 0 && orgSlug === 'cillah-dev') {
      const tpl = WORKFLOW_TEMPLATES[0].build('Cillah WhatsApp Agent')
      const { data: seeded } = await db
        .from('marketing_ai_projects')
        .insert({
          organization_slug: orgSlug,
          ...tpl,
          status: 'draft',
          created_by: context.email,
          updated_by: context.email,
        })
        .select('*')
        .single()
      if (seeded) projects = [seeded]
    }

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

    const connList = Array.isArray(connsRes.data) ? connsRes.data : []
    const waConn = connList.find((c: any) => c.provider === 'whatsapp') || null
    const igConn = connList.find((c: any) => c.channel === 'instagram') || null
    const fbConn = connList.find((c: any) => c.channel === 'facebook') || null
    const ttConn = connList.find((c: any) => c.channel === 'tiktok') || null
    const emailConn =
      connList.find((c: any) => c.channel === 'gmail' || c.channel === 'outlook') || null

    return NextResponse.json({
      projects,
      hasOpenAiKey: Boolean(openaiCfg.apiKey),
      openAiKeySource: openaiCfg.source,
      keyLast4: aiSettingsRes.data?.openai_key_last4 || null,
      modelName: aiSettingsRes.data?.model_name || openaiCfg.model,
      salesReps,
      connectedChannels: {
        whatsapp: waConn
          ? {
              connected: true,
              name: waConn.account_name || waConn.account_handle || 'WhatsApp Business',
              handle: waConn.account_handle || null,
            }
          : { connected: false, name: null, handle: null },
        instagram: igConn
          ? { connected: true, name: igConn.account_handle || igConn.account_name }
          : { connected: false, name: null },
        facebook: fbConn
          ? { connected: true, name: fbConn.account_name || fbConn.account_handle }
          : { connected: false, name: null },
        tiktok: ttConn
          ? { connected: true, name: ttConn.account_handle || ttConn.account_name }
          : { connected: false, name: null },
        email: emailConn
          ? { connected: true, name: emailConn.account_handle || emailConn.account_name }
          : { connected: false, name: null },
      },
      webhookConfig: {
        metaCallbackUrl: 'https://www.cillah.dev/api/marketing/webhooks/meta',
        metaVerifyToken:
          process.env.META_WEBHOOK_VERIFY_TOKEN ||
          process.env.WHATSAPP_VERIFY_TOKEN ||
          'cillah_meta_webhook_2026',
      },
      canEdit: Boolean(
        context.permissions.canPublishDirectly ||
          context.permissions.canManageRoles ||
          context.isPlatformAdmin
      ),
    })
  } catch (err: any) {
    console.error('[AI Projects GET Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to load AI Agent projects.' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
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
        { error: 'You do not have permission to create AI Agent projects.' },
        { status: 403 }
      )
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json({ error: 'Database service unavailable.' }, { status: 500 })
    }

    const name = String(body.name || 'Untitled Agent').trim().slice(0, 80)
    const type: ProjectType = body.type === 'voice' ? 'voice' : 'chat'
    const objective: ProjectObjective = body.objective === 'resolution' ? 'resolution' : 'conversion'
    const templateId = body.templateId ? String(body.templateId) : null

    const VALID_CHANNELS = new Set(['whatsapp', 'instagram', 'facebook', 'tiktok', 'email'])
    const rawChannels = Array.isArray(body.channels)
      ? body.channels
          .map((c: any) => String(c || '').toLowerCase().trim())
          .filter((c: string) => VALID_CHANNELS.has(c))
      : []

    const matchedTpl = templateId
      ? WORKFLOW_TEMPLATES.find((t) => t.id === templateId)
      : undefined
    const projectData = matchedTpl
      ? matchedTpl.build(name)
      : createBlankProjectData({ name, type, objective })

    const initialChannels =
      rawChannels.length > 0
        ? Array.from(new Set(rawChannels))
        : matchedTpl
          ? [matchedTpl.channelsHint[0] || 'whatsapp']
          : []

    const nowIso = new Date().toISOString()
    const { data: created, error: insertErr } = await db
      .from('marketing_ai_projects')
      .insert({
        organization_slug: orgSlug,
        ...projectData,
        status: 'draft',
        published_channels: initialChannels,
        created_by: context.email,
        updated_by: context.email,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single()

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 })
    }

    return NextResponse.json({ project: created }, { status: 201 })
  } catch (err: any) {
    console.error('[AI Projects POST Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to create project.' },
      { status: 500 }
    )
  }
}
