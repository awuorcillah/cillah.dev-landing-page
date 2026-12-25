import type { SupabaseClient } from '@supabase/supabase-js'
import { FAQS_BY_SERVICE } from '@/lib/faqs-data'
import {
  getOrgOpenAiConfig,
  upsertNurtureLeadToCrm,
  type PresetLabelSpec,
} from '@/lib/ai-agent-playbook'
import {
  DEFAULT_GUARDRAILS,
  DEFAULT_SPAM_REPLY,
  DEFAULT_SPAM_RULES,
  type AiAgentProjectRecord,
  type KnowledgeSourceItem,
  type WorkflowDefinition,
  type WorkflowNode,
} from '@/lib/ai-workflow-types'
import {
  queryShopifyLive,
  refreshStaleKnowledgeSources,
} from '@/lib/ai-knowledge-sync'

export interface WorkflowExecutionState {
  projectId?: string
  workflowId?: string
  currentNodeId?: string | null
  awaitingInput?: boolean
  awaitingHandoffDetails?: boolean
  handoffNodeId?: string | null
  stoppedAsSpam?: boolean
  variables: Record<string, string>
}

export interface WorkflowTurnResult {
  reply: string
  buttons: Array<{ id: string; title: string }>
  ctaLink?: { label: string; url: string } | null
  nextState: WorkflowExecutionState
  labelsToAdd: PresetLabelSpec['id'][]
  visitedNodeIds: string[]
  escalate: boolean
  escalationReason?: string
  stoppedAsSpam?: boolean
  openAiMissingWarning?: boolean
  crmActionPreview?: string | null
  usedOpenAi: boolean
}

const OBVIOUS_NON_CUSTOMER_PATTERNS: RegExp[] = [
  /\b(looking|searching|applying|seeking)\s+(for\s+)?(a\s+|an\s+|any\s+)?(job|employment|work|internship|attachment|vacancy|vacancies|position|role|hiring)\b/i,
  /\b(need|want)\s+(a\s+|an\s+|some\s+)?(job|employment|internship|attachment|loan|money|cash|help with fees)\b/i,
  /\b(are\s+you|do\s+you)\s+(hiring|recruiting)\b/i,
  /\b(any|got\s+any)\s+(job|jobs|vacancies|openings|internship)\b/i,
  /\b(send|attach|review|check)\s+(my|the)\s+(cv|resume|application)\b/i,
  /\b(sugar\s+(mummy|daddy)|send\s+me\s+(money|fare|airtime)|borrow\s+money|forex\s+signal|crypto\s+signal|double\s+your\s+money)\b/i,
]

function detectObviousNonCustomer(text: string): boolean {
  const clean = String(text || '').trim()
  if (!clean) return false
  return OBVIOUS_NON_CUSTOMER_PATTERNS.some((re) => re.test(clean))
}

async function evaluateSmartCapture(params: {
  db: SupabaseClient
  orgSlug: string
  project: AiAgentProjectRecord
  questionAsked: string
  variableName: string
  captureCriteria?: string
  latestText: string
  recentTranscript: string
}): Promise<{
  status: 'valid' | 'off_topic_spam' | 'unclear_or_question'
  extractedValue: string
  reply: string
  usedOpenAi: boolean
}> {
  const cfg = await getOrgOpenAiConfig(params.db, params.orgSlug)
  if (!cfg.apiKey) {
    return {
      status: 'valid',
      extractedValue: params.latestText.trim(),
      reply: '',
      usedOpenAi: false,
    }
  }

  let resolvedSources: KnowledgeSourceItem[] | undefined
  if (params.project.tools_config?.systemTools?.knowledgeBase !== false) {
    resolvedSources = await refreshStaleKnowledgeSources({
      db: params.db,
      orgSlug: params.orgSlug,
      project: params.project,
      latestUserText: params.latestText,
      simulate: true,
    })
  }

  const behaviour = params.project.agent_config?.behaviour
  const spamRules = behaviour?.spamRules?.trim() || DEFAULT_SPAM_RULES
  const spamEnabled = behaviour?.spamGuardEnabled !== false

  const sys = [
    buildKnowledgeContext(params.project, params.latestText, resolvedSources),
    `\nActive Step: You just asked the customer: "${params.questionAsked}"`,
    `Target variable to capture: "${params.variableName}"`,
    params.captureCriteria ? `Valid answer criteria: ${params.captureCriteria}` : '',
    spamEnabled
      ? `Non-customer / Spam / Disqualified rules: ${spamRules}`
      : 'Only classify as off_topic_spam if clearly abusive or random spam.',
    'Classify the user message strictly into ONE status:',
    '1. "valid": The user genuinely answered the question with relevant information matching our business context. Set "extractedValue" to a clean, short, natural phrase (e.g., "real estate agency", "clothing boutique").',
    '2. "off_topic_spam": Strictly reserved for true non-customers (looking for employment/a job/internship/CV, scams, crypto/forex promos, begging/loans, flirty/personal chat, abuse, or random gibberish). NEVER classify polite browsing, exploring, hesitating, or declining phrases (e.g., "just exploring", "just browsing", "just looking", "not ready yet", "maybe later", "no thanks") as "off_topic_spam". Leave "extractedValue" empty.',
    '3. "unclear_or_question": The user is asking a genuine question about our services/location/pricing, gave a vague answer that needs clarification, OR sent a polite browsing/hesitation/decline phrase (e.g., "just exploring", "just browsing", "just looking", "not ready yet", "maybe later", "no thanks"). Answer briefly using ONLY facts from the Knowledge Base above, then end with at most ONE short question to get their real answer for this step.',
    'Return STRICT JSON only: { "status": "valid" | "off_topic_spam" | "unclear_or_question", "extractedValue": string, "reply": string }',
  ]
    .filter(Boolean)
    .join('\n')

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: behaviour?.model || cfg.model || 'gpt-4o-mini',
        temperature: 0.1,
        max_tokens: 180,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: sys },
          {
            role: 'user',
            content: `Recent context:\n${params.recentTranscript.slice(-800)}\n\nLatest user reply: ${params.latestText}`,
          },
        ],
      }),
    })
    const json = await res.json().catch(() => ({}))
    const parsed = JSON.parse(json?.choices?.[0]?.message?.content || '{}')
    const rawStatus = String(parsed.status || 'valid')
    const status: 'valid' | 'off_topic_spam' | 'unclear_or_question' =
      rawStatus === 'off_topic_spam' || rawStatus === 'unclear_or_question' ? rawStatus : 'valid'
    return {
      status,
      extractedValue: String(parsed.extractedValue || '').trim() || params.latestText.trim(),
      reply: String(parsed.reply || '').trim(),
      usedOpenAi: true,
    }
  } catch (err) {
    console.warn('[Workflow Engine] Smart capture error:', err)
    return {
      status: 'valid',
      extractedValue: params.latestText.trim(),
      reply: '',
      usedOpenAi: true,
    }
  }
}

function interpolateVars(template: string, vars: Record<string, string>): string {
  return String(template || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    const val = vars[key]
    return val !== undefined && val !== '' ? val : ''
  })
}

function extractEmail(text: string): string | null {
  const m = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)
  return m ? m[0].toLowerCase().trim() : null
}

function extractPhone(text: string): string | null {
  const raw = text.replace(/[^\d+]/g, '')
  const digits = raw.replace(/\D/g, '')
  if (digits.length >= 9 && digits.length <= 15) {
    return raw.startsWith('+') ? raw : digits
  }
  return null
}

function isAffirmative(text: string): boolean {
  return /^(yes|yeah|yep|yup|sure|ok|okay|same|this number|use this|please|go ahead)\b/i.test(
    text.trim()
  )
}

function looksLikeQuestion(text: string): boolean {
  const t = text.trim()
  return (
    t.includes('?') ||
    /^(what|how|why|when|where|who|can|do|does|is|are|will|how much|price|cost)\b/i.test(t)
  )
}

function matchesEscalation(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase().trim()
  if (!lower) return false
  if (
    /\b(speak|talk|chat|connect|transfer)\s+(to|with)\s+(a\s+)?(human|person|agent|rep|representative|someone|staff|manager|owner|real\s+person)\b/i.test(
      lower
    ) ||
    /\b(real\s+person|live\s+agent|human\s+agent|human\s+please|not\s+a\s+bot|stop\s+bot)\b/i.test(
      lower
    )
  ) {
    return true
  }
  return (keywords || []).some((kw) => {
    const k = String(kw || '').toLowerCase().trim()
    return k.length >= 3 && lower.includes(k)
  })
}

function selectRelevantSnippet(content: string, queryText: string, maxChars: number): string {
  const clean = String(content || '').trim()
  if (clean.length <= maxChars) return clean
  const terms = String(queryText || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3)
  if (terms.length === 0) return clean.slice(0, maxChars)

  const blocks = clean.split(/\n{2,}|---/)
  const scored = blocks.map((b, i) => {
    const lower = b.toLowerCase()
    const score = terms.reduce((acc, t) => acc + (lower.includes(t) ? 1 : 0), 0)
    return { b, i, score }
  })
  const hits = scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score)
  if (hits.length === 0) return clean.slice(0, maxChars)

  const out: string[] = []
  let len = 0
  for (const h of hits) {
    if (len + h.b.length + 2 > maxChars && out.length > 0) break
    out.push(h.b.slice(0, Math.max(200, maxChars - len)))
    len += h.b.length + 2
  }
  return out.join('\n\n')
}

function buildKnowledgeContext(
  project: AiAgentProjectRecord,
  latestText = '',
  resolvedSources?: KnowledgeSourceItem[]
): string {
  const lines: string[] = []
  const gp = project.agent_config?.globalPrompt
  if (gp?.role) lines.push(`Role: ${gp.role}`)
  if (gp?.goal) lines.push(`Goal: ${gp.goal}`)
  if (gp?.tone) lines.push(`Tone: ${gp.tone}`)

  const guardrails =
    Array.isArray(gp?.guardrails) && gp.guardrails.length > 0
      ? gp.guardrails
      : DEFAULT_GUARDRAILS
  if (guardrails.length > 0) {
    lines.push('\nGuardrails (MUST strictly obey):')
    for (const g of guardrails) {
      if (String(g || '').trim()) lines.push(`- ${g.trim()}`)
    }
  }

  const inst = project.agent_config?.instructions
  if (inst?.startingMessage || (Array.isArray(inst?.toolRules) && inst.toolRules.length > 0)) {
    lines.push('\nInstructions (HOW TO ACT):')
    if (inst?.startingMessage) lines.push(`Opening guidance: ${inst.startingMessage}`)
    for (const r of inst?.toolRules || []) {
      if (String(r || '').trim()) lines.push(`- ${r.trim()}`)
    }
  }

  const kbEnabled = project.tools_config?.systemTools?.knowledgeBase !== false
  if (!kbEnabled) return lines.join('\n')

  const kb = project.knowledge_base
  if (kb?.customFaqs?.length) {
    lines.push('\nCustom FAQs:')
    for (const f of kb.customFaqs.slice(0, 25)) {
      lines.push(`Q: ${f.question}\nA: ${f.answer}`)
    }
  }
  if (kb?.useFrontEndFaqs) {
    lines.push('\nPublic Website FAQs:')
    for (const f of FAQS_BY_SERVICE.slice(0, 22)) {
      lines.push(`Q: ${f.question}\nA: ${f.shortAnswer}`)
    }
  }

  const sources = (resolvedSources ?? kb?.sources ?? []).filter(
    (s) => s && s.status === 'ready' && s.content
  )
  if (sources.length > 0) {
    const budgetTotal = 12000
    const perSourceMax = Math.max(1800, Math.floor(budgetTotal / sources.length))
    let used = 0
    lines.push('\nConnected Knowledge Base Data Sources:')
    for (const src of sources) {
      if (used >= budgetTotal) break
      const alloc = Math.min(perSourceMax, budgetTotal - used)
      const snippet = selectRelevantSnippet(src.content, latestText, alloc)
      const syncTag = src.lastSyncedAt ? ` (synced ${src.lastSyncedAt.slice(0, 16).replace('T', ' ')} UTC)` : ''
      lines.push(
        `\n[Source: ${src.type.toUpperCase()} — ${src.name}${src.url ? ` | ${src.url}` : ''}${syncTag}]\n${snippet}`
      )
      used += snippet.length
    }
  }

  return lines.join('\n')
}

function runSafeCodeTransform(expression: string, vars: Record<string, string>): string {
  const expr = String(expression || '').trim()
  if (!expr) return ''
  // Safe, no-eval expression helpers:
  // 1) json.path from {{var}}  e.g. "pick:api_result:user.name"
  const pickMatch = expr.match(/^pick:([a-zA-Z0-9_]+):([a-zA-Z0-9_.]+)$/)
  if (pickMatch) {
    try {
      const parsed = JSON.parse(vars[pickMatch[1]] || '{}')
      const val = pickMatch[2].split('.').reduce((acc: any, k) => (acc ? acc[k] : undefined), parsed)
      return val === undefined || val === null ? '' : typeof val === 'object' ? JSON.stringify(val) : String(val)
    } catch {
      return ''
    }
  }
  // 2) regex extract  e.g. "match:user_msg:\\d+"
  const regexMatch = expr.match(/^match:([a-zA-Z0-9_]+):(.+)$/)
  if (regexMatch) {
    try {
      const m = String(vars[regexMatch[1]] || '').match(new RegExp(regexMatch[2], 'i'))
      return m ? (m[1] ?? m[0]) : ''
    } catch {
      return ''
    }
  }
  // 3) default: interpolate {{vars}}
  return interpolateVars(expr, vars)
}

async function runProjectOpenAi(params: {
  db: SupabaseClient
  orgSlug: string
  project: AiAgentProjectRecord
  instruction: string
  recentTranscript: string
  latestText: string
  simulate?: boolean
  roleOverride?: string
}): Promise<{ canHandle: boolean; reply: string; escalationReason?: string }> {
  const cfg = await getOrgOpenAiConfig(params.db, params.orgSlug)
  if (!cfg.apiKey) {
    return {
      canHandle: false,
      reply: '',
      escalationReason: 'OpenAI API key not configured for this organization yet.',
    }
  }

  let resolvedSources: KnowledgeSourceItem[] | undefined
  if (params.project.tools_config?.systemTools?.knowledgeBase !== false) {
    resolvedSources = await refreshStaleKnowledgeSources({
      db: params.db,
      orgSlug: params.orgSlug,
      project: params.project,
      latestUserText: params.latestText,
      simulate: params.simulate,
    })
  }

  const behaviour = params.project.agent_config?.behaviour
  const oneQ =
    behaviour?.oneQuestionAtATime !== false
      ? 'CRITICAL: Ask AT MOST ONE short question in your reply.'
      : ''
  const sys = [
    buildKnowledgeContext(params.project, params.latestText, resolvedSources),
    params.roleOverride ? `\nSpecialist Crew Role: ${params.roleOverride}` : '',
    params.instruction ? `\nNode Instruction: ${params.instruction}` : '',
    oneQ,
    'Use ONLY facts from the Knowledge Base above. Never invent pricing, stock, or internal admin info.',
    'Return strict JSON: { "canHandle": boolean, "reply": string, "escalationReason": string }.',
  ]
    .filter(Boolean)
    .join('\n')

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: behaviour?.model || cfg.model || 'gpt-4o-mini',
        temperature: typeof behaviour?.temperature === 'number' ? behaviour.temperature : 0.35,
        max_tokens: 280,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: sys },
          {
            role: 'user',
            content: `Recent chat:\n${params.recentTranscript}\n\nLatest user message: ${params.latestText}`,
          },
        ],
      }),
    })
    const json = await res.json().catch(() => ({}))
    const parsed = JSON.parse(json?.choices?.[0]?.message?.content || '{}')
    return {
      canHandle: parsed.canHandle !== false,
      reply: String(parsed.reply || '').trim(),
      escalationReason: String(parsed.escalationReason || '').trim() || undefined,
    }
  } catch (err) {
    console.warn('[Workflow Engine] OpenAI error:', err)
    return {
      canHandle: false,
      reply: '',
      escalationReason: 'AI could not evaluate this message safely.',
    }
  }
}

function getOutgoingEdge(wf: WorkflowDefinition, sourceId: string, handle = 'next') {
  return (
    wf.edges.find((e) => e.source === sourceId && e.sourceHandle === handle) ||
    (handle === 'next' ? wf.edges.find((e) => e.source === sourceId) : undefined)
  )
}

function findNode(wf: WorkflowDefinition, nodeId?: string | null): WorkflowNode | undefined {
  if (!nodeId) return undefined
  return wf.nodes.find((n) => n.id === nodeId)
}

function findGlobalHandoffNode(wf: WorkflowDefinition | undefined): WorkflowNode | undefined {
  if (!wf) return undefined
  return (
    wf.nodes.find((n) => n.type === 'human_handoff' && n.data?.isGlobalTrigger !== false) ||
    wf.nodes.find((n) => n.type === 'human_handoff')
  )
}

function findButtonMatchInProject(
  project: AiAgentProjectRecord,
  activeWf: WorkflowDefinition,
  interactiveId?: string | null,
  exactText?: string
): { wf: WorkflowDefinition; node: WorkflowNode; button: { id: string; label: string } } | null {
  const orderedWorkflows = [
    activeWf,
    ...(project.workflows || []).filter((candidate) => candidate.id !== activeWf.id),
  ]

  const cleanId = String(interactiveId || '').trim()
  if (cleanId) {
    for (const candidateWf of orderedWorkflows) {
      for (const node of candidateWf.nodes || []) {
        if (node.type !== 'message_buttons') continue
        const btns = Array.isArray(node.data?.buttons) ? node.data.buttons : []
        const matched = btns.find((b) => String(b.id) === cleanId)
        if (matched) {
          return { wf: candidateWf, node, button: matched }
        }
      }
    }
  }

  const lowerText = String(exactText || '').toLowerCase().trim()
  if (lowerText) {
    for (const candidateWf of orderedWorkflows) {
      for (const node of candidateWf.nodes || []) {
        if (node.type !== 'message_buttons') continue
        const btns = Array.isArray(node.data?.buttons) ? node.data.buttons : []
        const matched = btns.find(
          (b) => String(b.label || '').toLowerCase().trim() === lowerText
        )
        if (matched) {
          return { wf: candidateWf, node, button: matched }
        }
      }
    }
  }

  return null
}

function isSimpleGreeting(text: string): boolean {
  return /^(hi|hello|hey|good\s+(morning|afternoon|evening)|sasa|mambo|niaje|start|menu|yo|hola)[!.\s]*$/i.test(
    text.trim()
  )
}

async function evaluateOffScriptMessage(params: {
  db: SupabaseClient
  orgSlug: string
  project: AiAgentProjectRecord
  stepContext: string
  latestText: string
  recentTranscript: string
  simulate?: boolean
}): Promise<{
  decision: 'on_topic_answer' | 'spam' | 'human_handoff'
  reply: string
  usedOpenAi: boolean
  missingKey: boolean
}> {
  const cfg = await getOrgOpenAiConfig(params.db, params.orgSlug)
  if (!cfg.apiKey) {
    return {
      decision: 'on_topic_answer',
      reply: '',
      usedOpenAi: false,
      missingKey: true,
    }
  }

  let resolvedSources: KnowledgeSourceItem[] | undefined
  if (params.project.tools_config?.systemTools?.knowledgeBase !== false) {
    resolvedSources = await refreshStaleKnowledgeSources({
      db: params.db,
      orgSlug: params.orgSlug,
      project: params.project,
      latestUserText: params.latestText,
      simulate: params.simulate,
    })
  }

  const behaviour = params.project.agent_config?.behaviour
  const spamRules = behaviour?.spamRules?.trim() || DEFAULT_SPAM_RULES
  const spamEnabled = behaviour?.spamGuardEnabled !== false

  const sys = [
    buildKnowledgeContext(params.project, params.latestText, resolvedSources),
    `\nCurrent Workflow Step: ${params.stepContext}`,
    spamEnabled
      ? `\nStrict Non-Customer / Spam Rules: ${spamRules}`
      : '',
    '\nThe customer sent an off-script message (did not tap a button or gave a free-form message). Decide STRICTLY using the Global Prompt, Instructions, and Knowledge Base above:',
    '1. "spam": Strictly reserved for true non-customers (job seeker, employment, internship, CV, personal/flirty chat, scams, crypto/forex promo, begging, loans, abuse, or random gibberish). Polite browsing, exploring, hesitating, or declining phrases (e.g., "just exploring", "just browsing", "just looking", "not ready yet", "maybe later", "no thanks") are legitimate prospects and must NEVER be classified as "spam".',
    '2. "human_handoff": If the user asks to talk to a real human/person/staff/agent instead of a bot, or reports an urgent refund/billing dispute.',
    '3. "on_topic_answer": If the user is a genuine business prospect asking a question, sharing something relevant, or politely browsing/hesitating/declining (e.g., "just exploring", "just browsing", "just looking", "not ready yet", "maybe later", "no thanks"). Write a short, warm, accurate reply (1-3 sentences) using ONLY facts from the Knowledge Base above, ending by smoothly pointing them back to the current step options.',
    'Return STRICT JSON only: { "decision": "on_topic_answer" | "spam" | "human_handoff", "reply": string }',
  ]
    .filter(Boolean)
    .join('\n')

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: behaviour?.model || cfg.model || 'gpt-4o-mini',
        temperature: 0.2,
        max_tokens: 240,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: sys },
          {
            role: 'user',
            content: `Recent chat:\n${params.recentTranscript.slice(-900)}\n\nCustomer message: ${params.latestText}`,
          },
        ],
      }),
    })
    const json = await res.json().catch(() => ({}))
    const parsed = JSON.parse(json?.choices?.[0]?.message?.content || '{}')
    const raw = String(parsed.decision || 'on_topic_answer')
    const decision: 'on_topic_answer' | 'spam' | 'human_handoff' =
      raw === 'spam' || raw === 'human_handoff' ? raw : 'on_topic_answer'
    return {
      decision,
      reply: String(parsed.reply || '').trim(),
      usedOpenAi: true,
      missingKey: false,
    }
  } catch (err) {
    console.warn('[Workflow Engine] Off-script evaluation error:', err)
    return {
      decision: 'on_topic_answer',
      reply: '',
      usedOpenAi: true,
      missingKey: false,
    }
  }
}

export async function runWorkflowTurn(params: {
  db: SupabaseClient
  orgSlug: string
  project: AiAgentProjectRecord
  workflowId?: string
  state?: WorkflowExecutionState | null
  latestText: string
  interactiveId?: string | null
  recentTranscript?: string
  contactName?: string
  contactPhone?: string
  channel: string
  threadId: string
  simulate?: boolean
}): Promise<WorkflowTurnResult> {
  const {
    db,
    orgSlug,
    project,
    latestText,
    interactiveId,
    recentTranscript = '',
    contactName = 'Friend',
    contactPhone = '',
    channel,
    threadId,
    simulate = false,
  } = params

  let wf: WorkflowDefinition | undefined =
    (params.workflowId && project.workflows.find((w) => w.id === params.workflowId)) ||
    project.workflows[0]

  const baseVars: Record<string, string> = {
    ...(params.state?.variables || {}),
    contact_name: contactName || params.state?.variables?.contact_name || '',
    contact_phone: contactPhone || params.state?.variables?.contact_phone || '',
    channel,
    thread_id: threadId,
  }

  const nextState: WorkflowExecutionState = {
    projectId: project.id,
    workflowId: wf?.id,
    currentNodeId: params.state?.currentNodeId || null,
    awaitingInput: Boolean(params.state?.awaitingInput),
    awaitingHandoffDetails: Boolean(params.state?.awaitingHandoffDetails),
    handoffNodeId: params.state?.handoffNodeId || null,
    stoppedAsSpam: Boolean(params.state?.stoppedAsSpam),
    variables: baseVars,
  }

  const labelsToAdd: PresetLabelSpec['id'][] = []
  const visitedNodeIds: string[] = []
  const replyParts: string[] = []
  let outButtons: Array<{ id: string; title: string }> = []
  let ctaLink: { label: string; url: string } | null = null
  let crmActionPreview: string | null = null
  let usedOpenAi = false
  let openAiMissingWarning = false

  const startGlobalHandoff = (node?: WorkflowNode): WorkflowTurnResult => {
    const askText =
      node?.data?.handoffAskMessage?.trim() ||
      "Of course! Before I bring in a human team member, please share in detail what you'd like to discuss so the right person can help you right away."
    return {
      reply: askText,
      buttons: [],
      nextState: {
        ...nextState,
        awaitingHandoffDetails: true,
        handoffNodeId: node?.id || null,
        awaitingInput: true,
      },
      labelsToAdd: [],
      visitedNodeIds: node ? [node.id] : visitedNodeIds,
      escalate: false,
      crmActionPreview: 'Global Human Handoff triggered — collecting details before tagging Request Human.',
      usedOpenAi,
    }
  }

  const spamGuardEnabled = project.agent_config?.behaviour?.spamGuardEnabled !== false
  const spamReplyMessage =
    project.agent_config?.behaviour?.spamReplyMessage?.trim() || DEFAULT_SPAM_REPLY

  const makeSpamStopResult = (usedAi: boolean): WorkflowTurnResult => ({
    reply: spamReplyMessage,
    buttons: [],
    nextState: {
      ...nextState,
      currentNodeId: null,
      awaitingInput: false,
      stoppedAsSpam: true,
    },
    labelsToAdd: ['spam'],
    visitedNodeIds,
    escalate: false,
    stoppedAsSpam: true,
    crmActionPreview: 'Labeled Spam — AI stopped entertaining this contact.',
    usedOpenAi: usedAi,
  })

  // Permanent silent stop for contacts already marked as Spam (0 tokens used!)
  if (params.state?.stoppedAsSpam) {
    return {
      reply: '',
      buttons: [],
      nextState: { ...nextState, stoppedAsSpam: true },
      labelsToAdd: [],
      visitedNodeIds: [],
      escalate: false,
      stoppedAsSpam: true,
      crmActionPreview: 'Silenced — chat is labeled Spam (0 tokens used).',
      usedOpenAi: false,
    }
  }

  // Step 2 of Global Human Handoff: capture user's detailed explanation & tag Request Human!
  if (params.state?.awaitingHandoffDetails) {
    const hNode = findNode(wf, params.state.handoffNodeId) || findGlobalHandoffNode(wf)
    const details = latestText.trim()
    baseVars.human_handoff_details = details
    nextState.variables = baseVars
    const confirmMsg =
      hNode?.data?.handoffConfirmMessage?.trim() ||
      "Thank you! I've shared your details with our team and tagged this chat for a human agent — someone will jump in shortly."
    return {
      reply: confirmMsg,
      buttons: [],
      nextState: {
        ...nextState,
        currentNodeId: null,
        awaitingInput: false,
        awaitingHandoffDetails: false,
        handoffNodeId: null,
      },
      labelsToAdd: ['request_human'],
      visitedNodeIds: hNode ? [hNode.id] : [],
      escalate: true,
      escalationReason: details.slice(0, 300) || 'Client requested a human team member.',
      crmActionPreview: `Saved {{human_handoff_details}} & tagged Request Human.`,
      usedOpenAi: false,
    }
  }

  // Always check explicit human escalation first → triggers 2-step Global Human Handoff node!
  if (matchesEscalation(latestText, project.agent_config?.behaviour?.escalationKeywords || [])) {
    return startGlobalHandoff(findGlobalHandoffNode(wf))
  }

  // Fast 0-token Spam / Job-Seeker guard before running welcome or fallback steps
  const isKnownWorkflowButtonTap =
    Boolean(interactiveId) &&
    (interactiveId === 'use_same_phone' ||
      Boolean(wf && findButtonMatchInProject(project, wf, interactiveId)))
  if (spamGuardEnabled && !isKnownWorkflowButtonTap && detectObviousNonCustomer(latestText)) {
    return makeSpamStopResult(false)
  }

  if (!wf || wf.nodes.length === 0) {
    // Fallback to pure AI mode using Global Prompt
    const ai = await runProjectOpenAi({
      db,
      orgSlug,
      project,
      instruction: project.agent_config?.instructions?.startingMessage || '',
      recentTranscript,
      latestText,
    })
    return {
      reply: ai.reply || project.agent_config?.behaviour?.fallbackMessage || '',
      buttons: [],
      nextState,
      labelsToAdd: ai.canHandle ? [] : ['request_human'],
      visitedNodeIds,
      escalate: !ai.canHandle || !ai.reply,
      escalationReason: ai.escalationReason,
      usedOpenAi: true,
    }
  }

  // Decide which node we enter on this user message
  let current: WorkflowNode | undefined

  const applyMatchedButton = (
    targetWf: WorkflowDefinition,
    ownerNode: WorkflowNode,
    matchedBtn: { id: string; label: string }
  ) => {
    wf = targetWf
    nextState.workflowId = targetWf.id
    const saveVar = String(ownerNode.data?.variableName || '').trim()
    if (saveVar) {
      baseVars[saveVar] = matchedBtn.label
      nextState.variables = baseVars
      crmActionPreview = `Saved {{${saveVar}}} = "${matchedBtn.label}"`
    }
    visitedNodeIds.push(ownerNode.id)
    const edge = getOutgoingEdge(targetWf, ownerNode.id, matchedBtn.id)
    current = edge ? findNode(targetWf, edge.target) : undefined
    nextState.awaitingInput = false
    nextState.currentNodeId = null
  }

  const waitingNode =
    nextState.awaitingInput && nextState.currentNodeId
      ? findNode(wf, nextState.currentNodeId)
      : undefined

  if (waitingNode) {
    if (waitingNode.type === 'message_buttons') {
      const btns = Array.isArray(waitingNode.data?.buttons) ? waitingNode.data.buttons : []
      const lower = latestText.toLowerCase().trim()
      const matchedBtn =
        (interactiveId && btns.find((b) => b.id === interactiveId)) ||
        btns.find((b) => b.label.toLowerCase().trim() === lower) ||
        btns.find((b) => lower.includes(b.label.toLowerCase().trim()))

      if (matchedBtn) {
        applyMatchedButton(wf, waitingNode, matchedBtn)
      } else {
        const jump = interactiveId ? findButtonMatchInProject(project, wf, interactiveId) : null
        if (jump) {
          applyMatchedButton(jump.wf, jump.node, jump.button)
        } else {
          // 24/7 Global Prompt Reasoning for ANY off-script message (no `?` required!)
          const judge = await evaluateOffScriptMessage({
            db,
            orgSlug,
            project,
            stepContext: `We just showed "${interpolateVars(waitingNode.data?.message || '', baseVars)}" with buttons: ${btns.map((b) => b.label).join(', ')}`,
            latestText,
            recentTranscript,
            simulate,
          })
          usedOpenAi = judge.usedOpenAi
          if (judge.missingKey) openAiMissingWarning = true

          if (judge.decision === 'spam' && spamGuardEnabled) {
            visitedNodeIds.push(waitingNode.id)
            return makeSpamStopResult(judge.usedOpenAi)
          }
          if (judge.decision === 'human_handoff') {
            return startGlobalHandoff(findGlobalHandoffNode(wf))
          }
          if (judge.reply) {
            return {
              reply: `${judge.reply}\n\n${interpolateVars(waitingNode.data?.message || '', baseVars)}`,
              buttons: btns.slice(0, 3).map((b) => ({ id: b.id, title: b.label.slice(0, 20) })),
              nextState,
              labelsToAdd,
              visitedNodeIds: [waitingNode.id],
              escalate: false,
              openAiMissingWarning,
              crmActionPreview: 'Global Prompt handled off-script reply & guided user back to this step.',
              usedOpenAi: judge.usedOpenAi,
            }
          }
          // Fallback only if OpenAI key missing / failed: re-show buttons safely instead of wrongly advancing
          return {
            reply: interpolateVars(waitingNode.data?.message || 'Please pick one of the options below:', baseVars),
            buttons: btns.slice(0, 3).map((b) => ({ id: b.id, title: b.label.slice(0, 20) })),
            nextState,
            labelsToAdd,
            visitedNodeIds: [waitingNode.id],
            escalate: false,
            openAiMissingWarning,
            crmActionPreview: openAiMissingWarning
              ? 'OpenAI key missing — kept user on current buttons (configure key in Channels & Webhooks).'
              : crmActionPreview,
            usedOpenAi: judge.usedOpenAi,
          }
        }
      }
    } else if (waitingNode.type === 'capture_input') {
      const jump =
        interactiveId && interactiveId !== 'use_same_phone'
          ? findButtonMatchInProject(project, wf, interactiveId)
          : null
      if (jump) {
        applyMatchedButton(jump.wf, jump.node, jump.button)
      } else {
        const varName = String(waitingNode.data?.variableName || 'user_input').trim()
        const validation = waitingNode.data?.validation || 'text'
        let capturedVal = latestText.trim()

        if (validation === 'email') {
          const em = extractEmail(capturedVal)
          if (!em) {
            return {
              reply:
                waitingNode.data?.invalidMessage ||
                "That doesn't look like a valid email address — could you share a valid email?",
              buttons: [],
              nextState,
              labelsToAdd,
              visitedNodeIds: [waitingNode.id],
              escalate: false,
              usedOpenAi: false,
            }
          }
          capturedVal = em
        } else if (validation === 'phone') {
          if (interactiveId === 'use_same_phone' || isAffirmative(capturedVal)) {
            capturedVal = baseVars.contact_phone || capturedVal
          } else {
            capturedVal = extractPhone(capturedVal) || baseVars.contact_phone || capturedVal
          }
        } else if (waitingNode.data?.aiSmartCapture !== false) {
          // AI Smart Check & Clean Extract (enabled by default for text captures)
          const check = await evaluateSmartCapture({
            db,
            orgSlug,
            project,
            questionAsked: interpolateVars(waitingNode.data?.message || '', baseVars),
            variableName: varName,
            captureCriteria: waitingNode.data?.captureCriteria,
            latestText: capturedVal,
            recentTranscript,
          })
          usedOpenAi = check.usedOpenAi

          if (check.status === 'off_topic_spam' && spamGuardEnabled) {
            visitedNodeIds.push(waitingNode.id)
            return makeSpamStopResult(check.usedOpenAi)
          }
          if (check.status === 'unclear_or_question') {
            return {
              reply:
                check.reply ||
                waitingNode.data?.repromptMessage ||
                `Just to make sure I help you accurately — ${interpolateVars(
                  waitingNode.data?.message || 'could you clarify your answer?',
                  baseVars
                )}`,
              buttons: [],
              nextState,
              labelsToAdd,
              visitedNodeIds: [waitingNode.id],
              escalate: false,
              crmActionPreview: `Held on "${waitingNode.title}" — reply didn't answer {{${varName}}} yet.`,
              usedOpenAi: check.usedOpenAi,
            }
          }
          capturedVal = check.extractedValue || capturedVal
        }

        baseVars[varName] = capturedVal
        nextState.variables = baseVars
        crmActionPreview = `Saved {{${varName}}} = "${capturedVal.slice(0, 60)}"`
        visitedNodeIds.push(waitingNode.id)
        const edge = getOutgoingEdge(wf, waitingNode.id, 'next')
        current = edge ? findNode(wf, edge.target) : undefined
        nextState.awaitingInput = false
      }
    } else if (waitingNode.type === 'ai_respond' || waitingNode.type === 'crew') {
      const jump = interactiveId ? findButtonMatchInProject(project, wf, interactiveId) : null
      if (jump) {
        applyMatchedButton(jump.wf, jump.node, jump.button)
      } else {
        current = waitingNode
        nextState.awaitingInput = false
      }
    }
  } else {
    const btnJump = findButtonMatchInProject(project, wf, interactiveId, latestText)
    if (btnJump) {
      applyMatchedButton(btnJump.wf, btnJump.node, btnJump.button)
    } else if (interactiveId === 'use_same_phone') {
      current = wf.nodes.find((n) => n.type === 'start') || wf.nodes[0]
    } else {
      // First message in thread: if it's NOT a simple greeting, let the Global Prompt screen for spam / answer first!
      if (latestText.trim() && !isSimpleGreeting(latestText)) {
        const judge = await evaluateOffScriptMessage({
          db,
          orgSlug,
          project,
          stepContext: 'New incoming conversation — decide if this is a genuine business inquiry, spam, or request for a human.',
          latestText,
          recentTranscript,
          simulate,
        })
        usedOpenAi = judge.usedOpenAi
        if (judge.missingKey) openAiMissingWarning = true
        if (judge.decision === 'spam' && spamGuardEnabled) {
          return makeSpamStopResult(judge.usedOpenAi)
        }
        if (judge.decision === 'human_handoff') {
          return startGlobalHandoff(findGlobalHandoffNode(wf))
        }
        if (judge.reply) {
          replyParts.push(judge.reply)
        }
      }
      current = wf.nodes.find((n) => n.type === 'start') || wf.nodes[0]
    }
  }

  // Walk non-pausing nodes (max 16 hops to guard against cycles)
  for (let hops = 0; hops < 16 && current; hops++) {
    visitedNodeIds.push(current.id)

    if (current.type === 'start') {
      const edge = getOutgoingEdge(wf, current.id, 'next')
      current = edge ? findNode(wf, edge.target) : undefined
      continue
    }

    if (current.type === 'message_buttons') {
      const msg = interpolateVars(current.data?.message || '', baseVars).trim()
      if (msg) replyParts.push(msg)
      const btns = Array.isArray(current.data?.buttons) ? current.data.buttons : []
      if (btns.length > 0) {
        outButtons = btns.slice(0, 3).map((b) => ({
          id: String(b.id),
          title: String(b.label || '').slice(0, 20),
        }))
        nextState.currentNodeId = current.id
        nextState.awaitingInput = true
        break
      }
      const edge = getOutgoingEdge(wf, current.id, 'next')
      if (edge) {
        current = findNode(wf, edge.target)
        continue
      }
      nextState.currentNodeId = null
      nextState.awaitingInput = false
      break
    }

    if (current.type === 'capture_input') {
      const msg = interpolateVars(current.data?.message || 'Could you share a bit more?', baseVars)
      replyParts.push(msg)
      if (current.data?.quickButtonLabel && baseVars.contact_phone) {
        outButtons = [
          {
            id: 'use_same_phone',
            title: String(current.data.quickButtonLabel).slice(0, 20),
          },
        ]
      }
      nextState.currentNodeId = current.id
      nextState.awaitingInput = true
      break
    }

    if (current.type === 'send_link') {
      const intro = interpolateVars(current.data?.message || '', baseVars).trim()
      const url = interpolateVars(current.data?.linkUrl || '', baseVars).trim()
      const btnLabel = interpolateVars(
        current.data?.linkButtonLabel || 'Book Consultation',
        baseVars
      )
        .trim()
        .slice(0, 20)
      if (intro) replyParts.push(intro)
      if (url) {
        ctaLink = { label: btnLabel || 'Open Link', url }
        crmActionPreview = `Sent clickable link button "${ctaLink.label}" → ${url}`
      }
      const edge = getOutgoingEdge(wf, current.id, 'next')
      if (edge) {
        current = findNode(wf, edge.target)
        continue
      }
      nextState.currentNodeId = null
      nextState.awaitingInput = false
      break
    }

    if (current.type === 'crm_label') {
      const lbl = current.data?.labelId
      if (lbl) labelsToAdd.push(lbl)
      const stage = current.data?.saveToCrmStage
      if (stage === 'nurture') {
        const leadName = baseVars.lead_name || contactName || 'WhatsApp Lead'
        const leadEmail = baseVars.lead_email || ''
        const leadPhone = baseVars.lead_phone || contactPhone || ''
        if (!simulate && leadEmail && project.tools_config?.systemTools?.createCrmLead !== false) {
          await upsertNurtureLeadToCrm({
            db,
            orgSlug,
            fullName: leadName,
            email: leadEmail,
            phone: leadPhone,
            businessSummary: baseVars.business_type || null,
            source: 'whatsapp_ai',
            roundRobin: project.tools_config?.systemTools?.roundRobinAssign !== false,
          })
        }
        crmActionPreview = `Saved CRM lead (stage: ${stage}) — ${leadName} | ${leadEmail} | ${leadPhone}`
      } else if (lbl) {
        crmActionPreview = `Applied chat label: "${lbl.replace('_', ' ')}"`
      }
      const edge = getOutgoingEdge(wf, current.id, 'next')
      current = edge ? findNode(wf, edge.target) : undefined
      continue
    }

    if (current.type === 'condition') {
      const targetVar = String(baseVars[String(current.data?.conditionVar || '')] || '')
      const op = current.data?.conditionOp || 'not_empty'
      const cmp = String(current.data?.conditionValue || '')
      const matched =
        op === 'equals'
          ? targetVar.toLowerCase().trim() === cmp.toLowerCase().trim()
          : op === 'contains'
            ? targetVar.toLowerCase().includes(cmp.toLowerCase())
            : op === 'is_empty'
              ? !targetVar.trim()
              : Boolean(targetVar.trim())
      const edge = getOutgoingEdge(wf, current.id, matched ? 'true' : 'false')
      current = edge ? findNode(wf, edge.target) : undefined
      continue
    }

    if (current.type === 'api_call') {
      const url = interpolateVars(current.data?.apiUrl || '', baseVars).trim()
      if (url && !simulate) {
        try {
          const controller = new AbortController()
          const timer = setTimeout(() => controller.abort(), 6000)
          const res = await fetch(url, {
            method: current.data?.apiMethod || 'GET',
            headers: { 'Content-Type': 'application/json' },
            ...(current.data?.apiMethod === 'POST'
              ? { body: JSON.stringify({ variables: baseVars, channel, threadId }) }
              : {}),
            signal: controller.signal,
          })
          clearTimeout(timer)
          const textOut = await res.text()
          if (current.data?.apiOutputVar) {
            baseVars[current.data.apiOutputVar] = textOut.slice(0, 500)
            nextState.variables = baseVars
          }
        } catch (err) {
          console.warn('[Workflow Engine] API call warning:', err)
        }
      } else if (url && simulate) {
        crmActionPreview = `[Dry Run] Would call ${current.data?.apiMethod || 'GET'} ${url}`
      }
      const edge = getOutgoingEdge(wf, current.id, 'next')
      current = edge ? findNode(wf, edge.target) : undefined
      continue
    }

    if (current.type === 'human_handoff') {
      return startGlobalHandoff(current)
    }

    if (current.type === 'ai_respond' || current.type === 'crew') {
      usedOpenAi = true
      const isCrew = current.type === 'crew'
      const ai = await runProjectOpenAi({
        db,
        orgSlug,
        project,
        instruction: interpolateVars(
          isCrew ? current.data?.crewInstruction || '' : current.data?.aiInstruction || '',
          baseVars
        ),
        recentTranscript,
        latestText,
        simulate,
        roleOverride: isCrew
          ? `${current.data?.crewName || 'Specialist'}: ${current.data?.crewRole || ''}`
          : undefined,
      })
      if (!ai.canHandle || !ai.reply) {
        return {
          reply: replyParts.join('\n\n'),
          buttons: [],
          nextState: { ...nextState, currentNodeId: null, awaitingInput: false },
          labelsToAdd: [...labelsToAdd, 'request_human'],
          visitedNodeIds,
          escalate: true,
          escalationReason: ai.escalationReason || 'AI escalated to human team.',
          crmActionPreview,
          usedOpenAi: true,
        }
      }
      replyParts.push(ai.reply)
      const edge = getOutgoingEdge(wf, current.id, 'next')
      if (edge) {
        current = findNode(wf, edge.target)
        continue
      }
      nextState.currentNodeId = current.id
      nextState.awaitingInput = true
      break
    }

    if (current.type === 'set_var') {
      const k = String(current.data?.variableName || '').trim()
      if (k) {
        baseVars[k] = interpolateVars(current.data?.setValue || '', baseVars)
        nextState.variables = baseVars
        crmActionPreview = `Set {{${k}}} = "${baseVars[k].slice(0, 60)}"`
      }
      const edge = getOutgoingEdge(wf, current.id, 'next')
      current = edge ? findNode(wf, edge.target) : undefined
      continue
    }

    if (current.type === 'operator') {
      const srcKey = String(current.data?.operatorSourceVar || '').trim()
      const outKey = String(current.data?.operatorOutputVar || srcKey || 'result').trim()
      const rawVal = String(baseVars[srcKey] || '')
      const arg1 = interpolateVars(current.data?.operatorArg1 || '', baseVars)
      const arg2 = interpolateVars(current.data?.operatorArg2 || '', baseVars)
      const mode = current.data?.operatorMode || 'trim'
      let out = rawVal
      if (mode === 'uppercase') out = rawVal.toUpperCase()
      else if (mode === 'lowercase') out = rawVal.toLowerCase()
      else if (mode === 'trim') out = rawVal.trim()
      else if (mode === 'append') out = `${rawVal}${arg1}`
      else if (mode === 'replace') out = arg1 ? rawVal.split(arg1).join(arg2) : rawVal
      else if (mode === 'add') out = String((Number(rawVal) || 0) + (Number(arg1) || 0))
      else if (mode === 'multiply') out = String((Number(rawVal) || 0) * (Number(arg1) || 1))
      baseVars[outKey] = out
      nextState.variables = baseVars
      const edge = getOutgoingEdge(wf, current.id, 'next')
      current = edge ? findNode(wf, edge.target) : undefined
      continue
    }

    if (current.type === 'code') {
      const outKey = String(current.data?.codeOutputVar || 'code_result').trim()
      const val = runSafeCodeTransform(current.data?.codeExpression || '', baseVars)
      baseVars[outKey] = val.slice(0, 1000)
      nextState.variables = baseVars
      crmActionPreview = `Code → {{${outKey}}} = "${baseVars[outKey].slice(0, 60)}"`
      const edge = getOutgoingEdge(wf, current.id, 'next')
      current = edge ? findNode(wf, edge.target) : undefined
      continue
    }

    if (current.type === 'function_call') {
      const fnUrl = interpolateVars(current.data?.functionEndpoint || '', baseVars).trim()
      const outKey = String(current.data?.functionOutputVar || 'fn_result').trim()
      if (fnUrl && !simulate) {
        try {
          const controller = new AbortController()
          const timer = setTimeout(() => controller.abort(), 6000)
          const res = await fetch(fnUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              functionName: current.data?.functionName || '',
              variables: baseVars,
              channel,
              threadId,
            }),
            signal: controller.signal,
          })
          clearTimeout(timer)
          baseVars[outKey] = (await res.text()).slice(0, 800)
          nextState.variables = baseVars
        } catch (err) {
          console.warn('[Workflow Engine] Function call warning:', err)
        }
      } else if (simulate) {
        crmActionPreview = `[Dry Run] Would run function "${current.data?.functionName || 'custom'}"${fnUrl ? ` → ${fnUrl}` : ''}`
      }
      const edge = getOutgoingEdge(wf, current.id, 'next')
      current = edge ? findNode(wf, edge.target) : undefined
      continue
    }

    if (current.type === 'integration_action') {
      const provider = current.data?.integrationProvider || 'shopify'
      const outKey = String(current.data?.integrationOutputVar || 'integration_result').trim()
      const queryText = interpolateVars(current.data?.integrationQuery || latestText, baseVars)
      if (provider === 'shopify') {
        const shopSource = (project.knowledge_base?.sources || []).find((s) => s.type === 'shopify')
        const domain =
          current.data?.integrationEndpoint ||
          shopSource?.metadata?.shopifyDomain ||
          shopSource?.url ||
          ''
        if (domain) {
          try {
            const liveText = await queryShopifyLive(
              domain,
              queryText,
              shopSource?.metadata?.storefrontToken
            )
            baseVars[outKey] = liveText
            nextState.variables = baseVars
            crmActionPreview = `Live Shopify lookup (${domain}): matched results saved to {{${outKey}}}`
          } catch (err: any) {
            crmActionPreview = `Shopify lookup failed: ${err?.message || 'error'}`
          }
        } else {
          crmActionPreview = 'Shopify integration: add a store domain in Knowledge Base or node settings.'
        }
      } else {
        const ep = interpolateVars(current.data?.integrationEndpoint || '', baseVars).trim()
        if (ep && !simulate) {
          try {
            const controller = new AbortController()
            const timer = setTimeout(() => controller.abort(), 6000)
            const res = await fetch(ep, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                provider,
                action: current.data?.integrationAction || 'trigger',
                query: queryText,
                variables: baseVars,
              }),
              signal: controller.signal,
            })
            clearTimeout(timer)
            baseVars[outKey] = (await res.text()).slice(0, 800)
            nextState.variables = baseVars
          } catch (err) {
            console.warn('[Workflow Engine] Integration action warning:', err)
          }
        } else {
          crmActionPreview = `[Dry Run] Would trigger ${provider} (${current.data?.integrationAction || 'action'})`
        }
      }
      const edge = getOutgoingEdge(wf, current.id, 'next')
      current = edge ? findNode(wf, edge.target) : undefined
      continue
    }

    if (current.type === 'mcp_call') {
      const mcpUrl = interpolateVars(current.data?.mcpServerUrl || '', baseVars).trim()
      const mcpTool = interpolateVars(current.data?.mcpToolName || '', baseVars).trim()
      const outKey = String(current.data?.mcpOutputVar || 'mcp_result').trim()
      if (mcpUrl && mcpTool && !simulate) {
        try {
          let argsObj: Record<string, any> = {}
          try {
            argsObj = JSON.parse(interpolateVars(current.data?.mcpArgsJson || '{}', baseVars))
          } catch {
            argsObj = { query: latestText }
          }
          const controller = new AbortController()
          const timer = setTimeout(() => controller.abort(), 7000)
          const res = await fetch(mcpUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              jsonrpc: '2.0',
              id: Date.now(),
              method: 'tools/call',
              params: { name: mcpTool, arguments: argsObj },
            }),
            signal: controller.signal,
          })
          clearTimeout(timer)
          baseVars[outKey] = (await res.text()).slice(0, 1000)
          nextState.variables = baseVars
        } catch (err) {
          console.warn('[Workflow Engine] MCP call warning:', err)
        }
      } else {
        crmActionPreview = `[Dry Run] Would call MCP tool "${mcpTool || 'tool'}" on ${mcpUrl || '(no URL)'}`
      }
      const edge = getOutgoingEdge(wf, current.id, 'next')
      current = edge ? findNode(wf, edge.target) : undefined
      continue
    }

    if (current.type === 'sub_workflow') {
      const targetWf = project.workflows.find((w) => w.id === current?.data?.targetWorkflowId)
      if (targetWf && targetWf.id !== wf.id) {
        wf = targetWf
        nextState.workflowId = targetWf.id
        current = targetWf.nodes.find((n) => n.type === 'start') || targetWf.nodes[0]
        crmActionPreview = `Jumped into workflow "${targetWf.name}"`
        continue
      }
      const edge = getOutgoingEdge(wf, current.id, 'next')
      current = edge ? findNode(wf, edge.target) : undefined
      continue
    }

    if (current.type === 'end') {
      const closing = interpolateVars(current.data?.message || '', baseVars).trim()
      if (closing) replyParts.push(closing)
      if (current.data?.endLabelId) labelsToAdd.push(current.data.endLabelId)
      nextState.currentNodeId = null
      nextState.awaitingInput = false
      crmActionPreview = crmActionPreview || 'Conversation ended cleanly.'
      break
    }
  }

  return {
    reply: replyParts.join('\n\n').trim() || project.agent_config?.behaviour?.fallbackMessage || '',
    buttons: outButtons,
    ctaLink,
    nextState,
    labelsToAdd,
    visitedNodeIds,
    escalate: false,
    openAiMissingWarning,
    crmActionPreview,
    usedOpenAi,
  }
}
