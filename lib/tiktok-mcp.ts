import { decryptToken, encryptToken } from '@/lib/social-crypto'

export const TIKTOK_MCP_RESOURCE =
  'https://business-api.tiktok.com/open_mcp/tt-ads-mcp-organic-social'
export const TIKTOK_MCP_AUTHORIZE_URL =
  'https://business-api.tiktok.com/open_mcp/tt-ads-mcp-organic-social/oauth/tiktok/authorize'
export const TIKTOK_MCP_TOKEN_URL =
  'https://business-api.tiktok.com/open_mcp/tt-ads-mcp-organic-social/oauth/tiktok/token'
export const TIKTOK_MCP_REGISTER_URL =
  'https://business-api.tiktok.com/open_mcp/tt-ads-mcp-organic-social/oauth/tiktok/register'
export const TIKTOK_MCP_REVOKE_URL =
  'https://business-api.tiktok.com/open_mcp/tt-ads-mcp-organic-social/oauth/tiktok/revoke'

// Read-only research & insights scopes (safe by default — no comment posting/editing/publishing)
export const TIKTOK_MCP_SCOPES = [
  'user.info.basic',
  'user.info.username',
  'user.info.stats',
  'user.info.profile',
  'user.account.type',
  'user.insights',
  'video.list',
  'video.insights',
  'comment.list',
  'discovery.search.words',
].join(' ')

export interface TikTokMcpTool {
  name: string
  description?: string
  inputSchema?: Record<string, any>
}

export async function registerTikTokMcpClient(
  redirectUri: string
): Promise<{ clientId: string; clientSecret?: string }> {
  const res = await fetch(TIKTOK_MCP_REGISTER_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: 'Cillah Marketing Hub',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data?.client_id) {
    throw new Error(
      data?.error_description ||
        data?.error ||
        `TikTok Social MCP client registration failed (HTTP ${res.status}).`
    )
  }
  return {
    clientId: String(data.client_id),
    clientSecret: data.client_secret ? String(data.client_secret) : undefined,
  }
}

export async function getActiveTikTokMcpConnection(db: any, organizationSlug: string) {
  const { data, error } = await db
    .from('marketing_social_connections')
    .select('*')
    .eq('organization_slug', organizationSlug)
    .eq('channel', 'tiktok')
    .eq('status', 'connected')
    .order('updated_at', { ascending: false })
    .limit(10)

  if (error || !Array.isArray(data)) return null
  return data.find((c: any) => c?.metadata?.auth_method === 'tiktok_mcp') || null
}

export async function refreshTikTokMcpAccessToken(conn: any, db: any): Promise<string | null> {
  const current = decryptToken(conn?.access_token_enc)
  const expiresAt = conn?.token_expires_at ? new Date(conn.token_expires_at).getTime() : 0
  if (current && (!expiresAt || expiresAt > Date.now() + 60_000)) {
    return current
  }

  const refreshToken = decryptToken(conn?.refresh_token_enc)
  const clientId = String(conn?.metadata?.mcp_client_id || '').trim()
  if (!refreshToken || !clientId) return current

  const res = await fetch(TIKTOK_MCP_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
      resource: TIKTOK_MCP_RESOURCE,
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || !data?.access_token) return current

  const nextExpires = data.expires_in
    ? new Date(Date.now() + Number(data.expires_in) * 1000).toISOString()
    : null

  await db
    .from('marketing_social_connections')
    .update({
      access_token_enc: encryptToken(String(data.access_token)),
      refresh_token_enc: data.refresh_token
        ? encryptToken(String(data.refresh_token))
        : conn.refresh_token_enc,
      token_expires_at: nextExpires,
      status: 'connected',
      last_error: null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', conn.id)

  return String(data.access_token)
}

function parseSseJsonRpc(rawText: string, expectedId: number): any {
  const lines = rawText.split(/\r?\n/)
  let lastParsed: any = null
  for (const line of lines) {
    if (!line.startsWith('data:')) continue
    const payload = line.slice(5).trim()
    if (!payload || payload === '[DONE]') continue
    try {
      const parsed = JSON.parse(payload)
      lastParsed = parsed
      if (parsed && parsed.id === expectedId) {
        return parsed
      }
    } catch {
      // Ignore non-JSON SSE chunks
    }
  }
  return lastParsed
}

function flattenToolResult(result: any): string {
  if (!result) return '{}'
  if (Array.isArray(result.content)) {
    const parts = result.content.map((item: any) => {
      if (typeof item === 'string') return item
      if (item?.type === 'text' && typeof item.text === 'string') return item.text
      try {
        return JSON.stringify(item)
      } catch {
        return String(item)
      }
    })
    return parts.join('\n').slice(0, 12000)
  }
  try {
    return JSON.stringify(result).slice(0, 12000)
  } catch {
    return String(result).slice(0, 12000)
  }
}

export function createTikTokMcpClient(accessToken: string) {
  let sessionId: string | null = null
  let nextId = 1

  const mcpRequest = async (
    method: string,
    params?: Record<string, any>,
    isNotification = false
  ): Promise<any> => {
    const reqId = isNotification ? undefined : nextId++
    const headers: Record<string, string> = {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    }
    if (sessionId) {
      headers['Mcp-Session-Id'] = sessionId
    }

    const body: Record<string, any> = {
      jsonrpc: '2.0',
      method,
    }
    if (reqId !== undefined) body.id = reqId
    if (params !== undefined) body.params = params

    const res = await fetch(TIKTOK_MCP_RESOURCE, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })

    const nextSession = res.headers.get('mcp-session-id')
    if (nextSession) sessionId = nextSession

    if (isNotification) {
      return null
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase()
    const rawText = await res.text()
    if (!res.ok) {
      throw new Error(`TikTok Social MCP ${method} failed (HTTP ${res.status}): ${rawText.slice(0, 240)}`)
    }

    const json = contentType.includes('text/event-stream')
      ? parseSseJsonRpc(rawText, reqId!)
      : rawText
      ? JSON.parse(rawText)
      : null

    if (json?.error) {
      throw new Error(json.error.message || `TikTok Social MCP error in ${method}`)
    }
    return json?.result ?? json
  }

  return {
    async initialize() {
      await mcpRequest('initialize', {
        protocolVersion: '2025-03-26',
        capabilities: {},
        clientInfo: { name: 'cillah-marketing-hub', version: '1.0.0' },
      })
      await mcpRequest('notifications/initialized', undefined, true)
    },
    async listTools(): Promise<TikTokMcpTool[]> {
      const result = await mcpRequest('tools/list', {})
      return Array.isArray(result?.tools) ? result.tools : []
    },
    async callTool(name: string, args: Record<string, any>): Promise<string> {
      const result = await mcpRequest('tools/call', {
        name,
        arguments: args || {},
      })
      return flattenToolResult(result)
    },
  }
}

export function isReadOnlyResearchTool(toolName: string): boolean {
  return !/(create|delete|remove|publish|upload|update|edit|reply_create|comment_create|like_update|hide|pin|unpin|set|write|post_create)/i.test(
    toolName
  )
}

function normalizeSchema(schema?: Record<string, any>) {
  if (!schema || typeof schema !== 'object') {
    return { type: 'object', properties: {} }
  }
  return {
    type: 'object',
    properties: schema.properties && typeof schema.properties === 'object' ? schema.properties : {},
    ...(Array.isArray(schema.required) && schema.required.length > 0
      ? { required: schema.required }
      : {}),
  }
}

function isValidStudioJson(text: string): boolean {
  try {
    const parsed = JSON.parse(text)
    return Boolean(parsed && typeof parsed === 'object' && typeof parsed.reply === 'string')
  } catch {
    return false
  }
}

export async function runOpenAiChatWithTikTokMcp(opts: {
  openAiKey: string
  model: string
  temperature: number
  messages: Array<Record<string, any>>
  accessToken: string
  finalJsonMode?: boolean
  maxToolRounds?: number
}): Promise<{
  content: string
  toolsUsed: string[]
  openAiError?: { status: number; message: string }
}> {
  const maxToolRounds = opts.maxToolRounds ?? 4
  const client = createTikTokMcpClient(opts.accessToken)
  await client.initialize()
  const allTools = await client.listTools()
  const readOnlyTools = allTools.filter((t) => t?.name && isReadOnlyResearchTool(t.name))

  const openAiTools = readOnlyTools.slice(0, 32).map((t) => ({
    type: 'function' as const,
    function: {
      name: t.name,
      description: (t.description || `TikTok Social MCP research tool: ${t.name}`).slice(0, 1000),
      parameters: normalizeSchema(t.inputSchema),
    },
  }))

  const workingMessages: Array<Record<string, any>> = opts.messages.map((m, idx) => {
    if (idx === 0 && m.role === 'system' && openAiTools.length > 0) {
      return {
        ...m,
        content: `${m.content}\n\nTIKTOK SOCIAL MCP RESEARCH TOOLS (READ-ONLY):\nYou have live access to the organization’s connected TikTok Social MCP Server (${openAiTools.map((t) => t.function.name).join(', ')}). When the user asks about TikTok trends, trending search keywords, hashtags, account benchmarks, recent TikTok video performance, or video comments, call the relevant TikTok research tool(s) first and ground your advice in real results.`,
      }
    }
    return { ...m }
  })

  const toolsUsed: string[] = []
  let finalText = ''

  for (let round = 0; round < maxToolRounds; round++) {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${opts.openAiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: opts.model,
        temperature: opts.temperature,
        messages: workingMessages,
        ...(openAiTools.length > 0 ? { tools: openAiTools, tool_choice: 'auto' } : {}),
        ...(openAiTools.length === 0 && opts.finalJsonMode
          ? { response_format: { type: 'json_object' } }
          : {}),
      }),
    })

    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      return {
        content: '',
        toolsUsed,
        openAiError: {
          status: res.status,
          message: String(json?.error?.message || `OpenAI request failed (HTTP ${res.status}).`),
        },
      }
    }

    const msg = json?.choices?.[0]?.message
    const toolCalls = Array.isArray(msg?.tool_calls) ? msg.tool_calls : []

    if (toolCalls.length === 0) {
      finalText = String(msg?.content || '').trim()
      break
    }

    workingMessages.push({
      role: 'assistant',
      content: msg?.content || '',
      tool_calls: toolCalls,
    })

    for (const tc of toolCalls) {
      const toolName = String(tc?.function?.name || '')
      if (!toolName || !isReadOnlyResearchTool(toolName)) {
        workingMessages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify({ error: 'Tool blocked: only read-only research tools are enabled.' }),
        })
        continue
      }

      let args: Record<string, any> = {}
      try {
        args = tc?.function?.arguments ? JSON.parse(tc.function.arguments) : {}
      } catch {
        args = {}
      }

      try {
        const resultText = await client.callTool(toolName, args)
        toolsUsed.push(toolName)
        workingMessages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: resultText,
        })
      } catch (err: any) {
        workingMessages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify({ error: err?.message || `Tool ${toolName} failed.` }),
        })
      }
    }
  }

  // If tool rounds exhausted without a final answer, ask OpenAI to summarize without tools
  if (!finalText || (opts.finalJsonMode && !isValidStudioJson(finalText))) {
    const finalMessages = opts.finalJsonMode
      ? [
          ...workingMessages,
          ...(finalText ? [{ role: 'assistant', content: finalText }] : []),
          {
            role: 'user',
            content:
              'Format your final response as a single valid JSON object with exactly two keys: {"reply": string, "draft": {"title": string|null, "caption": string|null, "hashtags": string|null, "first_comment": string|null, "thumbnail_prompt": string|null} | null}.',
          },
        ]
      : [
          ...workingMessages,
          {
            role: 'user',
            content: 'Please summarize your findings clearly in plain English based on the tool outputs above.',
          },
        ]

    const formatRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${opts.openAiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: opts.model,
        temperature: opts.temperature,
        messages: finalMessages,
        ...(opts.finalJsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
    })
    const formatJson = await formatRes.json().catch(() => ({}))
    if (!formatRes.ok) {
      return {
        content: finalText,
        toolsUsed,
        ...(finalText
          ? {}
          : {
              openAiError: {
                status: formatRes.status,
                message: String(formatJson?.error?.message || `OpenAI request failed (HTTP ${formatRes.status}).`),
              },
            }),
      }
    }
    const formatted = String(formatJson?.choices?.[0]?.message?.content || '').trim()
    if (formatted) finalText = formatted
  }

  return {
    content: finalText,
    toolsUsed: Array.from(new Set(toolsUsed)),
  }
}
