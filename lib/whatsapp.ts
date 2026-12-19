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

/**
 * Sends a standard text message via Meta WhatsApp Cloud API.
 */
export async function sendWhatsAppTextMessage({
  to,
  text,
  phoneNumberId: overridePhoneNumberId,
  accessToken: overrideAccessToken,
}: {
  to: string
  text: string
  phoneNumberId?: string | null
  accessToken?: string | null
}) {
  const phoneNumberId = (overridePhoneNumberId || process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
  const accessToken = (overrideAccessToken || process.env.WHATSAPP_ACCESS_TOKEN || '').trim()

  if (!phoneNumberId || !accessToken) {
    console.warn('[WhatsApp API] Missing WHATSAPP credentials in env or org connection')
    return { success: false, error: 'WhatsApp API credentials missing' }
  }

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
    type: 'text',
    text: {
      body: text
    }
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
