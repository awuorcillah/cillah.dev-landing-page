import { NextRequest, NextResponse } from 'next/server'
import { getServiceRoleClient } from '@/lib/marketing-auth'
import { sendConsultationReminderNotifications } from '@/lib/client-funnel-notify'

export const maxDuration = 60

function isAuthorizedCron(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const authHeader = request.headers.get('authorization') || ''
  return authHeader === `Bearer ${secret}`
}

async function runConsultationReminders() {
  const db = getServiceRoleClient()
  if (!db) {
    return NextResponse.json(
      { error: 'SUPABASE_SERVICE_ROLE_KEY is required for consultation reminders.' },
      { status: 500 }
    )
  }

  const nowMs = Date.now()
  const nowIso = new Date(nowMs).toISOString()
  const maxIso = new Date(nowMs + 25 * 60 * 60 * 1000).toISOString()

  const { data: appointments, error } = await db
    .from('appointments')
    .select(
      'id, lead_id, title, scheduled_at, meeting_link, client_name, client_email, client_phone, reschedule_token, reminder_24h_sent_at, reminder_1h_sent_at, reminder_channel'
    )
    .eq('status', 'upcoming')
    .gt('scheduled_at', nowIso)
    .lte('scheduled_at', maxIso)
    .order('scheduled_at', { ascending: true })
    .limit(50)

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (!appointments || appointments.length === 0) {
    return NextResponse.json({ processed: 0, message: 'No upcoming consultations needing reminders.' })
  }

  let sent24h = 0
  let sent1h = 0

  for (const apt of appointments) {
    const scheduledMs = new Date(apt.scheduled_at).getTime()
    if (Number.isNaN(scheduledMs) || scheduledMs <= nowMs) continue

    const minutesUntil = (scheduledMs - nowMs) / (60 * 1000)
    const hoursUntil = minutesUntil / 60

    const needs24h = hoursUntil <= 25 && hoursUntil > 2 && !apt.reminder_24h_sent_at
    const needs1h = minutesUntil <= 75 && minutesUntil > 0 && !apt.reminder_1h_sent_at

    if (!needs24h && !needs1h) continue

    let clientName = String(apt.client_name || '').trim()
    let clientEmail = String(apt.client_email || '').trim()
    let clientPhone = String(apt.client_phone || '').trim()

    if ((!clientName || !clientEmail || !clientPhone) && apt.lead_id) {
      const { data: lead } = await db
        .from('sales_leads')
        .select('full_name, email, phone_number')
        .eq('id', apt.lead_id)
        .maybeSingle()

      if (lead) {
        if (!clientName && lead.full_name) clientName = String(lead.full_name).trim()
        if (!clientEmail && lead.email) clientEmail = String(lead.email).trim()
        if (!clientPhone && lead.phone_number) clientPhone = String(lead.phone_number).trim()
      }
    }

    if (!clientName) {
      clientName = String(apt.title || 'Client').replace(/^1-on-1 AI Strategy Call:\s*/i, '').trim()
    }

    if (needs24h) {
      const { data: claimed } = await db
        .from('appointments')
        .update({ reminder_24h_sent_at: nowIso, updated_at: nowIso })
        .eq('id', apt.id)
        .is('reminder_24h_sent_at', null)
        .select('id')
        .maybeSingle()

      if (claimed?.id) {
        await sendConsultationReminderNotifications({
          windowType: '24h',
          clientName,
          clientEmail: clientEmail || null,
          clientPhone: clientPhone || null,
          title: apt.title || '1-on-1 AI Strategy Call',
          scheduledAt: apt.scheduled_at,
          googleMeetUrl: apt.meeting_link || null,
          rescheduleToken: apt.reschedule_token || null,
          reminderChannel: (apt.reminder_channel as 'whatsapp' | 'email' | 'both') || 'both',
        })
        sent24h += 1
      }
    }

    if (needs1h) {
      const { data: claimed } = await db
        .from('appointments')
        .update({ reminder_1h_sent_at: nowIso, updated_at: nowIso })
        .eq('id', apt.id)
        .is('reminder_1h_sent_at', null)
        .select('id')
        .maybeSingle()

      if (claimed?.id) {
        await sendConsultationReminderNotifications({
          windowType: '1h',
          clientName,
          clientEmail: clientEmail || null,
          clientPhone: clientPhone || null,
          title: apt.title || '1-on-1 AI Strategy Call',
          scheduledAt: apt.scheduled_at,
          googleMeetUrl: apt.meeting_link || null,
          rescheduleToken: apt.reschedule_token || null,
          reminderChannel: (apt.reminder_channel as 'whatsapp' | 'email' | 'both') || 'both',
        })
        sent1h += 1
      }
    }
  }

  return NextResponse.json({
    processed: appointments.length,
    sent24h,
    sent1h,
  })
}

export async function POST(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return runConsultationReminders()
}

export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return runConsultationReminders()
}
