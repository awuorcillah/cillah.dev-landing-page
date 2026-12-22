import zlib from 'zlib'
import type { SupabaseClient } from '@supabase/supabase-js'
import type {
  AiAgentProjectRecord,
  KnowledgeSourceItem,
} from '@/lib/ai-workflow-types'

const FETCH_UA = 'CillahAIKnowledgeBot/1.0 (+https://www.cillah.dev)'

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/)
  if (ipv4) {
    const a = Number(ipv4[1])
    const b = Number(ipv4[2])
    if (a === 10 || a === 127 || a === 0) return true
    if (a === 169 && b === 254) return true
    if (a === 192 && b === 168) return true
    if (a === 172 && b >= 16 && b <= 31) return true
  }
  return false
}

export function assertSafePublicUrl(rawUrl: string): URL {
  let clean = String(rawUrl || '').trim()
  if (!clean) throw new Error('URL is required.')
  if (!/^https?:\/\//i.test(clean)) {
    clean = `https://${clean}`
  }
  let parsed: URL
  try {
    parsed = new URL(clean)
  } catch {
    throw new Error('Please enter a valid website URL (e.g. https://example.com).')
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http:// and https:// URLs are supported.')
  }
  if (isPrivateHost(parsed.hostname)) {
    throw new Error('Private or internal network URLs are not allowed.')
  }
  return parsed
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => {
      const code = Number(num)
      return Number.isFinite(code) && code > 0 && code < 65535 ? String.fromCharCode(code) : ' '
    })
}

export function stripHtmlToText(html: string): { title: string; text: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)
  const metaDescMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i)
  const title = titleMatch ? decodeEntities(titleMatch[1].replace(/\s+/g, ' ').trim()) : ''
  const metaDesc = metaDescMatch ? decodeEntities(metaDescMatch[1].trim()) : ''

  let body = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style|noscript|svg|iframe|canvas|head|nav|footer)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<(h[1-6]|p|div|li|tr|br|section|article)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')

  body = decodeEntities(body)
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim()

  const combined = [
    title ? `Title: ${title}` : '',
    metaDesc ? `Summary: ${metaDesc}` : '',
    body,
  ]
    .filter(Boolean)
    .join('\n')

  return { title: title || 'Web Page', text: combined }
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, {
      ...init,
      headers: {
        'User-Agent': FETCH_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml,application/json,text/plain;q=0.9,*/*;q=0.5',
        ...(init.headers || {}),
      },
      signal: controller.signal,
    })
  } finally {
    clearTimeout(timer)
  }
}

export async function scrapeWebPage(
  rawUrl: string,
  opts?: { timeoutMs?: number; maxChars?: number }
): Promise<{
  name: string
  url: string
  content: string
  charCount: number
  itemCount: number
}> {
  const parsed = assertSafePublicUrl(rawUrl)
  const maxChars = opts?.maxChars ?? 18000
  const res = await fetchWithTimeout(parsed.toString(), {}, opts?.timeoutMs ?? 8000)
  if (!res.ok) {
    throw new Error(`Website returned HTTP ${res.status} for ${parsed.hostname}.`)
  }
  const contentType = res.headers.get('content-type') || ''
  const raw = await res.text()
  let title = parsed.hostname + (parsed.pathname !== '/' ? parsed.pathname : '')
  let text = ''
  if (contentType.includes('application/json')) {
    text = raw.slice(0, maxChars)
  } else if (contentType.includes('text/plain')) {
    text = raw.trim().slice(0, maxChars)
  } else {
    const stripped = stripHtmlToText(raw)
    title = stripped.title || title
    text = stripped.text.slice(0, maxChars)
  }
  if (!text || text.length < 15) {
    throw new Error('Could not extract readable text from that page (it may require JavaScript login).')
  }
  return {
    name: title.slice(0, 120),
    url: parsed.toString(),
    content: text,
    charCount: text.length,
    itemCount: 1,
  }
}

export async function scrapeSitemap(
  rawUrl: string,
  opts?: { timeoutMs?: number }
): Promise<{
  name: string
  url: string
  content: string
  charCount: number
  itemCount: number
}> {
  const parsed = assertSafePublicUrl(rawUrl)
  if ((parsed.pathname === '/' || !parsed.pathname) && !parsed.pathname.endsWith('.xml')) {
    parsed.pathname = '/sitemap.xml'
  }
  const res = await fetchWithTimeout(parsed.toString(), {}, opts?.timeoutMs ?? 8000)
  if (!res.ok) {
    throw new Error(`Sitemap returned HTTP ${res.status} (${parsed.toString()}).`)
  }
  const xml = await res.text()
  const locMatches = Array.from(xml.matchAll(/<loc[^>]*>([\s\S]*?)<\/loc>/gi))
    .map((m) => decodeEntities(m[1].trim()))
    .filter((u) => /^https?:\/\//i.test(u))
    .filter((u) => !/\.(png|jpg|jpeg|webp|gif|svg|pdf|css|js|xml)(\?|$)/i.test(u))

  // If sitemap index contains nested sitemaps, try the first nested sitemap
  let pageUrls = Array.from(new Set(locMatches)).slice(0, 10)
  if (pageUrls.length === 0) {
    const nested = Array.from(xml.matchAll(/<loc[^>]*>([\s\S]*?\.xml[\s\S]*?)<\/loc>/gi))
      .map((m) => decodeEntities(m[1].trim()))
      .slice(0, 2)
    for (const sub of nested) {
      try {
        assertSafePublicUrl(sub)
        const subRes = await fetchWithTimeout(sub, {}, 5000)
        if (!subRes.ok) continue
        const subXml = await subRes.text()
        const subUrls = Array.from(subXml.matchAll(/<loc[^>]*>([\s\S]*?)<\/loc>/gi))
          .map((m) => decodeEntities(m[1].trim()))
          .filter((u) => !/\.(png|jpg|jpeg|webp|gif|svg|pdf|css|js|xml)(\?|$)/i.test(u))
        pageUrls.push(...subUrls)
      } catch {
        // skip unreachable nested sitemap
      }
    }
    pageUrls = Array.from(new Set(pageUrls)).slice(0, 10)
  }

  if (pageUrls.length === 0) {
    throw new Error('No readable page URLs were found in that sitemap.')
  }

  const chunks: string[] = []
  let scrapedCount = 0
  let totalLen = 0
  const maxTotal = 28000

  for (let i = 0; i < pageUrls.length && totalLen < maxTotal; i += 3) {
    const batch = pageUrls.slice(i, i + 3)
    const results = await Promise.allSettled(
      batch.map((u) => scrapeWebPage(u, { timeoutMs: 5000, maxChars: 4000 }))
    )
    for (const r of results) {
      if (r.status === 'fulfilled' && totalLen < maxTotal) {
        const piece = `### ${r.value.name}\nURL: ${r.value.url}\n${r.value.content}`
        chunks.push(piece.slice(0, maxTotal - totalLen))
        totalLen += piece.length
        scrapedCount++
      }
    }
  }

  if (scrapedCount === 0) {
    throw new Error('Found sitemap links, but none could be scraped.')
  }

  const content = chunks.join('\n\n---\n\n').slice(0, maxTotal)
  return {
    name: `Sitemap: ${parsed.hostname} (${scrapedCount} pages)`,
    url: parsed.toString(),
    content,
    charCount: content.length,
    itemCount: scrapedCount,
  }
}

function normalizeShopifyOrigin(rawDomain: string): { origin: string; host: string } {
  const clean = String(rawDomain || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/.*$/, '')
  if (!clean) throw new Error('Please enter your Shopify store domain (e.g. mystore.myshopify.com).')
  const parsed = assertSafePublicUrl(`https://${clean}`)
  return { origin: parsed.origin, host: parsed.hostname }
}

function formatShopifyProducts(products: any[], origin: string): string {
  const lines: string[] = []
  for (const p of products.slice(0, 60)) {
    const title = String(p.title || 'Untitled Product').trim()
    const handle = p.handle ? `${origin}/products/${p.handle}` : origin
    const productType = p.product_type ? `Category: ${p.product_type}` : ''
    const vendor = p.vendor ? `Brand: ${p.vendor}` : ''
    const variants = Array.isArray(p.variants) ? p.variants : []
    const prices = variants
      .map((v: any) => Number(v.price))
      .filter((n: number) => Number.isFinite(n))
    const priceLabel =
      prices.length === 0
        ? 'See store'
        : Math.min(...prices) === Math.max(...prices)
          ? `${Math.min(...prices).toFixed(2)}`
          : `${Math.min(...prices).toFixed(2)} - ${Math.max(...prices).toFixed(2)}`
    const anyInStock = variants.some((v: any) => v.available !== false)
    const stockSummary = variants.length
      ? anyInStock
        ? 'In Stock'
        : 'Out of Stock'
      : 'Check Store'
    const variantDetails = variants
      .slice(0, 6)
      .map((v: any) => `${v.title || 'Default'}: ${v.price || ''} (${v.available === false ? 'Out of stock' : 'In stock'})`)
      .join('; ')
    const desc = p.body_html
      ? stripHtmlToText(String(p.body_html)).text.replace(/^Title:.*\n?/, '').slice(0, 320)
      : ''

    lines.push(
      [
        `Product: ${title}`,
        `Price: ${priceLabel} | Availability: ${stockSummary}`,
        productType || vendor ? [productType, vendor].filter(Boolean).join(' | ') : '',
        variantDetails ? `Options: ${variantDetails}` : '',
        `URL: ${handle}`,
        desc ? `Details: ${desc}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    )
  }
  return lines.join('\n\n')
}

export async function syncShopifyStore(
  rawDomain: string,
  storefrontToken?: string,
  opts?: { timeoutMs?: number }
): Promise<{
  name: string
  url: string
  shopifyDomain: string
  content: string
  charCount: number
  itemCount: number
}> {
  const { origin, host } = normalizeShopifyOrigin(rawDomain)
  const timeoutMs = opts?.timeoutMs ?? 8000

  // 1. Try public storefront products.json (zero token required for public catalogs)
  try {
    const prodRes = await fetchWithTimeout(`${origin}/products.json?limit=50`, {}, timeoutMs)
    if (prodRes.ok) {
      const json = await prodRes.json()
      if (Array.isArray(json?.products) && json.products.length > 0) {
        let collectionNames = ''
        try {
          const colRes = await fetchWithTimeout(`${origin}/collections.json?limit=20`, {}, 4000)
          if (colRes.ok) {
            const colJson = await colRes.json()
            if (Array.isArray(colJson?.collections) && colJson.collections.length) {
              collectionNames = `Collections: ${colJson.collections.map((c: any) => c.title).filter(Boolean).join(', ')}\n\n`
            }
          }
        } catch {
          // optional
        }
        const formatted = (collectionNames + formatShopifyProducts(json.products, origin)).slice(0, 28000)
        return {
          name: `Shopify: ${host} (${json.products.length} products)`,
          url: origin,
          shopifyDomain: host,
          content: formatted,
          charCount: formatted.length,
          itemCount: json.products.length,
        }
      }
    }
  } catch {
    // Fallback to Storefront GraphQL if token provided
  }

  // 2. Fallback: Shopify Storefront GraphQL API (supports password-protected / custom storefronts)
  if (storefrontToken?.trim()) {
    const gql = `query {
      products(first: 50) {
        edges {
          node {
            title
            handle
            description
            onlineStoreUrl
            availableForSale
            priceRange {
              minVariantPrice { amount currencyCode }
              maxVariantPrice { amount currencyCode }
            }
            variants(first: 6) {
              edges {
                node {
                  title
                  availableForSale
                  price { amount currencyCode }
                }
              }
            }
          }
        }
      }
    }`
    const gqlRes = await fetchWithTimeout(
      `${origin}/api/2025-01/graphql.json`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Storefront-Access-Token': storefrontToken.trim(),
        },
        body: JSON.stringify({ query: gql }),
      },
      timeoutMs
    )
    if (!gqlRes.ok) {
      throw new Error(`Shopify Storefront API returned HTTP ${gqlRes.status}.`)
    }
    const gqlJson = await gqlRes.json()
    const edges = gqlJson?.data?.products?.edges || []
    if (edges.length === 0) {
      throw new Error('Connected to Shopify, but no products were returned.')
    }
    const lines = edges.map((e: any) => {
      const n = e.node
      const minP = n.priceRange?.minVariantPrice
      const maxP = n.priceRange?.maxVariantPrice
      const priceText = minP
        ? minP.amount === maxP?.amount
          ? `${minP.currencyCode} ${minP.amount}`
          : `${minP.currencyCode} ${minP.amount} - ${maxP.amount}`
        : 'Check store'
      const vars = (n.variants?.edges || [])
        .map(
          (ve: any) =>
            `${ve.node.title}: ${ve.node.price?.currencyCode || ''} ${ve.node.price?.amount || ''} (${
              ve.node.availableForSale ? 'In stock' : 'Out of stock'
            })`
        )
        .join('; ')
      return [
        `Product: ${n.title}`,
        `Price: ${priceText} | Availability: ${n.availableForSale ? 'In Stock' : 'Out of Stock'}`,
        vars ? `Options: ${vars}` : '',
        `URL: ${n.onlineStoreUrl || `${origin}/products/${n.handle}`}`,
        n.description ? `Details: ${String(n.description).slice(0, 300)}` : '',
      ]
        .filter(Boolean)
        .join('\n')
    })
    const formatted = lines.join('\n\n').slice(0, 28000)
    return {
      name: `Shopify: ${host} (${edges.length} products)`,
      url: origin,
      shopifyDomain: host,
      content: formatted,
      charCount: formatted.length,
      itemCount: edges.length,
    }
  }

  throw new Error(
    `Could not read public products from ${host}/products.json. If your store is password-protected, add a Storefront Access Token.`
  )
}

export async function queryShopifyLive(
  rawDomain: string,
  queryText: string,
  storefrontToken?: string
): Promise<string> {
  const result = await syncShopifyStore(rawDomain, storefrontToken, { timeoutMs: 5000 })
  const terms = String(queryText || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2)
  if (terms.length === 0) {
    return result.content.slice(0, 2500)
  }
  const blocks = result.content.split('\n\n')
  const scored = blocks
    .map((b) => {
      const lower = b.toLowerCase()
      const score = terms.reduce((acc, t) => acc + (lower.includes(t) ? 1 : 0), 0)
      return { b, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
  if (scored.length === 0) {
    return `No exact product match for "${queryText}" on ${result.shopifyDomain}. Store has ${result.itemCount} live products.`
  }
  return scored
    .slice(0, 5)
    .map((x) => x.b)
    .join('\n\n')
    .slice(0, 2500)
}

export async function syncZendeskHelpCenter(
  rawInput: string,
  opts?: { timeoutMs?: number }
): Promise<{
  name: string
  url: string
  content: string
  charCount: number
  itemCount: number
}> {
  const clean = String(rawInput || '').trim()
  if (!clean) throw new Error('Enter your Zendesk subdomain or Help Center URL.')
  const urlStr = clean.includes('.') ? clean : `https://${clean}.zendesk.com`
  const parsed = assertSafePublicUrl(urlStr)
  const apiUrl = `${parsed.origin}/api/v2/help_center/articles.json?per_page=30`
  try {
    const res = await fetchWithTimeout(apiUrl, {}, opts?.timeoutMs ?? 8000)
    if (res.ok) {
      const json = await res.json()
      const articles = Array.isArray(json?.articles) ? json.articles : []
      if (articles.length > 0) {
        const lines = articles.map((a: any) => {
          const cleanBody = stripHtmlToText(String(a.body || '')).text.slice(0, 800)
          return `Article: ${a.title}\nURL: ${a.html_url || parsed.origin}\n${cleanBody}`
        })
        const content = lines.join('\n\n---\n\n').slice(0, 24000)
        return {
          name: `Zendesk: ${parsed.hostname} (${articles.length} articles)`,
          url: parsed.origin,
          content,
          charCount: content.length,
          itemCount: articles.length,
        }
      }
    }
  } catch {
    // fallback to regular web scrape
  }
  const scraped = await scrapeWebPage(parsed.toString(), { timeoutMs: opts?.timeoutMs ?? 8000 })
  return { ...scraped, name: `Zendesk: ${scraped.name}` }
}

export async function syncKustomerKb(
  rawUrl: string,
  opts?: { timeoutMs?: number }
): Promise<{
  name: string
  url: string
  content: string
  charCount: number
  itemCount: number
}> {
  const scraped = await scrapeWebPage(rawUrl, { timeoutMs: opts?.timeoutMs ?? 8000 })
  return { ...scraped, name: `Kustomer: ${scraped.name}` }
}

// Minimal pure-Node ZIP entry extractor for DOCX & XLSX (no external npm packages needed)
function readZipEntryText(zipBuffer: Buffer, targetPath: string): string | null {
  // Locate End of Central Directory record
  let eocdOffset = -1
  for (let i = zipBuffer.length - 22; i >= Math.max(0, zipBuffer.length - 65558); i--) {
    if (zipBuffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i
      break
    }
  }
  if (eocdOffset === -1) return null

  const totalEntries = zipBuffer.readUInt16LE(eocdOffset + 10)
  let cdOffset = zipBuffer.readUInt32LE(eocdOffset + 16)

  for (let i = 0; i < totalEntries && cdOffset + 46 <= zipBuffer.length; i++) {
    if (zipBuffer.readUInt32LE(cdOffset) !== 0x02014b50) break
    const method = zipBuffer.readUInt16LE(cdOffset + 10)
    const compSize = zipBuffer.readUInt32LE(cdOffset + 20)
    const nameLen = zipBuffer.readUInt16LE(cdOffset + 28)
    const extraLen = zipBuffer.readUInt16LE(cdOffset + 30)
    const commentLen = zipBuffer.readUInt16LE(cdOffset + 32)
    const localHeaderOffset = zipBuffer.readUInt32LE(cdOffset + 42)
    const fileName = zipBuffer.slice(cdOffset + 46, cdOffset + 46 + nameLen).toString('utf8')

    if (fileName === targetPath) {
      if (localHeaderOffset + 30 > zipBuffer.length) return null
      const localNameLen = zipBuffer.readUInt16LE(localHeaderOffset + 26)
      const localExtraLen = zipBuffer.readUInt16LE(localHeaderOffset + 28)
      const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen
      const compData = zipBuffer.slice(dataStart, dataStart + compSize)
      if (method === 0) return compData.toString('utf8')
      if (method === 8) return zlib.inflateRawSync(compData).toString('utf8')
      return null
    }
    cdOffset += 46 + nameLen + extraLen + commentLen
  }
  return null
}

function extractPdfText(buffer: Buffer): string {
  const latin = buffer.toString('latin1')
  const texts: string[] = []

  // Extract decompressed FlateDecode streams if present
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g
  let match: RegExpExecArray | null
  while ((match = streamRegex.exec(latin)) !== null && texts.join(' ').length < 24000) {
    const rawSlice = buffer.subarray(
      match.index + match[0].indexOf(match[1]),
      match.index + match[0].indexOf(match[1]) + match[1].length
    )
    let decoded = ''
    try {
      decoded = zlib.inflateSync(rawSlice).toString('latin1')
    } catch {
      decoded = match[1]
    }
    // Extract PDF text strings inside parentheses
    const strRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj|\[([\s\S]*?)\]\s*TJ/g
    let sm: RegExpExecArray | null
    while ((sm = strRegex.exec(decoded)) !== null) {
      if (sm[1]) {
        const t = sm[1]
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, ' ')
          .replace(/\\t/g, ' ')
          .replace(/\\\(/g, '(')
          .replace(/\\\)/g, ')')
          .replace(/[^\x20-\x7E\n]/g, ' ')
        if (t.trim()) texts.push(t.trim())
      } else if (sm[2]) {
        const inner = sm[2].match(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g) || []
        const joined = inner
          .map((s) => s.slice(1, -1).replace(/\\\(/g, '(').replace(/\\\)/g, ')'))
          .join('')
          .replace(/[^\x20-\x7E\n]/g, ' ')
        if (joined.trim()) texts.push(joined.trim())
      }
    }
  }

  return texts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 24000)
}

export function extractUploadedFileText(
  fileName: string,
  buffer: Buffer
): { content: string; charCount: number; itemCount: number } {
  const lower = String(fileName || '').toLowerCase()
  if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.json')) {
    const content = buffer.toString('utf8').trim().slice(0, 28000)
    if (!content) throw new Error('Uploaded file is empty.')
    return { content, charCount: content.length, itemCount: 1 }
  }
  if (lower.endsWith('.csv')) {
    const raw = buffer.toString('utf8').trim()
    if (!raw) throw new Error('CSV file is empty.')
    const rows = raw.split(/\r?\n/).filter((r) => r.trim())
    const content = rows.slice(0, 250).join('\n').slice(0, 28000)
    return { content, charCount: content.length, itemCount: Math.max(1, rows.length - 1) }
  }
  if (lower.endsWith('.docx')) {
    const xml = readZipEntryText(buffer, 'word/document.xml')
    if (!xml) throw new Error('Could not read text from this .docx file.')
    const content = decodeEntities(
      xml
        .replace(/<\/w:p>/g, '\n')
        .replace(/<w:tab\/>/g, ' ')
        .replace(/<[^>]+>/g, '')
    )
      .replace(/\n\s*\n+/g, '\n')
      .trim()
      .slice(0, 28000)
    if (!content) throw new Error('DOCX file contained no readable text.')
    return { content, charCount: content.length, itemCount: 1 }
  }
  if (lower.endsWith('.xlsx')) {
    const sharedXml = readZipEntryText(buffer, 'xl/sharedStrings.xml') || ''
    const shared = Array.from(sharedXml.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((m) =>
      decodeEntities(m[1])
    )
    const sheetXml = readZipEntryText(buffer, 'xl/worksheets/sheet1.xml')
    if (!sheetXml) throw new Error('Could not read worksheet from this .xlsx file.')
    const rowMatches = Array.from(sheetXml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g))
    const lines: string[] = []
    for (const rm of rowMatches.slice(0, 200)) {
      const cells = Array.from(rm[1].matchAll(/<c[^>]*?(t="([^"]*)")?[^>]*>([\s\S]*?)<\/c>/g))
      const vals = cells.map((cm) => {
        const type = cm[2]
        const vMatch = cm[3].match(/<v>([\s\S]*?)<\/v>/)
        const tMatch = cm[3].match(/<t[^>]*>([\s\S]*?)<\/t>/)
        if (tMatch) return decodeEntities(tMatch[1])
        if (!vMatch) return ''
        if (type === 's') return shared[Number(vMatch[1])] || ''
        return vMatch[1]
      })
      if (vals.some((v) => v.trim())) lines.push(vals.join(' | '))
    }
    const content = lines.join('\n').trim().slice(0, 28000)
    if (!content) throw new Error('XLSX file contained no readable rows.')
    return { content, charCount: content.length, itemCount: Math.max(1, lines.length - 1) }
  }
  if (lower.endsWith('.pdf')) {
    const content = extractPdfText(buffer)
    if (content.length < 40) {
      throw new Error(
        'This PDF appears to be scanned/image-only. Upload a text-based PDF, .docx, .txt, or paste the text using Plain text.'
      )
    }
    return { content, charCount: content.length, itemCount: 1 }
  }
  throw new Error('Supported formats: pdf, txt, docx, md, csv, xlsx.')
}

export async function refreshStaleKnowledgeSources(params: {
  db: SupabaseClient
  orgSlug: string
  project: AiAgentProjectRecord
  latestUserText: string
  simulate?: boolean
}): Promise<KnowledgeSourceItem[]> {
  const sources = Array.isArray(params.project.knowledge_base?.sources)
    ? params.project.knowledge_base.sources
    : []
  if (sources.length === 0) return []

  const nowMs = Date.now()
  const lowerMsg = String(params.latestUserText || '').toLowerCase()
  const asksLiveCommerce = /\b(price|cost|how much|stock|available|availability|in stock|buy|order|product|size|color|colour|delivery|ship)\b/i.test(
    lowerMsg
  )

  let changed = false
  const updated: KnowledgeSourceItem[] = []

  for (const src of sources) {
    const isSyncable =
      src.type === 'web_page' ||
      src.type === 'sitemap' ||
      src.type === 'shopify' ||
      src.type === 'zendesk' ||
      src.type === 'kustomer'
    if (!isSyncable || src.refreshMode === 'manual') {
      updated.push(src)
      continue
    }

    const lastMs = src.lastSyncedAt ? Date.parse(src.lastSyncedAt) : 0
    const ageMs = Number.isFinite(lastMs) ? nowMs - lastMs : Infinity

    let ttlMs = 24 * 60 * 60 * 1000 // daily
    if (src.refreshMode === 'live_on_demand') {
      if (src.type === 'shopify') {
        ttlMs = asksLiveCommerce ? 60 * 1000 : 10 * 60 * 1000
      } else {
        ttlMs = (src.ttlMinutes || 30) * 60 * 1000
      }
    }

    if (ageMs < ttlMs) {
      updated.push(src)
      continue
    }

    try {
      let refreshedContent = src.content
      let refreshedCount = src.itemCount || 1
      if (src.type === 'shopify' && (src.metadata?.shopifyDomain || src.url)) {
        const res = await syncShopifyStore(
          src.metadata?.shopifyDomain || src.url || '',
          src.metadata?.storefrontToken,
          { timeoutMs: 4500 }
        )
        refreshedContent = res.content
        refreshedCount = res.itemCount
      } else if (src.type === 'web_page' && src.url) {
        const res = await scrapeWebPage(src.url, { timeoutMs: 4500 })
        refreshedContent = res.content
        refreshedCount = res.itemCount
      } else if (src.type === 'sitemap' && src.url) {
        const res = await scrapeSitemap(src.url, { timeoutMs: 4500 })
        refreshedContent = res.content
        refreshedCount = res.itemCount
      } else if (src.type === 'zendesk' && (src.metadata?.subdomain || src.url)) {
        const res = await syncZendeskHelpCenter(src.metadata?.subdomain || src.url || '', {
          timeoutMs: 4500,
        })
        refreshedContent = res.content
        refreshedCount = res.itemCount
      } else if (src.type === 'kustomer' && src.url) {
        const res = await syncKustomerKb(src.url, { timeoutMs: 4500 })
        refreshedContent = res.content
        refreshedCount = res.itemCount
      }

      changed = true
      updated.push({
        ...src,
        content: refreshedContent,
        charCount: refreshedContent.length,
        itemCount: refreshedCount,
        lastSyncedAt: new Date().toISOString(),
        status: 'ready',
        errorMessage: undefined,
      })
    } catch (err: any) {
      console.warn('[KB Live Sync] Failed refreshing source:', src.name, err?.message)
      updated.push(src) // keep last known good content
    }
  }

  if (changed && !params.simulate) {
    try {
      await params.db
        .from('marketing_ai_projects')
        .update({
          knowledge_base: {
            ...params.project.knowledge_base,
            sources: updated,
          },
          updated_at: new Date().toISOString(),
        })
        .eq('id', params.project.id)
        .eq('organization_slug', params.orgSlug)
    } catch (err) {
      console.warn('[KB Live Sync] Could not persist refreshed KB:', err)
    }
  }

  return updated
}
