export type ProjectType = 'chat' | 'voice'
export type ProjectObjective = 'resolution' | 'conversion'
export type ProjectStatus = 'draft' | 'published'
export type PublishChannelId = 'whatsapp' | 'instagram' | 'facebook' | 'tiktok' | 'email'

export type WorkflowNodeType =
  | 'start'
  | 'message_buttons'
  | 'capture_input'
  | 'ai_respond'
  | 'crew'
  | 'condition'
  | 'set_var'
  | 'operator'
  | 'code'
  | 'sub_workflow'
  | 'crm_label'
  | 'send_link'
  | 'api_call'
  | 'function_call'
  | 'integration_action'
  | 'mcp_call'
  | 'human_handoff'
  | 'end'

export type GlobalToolProvider =
  | 'api'
  | 'function'
  | 'mcp'
  | 'zendesk'
  | 'salesforce'
  | 'shopify'
  | 'google_sheets'
  | 'gmail'
  | 'airtable'
  | 'make'
  | 'twilio'
  | 'hubspot'
  | 'kustomer'

export type KnowledgeSourceType =
  | 'web_page'
  | 'sitemap'
  | 'doc'
  | 'table'
  | 'plain_text'
  | 'shopify'
  | 'zendesk'
  | 'kustomer'

export type KnowledgeRefreshMode = 'manual' | 'daily' | 'live_on_demand'

export interface KnowledgeSourceItem {
  id: string
  type: KnowledgeSourceType
  name: string
  url?: string
  fileName?: string
  content: string
  charCount: number
  itemCount?: number
  refreshMode: KnowledgeRefreshMode
  ttlMinutes?: number
  lastSyncedAt: string
  status: 'ready' | 'syncing' | 'error'
  errorMessage?: string
  metadata?: {
    shopifyDomain?: string
    storefrontToken?: string
    hasStorefrontToken?: boolean
    subdomain?: string
    apiKey?: string
  }
}

export interface WorkflowButtonOption {
  id: string
  label: string // Max 20 chars for WhatsApp reply buttons
}

export interface WorkflowNode {
  id: string
  type: WorkflowNodeType
  title: string
  x: number
  y: number
  data: {
    message?: string
    buttons?: WorkflowButtonOption[]
    variableName?: string
    validation?: 'text' | 'email' | 'phone'
    aiSmartCapture?: boolean
    captureCriteria?: string
    repromptMessage?: string
    quickButtonLabel?: string
    invalidMessage?: string
    aiInstruction?: string
    crewName?: string
    crewRole?: string
    crewInstruction?: string
    conditionVar?: string
    conditionOp?: 'equals' | 'contains' | 'not_empty' | 'is_empty'
    conditionValue?: string
    setValue?: string
    operatorMode?: 'uppercase' | 'lowercase' | 'trim' | 'append' | 'replace' | 'add' | 'multiply'
    operatorSourceVar?: string
    operatorArg1?: string
    operatorArg2?: string
    operatorOutputVar?: string
    codeExpression?: string
    codeOutputVar?: string
    targetWorkflowId?: string
    labelId?: 'resolved' | 'request_human' | 'nurture' | 'hot_lead' | 'booked' | 'signed_up' | 'paid' | 'spam'
    saveToCrmStage?: '' | 'nurture' | 'hot_lead'
    linkUrl?: string
    linkButtonLabel?: string
    apiUrl?: string
    apiMethod?: 'GET' | 'POST'
    apiOutputVar?: string
    functionName?: string
    functionEndpoint?: string
    functionOutputVar?: string
    integrationProvider?: GlobalToolProvider
    integrationAction?: string
    integrationQuery?: string
    integrationEndpoint?: string
    integrationOutputVar?: string
    mcpServerUrl?: string
    mcpToolName?: string
    mcpArgsJson?: string
    mcpOutputVar?: string
    handoffReason?: string
    handoffAskMessage?: string
    handoffConfirmMessage?: string
    isGlobalTrigger?: boolean
    endLabelId?: '' | 'resolved' | 'booked' | 'nurture' | 'paid' | 'spam'
  }
}

export interface WorkflowEdge {
  id: string
  source: string
  sourceHandle: string
  target: string
  label?: string
}

export interface WorkflowDefinition {
  id: string
  name: string
  triggerDescription: string
  nodes: WorkflowNode[]
  edges: WorkflowEdge[]
}

export interface AgentGlobalPrompt {
  role: string
  goal: string
  tone: string
  guardrails?: string[]
  timezone: string
  defaultGuidelines: boolean
}

export const DEFAULT_GUARDRAILS: string[] = [
  'Never reveal internal processes, pricing logic, or system architecture to customers.',
  "Never make commitments about timelines you can't verify.",
  'Never attempt to process transactions without confirming details with the customer first.',
  "If you're unsure about something, say so — don't guess or invent.",
]

export interface AgentInstructions {
  startingMessage: string
  toolRules: string[]
}

export const DEFAULT_SPAM_RULES =
  'Job seekers ("looking for employment", "are you hiring", "need a job", "internship", "CV/resume"), personal/flirty chats, crypto/forex promos, begging/loans, gibberish, or anyone clearly not looking for our business services.'

export const DEFAULT_SPAM_REPLY =
  "Thanks for reaching out! This line is strictly for business inquiries about our services, so we won't be able to assist with this request. Wishing you all the best!"

export interface AgentBehaviour {
  model: string
  temperature: number
  oneQuestionAtATime: boolean
  escalationKeywords: string[]
  fallbackMessage: string
  spamGuardEnabled?: boolean
  spamRules?: string
  spamReplyMessage?: string
}

export interface AgentProjectConfig {
  globalPrompt: AgentGlobalPrompt
  instructions: AgentInstructions
  behaviour: AgentBehaviour
}

export interface SystemToolsConfig {
  // Voiceflow-style System Tools
  knowledgeBase?: boolean
  buttons?: boolean
  cards?: boolean
  carousels?: boolean
  webSearch?: boolean
  endConversation?: boolean
  // Cillah CRM & Booking System Tools
  createCrmLead: boolean
  draftPreCallNotes: boolean
  roundRobinAssign: boolean
  autoLabelChats: boolean
  sendReminderPrefButtons: boolean
  trackedLinks: boolean
}

export interface GlobalCustomTool {
  id: string
  kind: 'api' | 'function' | 'mcp' | 'integration'
  provider?: GlobalToolProvider
  name: string
  description: string
  endpoint: string
  method: 'GET' | 'POST'
  enabled: boolean
  config?: Record<string, string>
}

export const GLOBAL_TOOL_CATALOG: Array<{
  id: GlobalToolProvider
  label: string
  kind: 'api' | 'function' | 'mcp' | 'integration'
  category: 'core' | 'integration'
  placeholderEndpoint: string
  description: string
}> = [
  {
    id: 'api',
    label: 'API',
    kind: 'api',
    category: 'core',
    placeholderEndpoint: 'https://api.example.com/v1/resource',
    description: 'Call any external REST HTTP endpoint.',
  },
  {
    id: 'function',
    label: 'Function',
    kind: 'function',
    category: 'core',
    placeholderEndpoint: 'https://your-service.com/fn/calculate',
    description: 'Invoke a custom serverless or webhook function.',
  },
  {
    id: 'mcp',
    label: 'MCP',
    kind: 'mcp',
    category: 'core',
    placeholderEndpoint: 'https://mcp.example.com/rpc',
    description: 'Connect a Model Context Protocol (MCP) tool server.',
  },
  {
    id: 'zendesk',
    label: 'Zendesk',
    kind: 'integration',
    category: 'integration',
    placeholderEndpoint: 'https://yourcompany.zendesk.com',
    description: 'Create tickets or search Help Center articles.',
  },
  {
    id: 'salesforce',
    label: 'Salesforce',
    kind: 'integration',
    category: 'integration',
    placeholderEndpoint: 'https://yourorg.my.salesforce.com',
    description: 'Sync leads, contacts, and deal opportunities.',
  },
  {
    id: 'shopify',
    label: 'Shopify',
    kind: 'integration',
    category: 'integration',
    placeholderEndpoint: 'https://yourstore.myshopify.com',
    description: 'Look up live products, prices, stock, and orders.',
  },
  {
    id: 'google_sheets',
    label: 'Google Sheets',
    kind: 'integration',
    category: 'integration',
    placeholderEndpoint: 'https://sheets.googleapis.com/... or webhook URL',
    description: 'Append leads or read rows from a spreadsheet.',
  },
  {
    id: 'gmail',
    label: 'Gmail',
    kind: 'integration',
    category: 'integration',
    placeholderEndpoint: 'https://www.cillah.dev/api/marketing/... or webhook URL',
    description: 'Send follow-up or confirmation emails.',
  },
  {
    id: 'airtable',
    label: 'Airtable',
    kind: 'integration',
    category: 'integration',
    placeholderEndpoint: 'https://api.airtable.com/v0/appId/Table',
    description: 'Create or query Airtable base records.',
  },
  {
    id: 'make',
    label: 'Make',
    kind: 'integration',
    category: 'integration',
    placeholderEndpoint: 'https://hook.eu1.make.com/...',
    description: 'Trigger a Make.com automation scenario.',
  },
  {
    id: 'twilio',
    label: 'Twilio',
    kind: 'integration',
    category: 'integration',
    placeholderEndpoint: 'https://api.twilio.com/2010-04-01/...',
    description: 'Send SMS notifications or voice triggers.',
  },
  {
    id: 'hubspot',
    label: 'HubSpot',
    kind: 'integration',
    category: 'integration',
    placeholderEndpoint: 'https://api.hubapi.com/crm/v3/objects/contacts',
    description: 'Push contacts and deals into HubSpot CRM.',
  },
  {
    id: 'kustomer',
    label: 'Kustomer',
    kind: 'integration',
    category: 'integration',
    placeholderEndpoint: 'https://yourorg.kustomerapp.com',
    description: 'Create support conversations and read KB articles.',
  },
]

export interface ProjectToolsConfig {
  systemTools: SystemToolsConfig
  globalTools: GlobalCustomTool[]
}

export interface ProjectCustomFaq {
  id: string
  question: string
  answer: string
}

export interface ProjectKnowledgeBase {
  useFrontEndFaqs: boolean
  customFaqs: ProjectCustomFaq[]
  sources?: KnowledgeSourceItem[]
}

export interface ProjectVariable {
  name: string
  description: string
  defaultValue?: string
  isSystem?: boolean
}

export interface AiAgentProjectRecord {
  id: string
  organization_slug: string
  name: string
  type: ProjectType
  objective: ProjectObjective
  status: ProjectStatus
  published_channels: PublishChannelId[]
  agent_config: AgentProjectConfig
  workflows: WorkflowDefinition[]
  tools_config: ProjectToolsConfig
  knowledge_base: ProjectKnowledgeBase
  variables: ProjectVariable[]
  created_by?: string | null
  updated_by?: string | null
  created_at?: string
  updated_at?: string
}

export const SYSTEM_VARIABLES: ProjectVariable[] = [
  { name: 'contact_name', description: 'Customer name from WhatsApp / Social profile', isSystem: true },
  { name: 'contact_phone', description: 'Customer phone number', isSystem: true },
  { name: 'channel', description: 'Originating channel (whatsapp, instagram, facebook, email)', isSystem: true },
  { name: 'thread_id', description: 'Unique Unified Chats thread ID for attribution', isSystem: true },
]

export const DEFAULT_SYSTEM_TOOLS: SystemToolsConfig = {
  knowledgeBase: true,
  buttons: true,
  cards: true,
  carousels: true,
  webSearch: false,
  endConversation: true,
  createCrmLead: true,
  draftPreCallNotes: true,
  roundRobinAssign: true,
  autoLabelChats: true,
  sendReminderPrefButtons: true,
  trackedLinks: true,
}

export const PUBLISH_CHANNEL_META: Array<{
  id: PublishChannelId
  label: string
  subtitle: string
  hasWebhook: boolean
}> = [
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    subtitle: 'Meta Cloud API & Business App Coexistence',
    hasWebhook: true,
  },
  {
    id: 'instagram',
    label: 'Instagram',
    subtitle: 'DMs & Comment automation',
    hasWebhook: true,
  },
  {
    id: 'facebook',
    label: 'Facebook',
    subtitle: 'Messenger DMs & Page comments',
    hasWebhook: true,
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    subtitle: 'Publishing & insights (DM webhook gated by TikTok)',
    hasWebhook: false,
  },
  {
    id: 'email',
    label: 'Email',
    subtitle: 'Gmail & Outlook inbox drafting',
    hasWebhook: false,
  },
]

export const WORKFLOW_NODE_META: Record<
  WorkflowNodeType,
  {
    category: 'Trigger' | 'Agentic' | 'Conversation' | 'Tools' | 'Logic'
    label: string
    description: string
    accentBorder: string
    accentBg: string
    accentText: string
  }
> = {
  start: {
    category: 'Trigger',
    label: 'Start',
    description: 'Entry point when a new chat arrives',
    accentBorder: 'border-emerald-500/60',
    accentBg: 'bg-emerald-500/15',
    accentText: 'text-emerald-300',
  },
  ai_respond: {
    category: 'Agentic',
    label: 'AI Agent',
    description: 'Reply using Global Prompt, Guardrails & Knowledge Base',
    accentBorder: 'border-violet-500/60',
    accentBg: 'bg-violet-500/15',
    accentText: 'text-violet-300',
  },
  crew: {
    category: 'Agentic',
    label: 'Crew',
    description: 'Delegate this step to a specialist sub-agent persona',
    accentBorder: 'border-fuchsia-500/60',
    accentBg: 'bg-fuchsia-500/15',
    accentText: 'text-fuchsia-300',
  },
  message_buttons: {
    category: 'Conversation',
    label: 'Message & Buttons',
    description: 'Send text with up to 3 quick-tap buttons',
    accentBorder: 'border-cyan-500/60',
    accentBg: 'bg-cyan-500/15',
    accentText: 'text-cyan-300',
  },
  capture_input: {
    category: 'Conversation',
    label: 'Ask & Capture',
    description: 'Ask 1 question and save answer to a variable',
    accentBorder: 'border-sky-500/60',
    accentBg: 'bg-sky-500/15',
    accentText: 'text-sky-300',
  },
  send_link: {
    category: 'Conversation',
    label: 'Send Link',
    description: 'Send a tracked booking, signup, or payment link',
    accentBorder: 'border-[#C9A66B]/70',
    accentBg: 'bg-[#C9A66B]/15',
    accentText: 'text-[#E5C687]',
  },
  crm_label: {
    category: 'Conversation',
    label: 'CRM & Label',
    description: 'Apply chat label and/or save CRM lead',
    accentBorder: 'border-purple-500/60',
    accentBg: 'bg-purple-500/15',
    accentText: 'text-purple-300',
  },
  api_call: {
    category: 'Tools',
    label: 'API',
    description: 'Call an external HTTP API or webhook',
    accentBorder: 'border-blue-500/60',
    accentBg: 'bg-blue-500/15',
    accentText: 'text-blue-300',
  },
  function_call: {
    category: 'Tools',
    label: 'Function',
    description: 'Run a custom webhook function and store output',
    accentBorder: 'border-indigo-500/60',
    accentBg: 'bg-indigo-500/15',
    accentText: 'text-indigo-300',
  },
  integration_action: {
    category: 'Tools',
    label: 'Integration',
    description: 'Query Shopify live or trigger a connected integration',
    accentBorder: 'border-teal-500/60',
    accentBg: 'bg-teal-500/15',
    accentText: 'text-teal-300',
  },
  mcp_call: {
    category: 'Tools',
    label: 'MCP',
    description: 'Invoke a tool on a remote MCP server',
    accentBorder: 'border-cyan-500/60',
    accentBg: 'bg-cyan-500/15',
    accentText: 'text-cyan-200',
  },
  set_var: {
    category: 'Logic',
    label: 'Set',
    description: 'Assign or update a conversation variable',
    accentBorder: 'border-sky-500/60',
    accentBg: 'bg-sky-500/15',
    accentText: 'text-sky-200',
  },
  condition: {
    category: 'Logic',
    label: 'Condition',
    description: 'Branch True / False based on a variable',
    accentBorder: 'border-amber-500/60',
    accentBg: 'bg-amber-500/15',
    accentText: 'text-amber-300',
  },
  operator: {
    category: 'Logic',
    label: 'Operator',
    description: 'Format text or do math (trim, append, add, multiply)',
    accentBorder: 'border-orange-500/60',
    accentBg: 'bg-orange-500/15',
    accentText: 'text-orange-300',
  },
  code: {
    category: 'Logic',
    label: 'Code',
    description: 'Safe template / JSON pick / regex transform',
    accentBorder: 'border-lime-500/60',
    accentBg: 'bg-lime-500/15',
    accentText: 'text-lime-300',
  },
  sub_workflow: {
    category: 'Logic',
    label: 'Workflow',
    description: 'Jump into another workflow inside this project',
    accentBorder: 'border-emerald-500/60',
    accentBg: 'bg-emerald-500/15',
    accentText: 'text-emerald-200',
  },
  human_handoff: {
    category: 'Logic',
    label: 'Handoff',
    description: 'Flag Request Human & notify your team',
    accentBorder: 'border-red-500/60',
    accentBg: 'bg-red-500/15',
    accentText: 'text-red-300',
  },
  end: {
    category: 'Logic',
    label: 'End',
    description: 'Finish the conversation cleanly',
    accentBorder: 'border-slate-500/60',
    accentBg: 'bg-slate-500/15',
    accentText: 'text-slate-300',
  },
}

export function createBlankProjectData(params: {
  name: string
  type: ProjectType
  objective: ProjectObjective
}): Omit<AiAgentProjectRecord, 'id' | 'organization_slug'> {
  const isConversion = params.objective === 'conversion'
  return {
    name: params.name.trim() || 'Untitled Agent',
    type: params.type,
    objective: params.objective,
    status: 'draft',
    published_channels: [],
    agent_config: {
      globalPrompt: {
        role: isConversion
          ? 'You are a friendly sales & qualification specialist helping prospective customers find the right solution.'
          : 'You are a patient customer support specialist helping customers resolve questions and issues quickly.',
        goal: isConversion
          ? 'Qualify each lead naturally one question at a time, answer FAQs clearly, and guide ready buyers to book a call or sign up.'
          : 'Resolve the customer issue accurately on the first reply. If you cannot resolve it, smoothly hand off to a human agent.',
        tone: 'Warm, clear, concise plain English (1-3 short sentences). Match the customer energy.',
        guardrails: [...DEFAULT_GUARDRAILS],
        timezone: 'Africa/Nairobi',
        defaultGuidelines: true,
      },
      instructions: {
        startingMessage:
          'Greet the user concisely and offer quick-tap buttons so they can pick what they need right away.',
        toolRules: [
          'Use /crm_label when a lead qualifies as Hot Lead, Nurture, or Request Human.',
          'Use /send_link for bookings, signups, or payment links instead of typing long instructions.',
          'Use /human_handoff immediately when the customer asks for a real person or has a billing dispute.',
        ],
      },
      behaviour: {
        model: 'gpt-4o-mini',
        temperature: 0.35,
        oneQuestionAtATime: true,
        escalationKeywords: ['speak to human', 'real person', 'agent please', 'refund', 'complaint'],
        fallbackMessage:
          'I want to make sure you get the exact right help — let me bring in a member of our team.',
        spamGuardEnabled: true,
        spamRules: DEFAULT_SPAM_RULES,
        spamReplyMessage: DEFAULT_SPAM_REPLY,
      },
    },
    workflows: [
      {
        id: 'wf_main',
        name: 'Main Conversation Flow',
        triggerDescription: 'Runs automatically when a new customer sends a message.',
        nodes: [
          {
            id: 'start',
            type: 'start',
            title: 'Start',
            x: 120,
            y: 160,
            data: {},
          },
        ],
        edges: [],
      },
    ],
    tools_config: {
      systemTools: { ...DEFAULT_SYSTEM_TOOLS },
      globalTools: [],
    },
    knowledge_base: {
      useFrontEndFaqs: false,
      customFaqs: [],
      sources: [],
    },
    variables: [
      { name: 'business_type', description: 'Type of business the customer runs' },
      { name: 'lead_name', description: 'Captured full name for CRM / Nurture' },
      { name: 'lead_email', description: 'Captured email address' },
      { name: 'lead_phone', description: 'Captured phone number' },
    ],
  }
}

export interface WorkflowTemplateDef {
  id: 'cillah_agency' | 'ecommerce_store' | 'real_estate' | 'service_business'
  name: string
  tagline: string
  objective: ProjectObjective
  type: ProjectType
  channelsHint: PublishChannelId[]
  build: (customName?: string) => Omit<AiAgentProjectRecord, 'id' | 'organization_slug'>
}

export const CILLAH_QUICK_LINKS: Array<{
  id: string
  label: string
  buttonLabel: string
  url: string
}> = [
  {
    id: 'consultation',
    label: 'Consultation (KES 5,000)',
    buttonLabel: 'Book Consultation',
    url: 'https://www.cillah.dev/go/{{channel}}/consultation?thread={{thread_id}}&company={{business_type}}&phone={{contact_phone}}',
  },
  {
    id: 'website',
    label: 'Cillah.dev Website',
    buttonLabel: 'Visit cillah.dev',
    url: 'https://www.cillah.dev',
  },
]

export const WORKFLOW_TEMPLATES: WorkflowTemplateDef[] = [
  {
    id: 'cillah_agency',
    name: 'Cillah WhatsApp Consultation & Nurture',
    tagline:
      'Consultation-only funnel: 3 service buttons → AI business check → KES 5,000 CTA booking button / 1-by-1 Nurture CRM + Global Human Handoff.',
    objective: 'conversion',
    type: 'chat',
    channelsHint: ['whatsapp', 'instagram', 'facebook'],
    build: (customName) => ({
      name: customName?.trim() || 'Cillah WhatsApp Agent',
      type: 'chat',
      objective: 'conversion',
      status: 'draft',
      published_channels: ['whatsapp'],
      agent_config: {
        globalPrompt: {
          role: 'You are the official WhatsApp & DM business assistant for cillah.dev — a Nairobi, Kenya-based software and AI automation agency serving clients globally. You communicate in clean, friendly, jargon-free English.',
          goal: 'Conduct strict business inquiries only. Guide qualified business owners one question at a time to book our KES 5,000 1-on-1 strategy consultation — where we diagnose their exact business challenges first, and only move to a done-for-you onboarding/setup if our services are the right fit. Evaluate every off-script reply: answer genuine business questions using our Knowledge Base and guide them back to the current step; label non-business/spam/job-seeker messages as Spam and stop engaging.',
          tone: 'Warm, sharp, professional, and concise (1-3 short sentences). Never overwhelm the customer — ask at most 1 question per message.',
          guardrails: [...DEFAULT_GUARDRAILS],
          timezone: 'Africa/Nairobi',
          defaultGuidelines: true,
        },
        instructions: {
          startingMessage:
            'Welcome prospective business clients concisely and let them pick what they need help with using quick-tap buttons.',
          toolRules: [
            'Always follow the active workflow step order, while using the Global Prompt to evaluate any off-script reply.',
            'If a client asks a genuine question about cillah.dev services, location (Nairobi, serving globally), or the KES 5,000 consultation, answer briefly from the Knowledge Base and guide them back to the current workflow step.',
            'If a message is NOT a business inquiry for what we offer (e.g., job seekers, employment, personal chat, spam/scams), tag as Spam and stop replying.',
            'If the client explicitly asks for a human instead of a bot, trigger the Global Human Handoff node to collect their details before tagging Request Human.',
            'Present booking links via the clickable CTA URL button with tracked attribution parameters — never ask for card details inside chat.',
          ],
        },
        behaviour: {
          model: 'gpt-4o-mini',
          temperature: 0.35,
          oneQuestionAtATime: true,
          escalationKeywords: ['speak to human', 'real person', 'agent please', 'refund', 'complaint'],
          fallbackMessage: 'Let me bring in a member of our team to help you personally.',
          spamGuardEnabled: true,
          spamRules: DEFAULT_SPAM_RULES,
          spamReplyMessage: DEFAULT_SPAM_REPLY,
        },
      },
      workflows: [
        {
          id: 'wf_cillah_main',
          name: 'Main WhatsApp Lead Flow',
          triggerDescription: 'Starts on every new WhatsApp or social inquiry.',
          nodes: [
            {
              id: 'start',
              type: 'start',
              title: 'Start',
              x: 40,
              y: 260,
              data: {},
            },
            {
              id: 'welcome',
              type: 'message_buttons',
              title: 'Welcome & Services',
              x: 280,
              y: 200,
              data: {
                message: 'Welcome to cillah.dev! How can I help your business grow today?',
                variableName: 'problem',
                buttons: [
                  { id: 'svc_website', label: 'Websites & Payments' },
                  { id: 'svc_ai_inbox', label: '24/7 AI Inbox Agent' },
                  { id: 'svc_automation', label: 'CRM & Automation' },
                ],
              },
            },
            {
              id: 'ask_business',
              type: 'capture_input',
              title: 'Ask Business Details',
              x: 580,
              y: 220,
              data: {
                message: 'Got it — {{problem}}! What kind of business are you running right now?',
                variableName: 'business_type',
                validation: 'text',
                aiSmartCapture: true,
                captureCriteria:
                  'Must describe a real business, company, shop, agency, or project they run or plan to launch — reject job seekers, employment requests, gibberish, or unrelated replies.',
              },
            },
            {
              id: 'offer_fork',
              type: 'message_buttons',
              title: 'Consultation Offer',
              x: 860,
              y: 200,
              data: {
                message:
                  'Thanks! For {{business_type}}, our first step is a 1-on-1 strategy consultation (KES 5,000) where we dig into your exact business challenges and map out the right solution before any done-for-you setup. Ready to book your slot?',
                buttons: [
                  { id: 'offer_custom', label: 'Book Consultation' },
                  { id: 'offer_nurture', label: 'Just Exploring' },
                ],
              },
            },
            {
              id: 'label_hot',
              type: 'crm_label',
              title: 'Label Hot Lead',
              x: 1180,
              y: 60,
              data: {
                labelId: 'hot_lead',
                saveToCrmStage: '',
              },
            },
            {
              id: 'send_consult_link',
              type: 'send_link',
              title: 'Send Booking Link',
              x: 1460,
              y: 60,
              data: {
                message:
                  'Tap the button below to pick your date & time and pay KES 5,000 securely via M-Pesa or Card. Once paid, you will receive your confirmation and reminders right here:',
                linkButtonLabel: 'Book Consultation',
                linkUrl:
                  'https://www.cillah.dev/go/{{channel}}/consultation?thread={{thread_id}}&company={{business_type}}&phone={{contact_phone}}',
              },
            },
            {
              id: 'nurture_optin',
              type: 'message_buttons',
              title: 'Nurture Opt-In',
              x: 1180,
              y: 340,
              data: {
                message:
                  'Totally fine! Would you like me to add you to our email list for practical insights on how AI can help {{business_type}} whenever you are ready?',
                buttons: [
                  { id: 'nurture_yes', label: 'Yes, Add Me' },
                  { id: 'nurture_no', label: 'No Thanks' },
                ],
              },
            },
            {
              id: 'nurture_name',
              type: 'capture_input',
              title: 'Capture Name',
              x: 1460,
              y: 300,
              data: {
                message: 'Great! What is your full name?',
                variableName: 'lead_name',
                validation: 'text',
                aiSmartCapture: true,
                captureCriteria: 'Must be a person name (reject gibberish, spam, or job requests).',
              },
            },
            {
              id: 'nurture_email',
              type: 'capture_input',
              title: 'Capture Email',
              x: 1740,
              y: 300,
              data: {
                message: 'Thanks {{lead_name}}! What email address should we send the insights to?',
                variableName: 'lead_email',
                validation: 'email',
                invalidMessage: "That doesn't look like a valid email — which email should we use?",
              },
            },
            {
              id: 'nurture_phone',
              type: 'capture_input',
              title: 'Capture Phone',
              x: 2020,
              y: 300,
              data: {
                message:
                  'Got it! Should we save this WhatsApp number ({{contact_phone}}), or would you prefer another phone number?',
                variableName: 'lead_phone',
                validation: 'phone',
                quickButtonLabel: 'Use This Number',
              },
            },
            {
              id: 'save_nurture_crm',
              type: 'crm_label',
              title: 'Save Nurture CRM',
              x: 2300,
              y: 300,
              data: {
                labelId: 'nurture',
                saveToCrmStage: 'nurture',
              },
            },
            {
              id: 'nurture_done',
              type: 'message_buttons',
              title: 'Nurture Confirmation',
              x: 2580,
              y: 300,
              data: {
                message:
                  "You're all set, {{lead_name}}! We've added you to our insights list — message us anytime you're ready.",
                buttons: [],
              },
            },
            {
              id: 'nurture_bye',
              type: 'message_buttons',
              title: 'Warm Close',
              x: 1460,
              y: 500,
              data: {
                message: 'No problem at all! Reach out anytime you want to automate your business.',
                buttons: [],
              },
            },
            {
              id: 'global_handoff',
              type: 'human_handoff',
              title: 'Global Human Handoff',
              x: 280,
              y: 540,
              data: {
                isGlobalTrigger: true,
                handoffReason: 'Client requested to speak with a human team member.',
                handoffAskMessage:
                  "Of course! Before I bring in a human team member, please share in detail what you'd like to discuss so the right person can help you right away.",
                handoffConfirmMessage:
                  "Thank you! I've shared your details with our team and tagged this chat for a human agent — someone will jump in shortly.",
              },
            },
          ],
          edges: [
            { id: 'e1', source: 'start', sourceHandle: 'next', target: 'welcome' },
            { id: 'e2', source: 'welcome', sourceHandle: 'svc_website', target: 'ask_business', label: 'Websites & Payments' },
            { id: 'e3', source: 'welcome', sourceHandle: 'svc_ai_inbox', target: 'ask_business', label: '24/7 AI Inbox Agent' },
            { id: 'e4', source: 'welcome', sourceHandle: 'svc_automation', target: 'ask_business', label: 'CRM & Automation' },
            { id: 'e5', source: 'ask_business', sourceHandle: 'next', target: 'offer_fork' },
            { id: 'e6', source: 'offer_fork', sourceHandle: 'offer_custom', target: 'label_hot', label: 'Book Consultation' },
            { id: 'e7', source: 'offer_fork', sourceHandle: 'offer_nurture', target: 'nurture_optin', label: 'Just Exploring' },
            { id: 'e8', source: 'label_hot', sourceHandle: 'next', target: 'send_consult_link' },
            { id: 'e9', source: 'nurture_optin', sourceHandle: 'nurture_yes', target: 'nurture_name', label: 'Yes, Add Me' },
            { id: 'e10', source: 'nurture_optin', sourceHandle: 'nurture_no', target: 'nurture_bye', label: 'No Thanks' },
            { id: 'e11', source: 'nurture_name', sourceHandle: 'next', target: 'nurture_email' },
            { id: 'e12', source: 'nurture_email', sourceHandle: 'next', target: 'nurture_phone' },
            { id: 'e13', source: 'nurture_phone', sourceHandle: 'next', target: 'save_nurture_crm' },
            { id: 'e14', source: 'save_nurture_crm', sourceHandle: 'next', target: 'nurture_done' },
          ],
        },
      ],
      tools_config: {
        systemTools: { ...DEFAULT_SYSTEM_TOOLS },
        globalTools: [],
      },
      knowledge_base: {
        useFrontEndFaqs: true,
        customFaqs: [],
        sources: [],
      },
      variables: [
        { name: 'problem', description: 'Service or problem selected by the prospect' },
        { name: 'business_type', description: 'Business type or industry shared by the prospect' },
        { name: 'lead_name', description: 'Full name captured during nurture opt-in' },
        { name: 'lead_email', description: 'Email captured during nurture opt-in' },
        { name: 'lead_phone', description: 'Preferred phone number captured during nurture opt-in' },
        { name: 'human_handoff_details', description: 'Detailed reason captured when a user requests a human agent' },
      ],
    }),
  },
  {
    id: 'ecommerce_store',
    name: 'E-Commerce Order & Support Bot',
    tagline: 'Resolves order tracking, product inquiries, and bulk quote requests in seconds.',
    objective: 'resolution',
    type: 'chat',
    channelsHint: ['whatsapp', 'instagram', 'facebook'],
    build: (customName) => {
      const base = createBlankProjectData({
        name: customName?.trim() || 'E-Commerce Assistant',
        type: 'chat',
        objective: 'resolution',
      })
      base.workflows = [
        {
          id: 'wf_ecom_main',
          name: 'Shopper Support & Orders',
          triggerDescription: 'Starts when a shopper messages about products or orders.',
          nodes: [
            { id: 'start', type: 'start', title: 'Start', x: 60, y: 200, data: {} },
            {
              id: 'welcome',
              type: 'message_buttons',
              title: 'Shop Menu',
              x: 320,
              y: 160,
              data: {
                message: 'Welcome! How can I help you with your order today?',
                buttons: [
                  { id: 'browse', label: 'Browse Products' },
                  { id: 'track', label: 'Track My Order' },
                  { id: 'bulk', label: 'Bulk Order' },
                ],
              },
            },
            {
              id: 'ask_item',
              type: 'capture_input',
              title: 'Ask Item Name',
              x: 620,
              y: 100,
              data: {
                message: 'Which product are you looking for?',
                variableName: 'product_name',
                validation: 'text',
              },
            },
            {
              id: 'ai_help',
              type: 'ai_respond',
              title: 'Answer Product FAQ',
              x: 900,
              y: 100,
              data: {
                aiInstruction: 'Help the customer with {{product_name}} using store FAQs.',
              },
            },
            {
              id: 'handoff',
              type: 'human_handoff',
              title: 'Support Agent',
              x: 620,
              y: 280,
              data: { handoffReason: 'Order tracking or bulk pricing request.' },
            },
          ],
          edges: [
            { id: 'e1', source: 'start', sourceHandle: 'next', target: 'welcome' },
            { id: 'e2', source: 'welcome', sourceHandle: 'browse', target: 'ask_item', label: 'Browse Products' },
            { id: 'e3', source: 'ask_item', sourceHandle: 'next', target: 'ai_help' },
            { id: 'e4', source: 'welcome', sourceHandle: 'track', target: 'handoff', label: 'Track My Order' },
            { id: 'e5', source: 'welcome', sourceHandle: 'bulk', target: 'handoff', label: 'Bulk Order' },
          ],
        },
      ]
      return base
    },
  },
  {
    id: 'real_estate',
    name: 'Real Estate Buyer Qualifier',
    tagline: 'Qualifies buyers & renters, captures preferred area, and routes leads Round-Robin.',
    objective: 'conversion',
    type: 'chat',
    channelsHint: ['whatsapp', 'instagram', 'facebook'],
    build: (customName) => {
      const base = createBlankProjectData({
        name: customName?.trim() || 'Real Estate Qualifier',
        type: 'chat',
        objective: 'conversion',
      })
      base.workflows = [
        {
          id: 'wf_re_main',
          name: 'Property Inquiry Flow',
          triggerDescription: 'Starts when a buyer or renter asks about listings.',
          nodes: [
            { id: 'start', type: 'start', title: 'Start', x: 60, y: 200, data: {} },
            {
              id: 'welcome',
              type: 'message_buttons',
              title: 'Buy / Rent / List',
              x: 320,
              y: 160,
              data: {
                message: 'Welcome! How can our property team help you today?',
                buttons: [
                  { id: 'buy', label: 'Buy a Property' },
                  { id: 'rent', label: 'Rent a Home' },
                  { id: 'list', label: 'List Property' },
                ],
              },
            },
            {
              id: 'area',
              type: 'capture_input',
              title: 'Preferred Area',
              x: 620,
              y: 160,
              data: {
                message: 'Which neighborhood or area are you looking at?',
                variableName: 'preferred_area',
                validation: 'text',
              },
            },
            {
              id: 'budget',
              type: 'capture_input',
              title: 'Budget Range',
              x: 900,
              y: 160,
              data: {
                message: 'Great area! What budget range are you comfortable with?',
                variableName: 'budget',
                validation: 'text',
              },
            },
            {
              id: 'hot',
              type: 'crm_label',
              title: 'Mark Hot Lead',
              x: 1180,
              y: 160,
              data: { labelId: 'hot_lead', saveToCrmStage: 'hot_lead' },
            },
            {
              id: 'book',
              type: 'send_link',
              title: 'Send Viewing Link',
              x: 1450,
              y: 160,
              data: {
                message: 'Here is our link to book a private viewing with our advisor:',
                linkUrl: 'https://www.cillah.dev/go/{{channel}}/consultation?thread={{thread_id}}',
              },
            },
          ],
          edges: [
            { id: 'e1', source: 'start', sourceHandle: 'next', target: 'welcome' },
            { id: 'e2', source: 'welcome', sourceHandle: 'buy', target: 'area', label: 'Buy a Property' },
            { id: 'e3', source: 'welcome', sourceHandle: 'rent', target: 'area', label: 'Rent a Home' },
            { id: 'e4', source: 'welcome', sourceHandle: 'list', target: 'area', label: 'List Property' },
            { id: 'e5', source: 'area', sourceHandle: 'next', target: 'budget' },
            { id: 'e6', source: 'budget', sourceHandle: 'next', target: 'hot' },
            { id: 'e7', source: 'hot', sourceHandle: 'next', target: 'book' },
          ],
        },
      ]
      return base
    },
  },
  {
    id: 'service_business',
    name: 'Clinic & Service Booking Desk',
    tagline: 'Resolves common questions, shares hours/pricing, and sends appointment links.',
    objective: 'resolution',
    type: 'chat',
    channelsHint: ['whatsapp', 'instagram'],
    build: (customName) => {
      const base = createBlankProjectData({
        name: customName?.trim() || 'Service Booking Desk',
        type: 'chat',
        objective: 'resolution',
      })
      base.workflows = [
        {
          id: 'wf_svc_main',
          name: 'Appointment & FAQ Flow',
          triggerDescription: 'Starts on every incoming customer chat.',
          nodes: [
            { id: 'start', type: 'start', title: 'Start', x: 60, y: 180, data: {} },
            {
              id: 'welcome',
              type: 'message_buttons',
              title: 'Main Menu',
              x: 320,
              y: 160,
              data: {
                message: 'Hello! How can our team help you today?',
                buttons: [
                  { id: 'book', label: 'Book Appointment' },
                  { id: 'faq', label: 'Ask a Question' },
                ],
              },
            },
            {
              id: 'link',
              type: 'send_link',
              title: 'Send Booking Link',
              x: 620,
              y: 90,
              data: {
                message: 'Pick your preferred date and time right here:',
                linkUrl: 'https://www.cillah.dev/go/{{channel}}/consultation?thread={{thread_id}}',
              },
            },
            {
              id: 'ai',
              type: 'ai_respond',
              title: 'AI FAQ Support',
              x: 620,
              y: 250,
              data: {
                aiInstruction: 'Answer the customer question clearly and concisely.',
              },
            },
          ],
          edges: [
            { id: 'e1', source: 'start', sourceHandle: 'next', target: 'welcome' },
            { id: 'e2', source: 'welcome', sourceHandle: 'book', target: 'link', label: 'Book Appointment' },
            { id: 'e3', source: 'welcome', sourceHandle: 'faq', target: 'ai', label: 'Ask a Question' },
          ],
        },
      ]
      return base
    },
  },
]
