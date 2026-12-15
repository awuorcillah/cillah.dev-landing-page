import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { getServiceRoleClient } from '@/lib/marketing-auth'

const DEFAULT_CILLAH_AGENT_EMAIL = 'awuorcillah@gmail.com'

const clickSchema = z.object({
  event: z.literal('click'),
  funnel: z.enum(['book_consultation', 'saas_signup']),
  source: z.string().trim().min(1).max(60),
  destination_url: z.string().trim().min(1).max(500),
})

const leadSchema = z.object({
  event: z.literal('lead'),
  funnel: z.enum(['book_consultation', 'saas_signup']),
  source: z.string().trim().min(1).max(60),
  fullName: z.string().trim().min(1).max(160),
  email: z.string().trim().email().max(200),
  phone: z.string().trim().max(60).optional(),
  companyName: z.string().trim().max(160).optional(),
  estimatedValue: z.number().nonnegative().optional(),
  note: z.string().trim().max(2000).optional(),
})

const trackPayloadSchema = z.discriminatedUnion('event', [clickSchema, leadSchema])

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json().catch(() => null)
    const parsed = trackPayloadSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid tracking payload.' },
        { status: 400 }
      )
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json({ skipped: true }, { status: 200 })
    }

    const payload = parsed.data
    const cleanSource = payload.source
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 40) || 'website'

    if (payload.event === 'click') {
      const userAgent = request.headers.get('user-agent')?.slice(0, 500) || null
      const forwardedFor = request.headers.get('x-forwarded-for') || ''
      const ipAddress = forwardedFor.split(',')[0]?.trim().slice(0, 45) || null

      await db.from('campaign_clicks').insert({
        source: cleanSource,
        campaign_name: payload.funnel,
        destination_url: payload.destination_url.slice(0, 500),
        user_agent: userAgent,
        ip_address: ipAddress,
      })

      return NextResponse.json({ tracked: true })
    }

    // event === 'lead'
    const cleanEmail = payload.email.toLowerCase().trim()
    const leadSource = `${cleanSource}_${
      payload.funnel === 'saas_signup' ? 'signup' : 'consultation'
    }`
    const targetStage = payload.funnel === 'saas_signup' ? 'hot_lead' : 'viewing'
    const estValue =
      typeof payload.estimatedValue === 'number' && payload.estimatedValue > 0
        ? payload.estimatedValue
        : payload.funnel === 'saas_signup'
        ? 50000
        : 0

    const [{ data: existingLead }, { data: defaultStaff }] = await Promise.all([
      db
        .from('sales_leads')
        .select('id, stage, assigned_agent_email, assigned_agent_id, phone_number, company_name, estimated_value')
        .ilike('email', cleanEmail)
        .neq('stage', 'trash')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from('staff_members')
        .select('id, email')
        .ilike('email', DEFAULT_CILLAH_AGENT_EMAIL)
        .maybeSingle(),
    ])

    const nowIso = new Date().toISOString()

    if (existingLead?.id) {
      const nextStage =
        existingLead.stage === 'closed_won' ? 'closed_won' : targetStage
      await db
        .from('sales_leads')
        .update({
          full_name: payload.fullName,
          source: leadSource,
          stage: nextStage,
          is_qualified: true,
          phone_number: payload.phone || existingLead.phone_number || null,
          company_name: payload.companyName || existingLead.company_name || null,
          estimated_value: Math.max(
            Number(existingLead.estimated_value || 0),
            estValue
          ),
          assigned_agent_email:
            existingLead.assigned_agent_email || DEFAULT_CILLAH_AGENT_EMAIL,
          assigned_agent_id: existingLead.assigned_agent_id || defaultStaff?.id || null,
          last_interaction_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', existingLead.id)

      return NextResponse.json({ tracked: true, leadId: existingLead.id })
    }

    const { data: inserted } = await db
      .from('sales_leads')
      .insert({
        full_name: payload.fullName,
        email: cleanEmail,
        phone_number: payload.phone || null,
        company_name: payload.companyName || null,
        source: leadSource,
        stage: targetStage,
        is_qualified: true,
        estimated_value: estValue,
        assigned_agent_email: defaultStaff?.email || DEFAULT_CILLAH_AGENT_EMAIL,
        assigned_agent_id: defaultStaff?.id || null,
        initial_note: payload.note
          ? `[${payload.funnel} via ${cleanSource}] ${payload.note}`
          : `Attributed from ${cleanSource} (${payload.funnel})`,
        last_interaction_at: nowIso,
      })
      .select('id')
      .single()

    return NextResponse.json({ tracked: true, leadId: inserted?.id || null })
  } catch (err: any) {
    console.error('[Marketing Track Error]:', err)
    return NextResponse.json({ tracked: false }, { status: 200 })
  }
}
