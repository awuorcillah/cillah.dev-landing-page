import { NextRequest, NextResponse } from 'next/server'
import {
  resolveMarketingAuth,
  getServiceRoleClient,
  isMissingTableError,
} from '@/lib/marketing-auth'
import { INSIGHTS_CHANNELS, type InsightsChannelId } from '@/lib/marketing-insights-config'

const VALID_EXPERIMENT_TYPES = new Set([
  'format_test',
  'delayed_wave',
  'outreach_checkpoint',
  'campaign_window',
])

const VALID_STATUSES = new Set([
  'active',
  'checkpoint_due',
  'won',
  'iterating',
  'archived',
])

export async function GET(request: NextRequest) {
  const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'
  const channelFilter = request.nextUrl.searchParams.get('channel') || 'all'

  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase
  let q = db
    .from('marketing_experiments')
    .select('*')
    .eq('organization_slug', orgSlug)
    .order('start_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (channelFilter !== 'all') {
    q = q.eq('channel', channelFilter)
  }

  const { data, error: fetchError } = await q

  if (fetchError) {
    if (isMissingTableError(fetchError)) {
      return NextResponse.json({ experiments: [], schema_pending: true })
    }
    return NextResponse.json({ error: fetchError.message }, { status: 500 })
  }

  return NextResponse.json({ experiments: data || [], schema_pending: false })
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const orgSlug = String(body.organization_slug || 'cillah-dev')
    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)

    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    if (!context.permissions.canPublishDirectly) {
      return NextResponse.json(
        { error: 'Only Marketing Admins and Publishers can create experiments.' },
        { status: 403 }
      )
    }

    const channel = String(body.channel || '').trim()
    const validIds = INSIGHTS_CHANNELS.map((c) => c.id)
    if (!validIds.includes(channel as InsightsChannelId)) {
      return NextResponse.json({ error: 'Invalid channel for experiment.' }, { status: 400 })
    }

    const title = String(body.title || '').trim()
    if (!title) {
      return NextResponse.json({ error: 'Experiment title is required.' }, { status: 400 })
    }

    const experimentType = String(body.experiment_type || 'format_test').trim()
    if (!VALID_EXPERIMENT_TYPES.has(experimentType)) {
      return NextResponse.json({ error: 'Invalid experiment type.' }, { status: 400 })
    }

    const startDate = String(body.start_date || new Date().toISOString().slice(0, 10))
    const endDate = String(body.end_date || startDate)
    if (endDate < startDate) {
      return NextResponse.json(
        { error: 'End date must be on or after start date.' },
        { status: 400 }
      )
    }

    const checkpointDate = body.checkpoint_date ? String(body.checkpoint_date) : null
    const db = getServiceRoleClient() || supabase

    const { data, error: insertError } = await db
      .from('marketing_experiments')
      .insert({
        organization_slug: orgSlug,
        channel,
        title,
        experiment_type: experimentType,
        status: 'active',
        start_date: startDate,
        end_date: endDate,
        checkpoint_date: checkpointDate,
        hypothesis: body.hypothesis ? String(body.hypothesis).trim() : null,
        outcome_note: body.outcome_note ? String(body.outcome_note).trim() : null,
        created_by: context.email,
      })
      .select('*')
      .single()

    if (insertError) {
      if (isMissingTableError(insertError)) {
        return NextResponse.json(
          { error: 'Run supabase/marketing_insights_signals_migration.sql first.', schema_pending: true },
          { status: 503 }
        )
      }
      return NextResponse.json({ error: insertError.message }, { status: 500 })
    }

    return NextResponse.json({ experiment: data }, { status: 201 })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to create experiment.' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json()
    const orgSlug = String(body.organization_slug || 'cillah-dev')
    const id = String(body.id || '').trim()

    if (!id) {
      return NextResponse.json({ error: 'Experiment id is required.' }, { status: 400 })
    }

    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    if (!context.permissions.canPublishDirectly) {
      return NextResponse.json(
        { error: 'Only Marketing Admins and Publishers can update experiments.' },
        { status: 403 }
      )
    }

    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    }

    if (body.status !== undefined) {
      const nextStatus = String(body.status).trim()
      if (!VALID_STATUSES.has(nextStatus)) {
        return NextResponse.json({ error: 'Invalid experiment status.' }, { status: 400 })
      }
      updates.status = nextStatus
    }
    if (body.outcome_note !== undefined) {
      updates.outcome_note = body.outcome_note ? String(body.outcome_note).trim() : null
    }
    if (body.checkpoint_date !== undefined) {
      updates.checkpoint_date = body.checkpoint_date ? String(body.checkpoint_date) : null
    }
    if (body.end_date !== undefined) {
      updates.end_date = String(body.end_date)
    }

    const db = getServiceRoleClient() || supabase
    const { data, error: updateError } = await db
      .from('marketing_experiments')
      .update(updates)
      .eq('id', id)
      .eq('organization_slug', orgSlug)
      .select('*')
      .single()

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    return NextResponse.json({ experiment: data })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to update experiment.' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'
  const id = request.nextUrl.searchParams.get('id') || ''

  if (!id) {
    return NextResponse.json({ error: 'Experiment id is required.' }, { status: 400 })
  }

  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  if (!context.permissions.canPublishDirectly) {
    return NextResponse.json(
      { error: 'Only Marketing Admins and Publishers can delete experiments.' },
      { status: 403 }
    )
  }

  const db = getServiceRoleClient() || supabase
  const { error: delError } = await db
    .from('marketing_experiments')
    .delete()
    .eq('id', id)
    .eq('organization_slug', orgSlug)

  if (delError) {
    return NextResponse.json({ error: delError.message }, { status: 500 })
  }

  return NextResponse.json({ deleted: true })
}
