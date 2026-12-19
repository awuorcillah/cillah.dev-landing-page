import { sendWhatsAppTextMessage } from '@/lib/whatsapp'

export type ClientFunnelCategory = 'free_audit' | 'sign_up' | 'booked_consultation'

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

function formatIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function formatEatDate(isoDate: string): string {
  try {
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
  } catch {
    return isoDate
  }
}

function buildGoogleCalendarTemplateUrl(params: {
  title: string
  description: string
  startIso: string
  durationMinutes?: number
  location?: string
}): string {
  const startDt = new Date(params.startIso)
  const endDt = new Date(startDt.getTime() + (params.durationMinutes || 60) * 60 * 1000)
  const url = new URL('https://calendar.google.com/calendar/render')
  url.searchParams.set('action', 'TEMPLATE')
  url.searchParams.set('text', params.title)
  url.searchParams.set('dates', `${formatIcsUtc(startDt)}/${formatIcsUtc(endDt)}`)
  url.searchParams.set('details', params.description)
  if (params.location) url.searchParams.set('location', params.location)
  return url.toString()
}

function getCategoryMeta(category: ClientFunnelCategory) {
  if (category === 'free_audit') {
    return {
      badge: '🎯 [FREE AUDIT]',
      subjectPrefix: '[FREE AUDIT] New Audit Lead',
      accentColor: '#38bdf8',
      bgTint: '#0c2330',
      label: 'Free AI Business Audit',
    }
  }
  if (category === 'sign_up') {
    return {
      badge: '🚀 [NEW SIGN UP — PAID]',
      subjectPrefix: '[NEW SIGN UP] Paid Workspace',
      accentColor: '#10b981',
      bgTint: '#0f2922',
      label: 'Paid Workspace Sign Up',
    }
  }
  return {
    badge: '📅 [BOOKED CONSULTATION — PAID]',
    subjectPrefix: '[BOOKED CONSULTATION] Paid 1-on-1 Call',
    accentColor: '#f59e0b',
    bgTint: '#2b1e08',
    label: 'Paid 1-on-1 Consultation',
  }
}

/**
 * Sends instant categorized Email (via Resend -> atulah@cillah.dev -> awuorcillah@gmail.com)
 * and WhatsApp alert (0764357910 -> 0794357912) to the owner whenever a client submits
 * a Free Audit, completes a Paid Sign Up, or books a Paid Consultation. Never throws.
 */
export async function notifyOwnerNewClientFunnel(params: {
  category: ClientFunnelCategory
  clientName: string
  clientEmail: string
  clientPhone?: string | null
  companyName?: string | null
  sourceChannel?: string | null
  amountLabel?: string | null
  receipt?: string | null
  scheduledAt?: string | null
  googleMeetUrl?: string | null
  details?: string[]
}): Promise<void> {
  const meta = getCategoryMeta(params.category)
  const ownerEmail = (process.env.OWNER_ALERT_EMAIL || 'atulah@cillah.dev').trim()
  const ownerWhatsApp = (process.env.OWNER_WHATSAPP_PHONE || '254794357912').trim()
  const fromAddr =
    process.env.RESEND_FROM_EMAIL || 'Cillah Notifications <atulah@cillah.dev>'
  const resendKey = process.env.RESEND_API_KEY
  const scheduledEat = params.scheduledAt ? formatEatDate(params.scheduledAt) : null

  const subjectTarget =
    params.category === 'sign_up' && params.companyName
      ? `${params.companyName} (${params.clientName})`
      : params.clientName
  const subject = `${meta.subjectPrefix} — ${subjectTarget}`

  // 1. Branded Email Alert via Resend
  if (resendKey && ownerEmail) {
    try {
      const infoRows: Array<[string, string]> = [
        ['Category', meta.label],
        ['Name', params.clientName],
        ['Email', params.clientEmail],
      ]
      if (params.clientPhone) infoRows.push(['Phone / WhatsApp', params.clientPhone])
      if (params.companyName) infoRows.push(['Company / Org', params.companyName])
      if (params.sourceChannel) infoRows.push(['Source', params.sourceChannel])
      if (params.amountLabel) infoRows.push(['Amount Paid', params.amountLabel])
      if (params.receipt) infoRows.push(['Receipt / Ref', params.receipt])
      if (scheduledEat) infoRows.push(['Scheduled For', scheduledEat])
      if (params.googleMeetUrl) infoRows.push(['Google Meet', params.googleMeetUrl])

      const rowsHtml = infoRows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:6px 10px 6px 0;color:#94a3b8;font-size:13px;vertical-align:top;"><strong>${escapeHtml(
              k
            )}</strong></td><td style="padding:6px 0;color:#f8fafc;font-size:13px;">${escapeHtml(
              v
            )}</td></tr>`
        )
        .join('')

      const detailsHtml =
        params.details && params.details.length > 0
          ? `<div style="margin-top:16px;padding:12px 16px;background:#1e293b;border-radius:8px;font-size:13px;color:#cbd5e1;">
              <div style="font-weight:600;color:#f8fafc;margin-bottom:6px;">Details:</div>
              <ul style="margin:0;padding-left:18px;">
                ${params.details
                  .map((d) => `<li style="margin-bottom:4px;">${escapeHtml(d)}</li>`)
                  .join('')}
              </ul>
            </div>`
          : ''

      const meetButton = params.googleMeetUrl
        ? `<a href="${escapeHtml(
            params.googleMeetUrl
          )}" style="display:inline-block;margin-top:16px;margin-right:10px;padding:10px 18px;background:#C9A66B;color:#111827;text-decoration:none;border-radius:8px;font-weight:600;font-size:13px;">Join Google Meet</a>`
        : ''

      const html = `
        <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#0f172a;color:#e2e8f0;border-radius:12px;">
          <div style="display:inline-block;padding:4px 10px;border-radius:6px;background:${meta.bgTint};color:${meta.accentColor};font-size:12px;font-weight:700;letter-spacing:0.04em;margin-bottom:12px;">
            ${escapeHtml(meta.badge)}
          </div>
          <h2 style="margin:0 0 14px;color:#f8fafc;font-size:20px;">${escapeHtml(
            subjectTarget
          )}</h2>
          <div style="background:#1e293b;padding:14px 18px;border-radius:8px;">
            <table style="width:100%;border-collapse:collapse;">${rowsHtml}</table>
          </div>
          ${detailsHtml}
          <div style="margin-top:18px;">
            ${meetButton}
            <a href="https://www.cillah.dev/admin/pipeline" style="display:inline-block;margin-top:16px;padding:10px 18px;background:#334155;color:#f8fafc;text-decoration:none;border-radius:8px;font-weight:600;font-size:13px;">Open CRM Pipeline</a>
          </div>
        </div>
      `

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [ownerEmail],
          reply_to: params.clientEmail || ownerEmail,
          subject,
          html,
        }),
      })
      if (!res.ok) {
        const errText = await res.text().catch(() => '')
        console.warn('[Client Funnel Notify] Resend alert failed:', res.status, errText)
      }
    } catch (err: any) {
      console.warn('[Client Funnel Notify] Email alert exception:', err?.message || err)
    }
  }

  // 2. Instant WhatsApp Alert (from business bot -> owner personal number)
  if (ownerWhatsApp) {
    try {
      const lines = [
        `*${meta.badge}*`,
        '',
        `👤 *Name:* ${params.clientName}`,
        `📧 *Email:* ${params.clientEmail}`,
        params.clientPhone ? `📞 *Phone:* ${params.clientPhone}` : null,
        params.companyName ? `🏢 *Company:* ${params.companyName}` : null,
        params.sourceChannel ? `🔗 *Source:* ${params.sourceChannel}` : null,
        params.amountLabel ? `💰 *Paid:* ${params.amountLabel}` : null,
        params.receipt ? `🧾 *Ref:* ${params.receipt}` : null,
        scheduledEat ? `🗓️ *When:* ${scheduledEat}` : null,
        params.googleMeetUrl ? `🎥 *Meet:* ${params.googleMeetUrl}` : null,
        ...(params.details && params.details.length > 0
          ? ['', ...params.details.slice(0, 6).map((d) => `• ${d}`)]
          : []),
        '',
        `CRM: https://www.cillah.dev/admin/pipeline`,
      ].filter((line): line is string => line !== null)

      const waRes = await sendWhatsAppTextMessage({
        to: ownerWhatsApp,
        text: lines.join('\n'),
      })
      if (!waRes.success) {
        console.warn('[Client Funnel Notify] WhatsApp alert warning:', waRes.error)
      }
    } catch (err: any) {
      console.warn('[Client Funnel Notify] WhatsApp alert exception:', err?.message || err)
    }
  }
}

/**
 * Emails the client a confirmed consultation notice with a valid RFC 5545 `.ics` calendar
 * invite attachment + 1-click "Add to Google Calendar" link + Google Meet link. Never throws.
 */
export async function sendConsultationClientInviteEmail(params: {
  bookingId: string
  clientName: string
  clientEmail: string
  companyName?: string | null
  scheduledAt: string
  googleMeetUrl: string
  receipt?: string | null
  durationMinutes?: number
}): Promise<void> {
  const resendKey = process.env.RESEND_API_KEY
  if (!resendKey || !params.clientEmail) return

  try {
    const durationMinutes = params.durationMinutes || 60
    const startDt = new Date(params.scheduledAt)
    const endDt = new Date(startDt.getTime() + durationMinutes * 60 * 1000)
    const nowDt = new Date()
    const scheduledEat = formatEatDate(params.scheduledAt)
    const title = `1-on-1 AI Strategy & Architecture Call — Cillah AI Automation`
    const plainDescription = [
      `Hi ${params.clientName},`,
      `Your 1-on-1 AI Strategy & Architecture Call with Cillah AI Automation is confirmed.`,
      params.companyName ? `Company: ${params.companyName}` : null,
      params.receipt ? `Payment Ref: ${params.receipt}` : null,
      `Google Meet Link: ${params.googleMeetUrl}`,
    ]
      .filter(Boolean)
      .join('\n')

    const icsLines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Cillah AI Automation//Consultation//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:REQUEST',
      'BEGIN:VEVENT',
      `UID:consultation-${params.bookingId}@cillah.dev`,
      `DTSTAMP:${formatIcsUtc(nowDt)}`,
      `DTSTART:${formatIcsUtc(startDt)}`,
      `DTEND:${formatIcsUtc(endDt)}`,
      `SUMMARY:${escapeIcsText(title)}`,
      `DESCRIPTION:${escapeIcsText(plainDescription)}`,
      `LOCATION:${escapeIcsText(params.googleMeetUrl)}`,
      'ORGANIZER;CN=Cillah AI Automation:mailto:atulah@cillah.dev',
      `ATTENDEE;CN=${escapeIcsText(params.clientName)};RSVP=TRUE:mailto:${params.clientEmail}`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'TRIGGER:-PT24H',
      'ACTION:DISPLAY',
      'DESCRIPTION:Reminder: Your Cillah AI Strategy Call is in 24 hours',
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:-PT30M',
      'ACTION:DISPLAY',
      'DESCRIPTION:Reminder: Your Cillah AI Strategy Call starts in 30 minutes',
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR',
    ]
    const icsContent = icsLines.join('\r\n') + '\r\n'

    const addToCalUrl = buildGoogleCalendarTemplateUrl({
      title,
      description: plainDescription,
      startIso: params.scheduledAt,
      durationMinutes,
      location: params.googleMeetUrl,
    })

    const fromAddr =
      process.env.RESEND_FROM_EMAIL || 'Cillah AI Automation <atulah@cillah.dev>'

    const html = `
      <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#111111;color:#f5f5f4;border-radius:12px;">
        <h2 style="margin:0 0 8px;color:#C9A66B;font-size:22px;">Your Consultation Is Confirmed!</h2>
        <p style="margin:0 0 18px;color:#d6d3d1;font-size:14px;">
          Hi ${escapeHtml(params.clientName)}, thank you for booking your 1-on-1 AI Strategy &amp; Architecture Call with Cillah AI Automation. We've attached a calendar invite (<strong>.ics</strong>) with built-in 24-hour and 30-minute reminders.
        </p>
        <div style="background:#1c1917;padding:16px 18px;border-radius:8px;border:1px solid #292524;font-size:14px;margin-bottom:20px;">
          <div style="margin-bottom:8px;"><strong>When:</strong> ${escapeHtml(scheduledEat)}</div>
          <div style="margin-bottom:8px;"><strong>Duration:</strong> ${durationMinutes} minutes</div>
          ${
            params.receipt
              ? `<div style="margin-bottom:8px;"><strong>Payment Ref:</strong> ${escapeHtml(
                  params.receipt
                )}</div>`
              : ''
          }
          <div><strong>Google Meet:</strong> <a href="${escapeHtml(
            params.googleMeetUrl
          )}" style="color:#C9A66B;">${escapeHtml(params.googleMeetUrl)}</a></div>
        </div>
        <div>
          <a href="${escapeHtml(
            params.googleMeetUrl
          )}" style="display:inline-block;margin-right:10px;margin-bottom:10px;padding:11px 20px;background:#C9A66B;color:#111111;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">Join Google Meet</a>
          <a href="${escapeHtml(
            addToCalUrl
          )}" style="display:inline-block;margin-bottom:10px;padding:11px 20px;background:#292524;color:#f5f5f4;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">Add to Google Calendar</a>
        </div>
        <p style="margin:18px 0 0;color:#a8a29e;font-size:12px;">
          Need to reschedule? Simply reply to this email or reach us at atulah@cillah.dev.
        </p>
      </div>
    `

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromAddr,
        to: [params.clientEmail],
        reply_to: 'atulah@cillah.dev',
        subject: `Confirmed: Your AI Strategy Call — ${scheduledEat}`,
        html,
        attachments: [
          {
            filename: 'cillah-consultation.ics',
            content: Buffer.from(icsContent, 'utf8').toString('base64'),
            content_type: 'text/calendar; charset=utf-8; method=REQUEST',
          },
        ],
      }),
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      console.warn('[Client Invite Email] Resend send failed:', res.status, errText)
    }
  } catch (err: any) {
    console.warn('[Client Invite Email] Exception:', err?.message || err)
  }
}

/**
 * Sends 24-hour or 1-hour consultation reminders to both the client (email + best-effort WhatsApp)
 * and the owner (WhatsApp + email). Never throws.
 */
export async function sendConsultationReminderNotifications(params: {
  windowType: '24h' | '1h'
  clientName: string
  clientEmail?: string | null
  clientPhone?: string | null
  title: string
  scheduledAt: string
  googleMeetUrl?: string | null
}): Promise<void> {
  const label = params.windowType === '24h' ? 'Tomorrow (24h Reminder)' : 'Starting in ~1 Hour'
  const scheduledEat = formatEatDate(params.scheduledAt)
  const meetUrl =
    params.googleMeetUrl || process.env.GOOGLE_MEET_URL || 'https://meet.google.com/iko-pnsd-mvq'
  const ownerEmail = (process.env.OWNER_ALERT_EMAIL || 'atulah@cillah.dev').trim()
  const ownerWhatsApp = (process.env.OWNER_WHATSAPP_PHONE || '254794357912').trim()
  const fromAddr =
    process.env.RESEND_FROM_EMAIL || 'Cillah AI Automation <atulah@cillah.dev>'
  const resendKey = process.env.RESEND_API_KEY

  // 1. Client Reminder Email
  if (resendKey && params.clientEmail) {
    try {
      const html = `
        <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#111111;color:#f5f5f4;border-radius:12px;">
          <h2 style="margin:0 0 10px;color:#C9A66B;font-size:20px;">⏰ Reminder: ${escapeHtml(
            label
          )}</h2>
          <p style="margin:0 0 16px;color:#d6d3d1;font-size:14px;">
            Hi ${escapeHtml(params.clientName)}, this is a friendly reminder for your upcoming 1-on-1 AI Strategy &amp; Architecture Call with Cillah AI Automation.
          </p>
          <div style="background:#1c1917;padding:14px 18px;border-radius:8px;border:1px solid #292524;font-size:14px;margin-bottom:18px;">
            <div style="margin-bottom:6px;"><strong>When:</strong> ${escapeHtml(scheduledEat)}</div>
            <div><strong>Google Meet:</strong> <a href="${escapeHtml(
              meetUrl
            )}" style="color:#C9A66B;">${escapeHtml(meetUrl)}</a></div>
          </div>
          <a href="${escapeHtml(
            meetUrl
          )}" style="display:inline-block;padding:11px 20px;background:#C9A66B;color:#111111;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">Join Google Meet</a>
        </div>
      `
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [params.clientEmail],
          reply_to: 'atulah@cillah.dev',
          subject: `Reminder (${label}): Your Cillah AI Strategy Call — ${scheduledEat}`,
          html,
        }),
      })
    } catch (err: any) {
      console.warn('[Reminder Notify] Client email failed:', err?.message || err)
    }
  }

  // 2. Client Best-Effort WhatsApp Reminder
  if (params.clientPhone) {
    try {
      await sendWhatsAppTextMessage({
        to: params.clientPhone,
        text: [
          `⏰ *Reminder (${label})*`,
          `Hi ${params.clientName}, your 1-on-1 AI Strategy Call with Cillah AI Automation is coming up:`,
          ``,
          `🗓️ *When:* ${scheduledEat}`,
          `🎥 *Google Meet:* ${meetUrl}`,
          ``,
          `See you soon!`,
        ].join('\n'),
      })
    } catch (err: any) {
      console.warn('[Reminder Notify] Client WhatsApp warning:', err?.message || err)
    }
  }

  // 3. Owner WhatsApp Reminder
  if (ownerWhatsApp) {
    try {
      await sendWhatsAppTextMessage({
        to: ownerWhatsApp,
        text: [
          `⏰ *[CONSULTATION REMINDER — ${params.windowType.toUpperCase()}]*`,
          ``,
          `👤 *Client:* ${params.clientName}`,
          params.clientEmail ? `📧 *Email:* ${params.clientEmail}` : null,
          params.clientPhone ? `📞 *Phone:* ${params.clientPhone}` : null,
          `🗓️ *When:* ${scheduledEat}`,
          `🎥 *Meet:* ${meetUrl}`,
        ]
          .filter((l): l is string => l !== null)
          .join('\n'),
      })
    } catch (err: any) {
      console.warn('[Reminder Notify] Owner WhatsApp warning:', err?.message || err)
    }
  }

  // 4. Owner Email Reminder
  if (resendKey && ownerEmail) {
    try {
      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [ownerEmail],
          reply_to: params.clientEmail || ownerEmail,
          subject: `[REMINDER ${params.windowType.toUpperCase()}] ${params.title} — ${scheduledEat}`,
          html: `<div style="font-family:Inter,Arial,sans-serif;padding:20px;background:#0f172a;color:#e2e8f0;border-radius:10px;">
            <h3 style="margin:0 0 10px;color:#f59e0b;">⏰ Consultation Reminder (${escapeHtml(label)})</h3>
            <p style="margin:4px 0;"><strong>Client:</strong> ${escapeHtml(params.clientName)}</p>
            ${
              params.clientEmail
                ? `<p style="margin:4px 0;"><strong>Email:</strong> ${escapeHtml(
                    params.clientEmail
                  )}</p>`
                : ''
            }
            ${
              params.clientPhone
                ? `<p style="margin:4px 0;"><strong>Phone:</strong> ${escapeHtml(
                    params.clientPhone
                  )}</p>`
                : ''
            }
            <p style="margin:4px 0;"><strong>When:</strong> ${escapeHtml(scheduledEat)}</p>
            <p style="margin:12px 0 0;"><a href="${escapeHtml(
              meetUrl
            )}" style="display:inline-block;padding:10px 16px;background:#C9A66B;color:#111111;text-decoration:none;border-radius:8px;font-weight:600;">Join Google Meet</a></p>
          </div>`,
        }),
      })
    } catch (err: any) {
      console.warn('[Reminder Notify] Owner email warning:', err?.message || err)
    }
  }
}
