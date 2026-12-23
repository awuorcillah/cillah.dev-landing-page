export interface SendWhatsAppOptions {
  to: string
  bodyText: string
  bookingId: string
}

/**
 * Sends an interactive WhatsApp message via Meta WhatsApp Cloud API with Proceed & Cancel buttons.
 */
export async function sendWhatsAppInteractiveButtons({
  to,
  bodyText,
  bookingId
}: SendWhatsAppOptions) {
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN

  if (!phoneNumberId || !accessToken) {
    console.warn('[WhatsApp API] Missing WHATSAPP_PHONE_NUMBER_ID or WHATSAPP_ACCESS_TOKEN in env')
    return {
      success: false,
      error: 'Meta WhatsApp Cloud API credentials not configured on server (.env)'
    }
  }

  // Format phone number to international format without + (e.g. 254712345678)
  let cleanPhone = to.trim().replace(/\D/g, '')
  if (cleanPhone.startsWith('0')) {
    cleanPhone = '254' + cleanPhone.substring(1)
  } else if (!cleanPhone.startsWith('254') && cleanPhone.length === 9) {
    cleanPhone = '254' + cleanPhone
  }

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: cleanPhone,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: {
        text: bodyText
      },
      action: {
        buttons: [
          {
            type: 'reply',
            reply: {
              id: `proceed_${bookingId}`,
              title: 'Proceed'
            }
          },
          {
            type: 'reply',
            reply: {
              id: `cancel_${bookingId}`,
              title: 'Cancel'
            }
          }
        ]
      }
    }
  }

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneNumberId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    })

    const data = await res.json()
    if (!res.ok) {
      console.error('[WhatsApp API] Meta Error:', data)
      return {
        success: false,
        error: data?.error?.error_user_msg || data?.error?.message || `WhatsApp API error (HTTP ${res.status})`,
        errorCode: data?.error?.code,
        data,
      }
    }

    return { success: true, data }
  } catch (err: any) {
    console.error('[WhatsApp API] Exception:', err)
    return { success: false, error: err.message || 'Network exception sending WhatsApp message' }
  }
}

function normalizeWhatsAppRecipient(to: string): string {
  let cleanPhone = to.trim().replace(/\D/g, '')
  if (cleanPhone.startsWith('0')) {
    cleanPhone = '254' + cleanPhone.substring(1)
  } else if (!cleanPhone.startsWith('254') && cleanPhone.length === 9) {
    cleanPhone = '254' + cleanPhone
  }
  return cleanPhone
}

/**
 * Sends a standard text message via Meta WhatsApp Cloud API.
 */
export async function sendWhatsAppTextMessage({
  to,
  text,
  phoneNumberId: overridePhoneNumberId,
  accessToken: overrideAccessToken,
  contextMessageId,
}: {
  to: string
  text: string
  phoneNumberId?: string | null
  accessToken?: string | null
  contextMessageId?: string | null
}) {
  const phoneNumberId = (overridePhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
  const accessToken = (overrideAccessToken || process.env.WHATSAPP_ACCESS_TOKEN || '').trim()

  if (!phoneNumberId || !accessToken) {
    console.warn('[WhatsApp API] Missing WHATSAPP credentials in env or org connection')
    return { success: false, error: 'WhatsApp API credentials missing' }
  }

  const cleanPhone = normalizeWhatsAppRecipient(to)

  const payload: Record<string, any> = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: cleanPhone,
    type: 'text',
    text: {
      preview_url: true,
      body: text,
    },
    ...(contextMessageId ? { context: { message_id: contextMessageId } } : {}),
  }

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    })

    const data = await res.json().catch(() => ({}))
    if (!res.ok || data?.error) {
      return {
        success: false,
        error:
          data?.error?.error_user_msg ||
          data?.error?.message ||
          `WhatsApp API error (HTTP ${res.status})`,
        errorCode: data?.error?.code,
        data,
      }
    }
    return { success: true, data }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
}

export type WhatsAppRichPayload =
  | { kind: 'image'; link: string; caption?: string }
  | { kind: 'video'; link: string; caption?: string }
  | { kind: 'audio'; link: string }
  | { kind: 'document'; link: string; filename?: string; caption?: string }
  | { kind: 'sticker'; link: string }
  | { kind: 'location'; latitude: number; longitude: number; name?: string; address?: string }
  | { kind: 'contact'; name: string; phone: string; email?: string; org?: string }
  | { kind: 'poll'; question: string; options: string[] }
  | { kind: 'text'; body: string }

/**
 * Sends rich WhatsApp Cloud API messages (media, voice notes, documents, stickers, location, contact vCard, interactive polls).
 */
export async function sendWhatsAppRichMessage({
  to,
  message,
  phoneNumberId: overridePhoneNumberId,
  accessToken: overrideAccessToken,
  contextMessageId,
}: {
  to: string
  message: WhatsAppRichPayload
  phoneNumberId?: string | null
  accessToken?: string | null
  contextMessageId?: string | null
}) {
  const phoneNumberId = (overridePhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
  const accessToken = (overrideAccessToken || process.env.WHATSAPP_ACCESS_TOKEN || '').trim()

  if (!phoneNumberId || !accessToken) {
    return { success: false, error: 'WhatsApp API credentials missing' }
  }

  const cleanPhone = normalizeWhatsAppRecipient(to)
  const base: Record<string, any> = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: cleanPhone,
    ...(contextMessageId ? { context: { message_id: contextMessageId } } : {}),
  }

  let bodyPayload: Record<string, any>
  switch (message.kind) {
    case 'image':
      bodyPayload = {
        ...base,
        type: 'image',
        image: {
          link: message.link,
          ...(message.caption ? { caption: message.caption } : {}),
        },
      }
      break
    case 'video':
      bodyPayload = {
        ...base,
        type: 'video',
        video: {
          link: message.link,
          ...(message.caption ? { caption: message.caption } : {}),
        },
      }
      break
    case 'audio':
      bodyPayload = {
        ...base,
        type: 'audio',
        audio: {
          link: message.link,
        },
      }
      break
    case 'document':
      bodyPayload = {
        ...base,
        type: 'document',
        document: {
          link: message.link,
          ...(message.filename ? { filename: message.filename } : {}),
          ...(message.caption ? { caption: message.caption } : {}),
        },
      }
      break
    case 'sticker':
      bodyPayload = {
        ...base,
        type: 'sticker',
        sticker: {
          link: message.link,
        },
      }
      break
    case 'location':
      bodyPayload = {
        ...base,
        type: 'location',
        location: {
          latitude: Number(message.latitude),
          longitude: Number(message.longitude),
          ...(message.name ? { name: message.name } : {}),
          ...(message.address ? { address: message.address } : {}),
        },
      }
      break
    case 'contact': {
      const fullName = message.name.trim() || 'Contact'
      const firstName = fullName.split(/\s+/)[0] || fullName
      bodyPayload = {
        ...base,
        type: 'contacts',
        contacts: [
          {
            name: {
              formatted_name: fullName,
              first_name: firstName,
            },
            phones: [
              {
                phone: message.phone.trim(),
                type: 'CELL',
              },
            ],
            ...(message.email?.trim()
              ? { emails: [{ email: message.email.trim(), type: 'WORK' }] }
              : {}),
            ...(message.org?.trim()
              ? { org: { company: message.org.trim() } }
              : {}),
          },
        ],
      }
      break
    }
    case 'poll': {
      const cleanOptions = message.options
        .map((o) => String(o || '').trim())
        .filter(Boolean)
        .slice(0, 10)
      if (cleanOptions.length <= 3) {
        bodyPayload = {
          ...base,
          type: 'interactive',
          interactive: {
            type: 'button',
            body: { text: message.question.trim() || 'Please choose an option:' },
            action: {
              buttons: cleanOptions.map((opt, idx) => ({
                type: 'reply',
                reply: {
                  id: `poll_${Date.now()}_${idx}`,
                  title: opt.slice(0, 20),
                },
              })),
            },
          },
        }
      } else {
        bodyPayload = {
          ...base,
          type: 'interactive',
          interactive: {
            type: 'list',
            body: { text: message.question.trim() || 'Please choose an option:' },
            action: {
              button: 'View options',
              sections: [
                {
                  title: 'Options',
                  rows: cleanOptions.map((opt, idx) => ({
                    id: `poll_${Date.now()}_${idx}`,
                    title: opt.slice(0, 24),
                  })),
                },
              ],
            },
          },
        }
      }
      break
    }
    case 'text':
    default:
      bodyPayload = {
        ...base,
        type: 'text',
        text: {
          preview_url: true,
          body: message.body,
        },
      }
      break
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(bodyPayload),
      }
    )

    const data = await res.json().catch(() => ({}))
    if (!res.ok || data?.error) {
      return {
        success: false,
        error:
          data?.error?.error_user_msg ||
          data?.error?.message ||
          `WhatsApp API error (HTTP ${res.status})`,
        errorCode: data?.error?.code,
        data,
      }
    }
    return { success: true, data }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
}

/**
 * Sends or removes an emoji reaction on a specific WhatsApp message.
 * Passing an empty string for `emoji` removes the reaction.
 */
export async function sendWhatsAppReaction({
  to,
  messageId,
  emoji,
  phoneNumberId: overridePhoneNumberId,
  accessToken: overrideAccessToken,
}: {
  to: string
  messageId: string
  emoji: string
  phoneNumberId?: string | null
  accessToken?: string | null
}) {
  const phoneNumberId = (overridePhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
  const accessToken = (overrideAccessToken || process.env.WHATSAPP_ACCESS_TOKEN || '').trim()

  if (!phoneNumberId || !accessToken) {
    return { success: false, error: 'WhatsApp API credentials missing' }
  }

  const cleanPhone = normalizeWhatsAppRecipient(to)
  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: cleanPhone,
    type: 'reaction',
    reaction: {
      message_id: messageId,
      emoji,
    },
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    )

    const data = await res.json().catch(() => ({}))
    if (!res.ok || data?.error) {
      return {
        success: false,
        error:
          data?.error?.error_user_msg ||
          data?.error?.message ||
          `WhatsApp reaction error (HTTP ${res.status})`,
        errorCode: data?.error?.code,
        data,
      }
    }
    return { success: true, data }
  } catch (err: any) {
    return { success: false, error: err.message }
  }
}

export interface ApprovedWhatsAppTemplate {
  name: string
  language: string
  status: string
  bodyText: string
  paramCount: number
}

const templateCache = new Map<string, { expiresAt: number; templates: ApprovedWhatsAppTemplate[] }>()
const TEMPLATE_CACHE_TTL_MS = 10 * 60 * 1000

function sanitizeTemplateParam(raw: string): string {
  const cleaned = String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/ {4,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 900)
  return cleaned || 'N/A'
}

/**
 * Fetches APPROVED Meta WhatsApp message templates for a WABA (cached 10 minutes)
 * and finds the best match by exact name or prefix (e.g. `cillah_new_lead_alert` matches
 * `cillah_new_lead_alert_`), returning exact language code and `{{N}}` parameter count.
 */
export async function findApprovedWhatsAppTemplate(
  namePrefix: string,
  options?: { wabaId?: string | null; accessToken?: string | null }
): Promise<ApprovedWhatsAppTemplate | null> {
  const wabaId = (options?.wabaId || process.env.WHATSAPP_WABA_ID || '4476879165959516').trim()
  const accessToken = (options?.accessToken || process.env.WHATSAPP_ACCESS_TOKEN || '').trim()
  if (!wabaId || !accessToken) return null

  const now = Date.now()
  let templates: ApprovedWhatsAppTemplate[] | null = null
  const cached = templateCache.get(wabaId)
  if (cached && cached.expiresAt > now) {
    templates = cached.templates
  } else {
    try {
      const url = `https://graph.facebook.com/v21.0/${encodeURIComponent(
        wabaId
      )}/message_templates?fields=name,status,language,components&limit=50`
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !Array.isArray(json?.data)) {
        console.warn('[WhatsApp Template Lookup] Failed:', json?.error?.message || res.status)
        return null
      }
      const loaded: ApprovedWhatsAppTemplate[] = json.data
        .filter((t: any) => String(t?.status || '').toUpperCase() === 'APPROVED' && t?.name)
        .map((t: any) => {
          const components: any[] = Array.isArray(t?.components) ? t.components : []
          const bodyComp = components.find(
            (c) => String(c?.type || '').toUpperCase() === 'BODY'
          )
          const bodyText = String(bodyComp?.text || '')
          const matches = Array.from(bodyText.matchAll(/\{\{(\d+)\}\}/g)).map((m) =>
            Number(m[1])
          )
          const paramCount = matches.length > 0 ? Math.max(...matches) : 0
          return {
            name: String(t.name),
            language: String(t.language || 'en'),
            status: String(t.status),
            bodyText,
            paramCount,
          }
        })
      templates = loaded
      templateCache.set(wabaId, { expiresAt: now + TEMPLATE_CACHE_TTL_MS, templates: loaded })
    } catch (err: any) {
      console.warn('[WhatsApp Template Lookup] Exception:', err?.message || err)
      return null
    }
  }

  if (!templates || templates.length === 0) return null
  const target = namePrefix.trim().toLowerCase()
  const exact = templates.find((t) => t.name.toLowerCase() === target)
  if (exact) return exact
  return templates.find((t) => t.name.toLowerCase().startsWith(target)) || null
}

/**
 * Sends an approved Meta WhatsApp Utility/Marketing template message.
 */
export async function sendWhatsAppTemplateMessage({
  to,
  templateName,
  language = 'en',
  bodyParameters = [],
  phoneNumberId: overridePhoneNumberId,
  accessToken: overrideAccessToken,
}: {
  to: string
  templateName: string
  language?: string
  bodyParameters?: string[]
  phoneNumberId?: string | null
  accessToken?: string | null
}) {
  const phoneNumberId = (overridePhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
  const accessToken = (overrideAccessToken || process.env.WHATSAPP_ACCESS_TOKEN || '').trim()

  if (!phoneNumberId || !accessToken) {
    return { success: false, error: 'WhatsApp API credentials missing' }
  }

  let cleanPhone = to.trim().replace(/\D/g, '')
  if (cleanPhone.startsWith('0')) {
    cleanPhone = '254' + cleanPhone.substring(1)
  } else if (!cleanPhone.startsWith('254') && cleanPhone.length === 9) {
    cleanPhone = '254' + cleanPhone
  }

  const sanitizedParams = bodyParameters.map(sanitizeTemplateParam)
  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: cleanPhone,
    type: 'template',
    template: {
      name: templateName,
      language: { code: language },
      ...(sanitizedParams.length > 0
        ? {
            components: [
              {
                type: 'body',
                parameters: sanitizedParams.map((text) => ({ type: 'text', text })),
              },
            ],
          }
        : {}),
    },
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data?.error) {
      return {
        success: false,
        error:
          data?.error?.error_user_msg ||
          data?.error?.message ||
          `WhatsApp template API error (HTTP ${res.status})`,
        errorCode: data?.error?.code,
        data,
      }
    }
    return { success: true, data }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error sending template' }
  }
}

/**
 * Sends a generic interactive WhatsApp reply-button message (1 to 3 buttons, titles max 20 chars).
 */
export async function sendWhatsAppReplyButtons({
  to,
  bodyText,
  buttons,
  footerText,
  phoneNumberId: overridePhoneNumberId,
  accessToken: overrideAccessToken,
}: {
  to: string
  bodyText: string
  buttons: Array<{ id: string; title: string }>
  footerText?: string
  phoneNumberId?: string | null
  accessToken?: string | null
}) {
  const phoneNumberId = (overridePhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
  const accessToken = (overrideAccessToken || process.env.WHATSAPP_ACCESS_TOKEN || '').trim()

  if (!phoneNumberId || !accessToken) {
    return { success: false, error: 'WhatsApp API credentials missing' }
  }

  const safeButtons = buttons
    .filter((b) => b && b.id && b.title)
    .slice(0, 3)
    .map((b) => ({
      type: 'reply',
      reply: {
        id: String(b.id).slice(0, 256),
        title: String(b.title).trim().slice(0, 20),
      },
    }))

  if (safeButtons.length === 0) {
    return sendWhatsAppTextMessage({
      to,
      text: bodyText,
      phoneNumberId,
      accessToken,
    })
  }

  const cleanPhone = normalizeWhatsAppRecipient(to)
  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: cleanPhone,
    type: 'interactive',
    interactive: {
      type: 'button',
      body: { text: bodyText.slice(0, 1024) },
      ...(footerText ? { footer: { text: footerText.slice(0, 60) } } : {}),
      action: { buttons: safeButtons },
    },
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data?.error) {
      return {
        success: false,
        error:
          data?.error?.error_user_msg ||
          data?.error?.message ||
          `WhatsApp interactive API error (HTTP ${res.status})`,
        errorCode: data?.error?.code,
        data,
      }
    }
    return { success: true, data }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error sending buttons' }
  }
}

/**
 * Sends an interactive WhatsApp List menu (supports 4+ options, max 10 rows).
 */
export async function sendWhatsAppListMessage({
  to,
  bodyText,
  buttonLabel = 'Choose Option',
  rows,
  footerText,
  phoneNumberId: overridePhoneNumberId,
  accessToken: overrideAccessToken,
}: {
  to: string
  bodyText: string
  buttonLabel?: string
  rows: Array<{ id: string; title: string; description?: string }>
  footerText?: string
  phoneNumberId?: string | null
  accessToken?: string | null
}) {
  const phoneNumberId = (overridePhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
  const accessToken = (overrideAccessToken || process.env.WHATSAPP_ACCESS_TOKEN || '').trim()

  if (!phoneNumberId || !accessToken) {
    return { success: false, error: 'WhatsApp API credentials missing' }
  }

  const safeRows = rows
    .filter((r) => r && r.id && r.title)
    .slice(0, 10)
    .map((r) => ({
      id: String(r.id).slice(0, 200),
      title: String(r.title).trim().slice(0, 24),
      ...(r.description ? { description: String(r.description).trim().slice(0, 72) } : {}),
    }))

  const cleanPhone = normalizeWhatsAppRecipient(to)
  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: cleanPhone,
    type: 'interactive',
    interactive: {
      type: 'list',
      body: { text: bodyText.slice(0, 1024) },
      ...(footerText ? { footer: { text: footerText.slice(0, 60) } } : {}),
      action: {
        button: buttonLabel.slice(0, 20),
        sections: [{ title: 'Options', rows: safeRows }],
      },
    },
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data?.error) {
      return {
        success: false,
        error:
          data?.error?.error_user_msg ||
          data?.error?.message ||
          `WhatsApp list API error (HTTP ${res.status})`,
        errorCode: data?.error?.code,
        data,
      }
    }
    return { success: true, data }
  } catch (err: any) {
    return { success: false, error: err?.message || 'Network error sending list' }
  }
}

/**
 * Sends a clickable WhatsApp CTA URL button (with automatic plain-link fallback).
 */
export async function sendWhatsAppCtaUrlButton({
  to,
  bodyText,
  buttonText,
  url,
  footerText,
  phoneNumberId: overridePhoneNumberId,
  accessToken: overrideAccessToken,
}: {
  to: string
  bodyText: string
  buttonText: string
  url: string
  footerText?: string
  phoneNumberId?: string | null
  accessToken?: string | null
}) {
  const phoneNumberId = (overridePhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
  const accessToken = (overrideAccessToken || process.env.WHATSAPP_ACCESS_TOKEN || '').trim()

  if (!phoneNumberId || !accessToken) {
    return { success: false, error: 'WhatsApp API credentials missing' }
  }

  const cleanPhone = normalizeWhatsAppRecipient(to)
  const safeBody = (bodyText || 'Tap the button below to continue:').slice(0, 1024)
  const safeLabel = (buttonText || 'Open Link').trim().slice(0, 20)
  const safeUrl = String(url || '').trim()

  const payload = {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: cleanPhone,
    type: 'interactive',
    interactive: {
      type: 'cta_url',
      body: { text: safeBody },
      ...(footerText ? { footer: { text: String(footerText).slice(0, 60) } } : {}),
      action: {
        name: 'cta_url',
        parameters: {
          display_text: safeLabel,
          url: safeUrl,
        },
      },
    },
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      }
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data?.error) {
      // Fallback cleanly to plain link text message so client ALWAYS receives the link
      return await sendWhatsAppTextMessage({
        to: cleanPhone,
        text: `${safeBody}\n\n${safeLabel}:\n${safeUrl}`,
        phoneNumberId,
        accessToken,
      })
    }
    return { success: true, data }
  } catch {
    return await sendWhatsAppTextMessage({
      to: cleanPhone,
      text: `${safeBody}\n\n${safeLabel}:\n${safeUrl}`,
      phoneNumberId,
      accessToken,
    })
  }
}
