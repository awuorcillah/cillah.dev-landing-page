import { NextRequest, NextResponse } from 'next/server'
import { getServiceRoleClient } from '@/lib/marketing-auth'
import {
  createCalendarEvent,
  deleteCalendarEvent,
  getBusySlotsForRange,
} from '@/lib/google-calendar'
import {
  notifyOwnerConsultationAction,
  sendConsultationClientInviteEmail,
} from '@/lib/client-funnel-notify'
import { sendWhatsAppTextMessage } from '@/lib/whatsapp'

function parseEatSlotToIso(dateStr: string, timeStr: string): string | null {
  const match = String(timeStr || '')
    .trim()
    .match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i)
  if (!match || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null
  let hr = parseInt(match[1], 10)
  const mins = match[2]
  const mod = match[3].toUpperCase()
  if (mod === 'PM' && hr < 12) hr += 12
  if (mod === 'AM' && hr === 12) hr = 0
  const iso = `${dateStr}T${String(hr).padStart(2, '0')}:${mins}:00+03:00`
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return null
  return dt.toISOString()
}

function formatEatDate(isoDate: string): string {
  return (
    new Date(isoDate).toLocaleString('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'Africa/Nairobi',
    }) + ' EAT'
  )
}

async function resolveAppointmentByToken(token: string) {
  const db = getServiceRoleClient()
  if (!db) return { db: null, apt: null }

  const { data: apt } = await db
    .from('appointments')
    .select(
      'id, lead_id, title, description, scheduled_at, duration_minutes, status, meeting_link, client_name, client_email, client_phone, reschedule_token, google_calendar_event_id, client_confirmation_status'
    )
    .eq('reschedule_token', token)
    .maybeSingle()

  if (!apt) return { db, apt: null }

  let clientName = String(apt.client_name || '').trim()
  let clientEmail = String(apt.client_email || '').trim()
  let clientPhone = String(apt.client_phone || '').trim()
  let companyName = ''

  if (apt.lead_id && (!clientName || !clientEmail || !clientPhone)) {
    const { data: lead } = await db
      .from('sales_leads')
      .select('full_name, email, phone_number, company_name')
      .eq('id', apt.lead_id)
      .maybeSingle()

    if (lead) {
      if (!clientName && lead.full_name) clientName = String(lead.full_name).trim()
      if (!clientEmail && lead.email) clientEmail = String(lead.email).trim()
      if (!clientPhone && lead.phone_number) clientPhone = String(lead.phone_number).trim()
      if (lead.company_name) companyName = String(lead.company_name).trim()
    }
  }

  if (!clientName) {
    clientName = String(apt.title || 'Client').replace(/^1-on-1 AI Strategy Call:\s*/i, '').trim()
  }

  return {
    db,
    apt: {
      ...apt,
      clientName,
      clientEmail,
      clientPhone,
      companyName,
    },
  }
}

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params
  if (!token || token.length < 8) {
    return NextResponse.json({ error: 'Invalid reschedule link.' }, { status: 404 })
  }

  const { db, apt } = await resolveAppointmentByToken(token)
  if (!db) {
    return NextResponse.json({ error: 'Server configuration error.' }, { status: 500 })
  }
  if (!apt) {
    return NextResponse.json(
      { error: 'This reschedule link is invalid or has expired.' },
      { status: 404 }
    )
  }

  return NextResponse.json({
    appointment: {
      id: apt.id,
      title: apt.title,
      clientName: apt.clientName,
      clientEmail: apt.clientEmail,
      scheduledAt: apt.scheduled_at,
      status: apt.status,
      clientConfirmationStatus: apt.client_confirmation_status || 'pending',
      meetingLink:
        apt.meeting_link || process.env.GOOGLE_MEET_URL || 'https://meet.google.com/iko-pnsd-mvq',
    },
  })
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const { token } = await context.params
    if (!token || token.length < 8) {
      return NextResponse.json({ error: 'Invalid reschedule link.' }, { status: 404 })
    }

    const body = await request.json().catch(() => ({}))
    const dateStr = String(body?.date || '').trim()
    const timeStr = String(body?.time || '').trim()

    const newIso = parseEatSlotToIso(dateStr, timeStr)
    if (!newIso) {
      return NextResponse.json(
        { error: 'Please select a valid date and time slot.' },
        { status: 400 }
      )
    }

    const newStart = new Date(newIso)
    const minNotice = new Date(Date.now() + 24 * 60 * 60 * 1000)
    if (newStart < minNotice) {
      return NextResponse.json(
        { error: 'Please choose a slot at least 24 hours from now.' },
        { status: 400 }
      )
    }

    const { db, apt } = await resolveAppointmentByToken(token)
    if (!db) {
      return NextResponse.json({ error: 'Server configuration error.' }, { status: 500 })
    }
    if (!apt) {
      return NextResponse.json(
        { error: 'This reschedule link is invalid or has expired.' },
        { status: 404 }
      )
    }

    const oldScheduledAt = apt.scheduled_at
    const isSameSlot =
      new Date(oldScheduledAt).getTime() === newStart.getTime() && apt.status === 'upcoming'

    // Verify slot is still open on Google Calendar (unless it's the exact same existing slot)
    if (
      !isSameSlot &&
      process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
      process.env.GOOGLE_PRIVATE_KEY &&
      process.env.GOOGLE_CALENDAR_ID
    ) {
      try {
        const busy = await getBusySlotsForRange(dateStr, dateStr)
        const durationMs = (Number(apt.duration_minutes) || 60) * 60 * 1000
        const expandedEnd = new Date(newStart.getTime() + durationMs + 30 * 60 * 1000)
        const oldStartMs = new Date(oldScheduledAt).getTime()
        const oldEndMs = oldStartMs + durationMs

        const hasConflict = busy.some((b) => {
          const bStart = new Date(b.start)
          const bEnd = new Date(b.end)
          // Ignore the client's own old event interval
          if (Math.abs(bStart.getTime() - oldStartMs) < 60_000 && Math.abs(bEnd.getTime() - oldEndMs) < 60_000) {
            return false
          }
          return newStart < bEnd && expandedEnd > bStart
        })

        if (hasConflict) {
          return NextResponse.json(
            { error: 'That time slot was just booked. Please pick another available slot.' },
            { status: 409 }
          )
        }
      } catch (busyErr: any) {
        console.warn('[Reschedule] FreeBusy check warning:', busyErr?.message || busyErr)
      }
    }

    // Delete old Google Calendar event & create updated one on awuorcillah@gmail.com
    const meetUrl =
      apt.meeting_link || process.env.GOOGLE_MEET_URL || 'https://meet.google.com/iko-pnsd-mvq'
    let newEventId = apt.google_calendar_event_id || null

    if (process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL && process.env.GOOGLE_PRIVATE_KEY) {
      if (apt.google_calendar_event_id) {
        await deleteCalendarEvent(String(apt.google_calendar_event_id))
      }
      try {
        const calResult = await createCalendarEvent({
          summary: `1-on-1 AI Strategy & Architecture Call — ${apt.clientName} (Rescheduled)`,
          description: [
            `Client: ${apt.clientName}`,
            apt.clientEmail ? `Email: ${apt.clientEmail}` : null,
            apt.clientPhone ? `Phone: ${apt.clientPhone}` : null,
            apt.companyName ? `Company: ${apt.companyName}` : null,
            ``,
            `Rescheduled from: ${formatEatDate(oldScheduledAt)}`,
            `Booked via cillah.dev (Paid — no extra payment required)`,
          ]
            .filter(Boolean)
            .join('\n'),
          startDateTime: newIso,
          guestEmail: apt.clientEmail || 'atulah@cillah.dev',
          meetUrl,
        })
        newEventId = calResult.eventId || newEventId
      } catch (calErr: any) {
        console.error('[Reschedule] Google Calendar recreate warning:', calErr?.message || calErr)
      }
    }

    const nowIso = new Date().toISOString()
    const { error: updErr } = await db
      .from('appointments')
      .update({
        scheduled_at: newIso,
        status: 'upcoming',
        client_confirmation_status: 'rescheduled',
        google_calendar_event_id: newEventId,
        reminder_24h_sent_at: null,
        reminder_1h_sent_at: null,
        updated_at: nowIso,
      })
      .eq('id', apt.id)

    if (updErr) {
      return NextResponse.json(
        { error: 'Could not save your new appointment time. Please try again.' },
        { status: 500 }
      )
    }

    if (apt.lead_id) {
      await db
        .from('sales_leads')
        .update({
          viewing_date: newIso,
          next_followup_at: newIso,
          stage: 'viewing',
          followup_status: 'active',
          updated_at: nowIso,
        })
        .eq('id', apt.lead_id)
    }

    const newEat = formatEatDate(newIso)

    // Notify client (.ics email + WhatsApp) and owner (Email + WhatsApp)
    await Promise.allSettled([
      apt.clientEmail
        ? sendConsultationClientInviteEmail({
            bookingId: apt.id,
            clientName: apt.clientName,
            clientEmail: apt.clientEmail,
            companyName: apt.companyName || null,
            scheduledAt: newIso,
            googleMeetUrl: meetUrl,
            rescheduleToken: token,
            durationMinutes: Number(apt.duration_minutes) || 60,
          })
        : Promise.resolve(),
      apt.clientPhone
        ? sendWhatsAppTextMessage({
            to: apt.clientPhone,
            text: `✅ Your consultation has been rescheduled!\n\n🗓️ New Date & Time: ${newEat}\n🎥 Google Meet: ${meetUrl}\n\nWe have also sent a fresh calendar invite to your email. See you then!`,
          })
        : Promise.resolve(),
      notifyOwnerConsultationAction({
        action: 'rescheduled',
        clientName: apt.clientName,
        clientEmail: apt.clientEmail || null,
        clientPhone: apt.clientPhone || null,
        oldScheduledAt,
        newScheduledAt: newIso,
        googleMeetUrl: meetUrl,
      }),
    ])

    return NextResponse.json({
      success: true,
      scheduledAt: newIso,
      scheduledAtEat: newEat,
      meetingLink: meetUrl,
    })
  } catch (err: any) {
    console.error('[Reschedule POST] Error:', err)
    return NextResponse.json(
      { error: err?.message || 'Could not reschedule appointment.' },
      { status: 500 }
    )
  }
}
