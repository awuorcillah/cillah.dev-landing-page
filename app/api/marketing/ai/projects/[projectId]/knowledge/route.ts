import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import {
  extractUploadedFileText,
  scrapeSitemap,
  scrapeWebPage,
  syncKustomerKb,
  syncShopifyStore,
  syncZendeskHelpCenter,
} from '@/lib/ai-knowledge-sync'
import type {
  KnowledgeRefreshMode,
  KnowledgeSourceItem,
  KnowledgeSourceType,
} from '@/lib/ai-workflow-types'

const MAX_FILE_BYTES = 5 * 1024 * 1024 // 5MB

export async function POST(
  request: NextRequest,
  routeContext: { params: Promise<{ projectId: string }> }
) {
  try {
    const { projectId } = await routeContext.params
    const contentType = request.headers.get('content-type') || ''

    let orgSlug = 'cillah-dev'
    let formData: FormData | null = null
    let body: Record<string, any> = {}

    if (contentType.includes('multipart/form-data')) {
      formData = await request.formData()
      orgSlug = String(formData.get('organization_slug') || 'cillah-dev')
        .toLowerCase()
        .trim()
    } else {
      body = await request.json().catch(() => ({}))
      orgSlug = String(body.organization_slug || 'cillah-dev').toLowerCase().trim()
    }

    const { context, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const canEdit = Boolean(
      context.permissions.canPublishDirectly ||
        context.permissions.canManageRoles ||
        context.isPlatformAdmin
    )
    if (!canEdit) {
      return NextResponse.json(
        { error: 'You do not have permission to edit this knowledge base.' },
        { status: 403 }
      )
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json({ error: 'Database service unavailable.' }, { status: 500 })
    }

    const { data: project, error: projErr } = await db
      .from('marketing_ai_projects')
      .select('*')
      .eq('id', projectId)
      .eq('organization_slug', orgSlug)
      .single()

    if (projErr || !project) {
      return NextResponse.json({ error: 'Project not found.' }, { status: 404 })
    }

    const currentKb = (project.knowledge_base || {
      useFrontEndFaqs: false,
      customFaqs: [],
      sources: [],
    }) as {
      useFrontEndFaqs: boolean
      customFaqs: any[]
      sources?: KnowledgeSourceItem[]
    }
    const existingSources: KnowledgeSourceItem[] = Array.isArray(currentKb.sources)
      ? [...currentKb.sources]
      : []

    let savedSource: KnowledgeSourceItem
    let nextSources: KnowledgeSourceItem[]

    // --- MULTIPART FILE UPLOAD (doc / table) ---
    if (formData) {
      const file = formData.get('file') as File | null
      if (!file) {
        return NextResponse.json({ error: 'Please select a file to upload.' }, { status: 400 })
      }
      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json({ error: 'File must be under 5 MB.' }, { status: 400 })
      }
      const sourceType = (String(formData.get('type') || 'doc') === 'table'
        ? 'table'
        : 'doc') as KnowledgeSourceType
      const customName = String(formData.get('name') || '').trim()
      const arrayBuf = await file.arrayBuffer()
      const buffer = Buffer.from(arrayBuf)
      const extracted = extractUploadedFileText(file.name, buffer)

      savedSource = {
        id: `kb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        type: sourceType,
        name: customName || file.name,
        fileName: file.name,
        content: extracted.content,
        charCount: extracted.charCount,
        itemCount: extracted.itemCount,
        refreshMode: 'manual',
        lastSyncedAt: new Date().toISOString(),
        status: 'ready',
      }
      nextSources = [savedSource, ...existingSources]
    }
    // --- RESYNC EXISTING SOURCE ---
    else if (body.action === 'resync' && body.sourceId) {
      const idx = existingSources.findIndex((s) => s.id === body.sourceId)
      if (idx === -1) {
        return NextResponse.json({ error: 'Data source not found.' }, { status: 404 })
      }
      const src = existingSources[idx]
      try {
        if (src.type === 'web_page' && src.url) {
          const r = await scrapeWebPage(src.url)
          savedSource = {
            ...src,
            name: r.name,
            url: r.url,
            content: r.content,
            charCount: r.charCount,
            itemCount: r.itemCount,
            lastSyncedAt: new Date().toISOString(),
            status: 'ready',
            errorMessage: undefined,
          }
        } else if (src.type === 'sitemap' && src.url) {
          const r = await scrapeSitemap(src.url)
          savedSource = {
            ...src,
            name: r.name,
            url: r.url,
            content: r.content,
            charCount: r.charCount,
            itemCount: r.itemCount,
            lastSyncedAt: new Date().toISOString(),
            status: 'ready',
            errorMessage: undefined,
          }
        } else if (src.type === 'shopify') {
          const r = await syncShopifyStore(
            src.metadata?.shopifyDomain || src.url || '',
            src.metadata?.storefrontToken
          )
          savedSource = {
            ...src,
            name: r.name,
            url: r.url,
            content: r.content,
            charCount: r.charCount,
            itemCount: r.itemCount,
            lastSyncedAt: new Date().toISOString(),
            status: 'ready',
            errorMessage: undefined,
            metadata: {
              ...src.metadata,
              shopifyDomain: r.shopifyDomain,
              hasStorefrontToken: Boolean(src.metadata?.storefrontToken),
            },
          }
        } else if (src.type === 'zendesk') {
          const r = await syncZendeskHelpCenter(src.metadata?.subdomain || src.url || '')
          savedSource = {
            ...src,
            name: r.name,
            url: r.url,
            content: r.content,
            charCount: r.charCount,
            itemCount: r.itemCount,
            lastSyncedAt: new Date().toISOString(),
            status: 'ready',
            errorMessage: undefined,
          }
        } else if (src.type === 'kustomer' && src.url) {
          const r = await syncKustomerKb(src.url)
          savedSource = {
            ...src,
            name: r.name,
            url: r.url,
            content: r.content,
            charCount: r.charCount,
            itemCount: r.itemCount,
            lastSyncedAt: new Date().toISOString(),
            status: 'ready',
            errorMessage: undefined,
          }
        } else {
          return NextResponse.json(
            { error: 'This source type does not support automatic re-sync.' },
            { status: 400 }
          )
        }
        existingSources[idx] = savedSource
        nextSources = existingSources
      } catch (err: any) {
        return NextResponse.json(
          { error: err?.message || 'Re-sync failed.' },
          { status: 422 }
        )
      }
    }
    // --- ADD NEW JSON SOURCE (plain_text / web_page / sitemap / shopify / zendesk / kustomer) ---
    else {
      const sourceType = String(body.type || '') as KnowledgeSourceType
      const refreshModeRaw = String(body.refreshMode || '')
      const defaultRefresh: KnowledgeRefreshMode =
        sourceType === 'plain_text' || sourceType === 'doc' || sourceType === 'table'
          ? 'manual'
          : 'live_on_demand'
      const refreshMode: KnowledgeRefreshMode =
        refreshModeRaw === 'manual' || refreshModeRaw === 'daily' || refreshModeRaw === 'live_on_demand'
          ? refreshModeRaw
          : defaultRefresh
      const customName = String(body.name || '').trim()
      const nowIso = new Date().toISOString()
      const id = `kb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`

      if (sourceType === 'plain_text') {
        const text = String(body.content || '').trim()
        if (!text) {
          return NextResponse.json({ error: 'Please paste some text.' }, { status: 400 })
        }
        savedSource = {
          id,
          type: 'plain_text',
          name: customName || 'Plain Text Note',
          content: text.slice(0, 28000),
          charCount: Math.min(text.length, 28000),
          itemCount: 1,
          refreshMode: 'manual',
          lastSyncedAt: nowIso,
          status: 'ready',
        }
      } else if (sourceType === 'web_page') {
        const r = await scrapeWebPage(String(body.url || ''))
        savedSource = {
          id,
          type: 'web_page',
          name: customName || r.name,
          url: r.url,
          content: r.content,
          charCount: r.charCount,
          itemCount: r.itemCount,
          refreshMode,
          ttlMinutes: 30,
          lastSyncedAt: nowIso,
          status: 'ready',
        }
      } else if (sourceType === 'sitemap') {
        const r = await scrapeSitemap(String(body.url || ''))
        savedSource = {
          id,
          type: 'sitemap',
          name: customName || r.name,
          url: r.url,
          content: r.content,
          charCount: r.charCount,
          itemCount: r.itemCount,
          refreshMode,
          ttlMinutes: 60,
          lastSyncedAt: nowIso,
          status: 'ready',
        }
      } else if (sourceType === 'shopify') {
        const storefrontToken = String(body.storefrontToken || '').trim() || undefined
        const r = await syncShopifyStore(String(body.shopifyDomain || body.url || ''), storefrontToken)
        savedSource = {
          id,
          type: 'shopify',
          name: customName || r.name,
          url: r.url,
          content: r.content,
          charCount: r.charCount,
          itemCount: r.itemCount,
          refreshMode,
          ttlMinutes: 10,
          lastSyncedAt: nowIso,
          status: 'ready',
          metadata: {
            shopifyDomain: r.shopifyDomain,
            ...(storefrontToken ? { storefrontToken, hasStorefrontToken: true } : { hasStorefrontToken: false }),
          },
        }
      } else if (sourceType === 'zendesk') {
        const sub = String(body.subdomain || body.url || '').trim()
        const r = await syncZendeskHelpCenter(sub)
        savedSource = {
          id,
          type: 'zendesk',
          name: customName || r.name,
          url: r.url,
          content: r.content,
          charCount: r.charCount,
          itemCount: r.itemCount,
          refreshMode,
          ttlMinutes: 60,
          lastSyncedAt: nowIso,
          status: 'ready',
          metadata: { subdomain: sub },
        }
      } else if (sourceType === 'kustomer') {
        const r = await syncKustomerKb(String(body.url || ''))
        savedSource = {
          id,
          type: 'kustomer',
          name: customName || r.name,
          url: r.url,
          content: r.content,
          charCount: r.charCount,
          itemCount: r.itemCount,
          refreshMode,
          ttlMinutes: 60,
          lastSyncedAt: nowIso,
          status: 'ready',
        }
      } else {
        return NextResponse.json({ error: 'Unsupported knowledge source type.' }, { status: 400 })
      }
      nextSources = [savedSource, ...existingSources]
    }

    const nextKb = {
      ...currentKb,
      sources: nextSources,
    }

    const { data: updated, error: updErr } = await db
      .from('marketing_ai_projects')
      .update({
        knowledge_base: nextKb,
        updated_by: context.email,
        updated_at: new Date().toISOString(),
      })
      .eq('id', projectId)
      .eq('organization_slug', orgSlug)
      .select('*')
      .single()

    if (updErr) {
      return NextResponse.json({ error: updErr.message }, { status: 500 })
    }

    // Never leak storefrontToken raw value back to the client response
    const sanitizeSource = (s: KnowledgeSourceItem): KnowledgeSourceItem => ({
      ...s,
      metadata: s.metadata
        ? {
            shopifyDomain: s.metadata.shopifyDomain,
            hasStorefrontToken: Boolean(s.metadata.storefrontToken || s.metadata.hasStorefrontToken),
            subdomain: s.metadata.subdomain,
          }
        : undefined,
    })
    const safeSource = sanitizeSource(savedSource)
    const safeProject = {
      ...updated,
      knowledge_base: {
        ...nextKb,
        sources: nextSources.map(sanitizeSource),
      },
    }

    return NextResponse.json({ source: safeSource, project: safeProject })
  } catch (err: any) {
    console.error('[AI Knowledge Route Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Could not process knowledge source.' },
      { status: 422 }
    )
  }
}
