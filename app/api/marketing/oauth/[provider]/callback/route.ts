import { NextRequest, NextResponse } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { getServiceRoleClient } from '@/lib/marketing-auth'
import { encryptToken, verifyOAuthState } from '@/lib/social-crypto'
import {
  TIKTOK_MCP_RESOURCE,
  TIKTOK_MCP_SCOPES,
  TIKTOK_MCP_TOKEN_URL,
  createTikTokMcpClient,
} from '@/lib/tiktok-mcp'

function resolveOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host')
  if (process.env.NODE_ENV === 'production' && forwardedHost) {
    return `https://${forwardedHost}`
  }
  return new URL(request.url).origin
}

function redirectBack(
  origin: string,
  returnTo: string,
  params: Record<string, string>,
  clearWaCookie = false
) {
  const safePath = returnTo.startsWith('/') ? returnTo : '/user/dashboard'
  const url = new URL(safePath, origin)
  if (!url.searchParams.has('marketing_tab')) {
    url.searchParams.set('marketing_tab', 'connections')
  }
  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v)
  }
  const res = NextResponse.redirect(url.toString())
  if (clearWaCookie) {
    res.cookies.set('cillah_wa_oauth_state', '', {
      maxAge: 0,
      path: '/api/marketing/oauth/meta/callback',
    })
  }
  return res
}

export async function GET(
  request: NextRequest,
  routeContext: { params: Promise<{ provider: string }> }
) {
  const { provider: rawProvider } = await routeContext.params
  const provider = rawProvider.toLowerCase()
  const origin = resolveOrigin(request)

  const code =
    request.nextUrl.searchParams.get('code') ||
    request.nextUrl.searchParams.get('auth_code')
  const waCookieState =
    provider === 'meta' ? request.cookies.get('cillah_wa_oauth_state')?.value || null : null
  const stateParam = request.nextUrl.searchParams.get('state') || waCookieState
  const oauthError =
    request.nextUrl.searchParams.get('error_description') ||
    request.nextUrl.searchParams.get('error')

  const state = verifyOAuthState(stateParam)
  const returnTo = state?.returnTo || '/user/dashboard'
  const hasWaCookie = Boolean(waCookieState)

  if (oauthError) {
    return redirectBack(
      origin,
      returnTo,
      {
        oauth_error: `Provider denied access: ${oauthError}`,
      },
      hasWaCookie
    )
  }

  if (!state || state.provider !== provider || !code) {
    return redirectBack(
      origin,
      returnTo,
      {
        oauth_error: 'Invalid or expired OAuth session. Please try connecting again.',
      },
      hasWaCookie
    )
  }

  const supabase = await createServerSupabase()
  const db = getServiceRoleClient() || supabase
  const callbackUrl = `${origin}/api/marketing/oauth/${provider}/callback`
  const nowIso = new Date().toISOString()

  try {
    // ────────────────────────────────────────────────────────────────────────
    // 1. META (Facebook Pages + Linked Instagram Business/Creator Accounts)
    // ────────────────────────────────────────────────────────────────────────
    if (provider === 'meta') {
      const appId = process.env.META_APP_ID!
      const appSecret = process.env.META_APP_SECRET!

      // ── 1a. WhatsApp Embedded Signup OAuth Flow ────────────────────────────
      if (state.flow === 'whatsapp_embedded_signup') {
        const exchangeWaCode = async (withRedirectUri: boolean) => {
          const url = new URL('https://graph.facebook.com/v21.0/oauth/access_token')
          url.searchParams.set('client_id', appId)
          url.searchParams.set('client_secret', appSecret)
          if (withRedirectUri) {
            url.searchParams.set('redirect_uri', callbackUrl)
          }
          url.searchParams.set('code', code)
          const res = await fetch(url.toString())
          const data = await res.json().catch(() => ({}))
          return { ok: res.ok, data }
        }

        let shortExchange = await exchangeWaCode(true)
        if (
          (!shortExchange.ok || !shortExchange.data?.access_token) &&
          /redirect_uri/i.test(String(shortExchange.data?.error?.message || ''))
        ) {
          shortExchange = await exchangeWaCode(false)
        }

        if (!shortExchange.ok || !shortExchange.data?.access_token) {
          return redirectBack(
            origin,
            returnTo,
            {
              oauth_error:
                shortExchange.data?.error?.message ||
                'WhatsApp Embedded Signup token exchange failed.',
            },
            true
          )
        }

        const shortToken = String(shortExchange.data.access_token)
        const longUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token')
        longUrl.searchParams.set('grant_type', 'fb_exchange_token')
        longUrl.searchParams.set('client_id', appId)
        longUrl.searchParams.set('client_secret', appSecret)
        longUrl.searchParams.set('fb_exchange_token', shortToken)

        const longRes = await fetch(longUrl.toString()).catch(() => null)
        const longData = longRes ? await longRes.json().catch(() => ({})) : {}
        const accessToken = String(longData?.access_token || shortToken)
        const expiresAt = longData?.expires_in
          ? new Date(Date.now() + Number(longData.expires_in) * 1000).toISOString()
          : null

        const wabaMap = new Map<string, string>()
        const queryWabaId = (request.nextUrl.searchParams.get('waba_id') || '').trim()
        if (queryWabaId) {
          wabaMap.set(queryWabaId, 'WhatsApp Business')
        }

        // Extract WABA IDs granted via debug_token granular_scopes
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
            Array.isArray(gs?.target_ids)
          ) {
            for (const tid of gs.target_ids) {
              const id = String(tid || '').trim()
              if (id && !wabaMap.has(id)) {
                wabaMap.set(id, 'WhatsApp Business')
              }
            }
          }
        }

        // Fallback: query businesses if granular_scopes had no target_ids
        if (wabaMap.size === 0) {
          const bizUrl = new URL('https://graph.facebook.com/v21.0/me/businesses')
          bizUrl.searchParams.set(
            'fields',
            'id,name,owned_whatsapp_business_accounts{id,name},client_whatsapp_business_accounts{id,name}'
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
            for (const w of [...owned, ...client]) {
              if (w?.id) {
                wabaMap.set(String(w.id), String(w.name || biz?.name || 'WhatsApp Business'))
              }
            }
          }
        }

        if (wabaMap.size === 0) {
          return redirectBack(
            origin,
            returnTo,
            {
              oauth_error:
                'WhatsApp Embedded Signup succeeded, but Meta did not return a WhatsApp Business Account ID (WABA). Complete phone selection in the popup and try again.',
            },
            true
          )
        }

        const waConfigId = (process.env.META_WHATSAPP_CONFIG_ID || '1515180857175219').trim()
        const queryPhoneNumberId = (request.nextUrl.searchParams.get('phone_number_id') || '').trim()
        let connectedCount = 0
        const dbErrors: string[] = []

        for (const [wabaId, initialWabaName] of wabaMap.entries()) {
          const wabaInfoRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(wabaId)}?fields=id,name&access_token=${encodeURIComponent(accessToken)}`
          ).catch(() => null)
          const wabaInfo = wabaInfoRes ? await wabaInfoRes.json().catch(() => ({})) : {}
          const wabaName = String(wabaInfo?.name || initialWabaName || 'WhatsApp Business')

          // Subscribe our app to WABA webhooks (awaited so serverless does not terminate early)
          const subRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(wabaId)}/subscribed_apps`,
            {
              method: 'POST',
              headers: { Authorization: `Bearer ${accessToken}` },
            }
          ).catch(() => null)
          const subJson = subRes ? await subRes.json().catch(() => ({})) : {}
          const webhookSubscribed = Boolean(subRes?.ok && !subJson?.error)
          const webhookSubscribeError = subJson?.error?.message
            ? String(subJson.error.message)
            : subRes && !subRes.ok
            ? `HTTP ${subRes.status}`
            : !subRes
            ? 'Network error subscribing app to WABA'
            : null
          if (!webhookSubscribed) {
            console.warn(
              `[WhatsApp OAuth] WABA ${wabaId} subscribed_apps warning:`,
              webhookSubscribeError
            )
          }

          const phonesRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(wabaId)}/phone_numbers?fields=id,display_phone_number,verified_name,quality_rating,status&access_token=${encodeURIComponent(accessToken)}`
          ).catch(() => null)
          const phonesJson = phonesRes ? await phonesRes.json().catch(() => ({})) : {}
          const phones: any[] = Array.isArray(phonesJson?.data) ? phonesJson.data : []

          const records =
            phones.length > 0
              ? phones
              : [
                  {
                    id: queryPhoneNumberId || null,
                    display_phone_number: null,
                    verified_name: wabaName,
                    quality_rating: null,
                  },
                ]

          for (const phone of records) {
            const phoneId = phone?.id ? String(phone.id) : null
            const accountId = phoneId || wabaId
            const accountName = String(phone?.verified_name || wabaName || 'WhatsApp Business')
            const accountHandle = String(phone?.display_phone_number || wabaId)

            const { error: waErr } = await db
              .from('marketing_social_connections')
              .upsert(
                {
                  organization_slug: state.org,
                  provider: 'whatsapp',
                  channel: 'whatsapp_status',
                  account_id: accountId,
                  account_name: accountName,
                  account_handle: accountHandle,
                  access_token_enc: encryptToken(accessToken),
                  token_expires_at: expiresAt,
                  scopes: ['whatsapp_business_management', 'whatsapp_business_messaging'],
                  metadata: {
                    mode: 'cloud_api',
                    waba_id: wabaId,
                    waba_name: wabaName,
                    phone_number_id: phoneId,
                    display_phone_number: phone?.display_phone_number || null,
                    verified_name: phone?.verified_name || null,
                    quality_rating: phone?.quality_rating || null,
                    config_id: waConfigId,
                    webhook_subscribed: webhookSubscribed,
                    webhook_subscribe_error: webhookSubscribeError,
                  },
                  connected_by: state.email,
                  status: 'connected',
                  last_error: null,
                  updated_at: nowIso,
                },
                { onConflict: 'organization_slug,channel,account_id' }
              )

            if (waErr) {
              dbErrors.push(`WA(${accountHandle}): ${waErr.message}`)
            } else {
              connectedCount += 1
            }
          }
        }

        if (connectedCount === 0) {
          return redirectBack(
            origin,
            returnTo,
            {
              oauth_error: `Could not save WhatsApp Business connection: ${dbErrors.join('; ') || 'Unknown DB error'}`,
            },
            true
          )
        }

        return redirectBack(
          origin,
          returnTo,
          {
            oauth_success: `WhatsApp Business connected (${connectedCount} account${connectedCount === 1 ? '' : 's'})!`,
          },
          true
        )
      }

      const tokenUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token')
      tokenUrl.searchParams.set('client_id', appId)
      tokenUrl.searchParams.set('client_secret', appSecret)
      tokenUrl.searchParams.set('redirect_uri', callbackUrl)
      tokenUrl.searchParams.set('code', code)

      const shortRes = await fetch(tokenUrl.toString())
      const shortData = await shortRes.json()
      if (!shortRes.ok || !shortData.access_token) {
        throw new Error(shortData?.error?.message || 'Meta token exchange failed.')
      }

      // Exchange for 60-day long-lived token
      const longUrl = new URL('https://graph.facebook.com/v21.0/oauth/access_token')
      longUrl.searchParams.set('grant_type', 'fb_exchange_token')
      longUrl.searchParams.set('client_id', appId)
      longUrl.searchParams.set('client_secret', appSecret)
      longUrl.searchParams.set('fb_exchange_token', shortData.access_token)

      const longRes = await fetch(longUrl.toString())
      const longData = await longRes.json()
      const userAccessToken = longData.access_token || shortData.access_token
      const expiresAt = longData.expires_in
        ? new Date(Date.now() + Number(longData.expires_in) * 1000).toISOString()
        : null

      // Fetch managed Facebook Pages & their linked Instagram Business Accounts
      const pageFields =
        'id,name,access_token,picture{url},instagram_business_account{id,username,name,profile_picture_url}'
      const pagesUrl = new URL('https://graph.facebook.com/v21.0/me/accounts')
      pagesUrl.searchParams.set('fields', pageFields)
      pagesUrl.searchParams.set('limit', '50')
      pagesUrl.searchParams.set('access_token', userAccessToken)

      const pagesRes = await fetch(pagesUrl.toString())
      const pagesData = await pagesRes.json()
      if (pagesData.error) {
        throw new Error(
          `Meta Graph API (me/accounts): ${pagesData.error.message || 'Permission or token error'}`
        )
      }

      let pages: any[] = Array.isArray(pagesData.data) ? pagesData.data : []

      // Fallback for Meta Business Portfolio-owned Pages (when me/accounts returns empty)
      if (pages.length === 0) {
        const bizUrl = new URL('https://graph.facebook.com/v21.0/me/businesses')
        bizUrl.searchParams.set(
          'fields',
          `id,name,owned_pages{${pageFields}},client_pages{${pageFields}}`
        )
        bizUrl.searchParams.set('access_token', userAccessToken)
        const bizRes = await fetch(bizUrl.toString())
        const bizData = await bizRes.json().catch(() => ({}))
        const businesses = Array.isArray(bizData.data) ? bizData.data : []
        const seen = new Set<string>()
        for (const biz of businesses) {
          const owned = Array.isArray(biz?.owned_pages?.data) ? biz.owned_pages.data : []
          const client = Array.isArray(biz?.client_pages?.data) ? biz.client_pages.data : []
          for (const p of [...owned, ...client]) {
            if (p?.id && !seen.has(String(p.id))) {
              seen.add(String(p.id))
              pages.push(p)
            }
          }
        }
      }

      if (pages.length === 0) {
        const permRes = await fetch(
          `https://graph.facebook.com/v21.0/me/permissions?access_token=${encodeURIComponent(userAccessToken)}`
        )
        const permJson = await permRes.json().catch(() => ({}))
        const granted = Array.isArray(permJson.data)
          ? permJson.data.filter((p: any) => p.status === 'granted').map((p: any) => p.permission)
          : []
        return redirectBack(origin, returnTo, {
          oauth_error: `Meta login succeeded, but Meta returned 0 Facebook Pages (granted scopes: ${granted.join(', ') || 'none'}). Click Connect Meta again → click "Edit access" in the Facebook popup and select your Facebook Page & Instagram account.`,
        })
      }

      // Inspect exact granted scopes so messaging/comments permissions are accurately stored
      const grantedScopesRes = await fetch(
        `https://graph.facebook.com/v21.0/me/permissions?access_token=${encodeURIComponent(
          userAccessToken
        )}`
      ).catch(() => null)
      const grantedScopesJson = grantedScopesRes
        ? await grantedScopesRes.json().catch(() => ({}))
        : {}
      const grantedSet = new Set<string>(
        Array.isArray(grantedScopesJson.data)
          ? grantedScopesJson.data
              .filter((p: any) => p.status === 'granted')
              .map((p: any) => String(p.permission))
          : []
      )

      const fbScopes = [
        'pages_show_list',
        'pages_manage_posts',
        'pages_read_engagement',
        ...(grantedSet.has('pages_read_user_content') ? ['pages_read_user_content'] : []),
        ...(grantedSet.has('pages_manage_engagement') ? ['pages_manage_engagement'] : []),
        ...(grantedSet.has('read_insights') ? ['read_insights'] : []),
        ...(grantedSet.has('pages_messaging') ? ['pages_messaging'] : []),
      ]
      const igScopes = [
        'instagram_basic',
        'instagram_content_publish',
        'instagram_manage_insights',
        ...(grantedSet.has('instagram_manage_messages') ? ['instagram_manage_messages'] : []),
        ...(grantedSet.has('instagram_manage_comments') ? ['instagram_manage_comments'] : []),
      ]

      let connectedCount = 0
      const dbErrors: string[] = []
      for (const page of pages) {
        const pageToken = page.access_token || userAccessToken

        // Subscribe this Page to our Meta App's webhook for real-time DMs, echoes & comments
        await fetch(
          `https://graph.facebook.com/v21.0/${encodeURIComponent(
            String(page.id)
          )}/subscribed_apps`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              subscribed_fields: 'messages,messaging_postbacks,message_echoes,feed',
              access_token: pageToken,
            }),
          }
        ).catch(() => null)

        const { error: fbErr } = await db
          .from('marketing_social_connections')
          .upsert(
            {
              organization_slug: state.org,
              provider: 'meta',
              channel: 'facebook',
              account_id: String(page.id),
              account_name: page.name || 'Facebook Page',
              account_handle: page.name || null,
              account_avatar_url: page.picture?.data?.url || null,
              access_token_enc: encryptToken(pageToken),
              token_expires_at: expiresAt,
              scopes: fbScopes,
              metadata: { fb_page_id: String(page.id) },
              connected_by: state.email,
              status: 'connected',
              last_error: null,
              updated_at: nowIso,
            },
            { onConflict: 'organization_slug,channel,account_id' }
          )

        if (fbErr) {
          dbErrors.push(`FB(${page.name}): ${fbErr.message}`)
        } else {
          connectedCount += 1
        }

        const ig = page.instagram_business_account
        if (ig?.id) {
          const { error: igErr } = await db
            .from('marketing_social_connections')
            .upsert(
              {
                organization_slug: state.org,
                provider: 'meta',
                channel: 'instagram',
                account_id: String(ig.id),
                account_name: ig.name || ig.username || 'Instagram Business',
                account_handle: ig.username ? `@${ig.username}` : null,
                account_avatar_url: ig.profile_picture_url || null,
                access_token_enc: encryptToken(pageToken),
                token_expires_at: expiresAt,
                scopes: igScopes,
                metadata: {
                  ig_user_id: String(ig.id),
                  linked_fb_page_id: String(page.id),
                  page_id: String(page.id),
                },
                connected_by: state.email,
                status: 'connected',
                last_error: null,
                updated_at: nowIso,
              },
              { onConflict: 'organization_slug,channel,account_id' }
            )
          if (igErr) {
            dbErrors.push(`IG(${ig.username || ig.id}): ${igErr.message}`)
          } else {
            connectedCount += 1
          }
        }
      }

      if (connectedCount === 0) {
        return redirectBack(origin, returnTo, {
          oauth_error: `Could not save Meta connection to database: ${dbErrors.join('; ') || 'Unknown DB error'}`,
        })
      }

      return redirectBack(origin, returnTo, {
        oauth_success: `Meta connected (${connectedCount} Facebook/Instagram account${connectedCount === 1 ? '' : 's'})!`,
      })
    }

    // ────────────────────────────────────────────────────────────────────────
    // 1b. DIRECT INSTAGRAM BUSINESS LOGIN (Username & Password — No FB Page Required!)
    // ────────────────────────────────────────────────────────────────────────
    if (provider === 'instagram') {
      const igAppId = (process.env.INSTAGRAM_APP_ID || process.env.META_APP_ID || '').trim()
      const igAppSecret = (
        process.env.INSTAGRAM_APP_SECRET ||
        process.env.META_APP_SECRET ||
        ''
      ).trim()

      const shortRes = await fetch('https://api.instagram.com/oauth/access_token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: igAppId,
          client_secret: igAppSecret,
          grant_type: 'authorization_code',
          redirect_uri: callbackUrl,
          code,
        }),
      })
      const shortData = await shortRes.json().catch(() => ({}))
      if (!shortRes.ok || !shortData.access_token) {
        throw new Error(
          shortData?.error_message ||
            shortData?.error?.message ||
            'Instagram direct login token exchange failed. Check INSTAGRAM_APP_ID, INSTAGRAM_APP_SECRET, and your Redirect URI in Meta Developers.'
        )
      }

      // Exchange for 60-day long-lived Instagram User Access Token
      const longUrl = new URL('https://graph.instagram.com/access_token')
      longUrl.searchParams.set('grant_type', 'ig_exchange_token')
      longUrl.searchParams.set('client_secret', igAppSecret)
      longUrl.searchParams.set('access_token', shortData.access_token)
      const longRes = await fetch(longUrl.toString())
      const longData = await longRes.json().catch(() => ({}))

      const accessToken = String(longData.access_token || shortData.access_token)
      const expiresAt = longData.expires_in
        ? new Date(Date.now() + Number(longData.expires_in) * 1000).toISOString()
        : new Date(Date.now() + 55 * 24 * 60 * 60 * 1000).toISOString()

      const meRes = await fetch(
        `https://graph.instagram.com/v21.0/me?fields=user_id,id,username,name,profile_picture_url&access_token=${encodeURIComponent(
          accessToken
        )}`
      )
      const meData = await meRes.json().catch(() => ({}))
      const igAccountId = String(meData.user_id || meData.id || shortData.user_id || '').trim()
      if (!igAccountId) {
        throw new Error(
          meData?.error?.message ||
            'Could not read Instagram Business/Creator profile. Make sure this Instagram account is set to Professional (Business or Creator).'
        )
      }

      const username = String(meData.username || '').trim()
      const displayName = String(meData.name || username || 'Instagram Account').trim()

      // Subscribe this Instagram account to real-time DMs & comments webhooks
      await fetch(
        `https://graph.instagram.com/v21.0/${encodeURIComponent(
          igAccountId
        )}/subscribed_apps?subscribed_fields=messages,comments&access_token=${encodeURIComponent(
          accessToken
        )}`,
        { method: 'POST' }
      ).catch(() => null)

      const { error: dbErr } = await db
        .from('marketing_social_connections')
        .upsert(
          {
            organization_slug: state.org,
            provider: 'meta',
            channel: 'instagram',
            account_id: igAccountId,
            account_name: displayName,
            account_handle: username ? `@${username.replace(/^@/, '')}` : null,
            account_avatar_url: meData.profile_picture_url || null,
            access_token_enc: encryptToken(accessToken),
            token_expires_at: expiresAt,
            scopes: [
              'instagram_business_basic',
              'instagram_business_manage_messages',
              'instagram_business_manage_comments',
              'instagram_business_content_publish',
              'instagram_business_manage_insights',
            ],
            metadata: {
              auth_method: 'instagram_login',
              api_base: 'https://graph.instagram.com',
              ig_user_id: igAccountId,
              app_scoped_id: meData.id ? String(meData.id) : null,
            },
            connected_by: state.email,
            status: 'connected',
            last_error: null,
            updated_at: nowIso,
          },
          { onConflict: 'organization_slug,channel,account_id' }
        )

      if (dbErr) throw new Error(dbErr.message)

      return redirectBack(origin, returnTo, {
        oauth_success: `Instagram connected (${username ? `@${username}` : displayName})!`,
      })
    }

    // ────────────────────────────────────────────────────────────────────────
    // 2. LINKEDIN
    // ────────────────────────────────────────────────────────────────────────
    if (provider === 'linkedin') {
      const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: callbackUrl,
          client_id: process.env.LINKEDIN_CLIENT_ID!,
          client_secret: process.env.LINKEDIN_CLIENT_SECRET!,
        }),
      })
      const tokenData = await tokenRes.json()
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || 'LinkedIn token exchange failed.')
      }

      const profileRes = await fetch('https://api.linkedin.com/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      })
      const profile = await profileRes.json()
      const memberSub = profile.sub
      if (!memberSub) {
        throw new Error('Could not read LinkedIn profile identity (sub).')
      }

      const expiresAt = tokenData.expires_in
        ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
        : null

      const { error: dbErr } = await db
        .from('marketing_social_connections')
        .upsert(
          {
            organization_slug: state.org,
            provider: 'linkedin',
            channel: 'linkedin',
            account_id: `urn:li:person:${memberSub}`,
            account_name: profile.name || profile.email || 'LinkedIn Profile',
            account_handle: profile.email || null,
            account_avatar_url: profile.picture || null,
            access_token_enc: encryptToken(tokenData.access_token),
            refresh_token_enc: tokenData.refresh_token
              ? encryptToken(tokenData.refresh_token)
              : null,
            token_expires_at: expiresAt,
            scopes: ['openid', 'profile', 'w_member_social'],
            metadata: { linkedin_author_urn: `urn:li:person:${memberSub}` },
            connected_by: state.email,
            status: 'connected',
            last_error: null,
            updated_at: nowIso,
          },
          { onConflict: 'organization_slug,channel,account_id' }
        )

      if (dbErr) throw new Error(dbErr.message)

      return redirectBack(origin, returnTo, {
        oauth_success: `LinkedIn connected (${profile.name || 'Profile'})!`,
      })
    }

    // ────────────────────────────────────────────────────────────────────────
    // 3. YOUTUBE (Google OAuth 2.0 + YouTube Data API v3)
    // ────────────────────────────────────────────────────────────────────────
    if (provider === 'youtube') {
      const clientId = process.env.YOUTUBE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID!
      const clientSecret = process.env.YOUTUBE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET!

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: callbackUrl,
          grant_type: 'authorization_code',
        }),
      })
      const tokenData = await tokenRes.json()
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || 'Google/YouTube token exchange failed.')
      }

      const chanRes = await fetch(
        'https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true',
        { headers: { Authorization: `Bearer ${tokenData.access_token}` } }
      )
      const chanData = await chanRes.json()
      const channel = chanData.items?.[0]
      if (!channel?.id) {
        throw new Error('No YouTube channel found on this Google account.')
      }

      const expiresAt = tokenData.expires_in
        ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
        : null

      const { error: dbErr } = await db
        .from('marketing_social_connections')
        .upsert(
          {
            organization_slug: state.org,
            provider: 'youtube',
            channel: 'youtube',
            account_id: String(channel.id),
            account_name: channel.snippet?.title || 'YouTube Channel',
            account_handle: channel.snippet?.customUrl || null,
            account_avatar_url: channel.snippet?.thumbnails?.default?.url || null,
            access_token_enc: encryptToken(tokenData.access_token),
            refresh_token_enc: tokenData.refresh_token
              ? encryptToken(tokenData.refresh_token)
              : null,
            token_expires_at: expiresAt,
            scopes: ['youtube.upload', 'youtube.readonly', 'yt-analytics.readonly'],
            metadata: { youtube_channel_id: String(channel.id) },
            connected_by: state.email,
            status: 'connected',
            last_error: null,
            updated_at: nowIso,
          },
          { onConflict: 'organization_slug,channel,account_id' }
        )

      if (dbErr) throw new Error(dbErr.message)

      return redirectBack(origin, returnTo, {
        oauth_success: `YouTube connected (${channel.snippet?.title || 'Channel'})!`,
      })
    }

    // ────────────────────────────────────────────────────────────────────────
    // 4. TIKTOK (OAuth v2 + PKCE + Content Posting API)
    // ────────────────────────────────────────────────────────────────────────
    if (provider === 'tiktok') {
      const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_key: process.env.TIKTOK_CLIENT_KEY!.trim(),
          client_secret: process.env.TIKTOK_CLIENT_SECRET!.trim(),
          code,
          grant_type: 'authorization_code',
          redirect_uri: callbackUrl,
          code_verifier: state.codeVerifier || '',
        }),
      })
      const tokenData = await tokenRes.json()
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || tokenData.message || 'TikTok token exchange failed.')
      }

      const userRes = await fetch(
        'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,avatar_url',
        { headers: { Authorization: `Bearer ${tokenData.access_token}` } }
      )
      const userJson = await userRes.json()
      const user = userJson.data?.user || {}
      const openId = user.open_id || tokenData.open_id || `tt_${Date.now()}`

      const expiresAt = tokenData.expires_in
        ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
        : null

      const { error: dbErr } = await db
        .from('marketing_social_connections')
        .upsert(
          {
            organization_slug: state.org,
            provider: 'tiktok',
            channel: 'tiktok',
            account_id: String(openId),
            account_name: user.display_name || 'TikTok Account',
            account_handle: user.display_name ? `@${user.display_name.replace(/\s+/g, '').toLowerCase()}` : null,
            account_avatar_url: user.avatar_url || null,
            access_token_enc: encryptToken(tokenData.access_token),
            refresh_token_enc: tokenData.refresh_token
              ? encryptToken(tokenData.refresh_token)
              : null,
            token_expires_at: expiresAt,
            scopes: ['user.info.basic', 'user.info.stats', 'video.list', 'video.upload', 'video.publish'],
            metadata: { tiktok_open_id: String(openId) },
            connected_by: state.email,
            status: 'connected',
            last_error: null,
            updated_at: nowIso,
          },
          { onConflict: 'organization_slug,channel,account_id' }
        )

      if (dbErr) throw new Error(dbErr.message)

      return redirectBack(origin, returnTo, {
        oauth_success: `TikTok connected (${user.display_name || user.username || 'Account'})!`,
      })
    }

    // ────────────────────────────────────────────────────────────────────────
    // 4b. TIKTOK FOR BUSINESS (Accounts API v1.3 — Direct Post + Captions)
    // ────────────────────────────────────────────────────────────────────────
    if (provider === 'tiktok-business') {
      const appId = (process.env.TIKTOK_BUSINESS_APP_ID || '').trim()
      const appSecret = (process.env.TIKTOK_BUSINESS_APP_SECRET || '').trim()
      if (!appId || !appSecret) {
        throw new Error(
          'TIKTOK_BUSINESS_APP_ID and TIKTOK_BUSINESS_APP_SECRET are not configured.'
        )
      }

      const tokenRes = await fetch(
        'https://business-api.tiktok.com/open_api/v1.3/tt_user/oauth2/token/',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            client_id: appId,
            client_secret: appSecret,
            grant_type: 'authorization_code',
            auth_code: code,
            redirect_uri: callbackUrl,
          }),
        }
      )
      const rawToken = await tokenRes.json().catch(() => ({}))
      const tokenData = rawToken?.data || rawToken
      if (
        !tokenRes.ok ||
        (rawToken?.code !== undefined && Number(rawToken.code) !== 0) ||
        !tokenData?.access_token
      ) {
        throw new Error(
          rawToken?.message ||
            tokenData?.error_description ||
            'TikTok Business token exchange failed.'
        )
      }

      const accessToken = String(tokenData.access_token)
      const refreshToken = tokenData.refresh_token ? String(tokenData.refresh_token) : null
      const businessId = String(
        tokenData.open_id || tokenData.business_id || `tt_biz_${Date.now()}`
      )
      const expiresAt = tokenData.expires_in
        ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
        : null
      const rawScopes = tokenData.scope ?? tokenData.scopes
      const grantedScopes: string[] = Array.isArray(rawScopes)
        ? rawScopes.map(String)
        : typeof rawScopes === 'string' && rawScopes.trim()
        ? rawScopes
            .split(/[,\s]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [
            'user.info.basic',
            'user.info.username',
            'user.info.stats',
            'user.info.profile',
            'video.list',
            'video.publish',
            'comment.list',
            'comment.list.manage',
          ]

      const profileFields = JSON.stringify(['username', 'display_name', 'profile_image'])
      const profileRes = await fetch(
        `https://business-api.tiktok.com/open_api/v1.3/business/get/?business_id=${encodeURIComponent(businessId)}&fields=${encodeURIComponent(profileFields)}`,
        {
          headers: { 'Access-Token': accessToken },
        }
      ).catch(() => null)
      const profileJson = profileRes ? await profileRes.json().catch(() => ({})) : {}
      const profile = profileJson?.data || {}
      const username = String(profile.username || '').trim()
      const displayName = String(profile.display_name || username || 'TikTok Business Account').trim()
      const avatarUrl = profile.profile_image || null
      const handleLabel = username ? `@${username.replace(/^@/, '')}` : null

      const { error: dbErr } = await db
        .from('marketing_social_connections')
        .upsert(
          {
            organization_slug: state.org,
            provider: 'tiktok',
            channel: 'tiktok',
            account_id: businessId,
            account_name: displayName,
            account_handle: handleLabel,
            account_avatar_url: avatarUrl,
            access_token_enc: encryptToken(accessToken),
            refresh_token_enc: refreshToken ? encryptToken(refreshToken) : null,
            token_expires_at: expiresAt,
            scopes: grantedScopes,
            metadata: {
              auth_method: 'tiktok_business',
              api_base: 'https://business-api.tiktok.com',
              business_id: businessId,
              tiktok_open_id: businessId,
            },
            connected_by: state.email,
            status: 'connected',
            last_error: null,
            updated_at: nowIso,
          },
          { onConflict: 'organization_slug,channel,account_id' }
        )

      if (dbErr) throw new Error(dbErr.message)

      return redirectBack(origin, returnTo, {
        oauth_success: `TikTok Business connected (${handleLabel || displayName}) — direct posting with captions & hashtags is now active!`,
      })
    }

    // ────────────────────────────────────────────────────────────────────────
    // 4c. TIKTOK SOCIAL MCP (OAuth 2.1 + PKCE + Dynamic Client Registration)
    // ────────────────────────────────────────────────────────────────────────
    if (provider === 'tiktok-mcp') {
      if (!state.clientId || !state.codeVerifier) {
        throw new Error('Missing TikTok Social MCP OAuth PKCE/client state. Please try connecting again.')
      }

      const tokenRes = await fetch(TIKTOK_MCP_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: callbackUrl,
          client_id: state.clientId,
          code_verifier: state.codeVerifier,
          resource: TIKTOK_MCP_RESOURCE,
        }),
      })
      const tokenData = await tokenRes.json().catch(() => ({}))
      if (!tokenRes.ok || !tokenData?.access_token) {
        throw new Error(
          tokenData?.error_description ||
            tokenData?.error ||
            tokenData?.message ||
            'TikTok Social MCP token exchange failed.'
        )
      }

      const accessToken = String(tokenData.access_token)
      const refreshToken = tokenData.refresh_token ? String(tokenData.refresh_token) : null
      const expiresAt = tokenData.expires_in
        ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
        : null
      const rawScopes = tokenData.scope
      const grantedScopes: string[] =
        typeof rawScopes === 'string' && rawScopes.trim()
          ? rawScopes.split(/[,\s]+/).map((s) => s.trim()).filter(Boolean)
          : TIKTOK_MCP_SCOPES.split(' ')

      let toolCount = 0
      let toolNames: string[] = []
      let displayName: string | null = null
      let username: string | null = null
      let avatarUrl: string | null = null

      try {
        const mcpClient = createTikTokMcpClient(accessToken)
        await mcpClient.initialize()
        const tools = await mcpClient.listTools()
        toolNames = tools.map((t) => String(t.name || '')).filter(Boolean)
        toolCount = toolNames.length

        if (toolNames.includes('account_user_get')) {
          const userRaw = await mcpClient.callTool('account_user_get', {})
          try {
            const parsedUser = JSON.parse(userRaw)
            const u = parsedUser?.data?.user || parsedUser?.data || parsedUser
            if (u?.display_name) displayName = String(u.display_name)
            if (u?.username) username = String(u.username)
            if (u?.profile_image || u?.avatar_url) {
              avatarUrl = String(u.profile_image || u.avatar_url)
            }
          } catch {
            // Leave default labels if MCP returns prose/non-JSON
          }
        }
      } catch (mcpErr) {
        console.warn('[TikTok Social MCP Callback Introspection Warning]:', mcpErr)
      }

      const { error: dbErr } = await db
        .from('marketing_social_connections')
        .upsert(
          {
            organization_slug: state.org,
            provider: 'tiktok',
            channel: 'tiktok',
            account_id: `tiktok_mcp:${state.org}`,
            account_name: displayName || 'TikTok Social MCP',
            account_handle: username ? `@${username.replace(/^@/, '')}` : 'AI Research MCP',
            account_avatar_url: avatarUrl || null,
            access_token_enc: encryptToken(accessToken),
            refresh_token_enc: refreshToken ? encryptToken(refreshToken) : null,
            token_expires_at: expiresAt,
            scopes: grantedScopes,
            metadata: {
              auth_method: 'tiktok_mcp',
              mcp_url: TIKTOK_MCP_RESOURCE,
              mcp_client_id: state.clientId,
              mcp_tool_count: toolCount,
              mcp_tools: toolNames.slice(0, 40),
            },
            connected_by: state.email,
            status: 'connected',
            last_error: null,
            updated_at: nowIso,
          },
          { onConflict: 'organization_slug,channel,account_id' }
        )

      if (dbErr) throw new Error(dbErr.message)

      return redirectBack(origin, returnTo, {
        oauth_success:
          'TikTok Social MCP connected! AI Marketing Studio & Insights AI can now run live TikTok trend, keyword, comment, and benchmark research.',
      })
    }

    // ────────────────────────────────────────────────────────────────────────
    // 5. GMAIL / GOOGLE WORKSPACE (Google OAuth 2.0 + Gmail API)
    // ────────────────────────────────────────────────────────────────────────
    if (provider === 'gmail') {
      const clientId =
        process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || process.env.YOUTUBE_CLIENT_ID!
      const clientSecret =
        process.env.GMAIL_CLIENT_SECRET ||
        process.env.GOOGLE_CLIENT_SECRET ||
        process.env.YOUTUBE_CLIENT_SECRET!

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: callbackUrl,
          grant_type: 'authorization_code',
        }),
      })
      const tokenData = await tokenRes.json()
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || 'Google Gmail token exchange failed.')
      }

      const [profileRes, userInfoRes] = await Promise.all([
        fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        }).catch(() => null),
        fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        }).catch(() => null),
      ])

      const gmailProfile = profileRes ? await profileRes.json().catch(() => ({})) : {}
      const userInfo = userInfoRes ? await userInfoRes.json().catch(() => ({})) : {}

      const emailAddress = String(
        gmailProfile?.emailAddress || userInfo?.email || ''
      )
        .trim()
        .toLowerCase()

      if (!emailAddress) {
        throw new Error(
          gmailProfile?.error?.message ||
            'Could not read Gmail address. Ensure the Gmail API is enabled in Google Cloud Console.'
        )
      }

      const expiresAt = tokenData.expires_in
        ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
        : null

      const { error: dbErr } = await db
        .from('marketing_social_connections')
        .upsert(
          {
            organization_slug: state.org,
            provider: 'gmail',
            channel: 'gmail',
            account_id: emailAddress,
            account_name: userInfo?.name || emailAddress,
            account_handle: emailAddress,
            account_avatar_url: userInfo?.picture || null,
            access_token_enc: encryptToken(tokenData.access_token),
            refresh_token_enc: tokenData.refresh_token
              ? encryptToken(tokenData.refresh_token)
              : null,
            token_expires_at: expiresAt,
            scopes: ['gmail.readonly', 'gmail.send', 'gmail.modify'],
            metadata: { email: emailAddress, provider_name: 'Gmail' },
            connected_by: state.email,
            status: 'connected',
            last_error: null,
            updated_at: nowIso,
          },
          { onConflict: 'organization_slug,channel,account_id' }
        )

      if (dbErr) {
        if (/check constraint/i.test(dbErr.message)) {
          throw new Error(
            'Run supabase/marketing_email_channels_migration.sql in Supabase SQL Editor first to enable Gmail & Outlook storage.'
          )
        }
        throw new Error(dbErr.message)
      }

      return redirectBack(origin, returnTo, {
        oauth_success: `Gmail connected (${emailAddress})!`,
      })
    }

    // ────────────────────────────────────────────────────────────────────────
    // 6. OUTLOOK / MICROSOFT 365 (Microsoft Identity + Graph Mail API)
    // ────────────────────────────────────────────────────────────────────────
    if (provider === 'outlook') {
      const clientId = (process.env.MICROSOFT_CLIENT_ID || process.env.OUTLOOK_CLIENT_ID)!
      const clientSecret = (process.env.MICROSOFT_CLIENT_SECRET || process.env.OUTLOOK_CLIENT_SECRET)!
      const tenantId = (process.env.MICROSOFT_TENANT_ID || 'common').trim()

      const tokenRes = await fetch(
        `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret,
            code,
            redirect_uri: callbackUrl,
            grant_type: 'authorization_code',
            scope: 'openid profile email offline_access User.Read Mail.ReadWrite Mail.Send',
          }),
        }
      )
      const tokenData = await tokenRes.json()
      if (!tokenRes.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || 'Microsoft Outlook token exchange failed.')
      }

      const meRes = await fetch('https://graph.microsoft.com/v1.0/me', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      })
      const meData = await meRes.json().catch(() => ({}))
      const emailAddress = String(meData?.mail || meData?.userPrincipalName || '')
        .trim()
        .toLowerCase()

      if (!emailAddress) {
        throw new Error(
          meData?.error?.message || 'Could not read Microsoft Outlook email address from Graph API.'
        )
      }

      const expiresAt = tokenData.expires_in
        ? new Date(Date.now() + Number(tokenData.expires_in) * 1000).toISOString()
        : null

      const { error: dbErr } = await db
        .from('marketing_social_connections')
        .upsert(
          {
            organization_slug: state.org,
            provider: 'outlook',
            channel: 'outlook',
            account_id: emailAddress,
            account_name: meData?.displayName || emailAddress,
            account_handle: emailAddress,
            account_avatar_url: null,
            access_token_enc: encryptToken(tokenData.access_token),
            refresh_token_enc: tokenData.refresh_token
              ? encryptToken(tokenData.refresh_token)
              : null,
            token_expires_at: expiresAt,
            scopes: ['User.Read', 'Mail.ReadWrite', 'Mail.Send'],
            metadata: {
              email: emailAddress,
              microsoft_user_id: meData?.id || null,
              provider_name: 'Outlook',
            },
            connected_by: state.email,
            status: 'connected',
            last_error: null,
            updated_at: nowIso,
          },
          { onConflict: 'organization_slug,channel,account_id' }
        )

      if (dbErr) {
        if (/check constraint/i.test(dbErr.message)) {
          throw new Error(
            'Run supabase/marketing_email_channels_migration.sql in Supabase SQL Editor first to enable Gmail & Outlook storage.'
          )
        }
        throw new Error(dbErr.message)
      }

      return redirectBack(origin, returnTo, {
        oauth_success: `Outlook connected (${emailAddress})!`,
      })
    }

    return redirectBack(origin, returnTo, { oauth_error: 'Unsupported provider' })
  } catch (err: any) {
    console.error(`[Social OAuth Callback Error - ${provider}]:`, err)
    return redirectBack(origin, returnTo, {
      oauth_error: err?.message || `Failed to connect ${provider}.`,
    })
  }
}
