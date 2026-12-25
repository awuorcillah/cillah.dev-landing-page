import type { SupabaseClient } from '@supabase/supabase-js'
import { dispatchInboxReply, type InboxMessageRecord, type InboxThreadRecord } from '@/lib/social-inbox'
import { FAQS_BY_SERVICE } from '@/lib/faqs-data'
import {
  applyChatLabelsToThread,
  getOrgOpenAiConfig,
  getOrgPlaybook,
  resolveOrgWhatsAppCredentials,
  upsertNurtureLeadToCrm,
  type AiFlowState,
  type AiPlaybookConfig,
  type PresetLabelSpec,
} from '@/lib/ai-agent-playbook'
import { sendWhatsAppCtaUrlButton, sendWhatsAppReplyButtons } from '@/lib/whatsapp'
import { runWorkflowTurn, type WorkflowExecutionState } from '@/lib/ai-workflow-engine'
import type { AiAgentProjectRecord } from '@/lib/ai-workflow-types'

export type InboxHandlerMode = 'ai' | 'request_human' | 'human'

export interface ThreadHandlerInfo {
  mode: InboxHandlerMode
  assignedToEmail: string | null
  assignedToName: string | null
  lastHandledByEmail: string | null
  lastHandledByName: string | null
  humanRequestedReason: string | null
}

export interface ReplyButtonOption {
  id: string
  title: string
}

export interface AiTurnResult {
  reply: string
  buttons: ReplyButtonOption[]
  nextState: AiFlowState
  labelsToAdd: PresetLabelSpec['id'][]
  escalate: boolean
  escalationReason?: string
  crmActionPreview?: string | null
  usedOpenAi: boolean
}

/**
 * Extracts normalized AI / Request Human / Human handler state from a thread row.
 */
export function getThreadHandlerInfo(thread: Partial<InboxThreadRecord>): ThreadHandlerInfo {
  const meta = (thread.metadata || {}) as Record<string, any>
  const rawMode = String(meta.handler_mode || '').toLowerCase()
  const assignedEmail = thread.assigned_to_email || null
  const assignedName =
    (typeof meta.assigned_to_name === 'string' && meta.assigned_to_name.trim()) ||
    (assignedEmail ? assignedEmail.split('@')[0] : null)

  let mode: InboxHandlerMode = 'ai'
  if (rawMode === 'request_human') {
    mode = 'request_human'
  } else if (rawMode === 'human' || (rawMode !== 'ai' && Boolean(assignedEmail))) {
    mode = 'human'
  }

  return {
    mode,
    assignedToEmail: mode === 'human' ? assignedEmail : null,
    assignedToName: mode === 'human' ? assignedName : null,
    lastHandledByEmail:
      (typeof meta.last_handled_by_email === 'string' && meta.last_handled_by_email) ||
      assignedEmail ||
      null,
    lastHandledByName:
      (typeof meta.last_handled_by_name === 'string' && meta.last_handled_by_name) ||
      assignedName ||
      null,
    humanRequestedReason:
      mode === 'request_human' && typeof meta.human_requested_reason === 'string'
        ? meta.human_requested_reason
        : null,
  }
}

const HUMAN_REQUEST_PATTERNS: RegExp[] = [
  /\b(speak|talk|chat|connect|transfer)\s+(to|with)\s+(a\s+)?(human|person|agent|rep|representative|someone|staff|manager|owner|real\s+person)\b/i,
  /\b(real\s+person|live\s+agent|human\s+agent|human\s+please|need\s+a\s+human|want\s+a\s+human|customer\s+care|call\s+me)\b/i,
  /\bnot\s+a\s+bot\b/i,
  /\bstop\s+bot\b/i,
]

export function detectExplicitHumanRequest(text: string): boolean {
  const clean = text.trim()
  if (!clean) return false
  return HUMAN_REQUEST_PATTERNS.some((re) => re.test(clean))
}

function matchesEscalationKeywords(text: string, keywords: string[]): boolean {
  const lower = text.toLowerCase().trim()
  if (!lower) return false
  return keywords.some((kw) => {
    const k = kw.toLowerCase().trim()
    return k.length >= 3 && lower.includes(k)
  })
}

function isAffirmative(text: string): boolean {
  return /^(yes|yeah|yep|yup|sure|ok|okay|please|go ahead|send|book|add me|same|this number|use this|1)\b/i.test(
    text.trim()
  )
}

function isNegative(text: string): boolean {
  return /^(no|nope|nah|not now|maybe later|later|skip|no thanks)\b/i.test(text.trim())
}

function extractEmail(text: string): string | null {
  const match = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)
  return match ? match[0].toLowerCase().trim() : null
}

function extractPhone(text: string): string | null {
  const digits = text.replace(/[^\d+]/g, '')
  const rawDigits = digits.replace(/\D/g, '')
  if (rawDigits.length >= 9 && rawDigits.length <= 15) {
    return digits.startsWith('+') ? digits : rawDigits
  }
  return null
}

function buildFaqContext(config: AiPlaybookConfig): string {
  const lines: string[] = []
  lines.push(`Brand: ${config.brandName}`)
  lines.push('Services offered:')
  for (const s of config.serviceOptions) {
    lines.push(`- ${s.title}: ${s.description}`)
  }
  if (config.customOffer?.feeLabel) {
    lines.push(`Custom consultation fee: ${config.customOffer.feeLabel}`)
  }
  if (config.customFaqs && config.customFaqs.length > 0) {
    lines.push('\nCustom Business FAQs:')
    for (const f of config.customFaqs.slice(0, 20)) {
      lines.push(`Q: ${f.question}\nA: ${f.answer}`)
    }
  }
  if (config.useFrontEndFaqs) {
    lines.push('\nPublic Website FAQs:')
    for (const f of FAQS_BY_SERVICE.slice(0, 22)) {
      lines.push(`Q: ${f.question}\nA: ${f.shortAnswer}`)
    }
  }
  return lines.join('\n')
}

function buildTrackedUrl(baseTemplate: string, channel: string, params: Record<string, string>) {
  const raw = String(baseTemplate || '').replace('{channel}', encodeURIComponent(channel))
  try {
    const u = new URL(raw)
    for (const [k, v] of Object.entries(params)) {
      if (v) u.searchParams.set(k, v)
    }
    return u.toString()
  } catch {
    return raw
  }
}

function matchServiceOption(
  config: AiPlaybookConfig,
  text: string,
  interactiveId?: string | null
) {
  if (interactiveId) {
    const exact = config.serviceOptions.find((s) => s.id === interactiveId)
    if (exact) return exact
  }
  const lower = text.toLowerCase().trim()
  const byTitle = config.serviceOptions.find((s) => s.title.toLowerCase() === lower)
  if (byTitle) return byTitle
  if (/^[123]$/.test(lower)) {
    return config.serviceOptions[Number(lower) - 1] || null
  }
  for (const s of config.serviceOptions) {
    if (s.keywords.some((kw) => kw && lower.includes(kw.toLowerCase()))) {
      return s
    }
  }
  return null
}

function matchOfferChoice(
  config: AiPlaybookConfig,
  text: string,
  interactiveId?: string | null
): 'custom' | 'signup' | 'nurture' | null {
  if (interactiveId === 'offer_custom') return 'custom'
  if (interactiveId === 'offer_signup') return 'signup'
  if (interactiveId === 'offer_nurture') return 'nurture'
  const lower = text.toLowerCase().trim()
  if (
    lower === config.offerButtons.customLabel.toLowerCase() ||
    /\b(custom|tailor|bespoke|build for me|consult|consultation|book)\b/.test(lower)
  ) {
    return 'custom'
  }
  if (
    lower === config.offerButtons.signupLabel.toLowerCase() ||
    /\b(sign ?up|ready[- ]?made|already built|self[- ]?serve|features|join)\b/.test(lower)
  ) {
    return 'signup'
  }
  if (
    lower === config.offerButtons.nurtureLabel.toLowerCase() ||
    /\b(explor|not ready|later|email list|newsletter|just looking|thinking)\b/.test(lower)
  ) {
    return 'nurture'
  }
  return null
}

function looksLikeQuestion(text: string): boolean {
  const t = text.trim()
  return (
    t.includes('?') ||
    /^(what|how|why|when|where|who|can|do|does|is|are|will|how much|price|cost)\b/i.test(t)
  )
}

async function askPlaybookOpenAi(params: {
  apiKey: string | null
  model: string
  config: AiPlaybookConfig
  channel: string
  contactName: string
  flowState: AiFlowState
  recentTranscript: string
  latestText: string
  mode: 'ack_business' | 'answer_faq'
}): Promise<{
  canHandle: boolean
  reply: string
  escalationReason?: string
  suggestedAction?: 'none' | 'send_booking_link' | 'send_signup_link' | 'start_nurture'
}> {
  if (!params.apiKey) {
    if (params.mode === 'ack_business') {
      return {
        canHandle: true,
        reply: `Thanks for sharing! It sounds like ${params.config.brandName} can really help your business streamline things.`,
      }
    }
    return {
      canHandle: false,
      reply: '',
      escalationReason: 'AI API key not configured for this organization yet.',
    }
  }

  const faqContext = buildFaqContext(params.config)
  const systemPrompt =
    params.mode === 'ack_business'
      ? `You are a friendly, clear WhatsApp assistant for "${params.config.brandName}".
The customer just described their business.
Respond with strict JSON: { "canHandle": true, "reply": string }.
Write ONLY 1 short warm sentence (max 22 words) acknowledging their business and connecting it to how "${params.flowState.selectedServiceTitle || 'our service'}" helps them.
CRITICAL: Do NOT ask ANY question in your sentence (the app appends the next single question and buttons automatically).
Use ONLY facts from the public FAQ context below:\n${faqContext}`
      : `You are a helpful first-line AI assistant for "${params.config.brandName}" responding on ${params.channel}.
Use ONLY public knowledge from the FAQ context below. Do NOT invent prices, timelines, or internal company info.
CRITICAL RULE: Ask AT MOST ONE short question in your reply — never overwhelm the user with 2+ questions.
Keep replies concise, natural, and beginner-friendly (1-3 short sentences).
Return strict JSON with keys:
- "canHandle": boolean (set false if the client wants a human, has a billing dispute, angry complaint, complex custom quote outside the consultation fee, or asks sensitive info you don't know)
- "reply": string (short warm reply if canHandle is true; empty if false)
- "escalationReason": string (short reason if canHandle is false; empty if true)
- "suggestedAction": "none" | "send_booking_link" | "send_signup_link" | "start_nurture"

Public Knowledge & FAQs:\n${faqContext}`

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${params.apiKey}`,
      },
      body: JSON.stringify({
        model: params.model,
        temperature: 0.35,
        max_tokens: 280,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: `Contact: ${params.contactName}\nSelected service: ${params.flowState.selectedServiceTitle || 'None yet'}\nBusiness: ${params.flowState.businessSummary || 'Not shared yet'}\n\nRecent chat:\n${params.recentTranscript || params.latestText}\n\nLatest message: ${params.latestText}`,
          },
        ],
      }),
    })
    const json = await res.json().catch(() => ({}))
    const content = json?.choices?.[0]?.message?.content || '{}'
    const parsed = JSON.parse(content)
    return {
      canHandle: parsed.canHandle !== false,
      reply: String(parsed.reply || '').trim(),
      escalationReason: String(parsed.escalationReason || '').trim() || undefined,
      suggestedAction: parsed.suggestedAction || 'none',
    }
  } catch (err) {
    console.warn('[Inbox AI Playbook] OpenAI call failed:', err)
    if (params.mode === 'ack_business') {
      return {
        canHandle: true,
        reply: `Thanks for sharing! We'd love to help your business grow with ${params.flowState.selectedServiceTitle || params.config.brandName}.`,
      }
    }
    return {
      canHandle: false,
      reply: '',
      escalationReason: 'AI could not safely evaluate this message — delegated to human.',
    }
  }
}

function getServiceButtons(config: AiPlaybookConfig): ReplyButtonOption[] {
  return config.serviceOptions.slice(0, 3).map((s) => ({
    id: s.id,
    title: s.title.slice(0, 20),
  }))
}

function getOfferButtons(config: AiPlaybookConfig): ReplyButtonOption[] {
  return [
    { id: 'offer_custom', title: config.offerButtons.customLabel.slice(0, 20) },
    { id: 'offer_signup', title: config.offerButtons.signupLabel.slice(0, 20) },
    { id: 'offer_nurture', title: config.offerButtons.nurtureLabel.slice(0, 20) },
  ]
}

/**
 * Pure playbook step engine shared by BOTH live WhatsApp/Inbox webhooks and the
 * built-in Test Simulator in AI Agent Studio. Guarantees AT MOST ONE question per turn.
 */
export async function computeAiPlaybookTurn(params: {
  config: AiPlaybookConfig
  channel: string
  threadId: string
  contactName: string
  contactPhone: string
  flowState: AiFlowState
  outboundCount: number
  recentTranscript: string
  latestText: string
  interactiveId?: string | null
  openaiApiKey: string | null
  openaiModel: string
}): Promise<AiTurnResult> {
  const {
    config,
    channel,
    threadId,
    contactName,
    contactPhone,
    outboundCount,
    recentTranscript,
    latestText,
    interactiveId,
    openaiApiKey,
    openaiModel,
  } = params
  const state: AiFlowState = { ...params.flowState }
  const nowIso = new Date().toISOString()

  // 0. Always check explicit human escalation first
  if (
    detectExplicitHumanRequest(latestText) ||
    matchesEscalationKeywords(latestText, config.escalationKeywords)
  ) {
    return {
      reply: '',
      buttons: [],
      nextState: { ...state, lastUpdatedAt: nowIso },
      labelsToAdd: ['request_human'],
      escalate: true,
      escalationReason: 'Client requested a human agent or matched an escalation keyword.',
      usedOpenAi: false,
    }
  }

  const currentStep = state.step || (outboundCount === 0 ? 'new' : 'open_chat')

  // 1. Step: NEW — Welcome + 3 clean-English Service Buttons (0 tokens!)
  if (currentStep === 'new') {
    return {
      reply: config.welcomeMessage,
      buttons: getServiceButtons(config),
      nextState: {
        ...state,
        step: 'awaiting_service',
        lastUpdatedAt: nowIso,
      },
      labelsToAdd: [],
      escalate: false,
      usedOpenAi: false,
    }
  }

  // Global shortcut: offer buttons tapped anytime
  const directOffer =
    interactiveId === 'offer_custom' ||
    interactiveId === 'offer_signup' ||
    interactiveId === 'offer_nurture'
      ? matchOfferChoice(config, latestText, interactiveId)
      : null

  if (directOffer === 'custom') {
    return {
      reply: config.customOffer.pitchMessage,
      buttons: [
        { id: 'custom_yes', title: config.customOffer.yesButtonLabel.slice(0, 20) },
        { id: 'custom_questions', title: config.customOffer.questionButtonLabel.slice(0, 20) },
      ],
      nextState: { ...state, step: 'awaiting_custom_confirm', lastUpdatedAt: nowIso },
      labelsToAdd: [],
      escalate: false,
      usedOpenAi: false,
    }
  }

  if (directOffer === 'signup') {
    const signupUrl = buildTrackedUrl(config.signupOffer.signupBaseUrl, channel, {
      thread: threadId,
      biz: state.businessSummary || '',
      service: state.selectedServiceTitle || '',
    })
    return {
      reply: `${config.signupOffer.pitchMessage}\n\n${signupUrl}`,
      buttons: [],
      nextState: { ...state, step: 'signup_sent', lastUpdatedAt: nowIso },
      labelsToAdd: [],
      escalate: false,
      crmActionPreview: `Sent tracked signup link (${signupUrl}). Chat auto-labels "Signed Up" once checkout completes.`,
      usedOpenAi: false,
    }
  }

  if (directOffer === 'nurture') {
    const problemText = state.businessSummary
      ? `the challenges in ${state.businessSummary}`
      : state.selectedServiceTitle
        ? `your ${state.selectedServiceTitle.toLowerCase()} goals`
        : 'the problems your business is facing'
    return {
      reply: config.nurtureOffer.askOptInMessage.replace('{problem}', problemText),
      buttons: [
        { id: 'nurture_yes', title: config.nurtureOffer.yesButtonLabel.slice(0, 20) },
        { id: 'nurture_no', title: config.nurtureOffer.noButtonLabel.slice(0, 20) },
      ],
      nextState: { ...state, step: 'awaiting_nurture_optin', lastUpdatedAt: nowIso },
      labelsToAdd: [],
      escalate: false,
      usedOpenAi: false,
    }
  }

  // 2. Step: AWAITING_SERVICE
  if (currentStep === 'awaiting_service') {
    const picked = matchServiceOption(config, latestText, interactiveId)
    if (picked) {
      return {
        reply: config.discoveryQuestion,
        buttons: [],
        nextState: {
          ...state,
          step: 'awaiting_business',
          selectedServiceId: picked.id,
          selectedServiceTitle: picked.title,
          lastUpdatedAt: nowIso,
        },
        labelsToAdd: [],
        escalate: false,
        usedOpenAi: false,
      }
    }

    if (looksLikeQuestion(latestText)) {
      const ai = await askPlaybookOpenAi({
        apiKey: openaiApiKey,
        model: openaiModel,
        config,
        channel,
        contactName,
        flowState: state,
        recentTranscript,
        latestText,
        mode: 'answer_faq',
      })
      if (!ai.canHandle || !ai.reply) {
        return {
          reply: '',
          buttons: [],
          nextState: { ...state, lastUpdatedAt: nowIso },
          labelsToAdd: ['request_human'],
          escalate: true,
          escalationReason: ai.escalationReason || 'Question needs a human team member.',
          usedOpenAi: true,
        }
      }
      return {
        reply: `${ai.reply}\n\nWhich of these options fits you best?`,
        buttons: getServiceButtons(config),
        nextState: { ...state, step: 'awaiting_service', lastUpdatedAt: nowIso },
        labelsToAdd: [],
        escalate: false,
        usedOpenAi: true,
      }
    }

    // Free-text description -> record as context and ask the discovery question (1 question!)
    return {
      reply: config.discoveryQuestion,
      buttons: [],
      nextState: {
        ...state,
        step: 'awaiting_business',
        selectedServiceTitle: latestText.trim().slice(0, 80),
        lastUpdatedAt: nowIso,
      },
      labelsToAdd: [],
      escalate: false,
      usedOpenAi: false,
    }
  }

  // 3. Step: AWAITING_BUSINESS -> brief ack + offer fork (1 question + 3 buttons!)
  if (currentStep === 'awaiting_business') {
    const businessSummary = latestText.trim().slice(0, 180)
    const ack = await askPlaybookOpenAi({
      apiKey: openaiApiKey,
      model: openaiModel,
      config,
      channel,
      contactName,
      flowState: { ...state, businessSummary },
      recentTranscript,
      latestText,
      mode: 'ack_business',
    })
    return {
      reply: `${ack.reply}\n\n${config.offerQuestion}`,
      buttons: getOfferButtons(config),
      nextState: {
        ...state,
        step: 'awaiting_offer',
        businessSummary,
        lastUpdatedAt: nowIso,
      },
      labelsToAdd: [],
      escalate: false,
      usedOpenAi: Boolean(openaiApiKey),
    }
  }

  // 4. Step: AWAITING_OFFER
  if (currentStep === 'awaiting_offer') {
    const choice = matchOfferChoice(config, latestText, interactiveId)
    if (choice === 'custom') {
      return {
        reply: config.customOffer.pitchMessage,
        buttons: [
          { id: 'custom_yes', title: config.customOffer.yesButtonLabel.slice(0, 20) },
          { id: 'custom_questions', title: config.customOffer.questionButtonLabel.slice(0, 20) },
        ],
        nextState: { ...state, step: 'awaiting_custom_confirm', lastUpdatedAt: nowIso },
        labelsToAdd: [],
        escalate: false,
        usedOpenAi: false,
      }
    }
    if (choice === 'signup') {
      const signupUrl = buildTrackedUrl(config.signupOffer.signupBaseUrl, channel, {
        thread: threadId,
        biz: state.businessSummary || '',
        service: state.selectedServiceTitle || '',
      })
      return {
        reply: `${config.signupOffer.pitchMessage}\n\n${signupUrl}`,
        buttons: [],
        nextState: { ...state, step: 'signup_sent', lastUpdatedAt: nowIso },
        labelsToAdd: [],
        escalate: false,
        crmActionPreview: `Sent tracked signup link (${signupUrl}).`,
        usedOpenAi: false,
      }
    }
    if (choice === 'nurture') {
      const problemText = state.businessSummary
        ? `the challenges in ${state.businessSummary}`
        : 'the problems your business is facing'
      return {
        reply: config.nurtureOffer.askOptInMessage.replace('{problem}', problemText),
        buttons: [
          { id: 'nurture_yes', title: config.nurtureOffer.yesButtonLabel.slice(0, 20) },
          { id: 'nurture_no', title: config.nurtureOffer.noButtonLabel.slice(0, 20) },
        ],
        nextState: { ...state, step: 'awaiting_nurture_optin', lastUpdatedAt: nowIso },
        labelsToAdd: [],
        escalate: false,
        usedOpenAi: false,
      }
    }
    // User asked a question before choosing -> answer via FAQ and re-show the 3 buttons
    if (looksLikeQuestion(latestText)) {
      const ai = await askPlaybookOpenAi({
        apiKey: openaiApiKey,
        model: openaiModel,
        config,
        channel,
        contactName,
        flowState: state,
        recentTranscript,
        latestText,
        mode: 'answer_faq',
      })
      if (!ai.canHandle || !ai.reply) {
        return {
          reply: '',
          buttons: [],
          nextState: { ...state, lastUpdatedAt: nowIso },
          labelsToAdd: ['request_human'],
          escalate: true,
          escalationReason: ai.escalationReason || 'Question needs a human team member.',
          usedOpenAi: true,
        }
      }
      return {
        reply: `${ai.reply}\n\n${config.offerQuestion}`,
        buttons: getOfferButtons(config),
        nextState: { ...state, step: 'awaiting_offer', lastUpdatedAt: nowIso },
        labelsToAdd: [],
        escalate: false,
        usedOpenAi: true,
      }
    }
  }

  // 5. Step: AWAITING_CUSTOM_CONFIRM
  if (currentStep === 'awaiting_custom_confirm') {
    if (interactiveId === 'custom_yes' || isAffirmative(latestText)) {
      const bookingUrl = buildTrackedUrl(config.customOffer.bookingBaseUrl, channel, {
        thread: threadId,
        company: state.businessSummary || '',
        bottlenecks: state.selectedServiceTitle || '',
        name: contactName && !/^\+?\d+$/.test(contactName) ? contactName : '',
        phone: contactPhone || '',
      })
      return {
        reply: `${config.customOffer.linkIntroMessage}\n\n${bookingUrl}`,
        buttons: [],
        nextState: { ...state, step: 'custom_link_sent', lastUpdatedAt: nowIso },
        labelsToAdd: ['hot_lead'],
        escalate: false,
        crmActionPreview: `Labeled "Hot Lead" (Orange) and sent pre-filled booking link (${bookingUrl}).`,
        usedOpenAi: false,
      }
    }
    if (interactiveId === 'custom_questions') {
      return {
        reply: 'Of course! What question can I answer for you?',
        buttons: [],
        nextState: { ...state, step: 'open_chat', lastUpdatedAt: nowIso },
        labelsToAdd: [],
        escalate: false,
        usedOpenAi: false,
      }
    }
    if (isNegative(latestText)) {
      const problemText = state.businessSummary
        ? `the challenges in ${state.businessSummary}`
        : 'your business goals'
      return {
        reply: config.nurtureOffer.askOptInMessage.replace('{problem}', problemText),
        buttons: [
          { id: 'nurture_yes', title: config.nurtureOffer.yesButtonLabel.slice(0, 20) },
          { id: 'nurture_no', title: config.nurtureOffer.noButtonLabel.slice(0, 20) },
        ],
        nextState: { ...state, step: 'awaiting_nurture_optin', lastUpdatedAt: nowIso },
        labelsToAdd: [],
        escalate: false,
        usedOpenAi: false,
      }
    }
  }

  // 6. Step: NURTURE SEQUENTIAL CAPTURE (Strictly 1 question per turn!)
  if (currentStep === 'awaiting_nurture_optin') {
    if (interactiveId === 'nurture_yes' || isAffirmative(latestText)) {
      return {
        reply: config.nurtureOffer.askNameMessage,
        buttons: [],
        nextState: { ...state, step: 'awaiting_nurture_name', lastUpdatedAt: nowIso },
        labelsToAdd: [],
        escalate: false,
        usedOpenAi: false,
      }
    }
    if (interactiveId === 'nurture_no' || isNegative(latestText)) {
      return {
        reply: config.nurtureOffer.declinedMessage,
        buttons: [],
        nextState: { ...state, step: 'open_chat', lastUpdatedAt: nowIso },
        labelsToAdd: [],
        escalate: false,
        usedOpenAi: false,
      }
    }
  }

  if (currentStep === 'awaiting_nurture_name') {
    const capturedName = latestText.trim().slice(0, 80)
    if (capturedName.length < 2) {
      return {
        reply: 'Please share your full name so we can personalize your updates.',
        buttons: [],
        nextState: { ...state, step: 'awaiting_nurture_name', lastUpdatedAt: nowIso },
        labelsToAdd: [],
        escalate: false,
        usedOpenAi: false,
      }
    }
    return {
      reply: config.nurtureOffer.askEmailMessage.replace('{name}', capturedName),
      buttons: [],
      nextState: {
        ...state,
        leadName: capturedName,
        step: 'awaiting_nurture_email',
        lastUpdatedAt: nowIso,
      },
      labelsToAdd: [],
      escalate: false,
      usedOpenAi: false,
    }
  }

  if (currentStep === 'awaiting_nurture_email') {
    const capturedEmail = extractEmail(latestText)
    if (!capturedEmail) {
      return {
        reply: "That doesn't look like a valid email address — what email should we send our insights to?",
        buttons: [],
        nextState: { ...state, step: 'awaiting_nurture_email', lastUpdatedAt: nowIso },
        labelsToAdd: [],
        escalate: false,
        usedOpenAi: false,
      }
    }
    const phoneDisplay = contactPhone || 'this number'
    return {
      reply: config.nurtureOffer.askPhoneMessage.replace('{phone}', phoneDisplay),
      buttons: contactPhone
        ? [
            {
              id: 'nurture_same_phone',
              title: config.nurtureOffer.samePhoneButtonLabel.slice(0, 20),
            },
          ]
        : [],
      nextState: {
        ...state,
        leadEmail: capturedEmail,
        step: 'awaiting_nurture_phone',
        lastUpdatedAt: nowIso,
      },
      labelsToAdd: [],
      escalate: false,
      usedOpenAi: false,
    }
  }

  if (currentStep === 'awaiting_nurture_phone') {
    const useSame = interactiveId === 'nurture_same_phone' || isAffirmative(latestText)
    const capturedPhone = useSame
      ? contactPhone
      : extractPhone(latestText) || contactPhone
    const nameFinal = state.leadName || contactName || 'there'
    return {
      reply: config.nurtureOffer.confirmationMessage.replace('{name}', nameFinal),
      buttons: [],
      nextState: {
        ...state,
        leadPhone: capturedPhone || contactPhone,
        step: 'nurture_done',
        lastUpdatedAt: nowIso,
      },
      labelsToAdd: ['nurture'],
      escalate: false,
      crmActionPreview: `Saved to CRM (stage: Nurture) — ${nameFinal} | ${state.leadEmail || ''} | ${capturedPhone || contactPhone}`,
      usedOpenAi: false,
    }
  }

  // 7. OPEN Q&A / FAQ Mode (uses org's BYOK OpenAI key + front-end FAQs + strict 1-question rule)
  const ai = await askPlaybookOpenAi({
    apiKey: openaiApiKey,
    model: openaiModel,
    config,
    channel,
    contactName,
    flowState: state,
    recentTranscript,
    latestText,
    mode: 'answer_faq',
  })

  if (!ai.canHandle || !ai.reply) {
    return {
      reply: '',
      buttons: [],
      nextState: { ...state, lastUpdatedAt: nowIso },
      labelsToAdd: ['request_human'],
      escalate: true,
      escalationReason:
        ai.escalationReason || 'AI sensed this conversation needs a human team member.',
      usedOpenAi: true,
    }
  }

  if (ai.suggestedAction === 'send_booking_link') {
    const bookingUrl = buildTrackedUrl(config.customOffer.bookingBaseUrl, channel, {
      thread: threadId,
      company: state.businessSummary || '',
      bottlenecks: state.selectedServiceTitle || '',
      phone: contactPhone || '',
    })
    return {
      reply: `${ai.reply}\n\n${bookingUrl}`,
      buttons: [],
      nextState: { ...state, step: 'custom_link_sent', lastUpdatedAt: nowIso },
      labelsToAdd: ['hot_lead'],
      escalate: false,
      crmActionPreview: `Labeled "Hot Lead" and sent booking link.`,
      usedOpenAi: true,
    }
  }

  if (ai.suggestedAction === 'send_signup_link') {
    const signupUrl = buildTrackedUrl(config.signupOffer.signupBaseUrl, channel, {
      thread: threadId,
      biz: state.businessSummary || '',
    })
    return {
      reply: `${ai.reply}\n\n${signupUrl}`,
      buttons: [],
      nextState: { ...state, step: 'signup_sent', lastUpdatedAt: nowIso },
      labelsToAdd: [],
      escalate: false,
      usedOpenAi: true,
    }
  }

  if (ai.suggestedAction === 'start_nurture') {
    const problemText = state.businessSummary || 'your business bottlenecks'
    return {
      reply: `${ai.reply}\n\n${config.nurtureOffer.askOptInMessage.replace('{problem}', problemText)}`,
      buttons: [
        { id: 'nurture_yes', title: config.nurtureOffer.yesButtonLabel.slice(0, 20) },
        { id: 'nurture_no', title: config.nurtureOffer.noButtonLabel.slice(0, 20) },
      ],
      nextState: { ...state, step: 'awaiting_nurture_optin', lastUpdatedAt: nowIso },
      labelsToAdd: [],
      escalate: false,
      usedOpenAi: true,
    }
  }

  return {
    reply: ai.reply,
    buttons: [],
    nextState: { ...state, step: currentStep === 'nurture_done' ? 'nurture_done' : 'open_chat', lastUpdatedAt: nowIso },
    labelsToAdd: [],
    escalate: false,
    usedOpenAi: true,
  }
}

/**
 * Dry-run simulator used inside Marketing → AI Agent Studio so clients can test every step
 * and button before activating live WhatsApp replies.
 */
export async function simulateInboxAiTurn(params: {
  db: SupabaseClient
  orgSlug: string
  config: AiPlaybookConfig
  flowState: AiFlowState
  outboundCount: number
  transcript: Array<{ role: 'user' | 'bot'; text: string }>
  latestText: string
  interactiveId?: string | null
}): Promise<AiTurnResult> {
  const openaiCfg = await getOrgOpenAiConfig(params.db, params.orgSlug)
  const transcriptText = params.transcript
    .slice(-12)
    .map((m) => `${m.role === 'user' ? 'Client' : 'AI Bot'}: ${m.text}`)
    .join('\n')

  return computeAiPlaybookTurn({
    config: params.config,
    channel: 'whatsapp',
    threadId: 'sim-preview',
    contactName: 'Preview Customer',
    contactPhone: '+254712345678',
    flowState: params.flowState,
    outboundCount: params.outboundCount,
    recentTranscript: transcriptText,
    latestText: params.latestText,
    interactiveId: params.interactiveId,
    openaiApiKey: openaiCfg.apiKey,
    openaiModel: openaiCfg.model,
  })
}

/**
 * Live AI handler for Unified Inbox threads (WhatsApp buttons + BYOK OpenAI + CRM Nurture + Labels).
 */
export async function evaluateAndHandleInboxWithAI(params: {
  db: SupabaseClient
  thread: InboxThreadRecord
  recentMessages: InboxMessageRecord[]
  organizationName?: string
  interactiveId?: string | null
}): Promise<{
  action: 'replied' | 'escalated_human' | 'skipped'
  reason?: string
  message?: InboxMessageRecord
  thread: InboxThreadRecord
}> {
  const { db, thread, recentMessages, interactiveId } = params
  const info = getThreadHandlerInfo(thread)

  // Never override a human who has already taken over this conversation
  if (info.mode === 'human') {
    return { action: 'skipped', reason: 'Handled by human agent', thread }
  }

  const latestInbound = [...recentMessages]
    .reverse()
    .find((m) => m.direction === 'inbound')
  const latestText = latestInbound?.body || thread.last_message_preview || ''
  const nowIso = new Date().toISOString()

  const prevMeta = (thread.metadata || {}) as Record<string, any>

  // Strictly wait for a NEW inbound customer message (never auto-reply immediately after handback or outbound)
  if (!latestInbound) {
    return { action: 'skipped', reason: 'No inbound customer message to reply to', thread }
  }
  if (
    prevMeta.handed_back_to_ai_last_inbound_id &&
    latestInbound.id &&
    prevMeta.handed_back_to_ai_last_inbound_id === latestInbound.id
  ) {
    return {
      action: 'skipped',
      reason: 'Handed back to AI — waiting for the customer’s next message.',
      thread,
    }
  }
  if (prevMeta.handed_back_to_ai_at && latestInbound.sent_at) {
    const handedBackMs = new Date(prevMeta.handed_back_to_ai_at).getTime()
    const inboundMs = new Date(latestInbound.sent_at).getTime()
    if (Number.isFinite(handedBackMs) && Number.isFinite(inboundMs) && inboundMs <= handedBackMs - 2000) {
      return {
        action: 'skipped',
        reason: 'Handed back to AI — waiting for the customer’s next message.',
        thread,
      }
    }
  }
  const latestOverall = recentMessages[recentMessages.length - 1]
  if (latestOverall && latestOverall.direction === 'outbound') {
    return {
      action: 'skipped',
      reason: 'Already replied — waiting for the customer’s next message.',
      thread,
    }
  }

  const [playbook, openaiCfg] = await Promise.all([
    getOrgPlaybook(db, thread.organization_slug),
    getOrgOpenAiConfig(db, thread.organization_slug),
  ])

  // Never entertain threads labeled as Spam (0 AI tokens used!)
  const isSpamLabeled =
    prevMeta.ai_stopped_spam === true ||
    (Array.isArray(prevMeta.chat_labels) &&
      prevMeta.chat_labels.some((l: any) => String(l?.id || '').toLowerCase() === 'spam'))
  if (isSpamLabeled) {
    return { action: 'skipped', reason: 'Marked as Spam — AI silenced', thread }
  }

  const transcript = recentMessages
    .slice(-12)
    .map((m) => `${m.direction === 'inbound' ? 'Client' : m.sender_name}: ${m.body}`)
    .join('\n')

  // Prefer any PUBLISHED visual workflow project for this org + channel!
  let publishedProject: AiAgentProjectRecord | null = null
  try {
    const { data: projRows } = await db
      .from('marketing_ai_projects')
      .select('*')
      .eq('organization_slug', thread.organization_slug)
      .eq('status', 'published')
      .order('updated_at', { ascending: false })
      .limit(10)

    if (Array.isArray(projRows)) {
      publishedProject =
        (projRows.find(
          (p: any) =>
            Array.isArray(p.published_channels) && p.published_channels.includes(thread.channel)
        ) as AiAgentProjectRecord) || null
    }
  } catch {
    publishedProject = null
  }

  if (publishedProject) {
    const prevWfState = (prevMeta.ai_workflow_state || { variables: {} }) as WorkflowExecutionState
    const wfResult = await runWorkflowTurn({
      db,
      orgSlug: thread.organization_slug,
      project: publishedProject,
      state: prevWfState,
      latestText,
      interactiveId,
      recentTranscript: transcript,
      contactName: thread.contact_name || 'Friend',
      contactPhone: thread.contact_handle || thread.contact_id || '',
      channel: thread.channel,
      threadId: thread.id,
      simulate: false,
    })

    const autoLabelEnabled = publishedProject.tools_config?.systemTools?.autoLabelChats !== false

    // Already silenced as Spam — do not send another reply
    if (wfResult.stoppedAsSpam && !wfResult.reply) {
      return { action: 'skipped', reason: 'Marked as Spam — AI silenced', thread }
    }

    if (wfResult.escalate || !wfResult.reply) {
      // If Global Human Handoff returned a confirmation reply, send it before pausing AI!
      if (wfResult.reply) {
        const dispatch = await dispatchInboxReply(db, thread, wfResult.reply)
        await db.from('marketing_inbox_messages').insert({
          thread_id: thread.id,
          organization_slug: thread.organization_slug,
          channel: thread.channel,
          external_message_id: dispatch.externalMessageId,
          direction: 'outbound',
          sender_name: 'AI Bot',
          sender_id: 'ai-bot',
          body: wfResult.reply,
          sent_at: nowIso,
          sent_by_email: 'ai-bot@cillah.dev',
          delivery_status: dispatch.deliveryStatus,
          error_message: dispatch.errorMessage || null,
        })
      }
      const updated = await applyChatLabelsToThread(
        db,
        thread.id,
        autoLabelEnabled ? ['request_human'] : [],
        {
          setHandlerMode: 'request_human',
          humanRequestedReason:
            wfResult.escalationReason || 'Workflow routed this chat to a human team member.',
          extraMeta: { ai_workflow_state: wfResult.nextState },
        }
      )
      return {
        action: 'escalated_human',
        reason: wfResult.escalationReason || 'Escalated to human team member.',
        thread: updated || thread,
      }
    }

    let externalMessageId = `ai-wf-${Date.now()}`
    let deliveryStatus: 'sent' | 'delivered' | 'failed' | 'local_only' = 'local_only'
    let errorMessage: string | null = null

    if (thread.channel === 'whatsapp' && wfResult.ctaLink?.url) {
      const waCreds = await resolveOrgWhatsAppCredentials(
        db,
        thread.organization_slug,
        thread.external_account_id
      )
      const recipient = String(thread.contact_id || thread.contact_handle || '').trim()
      const waRes = await sendWhatsAppCtaUrlButton({
        to: recipient,
        bodyText: wfResult.reply || 'Tap the button below to continue:',
        buttonText: wfResult.ctaLink.label,
        url: wfResult.ctaLink.url,
        footerText: wfResult.ctaLink.url.slice(0, 60),
        phoneNumberId: waCreds.phoneNumberId,
        accessToken: waCreds.accessToken,
      })
      if (waRes.success) {
        deliveryStatus = 'sent'
        externalMessageId = String((waRes as any)?.data?.messages?.[0]?.id || externalMessageId)
      } else {
        deliveryStatus = 'failed'
        errorMessage = waRes.error || 'Could not send CTA link button.'
      }
    } else if (thread.channel === 'whatsapp' && wfResult.buttons.length > 0) {
      const waCreds = await resolveOrgWhatsAppCredentials(
        db,
        thread.organization_slug,
        thread.external_account_id
      )
      const recipient = String(thread.contact_id || thread.contact_handle || '').trim()
      const waRes = await sendWhatsAppReplyButtons({
        to: recipient,
        bodyText: wfResult.reply,
        buttons: wfResult.buttons,
        phoneNumberId: waCreds.phoneNumberId,
        accessToken: waCreds.accessToken,
      })
      if (waRes.success) {
        deliveryStatus = 'sent'
        externalMessageId = String((waRes as any)?.data?.messages?.[0]?.id || externalMessageId)
      } else {
        deliveryStatus = 'failed'
        errorMessage = waRes.error || 'Could not send interactive buttons.'
      }
    } else {
      const outText = wfResult.ctaLink?.url
        ? `${wfResult.reply}\n\n${wfResult.ctaLink.label}:\n${wfResult.ctaLink.url}`.trim()
        : wfResult.reply
      const dispatch = await dispatchInboxReply(db, thread, outText)
      externalMessageId = dispatch.externalMessageId
      deliveryStatus = dispatch.deliveryStatus
      errorMessage = dispatch.errorMessage || null
    }

    const { data: savedMsg } = await db
      .from('marketing_inbox_messages')
      .insert({
        thread_id: thread.id,
        organization_slug: thread.organization_slug,
        channel: thread.channel,
        external_message_id: externalMessageId,
        direction: 'outbound',
        sender_name: 'AI Bot',
        sender_id: 'ai-bot',
        body: wfResult.ctaLink?.url
          ? `${wfResult.reply}\n\n[Button: ${wfResult.ctaLink.label}]\n${wfResult.ctaLink.url}`
          : wfResult.buttons.length > 0
            ? `${wfResult.reply}\n\n[Options: ${wfResult.buttons.map((b) => b.title).join(' | ')}]`
            : wfResult.reply,
        sent_at: nowIso,
        sent_by_email: 'ai-bot@cillah.dev',
        delivery_status: deliveryStatus,
        error_message: errorMessage,
      })
      .select('*')
      .single()

    const labeledThread = await applyChatLabelsToThread(
      db,
      thread.id,
      autoLabelEnabled ? wfResult.labelsToAdd : [],
      {
        setHandlerMode: 'ai',
        extraMeta: {
          ai_workflow_state: wfResult.nextState,
          ...(wfResult.stoppedAsSpam ? { ai_stopped_spam: true } : {}),
          assigned_to_name: null,
          human_requested_reason: null,
        },
      }
    )

    const { data: updatedThread } = await db
      .from('marketing_inbox_threads')
      .update({
        assigned_to_email: null,
        last_message_preview: wfResult.reply.slice(0, 280),
        last_message_at: nowIso,
        unread_count: 0,
        updated_at: nowIso,
      })
      .eq('id', thread.id)
      .select('*')
      .single()

    return {
      action: 'replied',
      message: savedMsg as InboxMessageRecord,
      thread: (updatedThread as InboxThreadRecord) || labeledThread || thread,
    }
  }

  const flowState = (prevMeta.ai_flow_state || {}) as AiFlowState
  const outboundCount = recentMessages.filter((m) => m.direction === 'outbound').length

  const result = await computeAiPlaybookTurn({
    config: playbook.config,
    channel: thread.channel,
    threadId: thread.id,
    contactName: thread.contact_name || 'Friend',
    contactPhone: thread.contact_handle || thread.contact_id || '',
    flowState,
    outboundCount,
    recentTranscript: transcript,
    latestText,
    interactiveId,
    openaiApiKey: openaiCfg.apiKey,
    openaiModel: openaiCfg.model,
  })

  if (result.escalate || !result.reply) {
    const updated = await applyChatLabelsToThread(
      db,
      thread.id,
      playbook.config.tools.autoLabelChats ? ['request_human'] : [],
      {
        setHandlerMode: 'request_human',
        humanRequestedReason:
          result.escalationReason || 'AI sensed this conversation needs a human team member.',
        extraMeta: { ai_flow_state: result.nextState },
      }
    )
    return {
      action: 'escalated_human',
      reason: result.escalationReason || 'Escalated to human team member.',
      thread: updated || thread,
    }
  }

  // If Nurture capture just completed, save the lead straight into CRM under stage = 'nurture'!
  if (
    result.nextState.step === 'nurture_done' &&
    flowState.step === 'awaiting_nurture_phone' &&
    playbook.config.tools.createCrmLead &&
    result.nextState.leadEmail
  ) {
    await upsertNurtureLeadToCrm({
      db,
      orgSlug: thread.organization_slug,
      fullName: result.nextState.leadName || thread.contact_name || 'WhatsApp Lead',
      email: result.nextState.leadEmail,
      phone: result.nextState.leadPhone || thread.contact_handle || thread.contact_id || '',
      businessSummary: result.nextState.businessSummary || null,
      selectedService: result.nextState.selectedServiceTitle || null,
      source: 'whatsapp_ai',
      roundRobin: playbook.config.tools.roundRobinAssign,
    })
  }

  // Dispatch reply — interactive buttons on WhatsApp, plain reply elsewhere
  let externalMessageId = `ai-${Date.now()}`
  let deliveryStatus: 'sent' | 'delivered' | 'failed' | 'local_only' = 'local_only'
  let errorMessage: string | null = null

  if (thread.channel === 'whatsapp' && result.buttons.length > 0) {
    const waCreds = await resolveOrgWhatsAppCredentials(
      db,
      thread.organization_slug,
      thread.external_account_id
    )
    const recipient = String(thread.contact_id || thread.contact_handle || '').trim()
    const waRes = await sendWhatsAppReplyButtons({
      to: recipient,
      bodyText: result.reply,
      buttons: result.buttons,
      phoneNumberId: waCreds.phoneNumberId,
      accessToken: waCreds.accessToken,
    })
    if (waRes.success) {
      deliveryStatus = 'sent'
      externalMessageId = String((waRes as any)?.data?.messages?.[0]?.id || externalMessageId)
    } else {
      deliveryStatus = 'failed'
      errorMessage = waRes.error || 'Could not send interactive buttons.'
    }
  } else {
    const dispatch = await dispatchInboxReply(db, thread, result.reply)
    externalMessageId = dispatch.externalMessageId
    deliveryStatus = dispatch.deliveryStatus
    errorMessage = dispatch.errorMessage || null
  }

  const { data: savedMsg } = await db
    .from('marketing_inbox_messages')
    .insert({
      thread_id: thread.id,
      organization_slug: thread.organization_slug,
      channel: thread.channel,
      external_message_id: externalMessageId,
      direction: 'outbound',
      sender_name: 'AI Bot',
      sender_id: 'ai-bot',
      body:
        result.buttons.length > 0
          ? `${result.reply}\n\n[Options: ${result.buttons.map((b) => b.title).join(' | ')}]`
          : result.reply,
      sent_at: nowIso,
      sent_by_email: 'ai-bot@cillah.dev',
      delivery_status: deliveryStatus,
      error_message: errorMessage,
    })
    .select('*')
    .single()

  // Apply auto-labels (keeping handler_mode = 'ai'!) + persist flow state
  const labelsToApply = playbook.config.tools.autoLabelChats ? result.labelsToAdd : []
  const labeledThread = await applyChatLabelsToThread(db, thread.id, labelsToApply, {
    setHandlerMode: 'ai',
    extraMeta: {
      ai_flow_state: result.nextState,
      assigned_to_name: null,
      human_requested_reason: null,
    },
  })

  const { data: updatedThread } = await db
    .from('marketing_inbox_threads')
    .update({
      assigned_to_email: null,
      last_message_preview: result.reply.slice(0, 280),
      last_message_at: nowIso,
      unread_count: 0,
      updated_at: nowIso,
    })
    .eq('id', thread.id)
    .select('*')
    .single()

  return {
    action: 'replied',
    message: savedMsg as InboxMessageRecord,
    thread: (updatedThread as InboxThreadRecord) || labeledThread || thread,
  }
}
