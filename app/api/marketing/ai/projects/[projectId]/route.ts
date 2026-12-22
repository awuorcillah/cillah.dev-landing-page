import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'

async function syncWhatsAppAutoReplyFlag(db: any, orgSlug: string) {
  const { data: publishedProjects } = await db
    .from('marketing_ai_projects')
    .select('id, published_channels')
    .eq('organization_slug', orgSlug)
    .eq('status', 'published')

  const hasPublishedWa = (publishedProjects || []).some(
    (p: any) => Array.isArray(p.published_channels) && p.published_channels.includes('whatsapp')
  )

  const { data: waRows } = await db
    .from('marketing_social_connections')
    .select('id, metadata')
    .eq('organization_slug', orgSlug)
    .eq('provider', 'whatsapp')
    .eq('status', 'connected')

  const nowIso = new Date().toISOString()
  for (const row of waRows || []) {
    const nextMeta = {
      ...((row.metadata || {}) as Record<string, any>),
      ai_auto_reply: hasPublishedWa,
    }
    await db
      .from('marketing_social_connections')
      .update({ metadata: nextMeta, updated_at: nowIso })
      .eq('id', row.id)
  }
}

export async function PUT(
  request: NextRequest,
  routeContext: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await routeContext.params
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
        { error: 'You do not have permission to update this project.' },
        { status: 403 }
      )
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json({ error: 'Database service unavailable.' }, { status: 500 })
    }

    const nowIso = new Date().toISOString()
    const updatePayload: Record<string, any> = {
      updated_by: context.email,
      updated_at: nowIso,
    }
    if (typeof body.name === 'string' && body.name.trim()) {
      updatePayload.name = body.name.trim().slice(0, 80)
    }
    if (body.type === 'chat' || body.type === 'voice') updatePayload.type = body.type
    if (body.objective === 'resolution' || body.objective === 'conversion') {
      updatePayload.objective = body.objective
    }
    if (body.status === 'draft' || body.status === 'published') updatePayload.status = body.status
    if (Array.isArray(body.published_channels)) {
      updatePayload.published_channels = body.published_channels
    }
    if (body.agent_config && typeof body.agent_config === 'object') {
      updatePayload.agent_config = body.agent_config
    }
    if (Array.isArray(body.workflows)) updatePayload.workflows = body.workflows
    if (body.tools_config && typeof body.tools_config === 'object') {
      updatePayload.tools_config = body.tools_config
    }
    if (body.knowledge_base && typeof body.knowledge_base === 'object') {
      const nextKb = { ...body.knowledge_base }
      if (Array.isArray(nextKb.sources)) {
        const { data: existingRow } = await db
          .from('marketing_ai_projects')
          .select('knowledge_base')
          .eq('id', projectId)
          .eq('organization_slug', orgSlug)
          .maybeSingle()
        const oldSources = Array.isArray(existingRow?.knowledge_base?.sources)
          ? existingRow.knowledge_base.sources
          : []
        const tokenById = new Map<string, string>()
        for (const s of oldSources) {
          if (s?.id && s?.metadata?.storefrontToken) {
            tokenById.set(String(s.id), String(s.metadata.storefrontToken))
          }
        }
        nextKb.sources = nextKb.sources.map((s: any) => {
          const prevTok = tokenById.get(String(s?.id || ''))
          if (prevTok && (!s?.metadata?.storefrontToken)) {
            return {
              ...s,
              metadata: {
                ...(s?.metadata || {}),
                storefrontToken: prevTok,
                hasStorefrontToken: true,
              },
            }
          }
          return s
        })
      }
      updatePayload.knowledge_base = nextKb
    }
    if (Array.isArray(body.variables)) updatePayload.variables = body.variables

    const { data: updated, error: updErr } = await db
      .from('marketing_ai_projects')
      .update(updatePayload)
      .eq('id', projectId)
      .eq('organization_slug', orgSlug)
      .select('*')
      .single()

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 })
    }

    if (updatePayload.status !== undefined || updatePayload.published_channels !== undefined) {
      await syncWhatsAppAutoReplyFlag(db, orgSlug)
    }

    return NextResponse.json({ project: updated })
  } catch (err: any) {
    console.error('[AI Projects PUT Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to update project.' },
      { status: 500 }
    )
  }
}

export async function DELETE(
  request: NextRequest,
  routeContext: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await routeContext.params
    const orgSlug = (request.nextUrl.searchParams.get('org') || 'cillah-dev').toLowerCase().trim()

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
        { error: 'You do not have permission to delete this project.' },
        { status: 403 }
      )
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json({ error: 'Database service unavailable.' }, { status: 500 })
    }

    const { error: delErr } = await db
      .from('marketing_ai_projects')
      .delete()
      .eq('id', projectId)
      .eq('organization_slug', orgSlug)

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 500 })
    }

    await syncWhatsAppAutoReplyFlag(db, orgSlug)
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    console.error('[AI Projects DELETE Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to delete project.' },
      { status: 500 }
    )
  }
}
