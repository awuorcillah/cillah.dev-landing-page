import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import { runWorkflowTurn, type WorkflowExecutionState } from '@/lib/ai-workflow-engine'
import type { AiAgentProjectRecord } from '@/lib/ai-workflow-types'

export async function POST(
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

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json({ error: 'Database service unavailable.' }, { status: 500 })
    }

    let project = body.project as AiAgentProjectRecord | undefined
    if (!project || !project.workflows) {
      const { data: row } = await db
        .from('marketing_ai_projects')
        .select('*')
        .eq('id', projectId)
        .eq('organization_slug', orgSlug)
        .maybeSingle()
      project = (row as AiAgentProjectRecord) || undefined
    }

    if (!project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 })
    }

    const latestText = String(body.latestText || '').trim()
    const interactiveId = body.interactiveId ? String(body.interactiveId) : null
    const workflowId = body.workflowId ? String(body.workflowId) : undefined
    const state = (body.state || { variables: {} }) as WorkflowExecutionState
    const transcript: Array<{ role: 'user' | 'bot'; text: string }> = Array.isArray(
      body.transcript
    )
      ? body.transcript
      : []

    const result = await runWorkflowTurn({
      db,
      orgSlug,
      project,
      workflowId,
      state,
      latestText: latestText || interactiveId || 'Hi',
      interactiveId,
      recentTranscript: transcript
        .slice(-12)
        .map((m) => `${m.role === 'user' ? 'Client' : 'AI Bot'}: ${m.text}`)
        .join('\n'),
      contactName: 'Preview Customer',
      contactPhone: '+254712345678',
      channel: 'whatsapp',
      threadId: 'sim-preview',
      simulate: true,
    })

    return NextResponse.json(result)
  } catch (err: any) {
    console.error('[AI Project Run Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to run workflow test.' },
      { status: 500 }
    )
  }
}
