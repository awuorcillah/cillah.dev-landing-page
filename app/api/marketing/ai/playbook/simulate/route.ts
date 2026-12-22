import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import { simulateInboxAiTurn } from '@/lib/inbox-ai-handler'
import {
  getDefaultPlaybook,
  mergePlaybookConfig,
  type AiFlowState,
  type AiPlaybookConfig,
} from '@/lib/ai-agent-playbook'

export async function POST(request: NextRequest) {
  try {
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

    const fallback = getDefaultPlaybook(orgSlug)
    const config = mergePlaybookConfig(
      fallback.config,
      (body.config || {}) as Partial<AiPlaybookConfig>
    )
    const flowState = (body.flowState || {}) as AiFlowState
    const transcript = Array.isArray(body.transcript) ? body.transcript : []
    const outboundCount = Number(body.outboundCount || 0)
    const latestText = String(body.latestText || '').trim()
    const interactiveId = body.interactiveId ? String(body.interactiveId) : null

    if (!latestText && !interactiveId) {
      return NextResponse.json({ error: 'Provide a message or button click.' }, { status: 400 })
    }

    const result = await simulateInboxAiTurn({
      db,
      orgSlug,
      config,
      flowState,
      outboundCount,
      transcript,
      latestText: latestText || interactiveId || '',
      interactiveId,
    })

    return NextResponse.json(result)
  } catch (err: any) {
    console.error('[AI Playbook Simulate Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Simulator error.' },
      { status: 500 }
    )
  }
}
