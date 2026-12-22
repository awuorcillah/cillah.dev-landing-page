import type { SupabaseClient } from '@supabase/supabase-js'
import { FAQS_BY_SERVICE } from '@/lib/faqs-data'
import {
  getOrgOpenAiConfig,
  upsertNurtureLeadToCrm,
  type PresetLabelSpec,
} from '@/lib/ai-agent-playbook'
import type {
  AiAgentProjectRecord,
  WorkflowDefinition,
  WorkflowNode,
} from '@/lib/ai-workflow-types'

export interface WorkflowExecutionState {
  projectId?: string
  workflowId?: string
  currentNodeId?: string | null
  awaitingInput?: boolean
  variables: Record<string, string>
}

export interface WorkflowTurnResult {
  reply: string
  buttons: Array<{ id: string; title: string }>
  nextState: WorkflowExecutionState
  labelsToAdd: PresetLabelSpec['id'][]
  visitedNodeIds: string[]
  escalate: boolean
  escalationReason?: string
  crmActionPreview?: string | null
  usedOpenAi: boolean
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

function buildKnowledgeContext(project: AiAgentProjectRecord): string {
  const lines: string[] = []
  const gp = project.agent_config?.globalPrompt
  if (gp?.role) lines.push(`Role: ${gp.role}`)
  if (gp?.goal) lines.push(`Goal: ${gp.goal}`)
  if (gp?.tone) lines.push(`Tone: ${gp.tone}`)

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
  return lines.join('\n')
}

async function runProjectOpenAi(params: {
  db: SupabaseClient
  orgSlug: string
  project: AiAgentProjectRecord
  instruction: string
  recentTranscript: string
  latestText: string
}): Promise<{ canHandle: boolean; reply: string; escalationReason?: string }> {
  const cfg = await getOrgOpenAiConfig(params.db, params.orgSlug)
  if (!cfg.apiKey) {
    return {
      canHandle: false,
      reply: '',
      escalationReason: 'OpenAI API key not configured for this organization yet.',
    }
  }
  const behaviour = params.project.agent_config?.behaviour
  const oneQ =
    behaviour?.oneQuestionAtATime !== false
      ? 'CRITICAL: Ask AT MOST ONE short question in your reply.'
      : ''
  const sys = [
    buildKnowledgeContext(params.project),
    params.instruction ? `\nNode Instruction: ${params.instruction}` : '',
    oneQ,
    'Use ONLY facts from the Knowledge Base above. Never invent pricing or internal admin info.',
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

  const wf: WorkflowDefinition | undefined =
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
    variables: baseVars,
  }

  const labelsToAdd: PresetLabelSpec['id'][] = []
  const visitedNodeIds: string[] = []
  const replyParts: string[] = []
  let outButtons: Array<{ id: string; title: string }> = []
  let crmActionPreview: string | null = null
  let usedOpenAi = false

  // Always check explicit human escalation first
  if (matchesEscalation(latestText, project.agent_config?.behaviour?.escalationKeywords || [])) {
    return {
      reply: '',
      buttons: [],
      nextState,
      labelsToAdd: ['request_human'],
      visitedNodeIds,
      escalate: true,
      escalationReason: 'Client requested a human agent or matched an escalation keyword.',
      usedOpenAi: false,
    }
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

  if (nextState.awaitingInput && nextState.currentNodeId) {
    const waitingNode = findNode(wf, nextState.currentNodeId)

    if (waitingNode?.type === 'message_buttons') {
      const btns = Array.isArray(waitingNode.data?.buttons) ? waitingNode.data.buttons : []
      const lower = latestText.toLowerCase().trim()
      const matchedBtn =
        (interactiveId && btns.find((b) => b.id === interactiveId)) ||
        btns.find((b) => b.label.toLowerCase().trim() === lower) ||
        btns.find((b) => lower.includes(b.label.toLowerCase().trim()))

      if (matchedBtn) {
        visitedNodeIds.push(waitingNode.id)
        const edge = getOutgoingEdge(wf, waitingNode.id, matchedBtn.id)
        current = edge ? findNode(wf, edge.target) : undefined
        nextState.awaitingInput = false
      } else if (looksLikeQuestion(latestText)) {
        usedOpenAi = true
        const ai = await runProjectOpenAi({
          db,
          orgSlug,
          project,
          instruction: 'Answer the user question briefly, then invite them to pick one of the buttons.',
          recentTranscript,
          latestText,
        })
        if (!ai.canHandle || !ai.reply) {
          return {
            reply: '',
            buttons: [],
            nextState,
            labelsToAdd: ['request_human'],
            visitedNodeIds: [waitingNode.id],
            escalate: true,
            escalationReason: ai.escalationReason || 'Question needs a human team member.',
            usedOpenAi: true,
          }
        }
        return {
          reply: `${ai.reply}\n\n${interpolateVars(waitingNode.data?.message || '', baseVars)}`,
          buttons: btns.slice(0, 3).map((b) => ({ id: b.id, title: b.label.slice(0, 20) })),
          nextState,
          labelsToAdd,
          visitedNodeIds: [waitingNode.id],
          escalate: false,
          usedOpenAi: true,
        }
      } else {
        // Fallback: follow first outgoing edge if user typed free text
        const fallbackEdge =
          getOutgoingEdge(wf, waitingNode.id, 'next') ||
          (btns[0] ? getOutgoingEdge(wf, waitingNode.id, btns[0].id) : undefined)
        if (fallbackEdge) {
          visitedNodeIds.push(waitingNode.id)
          current = findNode(wf, fallbackEdge.target)
          nextState.awaitingInput = false
        }
      }
    } else if (waitingNode?.type === 'capture_input') {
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
      }

      baseVars[varName] = capturedVal
      nextState.variables = baseVars
      visitedNodeIds.push(waitingNode.id)
      const edge = getOutgoingEdge(wf, waitingNode.id, 'next')
      current = edge ? findNode(wf, edge.target) : undefined
      nextState.awaitingInput = false
    } else if (waitingNode?.type === 'ai_respond') {
      current = waitingNode
      nextState.awaitingInput = false
    }
  } else {
    current = wf.nodes.find((n) => n.type === 'start') || wf.nodes[0]
  }

  // Walk non-pausing nodes (max 10 hops to guard against cycles)
  for (let hops = 0; hops < 10 && current; hops++) {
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
      replyParts.push([intro, url].filter(Boolean).join('\n\n'))
      crmActionPreview = url ? `Sent tracked link: ${url}` : crmActionPreview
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
      return {
        reply: replyParts.join('\n\n'),
        buttons: [],
        nextState: { ...nextState, currentNodeId: null, awaitingInput: false },
        labelsToAdd: [...labelsToAdd, 'request_human'],
        visitedNodeIds,
        escalate: true,
        escalationReason:
          current.data?.handoffReason || 'Workflow routed this chat to a human team member.',
        crmActionPreview,
        usedOpenAi,
      }
    }

    if (current.type === 'ai_respond') {
      usedOpenAi = true
      const ai = await runProjectOpenAi({
        db,
        orgSlug,
        project,
        instruction: interpolateVars(current.data?.aiInstruction || '', baseVars),
        recentTranscript,
        latestText,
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
  }

  return {
    reply: replyParts.join('\n\n').trim() || project.agent_config?.behaviour?.fallbackMessage || '',
    buttons: outButtons,
    nextState,
    labelsToAdd,
    visitedNodeIds,
    escalate: false,
    crmActionPreview,
    usedOpenAi,
  }
}
