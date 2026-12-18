import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import { decryptToken } from '@/lib/social-crypto'

interface ResolvedWhatsAppCloud {
  connected: boolean
  source: 'org_connection' | 'env_fallback' | 'none'
  accessToken: string | null
  account: {
    account_name: string | null
    waba_id: string | null
    phone_number_id: string | null
    display_phone_number: string | null
  }
}

function normalizeWhatsAppPhone(input: string): string {
  const digits = input.replace(/[^\d]/g, '')
  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`
  }
  return digits
}

async function discoverWabaId(accessToken: string): Promise<string | null> {
  const appId = (process.env.META_APP_ID || '').trim()
  const appSecret = (process.env.META_APP_SECRET || '').trim()

  if (appId && appSecret) {
    const debugUrl = new URL('https://graph.facebook.com/v21.0/debug_token')
    debugUrl.searchParams.set('input_token', accessToken)
    debugUrl.searchParams.set('access_token', `${appId}|${appSecret}`)
    const debugRes = await fetch(debugUrl.toString()).catch(() => null)
    const debugData = debugRes ? await debugRes.json().catch(() => ({})) : {}
    const granularScopes = Array.isArray(debugData?.data?.granular_scopes)
      ? debugData.data.granular_scopes
      : []
    for (const gs of granularScopes) {
      if (
        (gs?.scope === 'whatsapp_business_management' ||
          gs?.scope === 'whatsapp_business_messaging') &&
        Array.isArray(gs?.target_ids) &&
        gs.target_ids.length > 0
      ) {
        const tid = String(gs.target_ids[0] || '').trim()
        if (tid) return tid
      }
    }
  }

  const bizUrl = new URL('https://graph.facebook.com/v21.0/me/businesses')
  bizUrl.searchParams.set(
    'fields',
    'owned_whatsapp_business_accounts{id,name},client_whatsapp_business_accounts{id,name}'
  )
  bizUrl.searchParams.set('access_token', accessToken)
  const bizRes = await fetch(bizUrl.toString()).catch(() => null)
  const bizJson = bizRes ? await bizRes.json().catch(() => ({})) : {}
  const businesses = Array.isArray(bizJson?.data) ? bizJson.data : []
  for (const biz of businesses) {
    const owned = Array.isArray(biz?.owned_whatsapp_business_accounts?.data)
      ? biz.owned_whatsapp_business_accounts.data
      : []
    const client = Array.isArray(biz?.client_whatsapp_business_accounts?.data)
      ? biz.client_whatsapp_business_accounts.data
      : []
    const first = [...owned, ...client][0]
    if (first?.id) return String(first.id)
  }

  return null
}

async function resolveWhatsAppCloud(
  orgSlug: string,
  db: any
): Promise<ResolvedWhatsAppCloud> {
  const { data: rows } = await db
    .from('marketing_social_connections')
    .select('account_id, account_name, account_handle, access_token_enc, metadata, updated_at')
    .eq('organization_slug', orgSlug)
    .eq('provider', 'whatsapp')
    .eq('status', 'connected')
    .order('updated_at', { ascending: false })

  const list = Array.isArray(rows) ? rows : []
  const cloudRow = list.find((r: any) => r?.metadata?.mode === 'cloud_api') || null

  if (cloudRow) {
    const token =
      decryptToken(cloudRow.access_token_enc) ||
      (process.env.WHATSAPP_ACCESS_TOKEN || '').trim() ||
      null
    let wabaId = cloudRow?.metadata?.waba_id ? String(cloudRow.metadata.waba_id) : null
    const phoneNumberId = cloudRow?.metadata?.phone_number_id
      ? String(cloudRow.metadata.phone_number_id)
      : null
    const displayPhone =
      cloudRow?.metadata?.display_phone_number || cloudRow?.account_handle || null

    if (token && !wabaId) {
      wabaId = await discoverWabaId(token)
    }

    if (token) {
      return {
        connected: Boolean(phoneNumberId || wabaId),
        source: 'org_connection',
        accessToken: token,
        account: {
          account_name: cloudRow.account_name || 'WhatsApp Business',
          waba_id: wabaId,
          phone_number_id: phoneNumberId,
          display_phone_number: displayPhone,
        },
      }
    }
  }

  const envToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim()
  const envPhoneId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim()
  let envWabaId = (process.env.WHATSAPP_WABA_ID || '').trim() || null

  if (envToken) {
    if (!envWabaId) {
      envWabaId = await discoverWabaId(envToken)
    }
    return {
      connected: Boolean(envPhoneId || envWabaId),
      source: 'env_fallback',
      accessToken: envToken,
      account: {
        account_name: 'WhatsApp Cloud API (Platform)',
        waba_id: envWabaId,
        phone_number_id: envPhoneId || null,
        display_phone_number: envPhoneId || null,
      },
    }
  }

  return {
    connected: false,
    source: 'none',
    accessToken: null,
    account: {
      account_name: null,
      waba_id: null,
      phone_number_id: null,
      display_phone_number: null,
    },
  }
}

const sendMessageSchema = z.object({
  action: z.literal('send_message'),
  org: z.string().default('cillah-dev'),
  to: z.string().trim().min(7, 'Enter recipient WhatsApp number'),
  message_type: z.enum(['text', 'template']).default('text'),
  text: z.string().optional(),
  template_name: z.string().optional(),
  template_language: z.string().default('en_US'),
  phone_number_id: z.string().optional(),
})

const createTemplateSchema = z.object({
  action: z.literal('create_template'),
  org: z.string().default('cillah-dev'),
  name: z.string().trim().min(2, 'Enter a template name'),
  category: z.enum(['UTILITY', 'MARKETING', 'AUTHENTICATION']).default('UTILITY'),
  language: z.string().trim().min(2).default('en_US'),
  header_text: z.string().optional(),
  body_text: z.string().trim().min(2, 'Enter message body text'),
  footer_text: z.string().optional(),
  waba_id: z.string().optional(),
})

const postBodySchema = z.discriminatedUnion('action', [
  sendMessageSchema,
  createTemplateSchema,
])

export async function GET(request: NextRequest) {
  const orgSlug = request.nextUrl.searchParams.get('org') || 'cillah-dev'
  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase
  const resolved = await resolveWhatsAppCloud(orgSlug, db)

  let templates: any[] = []
  let templatesError: string | null = null

  if (resolved.accessToken && resolved.account.waba_id) {
    try {
      const tplUrl = new URL(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(
          resolved.account.waba_id
        )}/message_templates`
      )
      tplUrl.searchParams.set('fields', 'id,name,status,category,language,components')
      tplUrl.searchParams.set('limit', '30')

      const res = await fetch(tplUrl.toString(), {
        headers: { Authorization: `Bearer ${resolved.accessToken}` },
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || json.error) {
        templatesError =
          json?.error?.message || `Failed to load message templates (HTTP ${res.status})`
      } else {
        templates = Array.isArray(json.data) ? json.data : []
      }
    } catch (err: any) {
      templatesError = err?.message || 'Network error loading message templates'
    }
  }

  return NextResponse.json({
    connected: resolved.connected,
    source: resolved.source,
    account: resolved.account,
    templates,
    templatesError,
  })
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json()
    const parsed = postBodySchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid request payload' },
        { status: 400 }
      )
    }

    const input = parsed.data
    const { context, supabase, error, status } = await resolveMarketingAuth(input.org)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }
    if (!context.permissions.canPublishDirectly) {
      return NextResponse.json(
        { error: 'Only Marketing Admins or Publishers can manage WhatsApp Cloud messaging.' },
        { status: 403 }
      )
    }

    const db = getServiceRoleClient() || supabase
    const resolved = await resolveWhatsAppCloud(input.org, db)
    if (!resolved.accessToken) {
      return NextResponse.json(
        {
          error:
            'No connected WhatsApp Cloud API account found. Connect WhatsApp via Meta Embedded Signup first.',
        },
        { status: 400 }
      )
    }

    if (input.action === 'send_message') {
      const phoneNumberId = (input.phone_number_id || resolved.account.phone_number_id || '').trim()
      if (!phoneNumberId) {
        return NextResponse.json(
          { error: 'Missing WhatsApp Phone Number ID. Connect via Embedded Signup first.' },
          { status: 400 }
        )
      }

      const cleanTo = normalizeWhatsAppPhone(input.to)
      if (cleanTo.length < 10) {
        return NextResponse.json(
          { error: 'Enter a valid WhatsApp phone number with country code (e.g. +2547...).' },
          { status: 400 }
        )
      }

      if (input.message_type === 'text' && !(input.text || '').trim()) {
        return NextResponse.json({ error: 'Enter a message to send.' }, { status: 400 })
      }
      if (input.message_type === 'template' && !(input.template_name || '').trim()) {
        return NextResponse.json({ error: 'Select or enter a template name.' }, { status: 400 })
      }

      const payload =
        input.message_type === 'template'
          ? {
              messaging_product: 'whatsapp',
              to: cleanTo,
              type: 'template',
              template: {
                name: (input.template_name || '').trim(),
                language: { code: (input.template_language || 'en_US').trim() },
              },
            }
          : {
              messaging_product: 'whatsapp',
              to: cleanTo,
              type: 'text',
              text: { body: (input.text || '').trim() },
            }

      const res = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resolved.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      )
      const data = await res.json().catch(() => ({}))
      if (!res.ok || data.error) {
        return NextResponse.json(
          {
            error:
              data?.error?.error_user_msg ||
              data?.error?.message ||
              `WhatsApp API error (HTTP ${res.status})`,
          },
          { status: 400 }
        )
      }

      // Best-effort log outbound message/template to Unified Marketing Inbox
      try {
        const sentBody =
          input.message_type === 'template'
            ? `[Template: ${(input.template_name || '').trim()}]`
            : (input.text || '').trim()
        if (sentBody) {
          const nowIso = new Date().toISOString()
          const extThreadId = `wa-${cleanTo}`
          const contactHandle = `+${cleanTo.replace(/^\+/, '')}`
          const senderName = context.fullName || context.email.split('@')[0]

          const { data: existingThread } = await db
            .from('marketing_inbox_threads')
            .select('id, contact_name, metadata')
            .eq('organization_slug', input.org)
            .eq('channel', 'whatsapp')
            .eq('external_thread_id', extThreadId)
            .maybeSingle()

          const nextMetadata = {
            ...((existingThread?.metadata || {}) as Record<string, any>),
            phone_number_id: phoneNumberId,
            waba_id: resolved.account.waba_id || (existingThread?.metadata as any)?.waba_id || null,
            display_phone_number:
              resolved.account.display_phone_number ||
              (existingThread?.metadata as any)?.display_phone_number ||
              null,
            account_name: resolved.account.account_name || 'WhatsApp Business',
            handler_mode: 'human',
            assigned_to_name: senderName,
            last_handled_by_email: context.email,
            last_handled_by_name: senderName,
            human_requested_reason: null,
          }

          let savedThreadId: string | null = null
          if (existingThread?.id) {
            const { data: updated } = await db
              .from('marketing_inbox_threads')
              .update({
                external_account_id: phoneNumberId,
                assigned_to_email: context.email,
                last_message_preview: sentBody.slice(0, 280),
                last_message_at: nowIso,
                unread_count: 0,
                status: 'open',
                metadata: nextMetadata,
                updated_at: nowIso,
              })
              .eq('id', existingThread.id)
              .select('id')
              .single()
            savedThreadId = updated?.id || existingThread.id
          } else {
            const { data: inserted } = await db
              .from('marketing_inbox_threads')
              .upsert(
                {
                  organization_slug: input.org,
                  channel: 'whatsapp',
                  thread_type: 'dm',
                  external_thread_id: extThreadId,
                  external_account_id: phoneNumberId,
                  contact_id: cleanTo,
                  contact_name: contactHandle,
                  contact_handle: contactHandle,
                  assigned_to_email: context.email,
                  last_message_preview: sentBody.slice(0, 280),
                  last_message_at: nowIso,
                  unread_count: 0,
                  status: 'open',
                  metadata: nextMetadata,
                  updated_at: nowIso,
                },
                { onConflict: 'organization_slug,channel,external_thread_id' }
              )
              .select('id')
              .single()
            savedThreadId = inserted?.id || null
          }

          if (savedThreadId) {
            await db.from('marketing_inbox_messages').upsert(
              {
                thread_id: savedThreadId,
                organization_slug: input.org,
                channel: 'whatsapp',
                external_message_id: String(data?.messages?.[0]?.id || `wa-out-${Date.now()}`),
                direction: 'outbound',
                sender_name: senderName,
                sender_id: context.userId,
                body: sentBody,
                sent_at: nowIso,
                sent_by_email: context.email,
                delivery_status: 'sent',
              },
              {
                onConflict: 'organization_slug,channel,external_message_id',
                ignoreDuplicates: true,
              }
            )
          }
        }
      } catch (inboxLogErr) {
        console.warn('[WhatsApp Cloud] Unified inbox outbound log skipped:', inboxLogErr)
      }

      return NextResponse.json({
        ok: true,
        message_id: data?.messages?.[0]?.id || null,
        to: cleanTo,
        response: data,
      })
    }

    // action === 'create_template'
    const targetWabaId = (input.waba_id || resolved.account.waba_id || '').trim()
    if (!targetWabaId) {
      return NextResponse.json(
        {
          error:
            'Missing WhatsApp Business Account ID (WABA ID). Connect via Embedded Signup or enter your WABA ID.',
        },
        { status: 400 }
      )
    }

    const sanitizedName = input.name
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')

    if (!sanitizedName) {
      return NextResponse.json(
        { error: 'Template name must contain lowercase letters, numbers, or underscores.' },
        { status: 400 }
      )
    }

    const components: any[] = []
    if (input.header_text && input.header_text.trim()) {
      components.push({
        type: 'HEADER',
        format: 'TEXT',
        text: input.header_text.trim(),
      })
    }

    const bodyText = input.body_text.trim()
    const placeholderMatches = Array.from(new Set(bodyText.match(/\{\{\d+\}\}/g) || []))
    components.push({
      type: 'BODY',
      text: bodyText,
      ...(placeholderMatches.length > 0
        ? {
            example: {
              body_text: [placeholderMatches.map((_, idx) => `Sample ${idx + 1}`)],
            },
          }
        : {}),
    })

    if (input.footer_text && input.footer_text.trim()) {
      components.push({
        type: 'FOOTER',
        text: input.footer_text.trim(),
      })
    }

    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(targetWabaId)}/message_templates`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resolved.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: sanitizedName,
          category: input.category,
          language: input.language.trim() || 'en_US',
          components,
        }),
      }
    )
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.error) {
      return NextResponse.json(
        {
          error:
            data?.error?.error_user_msg ||
            data?.error?.message ||
            `Failed to create WhatsApp template (HTTP ${res.status})`,
        },
        { status: 400 }
      )
    }

    return NextResponse.json({
      ok: true,
      template: {
        id: data?.id || null,
        name: sanitizedName,
        status: data?.status || 'PENDING',
        category: data?.category || input.category,
      },
    })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Unexpected error processing WhatsApp request' },
      { status: 500 }
    )
  }
}
