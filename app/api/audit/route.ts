import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import {
  evaluateAuditSubmission,
  AUDIT_INDUSTRIES,
  AUDIT_TEAM_SIZES,
  AUDIT_BOTTLENECKS,
  AUDIT_BUDGET_TIERS,
  type AuditSubmissionInput,
} from '@/lib/audit-scoring'
import { notifyOwnerNewClientFunnel } from '@/lib/client-funnel-notify'

const DEFAULT_CILLAH_AGENT_EMAIL = 'atulah@cillah.dev'

function getServiceSupabase() {
  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '')
    .replace(/\/rest\/v1\/?$/, '')
    .replace(/\/$/, '')
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
  return createClient(supabaseUrl, serviceKey)
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<AuditSubmissionInput>

    const fullName = String(body.fullName || '').trim()
    const email = String(body.email || '').toLowerCase().trim()
    const phonePrefix = String(body.phonePrefix || '+254').trim()
    const rawPhone = String(body.phone || '').trim()
    const fullPhone = rawPhone
      ? rawPhone.startsWith('+')
        ? rawPhone
        : `${phonePrefix} ${rawPhone}`
      : ''
    const companyName = String(body.companyName || '').trim()
    const website = String(body.website || '').trim()
    const primaryGoal = String(body.primaryGoal || '').trim()
    const sourceChannel = String(body.sourceChannel || 'website_form').trim().toLowerCase()

    if (!fullName || !email) {
      return NextResponse.json(
        { error: 'Please enter your full name and email address to unlock your audit report.' },
        { status: 400 }
      )
    }

    const cleanInput: AuditSubmissionInput = {
      industry: String(body.industry || 'other'),
      teamSize: (body.teamSize as any) || 'small_2_10',
      bottlenecks: Array.isArray(body.bottlenecks) ? (body.bottlenecks as any) : [],
      budgetTier: (body.budgetTier as any) || 'exploring',
      fullName,
      email,
      phonePrefix,
      phone: rawPhone,
      companyName,
      website,
      primaryGoal,
      sourceChannel,
    }

    const evaluation = evaluateAuditSubmission(cleanInput)

    // Human-readable audit summary for Sales CRM & pre-filled consultation notes
    const industryLabel =
      AUDIT_INDUSTRIES.find((i) => i.id === cleanInput.industry)?.label || cleanInput.industry
    const teamLabel =
      AUDIT_TEAM_SIZES.find((t) => t.id === cleanInput.teamSize)?.label || cleanInput.teamSize
    const budgetLabel =
      AUDIT_BUDGET_TIERS.find((b) => b.id === cleanInput.budgetTier)?.label || cleanInput.budgetTier
    const bottleneckLabels = cleanInput.bottlenecks
      .map((id) => AUDIT_BOTTLENECKS.find((b) => b.id === id)?.label || id)
      .join(', ')

    const crmNoteLines = [
      `[${evaluation.tier.toUpperCase()} — SCORE ${evaluation.score}/100] AI Business Audit via ${sourceChannel}`,
      `Industry: ${industryLabel}`,
      `Team Size: ${teamLabel}`,
      `Bottlenecks: ${bottleneckLabels || 'General AI Automation'}`,
      `Budget Readiness: ${budgetLabel}`,
      `Recommended Depts: ${evaluation.recommendedDepartments.join(', ')}`,
      website ? `Website: ${website}` : null,
      primaryGoal ? `90-Day Goal: ${primaryGoal}` : null,
    ].filter(Boolean)
    const crmNote = crmNoteLines.join('\n')

    // Save automatically into cillah.dev Sales CRM (`public.sales_leads` + `public.lead_notes`)
    let leadId: string | null = null
    try {
      const db = getServiceSupabase()

      // Check for existing active lead by email (ignore trashed rows; preserve assigned agent)
      const { data: existingLead } = await db
        .from('sales_leads')
        .select('id, assigned_agent_email, assigned_agent_id, phone_number, company_name')
        .ilike('email', email)
        .neq('stage', 'trash')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()

      const { data: defaultStaff } = await db
        .from('staff_members')
        .select('id, email')
        .ilike('email', DEFAULT_CILLAH_AGENT_EMAIL)
        .maybeSingle()

      const nowIso = new Date().toISOString()

      if (existingLead?.id) {
        leadId = existingLead.id
        const assignedEmail = existingLead.assigned_agent_email || DEFAULT_CILLAH_AGENT_EMAIL
        const { error: updateErr } = await db
          .from('sales_leads')
          .update({
            full_name: fullName,
            source: sourceChannel,
            stage: 'warm_lead', // Lands in Nurture column until they book consultation or pay retainer
            assigned_agent_email: defaultStaff?.email || DEFAULT_CILLAH_AGENT_EMAIL,
            assigned_agent_id: defaultStaff?.id || existingLead.assigned_agent_id || null,
            is_qualified: evaluation.isQualified,
            estimated_value: evaluation.estimatedValueKes,
            company_name: companyName || existingLead.company_name || null,
            phone_number: fullPhone || existingLead.phone_number || null,
            initial_note: crmNote,
            last_interaction_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', existingLead.id)

        if (updateErr) {
          console.error('[Audit API] Existing lead update error:', updateErr.message)
        }

        await db.from('lead_notes').insert({
          lead_id: existingLead.id,
          author_email: assignedEmail,
          author_name: 'AI Audit Funnel',
          source: sourceChannel,
          note_text: crmNote,
        })
      } else {
        const { data: insertedLead, error: insertErr } = await db
          .from('sales_leads')
          .insert({
            full_name: fullName,
            email,
            phone_number: fullPhone || null,
            company_name: companyName || null,
            source: sourceChannel,
            stage: 'warm_lead', // Lands in Nurture column with full score & Q&A notes attached
            assigned_agent_email: defaultStaff?.email || DEFAULT_CILLAH_AGENT_EMAIL,
            assigned_agent_id: defaultStaff?.id || null,
            estimated_value: evaluation.estimatedValueKes,
            is_qualified: evaluation.isQualified,
            initial_note: crmNote,
            last_interaction_at: nowIso,
          })
          .select('id')
          .single()

        if (insertErr) {
          console.error('[Audit API] sales_leads insert error:', insertErr.message)
        } else if (insertedLead?.id) {
          leadId = insertedLead.id
          await db.from('lead_notes').insert({
            lead_id: insertedLead.id,
            author_email: defaultStaff?.email || DEFAULT_CILLAH_AGENT_EMAIL,
            author_name: 'AI Audit Funnel',
            source: sourceChannel,
            note_text: crmNote,
          })
        }
      }
    } catch (crmErr) {
      // Never block the user's on-screen audit diagnosis on a transient CRM error
      console.warn('[Audit API] CRM lead save warning:', crmErr)
    }

    // Send instant categorized Email + WhatsApp alert to owner (never blocks response)
    await notifyOwnerNewClientFunnel({
      category: 'free_audit',
      clientName: fullName,
      clientEmail: email,
      clientPhone: fullPhone || null,
      companyName: companyName || null,
      sourceChannel,
      details: [
        `Score: ${evaluation.score}/100 (${evaluation.tierLabel})`,
        `Industry: ${industryLabel}`,
        `Team: ${teamLabel}`,
        `Budget: ${budgetLabel}`,
        bottleneckLabels ? `Bottlenecks: ${bottleneckLabels}` : null,
        primaryGoal ? `90-Day Goal: ${primaryGoal}` : null,
      ].filter((d): d is string => Boolean(d)),
    })

    // Build pre-filled destination URLs for seamless 1-click conversion
    const consultParams = new URLSearchParams()
    consultParams.set('name', fullName)
    consultParams.set('email', email)
    if (rawPhone) consultParams.set('phone', rawPhone)
    if (phonePrefix) consultParams.set('code', phonePrefix)
    if (companyName) consultParams.set('company', companyName)
    if (website) consultParams.set('website', website)
    consultParams.set(
      'bottlenecks',
      [
        `Audit Score: ${evaluation.score}/100 (${evaluation.tierLabel})`,
        `Industry: ${industryLabel} (${teamLabel})`,
        bottleneckLabels ? `Bottlenecks: ${bottleneckLabels}` : null,
        primaryGoal ? `Goal: ${primaryGoal}` : null,
      ]
        .filter(Boolean)
        .join(' | ')
    )
    consultParams.set('from', 'audit')

    const signupParams = new URLSearchParams()
    if (companyName) signupParams.set('org', companyName)
    if (website) signupParams.set('website', website)
    if (evaluation.recommendedDepartments.length > 0) {
      signupParams.set('depts', evaluation.recommendedDepartments.join(','))
    }

    return NextResponse.json({
      success: true,
      leadId,
      evaluation,
      consultationUrl: `/book-consultation?${consultParams.toString()}`,
      signupUrl: `/signup?${signupParams.toString()}`,
    })
  } catch (err: any) {
    console.error('[Audit API] Error:', err)
    return NextResponse.json(
      { error: err?.message || 'Could not process your AI Business Audit.' },
      { status: 500 }
    )
  }
}
