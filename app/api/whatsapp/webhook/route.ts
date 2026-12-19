import crypto from 'crypto'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { sendWhatsAppTextMessage } from '@/lib/whatsapp'
import { processWhatsAppWebhookPayload } from '@/lib/whatsapp-inbox'
import { deleteCalendarEvent } from '@/lib/google-calendar'
import { notifyOwnerConsultationAction } from '@/lib/client-funnel-notify'

async function findUpcomingAppointmentByPhone(supabase: any, rawPhone: string) {
  const digits = String(rawPhone || '').replace(/\D/g, '')
  const tail = digits.slice(-9)
  if (tail.length < 7) return null

  const sinceIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()

  const { data: directMatch } = await supabase
    .from('appointments')
    .select(
      'id, lead_id, title, scheduled_at, meeting_link, client_name, client_email, client_phone, reschedule_token, google_calendar_event_id'
    )
    .eq('status', 'upcoming')
    .gte('scheduled_at', sinceIso)
    .ilike('client_phone', `%${tail}%`)
    .order('scheduled_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (directMatch) return directMatch

  const { data: leads } = await supabase
    .from('sales_leads')
    .select('id, full_name, email, phone_number')
    .ilike('phone_number', `%${tail}%`)
    .limit(5)

  const leadIds = (leads || []).map((l: any) => l.id).filter(Boolean)
  if (leadIds.length === 0) return null

  const { data: viaLead } = await supabase
    .from('appointments')
    .select(
      'id, lead_id, title, scheduled_at, meeting_link, client_name, client_email, client_phone, reschedule_token, google_calendar_event_id'
    )
    .eq('status', 'upcoming')
    .gte('scheduled_at', sinceIso)
    .in('lead_id', leadIds)
    .order('scheduled_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  if (!viaLead) return null
  const lead = (leads || []).find((l: any) => l.id === viaLead.lead_id)
  return {
    ...viaLead,
    client_name: viaLead.client_name || lead?.full_name || null,
    client_email: viaLead.client_email || lead?.email || null,
    client_phone: viaLead.client_phone || lead?.phone_number || rawPhone,
  }
}

async function handleTemplateConsultationAction(
  supabase: any,
  fromPhone: string,
  buttonText: string
) {
  const text = buttonText.trim()
  const isConfirm = /confirm|be there/i.test(text)
  const isReschedule = /reschedule/i.test(text)
  const isCancel = /^cancel/i.test(text)
  if (!isConfirm && !isReschedule && !isCancel) return false

  const apt = await findUpcomingAppointmentByPhone(supabase, fromPhone)
  if (!apt) {
    console.warn(`[WhatsApp Webhook] No upcoming appointment found for phone ${fromPhone}`)
    if (isReschedule) {
      await sendWhatsAppTextMessage({
        to: fromPhone,
        text: 'We could not find an upcoming appointment linked to this number. Please reply with your email address and our team will help you reschedule right away.',
      })
    }
    return true
  }

  const clientName =
    String(apt.client_name || '').trim() ||
    String(apt.title || 'Client').replace(/^1-on-1 AI Strategy Call:\s*/i, '').trim()
  const meetUrl =
    apt.meeting_link || process.env.GOOGLE_MEET_URL || 'https://meet.google.com/iko-pnsd-mvq'
  const scheduledEat =
    new Date(apt.scheduled_at).toLocaleString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Africa/Nairobi',
    }) + ' EAT'
  const nowIso = new Date().toISOString()

  if (isConfirm) {
    await supabase
      .from('appointments')
      .update({ client_confirmation_status: 'confirmed', updated_at: nowIso })
      .eq('id', apt.id)

    await sendWhatsAppTextMessage({
      to: fromPhone,
      text: `✅ Thank you, ${clientName}! Your consultation for ${scheduledEat} is confirmed.\n\n🎥 Google Meet: ${meetUrl}\n\nWe look forward to speaking with you!`,
    })

    await notifyOwnerConsultationAction({
      action: 'confirmed',
      clientName,
      clientEmail: apt.client_email,
      clientPhone: apt.client_phone || fromPhone,
      newScheduledAt: apt.scheduled_at,
      googleMeetUrl: meetUrl,
    })
    return true
  }

  if (isReschedule) {
    let token = apt.reschedule_token ? String(apt.reschedule_token).trim() : ''
    if (!token) {
      token = crypto.randomBytes(18).toString('base64url')
      await supabase
        .from('appointments')
        .update({ reschedule_token: token, updated_at: nowIso })
        .eq('id', apt.id)
    }

    const rescheduleUrl = `https://www.cillah.dev/reschedule/${token}`
    await sendWhatsAppTextMessage({
      to: fromPhone,
      text: `No problem, ${clientName}! Please click the link to select a new date and time for your appointment (no extra payment is required):\n\n${rescheduleUrl}`,
    })

    await notifyOwnerConsultationAction({
      action: 'reschedule_requested',
      clientName,
      clientEmail: apt.client_email,
      clientPhone: apt.client_phone || fromPhone,
      oldScheduledAt: apt.scheduled_at,
      googleMeetUrl: meetUrl,
    })
    return true
  }

  // Cancel
  await supabase
    .from('appointments')
    .update({
      status: 'cancelled',
      client_confirmation_status: 'cancelled',
      updated_at: nowIso,
    })
    .eq('id', apt.id)

  if (apt.google_calendar_event_id) {
    await deleteCalendarEvent(String(apt.google_calendar_event_id))
  }

  await sendWhatsAppTextMessage({
    to: fromPhone,
    text: `Your consultation scheduled for ${scheduledEat} has been cancelled and the time slot has been re-opened. Thank you for letting us know, and feel free to reply anytime if you would like to rebook!`,
  })

  await notifyOwnerConsultationAction({
    action: 'cancelled',
    clientName,
    clientEmail: apt.client_email,
    clientPhone: apt.client_phone || fromPhone,
    oldScheduledAt: apt.scheduled_at,
  })
  return true
}

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://hastygfosgyxrxzrzrur.supabase.co')
  .replace(/\/rest\/v1\/?$/, '')
  .replace(/\/$/, '')
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

/**
 * GET Handler for Meta Webhook Verification
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url)
  const mode = searchParams.get('hub.mode')
  const token = searchParams.get('hub.verify_token')
  const challenge = searchParams.get('hub.challenge')

  const verifyToken = process.env.WHATSAPP_VERIFY_TOKEN || 'cillah_whatsapp_token_2026'

  if (mode === 'subscribe' && token === verifyToken) {
    console.log('[WhatsApp Webhook] Webhook verified successfully!')
    return new Response(challenge, { status: 200 })
  }

  return NextResponse.json({ error: 'Verification failed' }, { status: 403 })
}

/**
 * POST Handler for Meta Webhook Events (Button clicks from clients on WhatsApp)
 */
export async function POST(request: Request) {
  try {
    const supabase = createClient(
      supabaseUrl,
      supabaseServiceKey || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )

    const body = await request.json()

    console.log(
      '[WhatsApp Webhook] Received:',
      JSON.stringify({
        object: body?.object,
        entries: (Array.isArray(body?.entry) ? body.entry : []).map((e: any) => ({
          wabaId: e?.id,
          changes: (Array.isArray(e?.changes) ? e.changes : []).map((c: any) => ({
            field: c?.field,
            phoneNumberId: c?.value?.metadata?.phone_number_id,
            messages: Array.isArray(c?.value?.messages) ? c.value.messages.length : 0,
            echoes: Array.isArray(c?.value?.message_echoes)
              ? c.value.message_echoes.length
              : 0,
            statuses: Array.isArray(c?.value?.statuses) ? c.value.statuses.length : 0,
          })),
        })),
      })
    )

    const entry = body?.entry?.[0]
    const changes = entry?.changes?.[0]
    const value = changes?.value
    const message = value?.messages?.[0]

    // Capture inbound WhatsApp messages, Coexistence echoes, & history into Unified Marketing Inbox (non-blocking)
    try {
      await processWhatsAppWebhookPayload(supabase, body)
    } catch (inboxErr) {
      console.warn('[WhatsApp Webhook] Unified inbox capture skipped:', inboxErr)
    }

    if (message && message.type === 'interactive' && message.interactive?.button_reply) {
      const buttonId = message.interactive.button_reply.id // e.g. "proceed_BK-123" or "cancel_BK-123"
      const fromPhone = message.from // Client's WhatsApp number

      console.log(`[WhatsApp Webhook] Received button reply: ${buttonId} from ${fromPhone}`)

      if (buttonId.startsWith('proceed_')) {
        const bookingId = buttonId.replace('proceed_', '')

        // Update booking in Supabase
        await supabase
          .from('bookings')
          .update({
            status: 'confirmed',
            updated_at: new Date().toISOString()
          })
          .eq('id', bookingId)

        // Send confirmation reply on WhatsApp
        await sendWhatsAppTextMessage({
          to: fromPhone,
          text: `🎉 Thank you! Your AI Automation consultation meeting has been confirmed. We look forward to speaking with you!`
        })
      } else if (buttonId.startsWith('cancel_')) {
        const bookingId = buttonId.replace('cancel_', '')

        // Update booking in Supabase
        await supabase
          .from('bookings')
          .update({
            status: 'cancelled',
            updated_at: new Date().toISOString()
          })
          .eq('id', bookingId)

        // Send cancellation reply on WhatsApp
        await sendWhatsAppTextMessage({
          to: fromPhone,
          text: `👍 Your appointment has been cancelled and the time slot is now opened for others. Thank you for letting us know!`
        })
      } else if (message.interactive.button_reply.title) {
        await handleTemplateConsultationAction(
          supabase,
          fromPhone,
          String(message.interactive.button_reply.title)
        )
      }
    } else if (message && message.type === 'button') {
      const fromPhone = message.from
      const buttonLabel = String(message.button?.text || message.button?.payload || '').trim()
      if (fromPhone && buttonLabel) {
        console.log(`[WhatsApp Webhook] Received template button tap: "${buttonLabel}" from ${fromPhone}`)
        await handleTemplateConsultationAction(supabase, fromPhone, buttonLabel)
      }
    }

    return NextResponse.json({ status: 'ok' }, { status: 200 })
  } catch (err: any) {
    console.error('[WhatsApp Webhook Error]:', err)
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
