import { NextRequest, NextResponse } from 'next/server'
import { getServiceRoleClient } from '@/lib/marketing-auth'
import { applyChatLabelsToThread } from '@/lib/ai-agent-playbook'

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const threadId = String(body.threadId || '').trim()
    const event = String(body.event || '').trim().toLowerCase()

    if (
      !threadId ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(threadId)
    ) {
      return NextResponse.json({ error: 'Valid threadId is required.' }, { status: 400 })
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json({ error: 'Service database unavailable.' }, { status: 500 })
    }

    const preset = event === 'booked' ? 'booked' : event === 'signed_up' ? 'signed_up' : null
    if (!preset) {
      return NextResponse.json({ error: 'Unsupported event.' }, { status: 400 })
    }

    const updated = await applyChatLabelsToThread(db, threadId, [preset], {
      setHandlerMode: 'ai',
    })
    return NextResponse.json({ ok: Boolean(updated) })
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || 'Could not label thread.' }, { status: 500 })
  }
}
