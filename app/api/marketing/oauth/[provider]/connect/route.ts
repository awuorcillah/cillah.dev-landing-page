import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth } from '@/lib/marketing-auth'
import { generatePkcePair, signOAuthState } from '@/lib/social-crypto'
import {
  TIKTOK_MCP_AUTHORIZE_URL,
  TIKTOK_MCP_RESOURCE,
  TIKTOK_MCP_SCOPES,
  registerTikTokMcpClient,
} from '@/lib/tiktok-mcp'

type SupportedProvider =
  | 'meta'
  | 'instagram'
  | 'linkedin'
  | 'youtube'
  | 'tiktok'
  | 'tiktok-business'
  | 'tiktok-mcp'
  | 'gmail'
  | 'outlook'
  | 'whatsapp'

function resolveOrigin(request: NextRequest): string {
  const forwardedHost = request.headers.get('x-forwarded-host')
  if (process.env.NODE_ENV === 'production' && forwardedHost) {
    return `https://${forwardedHost}`
  }
  return new URL(request.url).origin
}

function redirectWithError(origin: string, returnTo: string, message: string) {
  const safePath = returnTo.startsWith('/') ? returnTo : '/user/dashboard'
  const url = new URL(safePath, origin)
  if (!url.searchParams.has('marketing_tab')) {
    url.searchParams.set('marketing_tab', 'connections')
  }
  url.searchParams.set('oauth_error', message)
  return NextResponse.redirect(url.toString())
}

export async function GET(
  request: NextRequest,
  routeContext: { params: Promise<{ provider: string }> }
) {
  const { provider: rawProvider } = await routeContext.params
  const provider = rawProvider.toLowerCase() as SupportedProvider
  const origin = resolveOrigin(request)
  const org = request.nextUrl.searchParams.get('org') || 'cillah-dev'
  const returnTo = request.nextUrl.searchParams.get('returnTo') || '/user/dashboard'

  if (!['meta', 'instagram', 'linkedin', 'youtube', 'tiktok', 'tiktok-business', 'tiktok-mcp', 'gmail', 'outlook', 'whatsapp'].includes(provider)) {
    return redirectWithError(origin, returnTo, `Unsupported social provider: ${rawProvider}`)
  }

  const { context } = await resolveMarketingAuth(org)
  if (!context) {
    return NextResponse.redirect(`${origin}/login`)
  }

  if (!context.permissions.canPublishDirectly) {
    return redirectWithError(
      origin,
      returnTo,
      'Only Marketing Admins or Publishers can connect organization social accounts.'
    )
  }

  const callbackUrl = `${origin}/api/marketing/oauth/${provider}/callback`

  if (provider === 'meta') {
    const appId = process.env.META_APP_ID
    const appSecret = process.env.META_APP_SECRET
    if (!appId || !appSecret) {
      return redirectWithError(
        origin,
        returnTo,
        'Add META_APP_ID and META_APP_SECRET in your Vercel Environment Variables first.'
      )
    }

    const state = signOAuthState({
      provider,
      org,
      userId: context.userId,
      email: context.email,
      returnTo,
    })

    const includeMessaging = request.nextUrl.searchParams.get('includeMessaging') !== 'false'
    const baseScopes = [
      'pages_show_list',
      'pages_read_engagement',
      'pages_read_user_content',
      'pages_manage_posts',
      'pages_manage_engagement',
      'read_insights',
      'instagram_basic',
      'instagram_content_publish',
      'instagram_manage_insights',
      'business_management',
    ]
    const messagingScopes = [
      'pages_messaging',
      'instagram_manage_messages',
      'instagram_manage_comments',
    ]
    const scopes = (includeMessaging ? [...baseScopes, ...messagingScopes] : baseScopes).join(',')

    const configId = (process.env.META_LOGIN_CONFIG_ID || '').trim()
    const authUrl = new URL('https://www.facebook.com/v21.0/dialog/oauth')
    authUrl.searchParams.set('client_id', appId)
    authUrl.searchParams.set('redirect_uri', callbackUrl)
    if (configId) {
      authUrl.searchParams.set('config_id', configId)
      authUrl.searchParams.set('override_default_response_type', 'true')
    } else {
      authUrl.searchParams.set('scope', scopes)
    }
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set('auth_type', 'rerequest')
    authUrl.searchParams.set('state', state)

    return NextResponse.redirect(authUrl.toString())
  }

  if (provider === 'instagram') {
    const igAppId = (process.env.INSTAGRAM_APP_ID || '').trim()
    const igAppSecret = (process.env.INSTAGRAM_APP_SECRET || '').trim()
    if (!igAppId || !igAppSecret) {
      if (process.env.META_APP_ID && process.env.META_APP_SECRET && org !== 'cillah-dev') {
        const fallbackUrl = new URL('/api/marketing/oauth/meta/connect', origin)
        fallbackUrl.searchParams.set('org', org)
        fallbackUrl.searchParams.set('includeMessaging', 'true')
        fallbackUrl.searchParams.set('returnTo', returnTo)
        return NextResponse.redirect(fallbackUrl.toString())
      }
      return redirectWithError(
        origin,
        returnTo,
        'One-time platform setup needed on cillah.dev: add INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET (from Meta Developers → Instagram → API setup with Instagram login) in cillah.dev Vercel Environment Variables and add https://www.cillah.dev/api/marketing/oauth/instagram/callback as the Redirect URI.'
      )
    }

    const state = signOAuthState({
      provider,
      org,
      userId: context.userId,
      email: context.email,
      returnTo,
    })

    const scopes = [
      'instagram_business_basic',
      'instagram_business_manage_messages',
      'instagram_business_manage_comments',
      'instagram_business_content_publish',
      'instagram_business_manage_insights',
    ].join(',')

    const authUrl = new URL('https://www.instagram.com/oauth/authorize')
    authUrl.searchParams.set('enable_fb_login', '0')
    authUrl.searchParams.set('force_authentication', '1')
    authUrl.searchParams.set('force_reauth', 'true')
    authUrl.searchParams.set('client_id', igAppId)
    authUrl.searchParams.set('redirect_uri', callbackUrl)
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set('scope', scopes)
    authUrl.searchParams.set('state', state)

    return NextResponse.redirect(authUrl.toString())
  }

  if (provider === 'linkedin') {
    const clientId = process.env.LINKEDIN_CLIENT_ID
    const clientSecret = process.env.LINKEDIN_CLIENT_SECRET
    if (!clientId || !clientSecret) {
      return redirectWithError(
        origin,
        returnTo,
        'Add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in your Vercel Environment Variables first.'
      )
    }

    const state = signOAuthState({
      provider,
      org,
      userId: context.userId,
      email: context.email,
      returnTo,
    })

    const authUrl = new URL('https://www.linkedin.com/oauth/v2/authorization')
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set('client_id', clientId)
    authUrl.searchParams.set('redirect_uri', callbackUrl)
    authUrl.searchParams.set('scope', 'openid profile email w_member_social')
    authUrl.searchParams.set('state', state)

    return NextResponse.redirect(authUrl.toString())
  }

  if (provider === 'youtube') {
    const clientId = process.env.YOUTUBE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID
    const clientSecret = process.env.YOUTUBE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET
    if (!clientId || !clientSecret) {
      return redirectWithError(
        origin,
        returnTo,
        'Add YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET in your Vercel Environment Variables first.'
      )
    }

    const state = signOAuthState({
      provider,
      org,
      userId: context.userId,
      email: context.email,
      returnTo,
    })

    const scopes = [
      'https://www.googleapis.com/auth/youtube.upload',
      'https://www.googleapis.com/auth/youtube.readonly',
      'https://www.googleapis.com/auth/youtube.force-ssl',
      'https://www.googleapis.com/auth/yt-analytics.readonly',
    ].join(' ')

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    authUrl.searchParams.set('client_id', clientId)
    authUrl.searchParams.set('redirect_uri', callbackUrl)
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set('scope', scopes)
    authUrl.searchParams.set('access_type', 'offline')
    authUrl.searchParams.set('prompt', 'consent')
    authUrl.searchParams.set('state', state)

    return NextResponse.redirect(authUrl.toString())
  }

  if (provider === 'tiktok') {
    const clientKey = process.env.TIKTOK_CLIENT_KEY?.trim()
    const clientSecret = process.env.TIKTOK_CLIENT_SECRET?.trim()
    if (!clientKey || !clientSecret) {
      return redirectWithError(
        origin,
        returnTo,
        'Add TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET in your Vercel Environment Variables first.'
      )
    }

    const { codeVerifier, codeChallenge } = generatePkcePair()
    const state = signOAuthState({
      provider,
      org,
      userId: context.userId,
      email: context.email,
      returnTo,
      codeVerifier,
    })

    const authUrl = new URL('https://www.tiktok.com/v2/auth/authorize/')
    authUrl.searchParams.set('client_key', clientKey)
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set(
      'scope',
      'user.info.basic,user.info.stats,video.list,video.upload,video.publish'
    )
    authUrl.searchParams.set('redirect_uri', callbackUrl)
    authUrl.searchParams.set('state', state)
    authUrl.searchParams.set('code_challenge', codeChallenge)
    authUrl.searchParams.set('code_challenge_method', 'S256')

    return NextResponse.redirect(authUrl.toString())
  }

  if (provider === 'tiktok-business') {
    const appId = process.env.TIKTOK_BUSINESS_APP_ID?.trim()
    const appSecret = process.env.TIKTOK_BUSINESS_APP_SECRET?.trim()
    if (!appId || !appSecret) {
      return redirectWithError(
        origin,
        returnTo,
        'Add TIKTOK_BUSINESS_APP_ID and TIKTOK_BUSINESS_APP_SECRET in your Vercel Environment Variables once your TikTok for Business app is approved.'
      )
    }

    const state = signOAuthState({
      provider: 'tiktok-business',
      org,
      userId: context.userId,
      email: context.email,
      returnTo,
    })

    const customAuthUrl = process.env.TIKTOK_BUSINESS_AUTH_URL?.trim()
    const authUrl = customAuthUrl
      ? new URL(customAuthUrl)
      : new URL('https://www.tiktok.com/v2/auth/authorize/')
    if (customAuthUrl) {
      authUrl.searchParams.set('state', state)
      if (!authUrl.searchParams.has('redirect_uri')) {
        authUrl.searchParams.set('redirect_uri', callbackUrl)
      }
    } else {
      const scopes = (
        process.env.TIKTOK_BUSINESS_SCOPES ||
        'user.info.basic,user.info.username,user.info.stats,user.info.profile,video.list,video.publish,comment.list,comment.list.manage'
      ).trim()
      authUrl.searchParams.set('client_key', appId)
      authUrl.searchParams.set('response_type', 'code')
      authUrl.searchParams.set('scope', scopes)
      authUrl.searchParams.set('redirect_uri', callbackUrl)
      authUrl.searchParams.set('state', state)
    }

    return NextResponse.redirect(authUrl.toString())
  }

  if (provider === 'tiktok-mcp') {
    let clientId: string
    try {
      const registered = await registerTikTokMcpClient(callbackUrl)
      clientId = registered.clientId
    } catch (err: any) {
      return redirectWithError(
        origin,
        returnTo,
        err?.message || 'Could not register TikTok Social MCP client.'
      )
    }

    const { codeVerifier, codeChallenge } = generatePkcePair()
    const state = signOAuthState({
      provider: 'tiktok-mcp',
      org,
      userId: context.userId,
      email: context.email,
      returnTo,
      codeVerifier,
      clientId,
    })

    const authUrl = new URL(TIKTOK_MCP_AUTHORIZE_URL)
    authUrl.searchParams.set('client_id', clientId)
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set('redirect_uri', callbackUrl)
    authUrl.searchParams.set('scope', TIKTOK_MCP_SCOPES)
    authUrl.searchParams.set('state', state)
    authUrl.searchParams.set('code_challenge', codeChallenge)
    authUrl.searchParams.set('code_challenge_method', 'S256')
    authUrl.searchParams.set('resource', TIKTOK_MCP_RESOURCE)

    return NextResponse.redirect(authUrl.toString())
  }

  if (provider === 'gmail') {
    const clientId =
      process.env.GMAIL_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || process.env.YOUTUBE_CLIENT_ID
    const clientSecret =
      process.env.GMAIL_CLIENT_SECRET ||
      process.env.GOOGLE_CLIENT_SECRET ||
      process.env.YOUTUBE_CLIENT_SECRET
    if (!clientId || !clientSecret) {
      return redirectWithError(
        origin,
        returnTo,
        'Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET (or GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET) in your Vercel Environment Variables first.'
      )
    }

    const state = signOAuthState({
      provider,
      org,
      userId: context.userId,
      email: context.email,
      returnTo,
    })

    const scopes = [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/gmail.modify',
      'https://www.googleapis.com/auth/userinfo.email',
      'https://www.googleapis.com/auth/userinfo.profile',
    ].join(' ')

    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
    authUrl.searchParams.set('client_id', clientId)
    authUrl.searchParams.set('redirect_uri', callbackUrl)
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set('scope', scopes)
    authUrl.searchParams.set('access_type', 'offline')
    authUrl.searchParams.set('prompt', 'select_account consent')
    authUrl.searchParams.set('state', state)

    return NextResponse.redirect(authUrl.toString())
  }

  if (provider === 'outlook') {
    const clientId = process.env.MICROSOFT_CLIENT_ID || process.env.OUTLOOK_CLIENT_ID
    const clientSecret = process.env.MICROSOFT_CLIENT_SECRET || process.env.OUTLOOK_CLIENT_SECRET
    const tenantId = (process.env.MICROSOFT_TENANT_ID || 'common').trim()
    if (!clientId || !clientSecret) {
      return redirectWithError(
        origin,
        returnTo,
        'Add MICROSOFT_CLIENT_ID and MICROSOFT_CLIENT_SECRET in your Vercel Environment Variables to connect Outlook / Microsoft 365.'
      )
    }

    const state = signOAuthState({
      provider,
      org,
      userId: context.userId,
      email: context.email,
      returnTo,
    })

    const scopes = [
      'openid',
      'profile',
      'email',
      'offline_access',
      'User.Read',
      'Mail.ReadWrite',
      'Mail.Send',
    ].join(' ')

    const authUrl = new URL(
      `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/authorize`
    )
    authUrl.searchParams.set('client_id', clientId)
    authUrl.searchParams.set('redirect_uri', callbackUrl)
    authUrl.searchParams.set('response_type', 'code')
    authUrl.searchParams.set('response_mode', 'query')
    authUrl.searchParams.set('scope', scopes)
    authUrl.searchParams.set('prompt', 'select_account')
    authUrl.searchParams.set('state', state)

    return NextResponse.redirect(authUrl.toString())
  }

  if (provider === 'whatsapp') {
    const appId = (process.env.META_APP_ID || '').trim()
    const appSecret = (process.env.META_APP_SECRET || '').trim()
    const waConfigId = (process.env.META_WHATSAPP_CONFIG_ID || '1515180857175219').trim()
    if (!appId || !appSecret) {
      return redirectWithError(
        origin,
        returnTo,
        'Add META_APP_ID and META_APP_SECRET in your Vercel Environment Variables first.'
      )
    }

    const state = signOAuthState({
      provider: 'meta',
      org,
      userId: context.userId,
      email: context.email,
      returnTo,
      flow: 'whatsapp_embedded_signup',
    })

    const metaCallbackUrl = `${origin}/api/marketing/oauth/meta/callback`
    const onboardUrl = new URL('https://business.facebook.com/messaging/whatsapp/onboard/')
    onboardUrl.searchParams.set('app_id', appId)
    onboardUrl.searchParams.set('config_id', waConfigId)
    onboardUrl.searchParams.set(
      'extras',
      JSON.stringify({
        version: 'v4',
        sessionInfoVersion: '3',
        featureType: 'whatsapp_business_app_onboarding',
      })
    )
    onboardUrl.searchParams.set('redirect_uri', metaCallbackUrl)
    onboardUrl.searchParams.set('state', state)

    const res = NextResponse.redirect(onboardUrl.toString())
    res.cookies.set('cillah_wa_oauth_state', state, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/api/marketing/oauth/meta/callback',
      maxAge: 900,
    })
    return res
  }

  return redirectWithError(origin, returnTo, 'Unknown provider')
}
