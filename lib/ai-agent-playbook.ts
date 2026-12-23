import type { SupabaseClient } from '@supabase/supabase-js'
import { decryptToken } from '@/lib/social-crypto'
import type { InboxMessageRecord, InboxThreadRecord } from '@/lib/social-inbox'

export type PlaybookTemplateId =
  | 'cillah_agency'
  | 'ecommerce_store'
  | 'real_estate'
  | 'service_business'

export type AiFlowStep =
  | 'new'
  | 'awaiting_service'
  | 'awaiting_business'
  | 'awaiting_offer'
  | 'awaiting_custom_confirm'
  | 'custom_link_sent'
  | 'signup_sent'
  | 'awaiting_nurture_optin'
  | 'awaiting_nurture_name'
  | 'awaiting_nurture_email'
  | 'awaiting_nurture_phone'
  | 'nurture_done'
  | 'open_chat'

export interface AiPlaybookServiceOption {
  id: string
  title: string // Max 20 chars for WhatsApp reply buttons
  description: string
  keywords: string[]
}

export interface AiPlaybookCustomFaq {
  question: string
  answer: string
}

export interface AiPlaybookConfig {
  brandName: string
  welcomeMessage: string
  serviceOptions: AiPlaybookServiceOption[]
  discoveryQuestion: string
  offerQuestion: string
  offerButtons: {
    customLabel: string // Max 20 chars
    signupLabel: string // Max 20 chars
    nurtureLabel: string // Max 20 chars
  }
  customOffer: {
    feeLabel: string
    pitchMessage: string
    yesButtonLabel: string
    questionButtonLabel: string
    linkIntroMessage: string
    bookingBaseUrl: string
  }
  signupOffer: {
    pitchMessage: string
    signupBaseUrl: string
  }
  nurtureOffer: {
    askOptInMessage: string
    yesButtonLabel: string
    noButtonLabel: string
    declinedMessage: string
    askNameMessage: string
    askEmailMessage: string
    askPhoneMessage: string
    samePhoneButtonLabel: string
    confirmationMessage: string
  }
  escalationKeywords: string[]
  useFrontEndFaqs: boolean
  customFaqs: AiPlaybookCustomFaq[]
  tools: {
    createCrmLead: boolean
    draftPreCallNotes: boolean
    roundRobinAssign: boolean
    autoLabelChats: boolean
    sendReminderPrefButtons: boolean
  }
}

export interface AiPlaybookChannels {
  whatsapp: boolean
  instagram: boolean
  facebook: boolean
  email: boolean
}

export interface AiPlaybookRecord {
  organization_slug: string
  enabled: boolean
  channels: AiPlaybookChannels
  template_id: PlaybookTemplateId
  config: AiPlaybookConfig
  updated_by?: string | null
  updated_at?: string | null
}

export interface AiFlowState {
  step?: AiFlowStep
  selectedServiceId?: string | null
  selectedServiceTitle?: string | null
  businessSummary?: string | null
  leadName?: string | null
  leadEmail?: string | null
  leadPhone?: string | null
  lastUpdatedAt?: string | null
}

export interface PresetLabelSpec {
  id: 'resolved' | 'request_human' | 'nurture' | 'hot_lead' | 'booked' | 'signed_up' | 'paid' | 'spam'
  name: string
  color: 'emerald' | 'red' | 'blue' | 'orange' | 'purple' | 'teal' | 'amber' | 'pink'
}

export const PRESET_LABEL_SPECS: Record<PresetLabelSpec['id'], PresetLabelSpec> = {
  resolved: { id: 'resolved', name: 'Resolved', color: 'emerald' },
  request_human: { id: 'request_human', name: 'Request Human', color: 'red' },
  nurture: { id: 'nurture', name: 'Nurture', color: 'blue' },
  hot_lead: { id: 'hot_lead', name: 'Hot Lead', color: 'orange' },
  booked: { id: 'booked', name: 'Booked', color: 'purple' },
  signed_up: { id: 'signed_up', name: 'Signed Up', color: 'teal' },
  paid: { id: 'paid', name: 'Paid', color: 'amber' },
  spam: { id: 'spam', name: 'Spam', color: 'pink' },
}

export const PLAYBOOK_TEMPLATES: Record<
  PlaybookTemplateId,
  {
    id: PlaybookTemplateId
    label: string
    description: string
    config: AiPlaybookConfig
  }
> = {
  cillah_agency: {
    id: 'cillah_agency',
    label: 'Cillah Agency & SaaS',
    description: 'Clean 3-service menu, custom consultation (KES 5,000), SaaS signup, and 1-question nurture.',
    config: {
      brandName: 'cillah.dev',
      welcomeMessage: 'Welcome to cillah.dev! How can I help your business grow today?',
      serviceOptions: [
        {
          id: 'svc_website',
          title: 'Websites & Payments',
          description:
            'A modern business website with online booking, M-Pesa/Card payments, and your private team workspace.',
          keywords: ['website', 'web', 'site', 'storefront', 'payment', 'mpesa', 'booking', 'app'],
        },
        {
          id: 'svc_ai_inbox',
          title: '24/7 AI Inbox Agent',
          description:
            'An AI assistant on WhatsApp, Instagram, Facebook & Email that replies in seconds, qualifies leads, books calls, or closes sales.',
          keywords: ['ai', 'agent', 'inbox', 'whatsapp', 'dm', 'bot', 'chat', 'instagram', 'facebook'],
        },
        {
          id: 'svc_automation',
          title: 'CRM & Automation',
          description:
            'A sales pipeline, unified social posting & inbox, automated follow-ups, and B2B outreach so no lead is lost.',
          keywords: ['crm', 'automation', 'operations', 'internal', 'pipeline', 'follow', 'outreach', 'marketing'],
        },
      ],
      discoveryQuestion: 'Great choice! What kind of business are you running right now?',
      offerQuestion: 'We have 2 ways to get started — which option are you leaning towards?',
      offerButtons: {
        customLabel: 'Custom Solution',
        signupLabel: 'Ready-Made Sign Up',
        nurtureLabel: 'Just Exploring',
      },
      customOffer: {
        feeLabel: 'KES 5,000',
        pitchMessage:
          'To build a custom solution tailored to your business, we start with a 1-on-1 strategy consultation (KES 5,000). Would you like me to send you a booking link?',
        yesButtonLabel: 'Yes, Send Link',
        questionButtonLabel: 'Ask a Question',
        linkIntroMessage:
          'Here is your personalized booking link — pick your preferred date and time, and complete the KES 5,000 payment securely via M-Pesa or Card:',
        bookingBaseUrl: 'https://www.cillah.dev/go/{channel}/consultation',
      },
      signupOffer: {
        pitchMessage:
          'Awesome! You can sign up and start using our ready-made features right away using this link:',
        signupBaseUrl: 'https://www.cillah.dev/go/{channel}/signup',
      },
      nurtureOffer: {
        askOptInMessage:
          "Totally fine! Would you like me to add you to our email list so you receive practical insights on how AI can solve {problem} whenever you're ready?",
        yesButtonLabel: 'Yes, Add Me',
        noButtonLabel: 'No Thanks',
        declinedMessage:
          'No problem at all! Feel free to message us anytime you have a question about websites, AI agents, or automation.',
        askNameMessage: 'Great! What is your full name?',
        askEmailMessage: 'Thanks {name}! What email address should we send the insights to?',
        askPhoneMessage:
          'Got it! Should we save this WhatsApp number ({phone}) for you, or would you prefer another phone number?',
        samePhoneButtonLabel: 'Use This Number',
        confirmationMessage:
          "You're all set, {name}! We've added you to our insights list — whenever you're ready to transform your business, just send us a message here.",
      },
      escalationKeywords: ['speak to human', 'real person', 'agent please', 'refund', 'complaint', 'angry'],
      useFrontEndFaqs: true,
      customFaqs: [],
      tools: {
        createCrmLead: true,
        draftPreCallNotes: true,
        roundRobinAssign: true,
        autoLabelChats: true,
        sendReminderPrefButtons: true,
      },
    },
  },
  ecommerce_store: {
    id: 'ecommerce_store',
    label: 'E-Commerce Store',
    description: 'Guides shoppers through products, orders, delivery info, and payment links.',
    config: {
      brandName: 'Our Store',
      welcomeMessage: 'Welcome! How can I help you shop with us today?',
      serviceOptions: [
        {
          id: 'svc_shop',
          title: 'Browse Products',
          description: 'See available items, sizes, colors, and live prices.',
          keywords: ['buy', 'price', 'stock', 'product', 'item', 'catalog'],
        },
        {
          id: 'svc_order',
          title: 'Track My Order',
          description: 'Check dispatch status, rider details, or delivery timing.',
          keywords: ['order', 'track', 'delivery', 'shipping', 'rider'],
        },
        {
          id: 'svc_wholesale',
          title: 'Bulk / Wholesale',
          description: 'Get special pricing for bulk or corporate orders.',
          keywords: ['bulk', 'wholesale', 'resell', 'corporate'],
        },
      ],
      discoveryQuestion: 'Which product or item are you looking for today?',
      offerQuestion: 'How would you like to proceed?',
      offerButtons: {
        customLabel: 'Bulk Quote Call',
        signupLabel: 'Order Online',
        nurtureLabel: 'Get Deals Email',
      },
      customOffer: {
        feeLabel: 'Free Quote Call',
        pitchMessage: 'Would you like to book a quick call with our sales team for a custom quote?',
        yesButtonLabel: 'Yes, Send Link',
        questionButtonLabel: 'Ask a Question',
        linkIntroMessage: 'Pick a time that works for you here:',
        bookingBaseUrl: 'https://www.cillah.dev/go/{channel}/consultation',
      },
      signupOffer: {
        pitchMessage: 'You can browse and complete your order securely here:',
        signupBaseUrl: 'https://www.cillah.dev/go/{channel}/signup',
      },
      nurtureOffer: {
        askOptInMessage: 'Would you like to join our VIP list for restock alerts and special offers on {problem}?',
        yesButtonLabel: 'Yes, Add Me',
        noButtonLabel: 'No Thanks',
        declinedMessage: 'No worries! Message us anytime when you are ready to shop.',
        askNameMessage: 'Great! What is your full name?',
        askEmailMessage: 'Thanks {name}! What email address should we send updates to?',
        askPhoneMessage: 'Should we save this WhatsApp number ({phone}), or another phone number?',
        samePhoneButtonLabel: 'Use This Number',
        confirmationMessage: "You're in, {name}! Watch your inbox for our latest drops and deals.",
      },
      escalationKeywords: ['refund', 'damaged', 'wrong item', 'missing order', 'human'],
      useFrontEndFaqs: false,
      customFaqs: [],
      tools: {
        createCrmLead: true,
        draftPreCallNotes: true,
        roundRobinAssign: true,
        autoLabelChats: true,
        sendReminderPrefButtons: false,
      },
    },
  },
  real_estate: {
    id: 'real_estate',
    label: 'Real Estate Agency',
    description: 'Qualifies buyers/renters, books site viewings, and assigns leads round-robin.',
    config: {
      brandName: 'Our Properties',
      welcomeMessage: 'Welcome! Are you looking to buy, rent, or list a property?',
      serviceOptions: [
        {
          id: 'svc_buy',
          title: 'Buy a Property',
          description: 'Explore apartments, villas, and land for sale.',
          keywords: ['buy', 'sale', 'purchase', 'apartment', 'villa', 'land'],
        },
        {
          id: 'svc_rent',
          title: 'Rent a Home',
          description: 'View furnished and unfurnished rentals available now.',
          keywords: ['rent', 'lease', 'let', 'furnished'],
        },
        {
          id: 'svc_list',
          title: 'List My Property',
          description: 'Have our team market and sell or let your property.',
          keywords: ['list', 'sell', 'landlord', 'owner'],
        },
      ],
      discoveryQuestion: 'Which area or neighborhood are you interested in?',
      offerQuestion: 'How would you like to move forward?',
      offerButtons: {
        customLabel: 'Book Viewing',
        signupLabel: 'Browse Listings',
        nurtureLabel: 'Property Alerts',
      },
      customOffer: {
        feeLabel: 'Private Viewing',
        pitchMessage: 'Would you like me to send you a link to schedule a viewing with an advisor?',
        yesButtonLabel: 'Yes, Send Link',
        questionButtonLabel: 'Ask a Question',
        linkIntroMessage: 'Select your preferred viewing slot here:',
        bookingBaseUrl: 'https://www.cillah.dev/go/{channel}/consultation',
      },
      signupOffer: {
        pitchMessage: 'You can browse our latest verified listings here:',
        signupBaseUrl: 'https://www.cillah.dev/go/{channel}/signup',
      },
      nurtureOffer: {
        askOptInMessage: 'Would you like new property alerts matching {problem} sent to your email?',
        yesButtonLabel: 'Yes, Add Me',
        noButtonLabel: 'No Thanks',
        declinedMessage: 'No problem! Reach out anytime you want to view a property.',
        askNameMessage: 'What is your full name?',
        askEmailMessage: 'Thanks {name}! What email address should we send matching listings to?',
        askPhoneMessage: 'Should we use this WhatsApp number ({phone}) or another number?',
        samePhoneButtonLabel: 'Use This Number',
        confirmationMessage: "Done, {name}! We'll alert you as soon as matching properties come up.",
      },
      escalationKeywords: ['lawyer', 'title deed', 'dispute', 'human', 'agent'],
      useFrontEndFaqs: false,
      customFaqs: [],
      tools: {
        createCrmLead: true,
        draftPreCallNotes: true,
        roundRobinAssign: true,
        autoLabelChats: true,
        sendReminderPrefButtons: true,
      },
    },
  },
  service_business: {
    id: 'service_business',
    label: 'Clinic / Service Business',
    description: 'Answers FAQs, captures client details, and guides prospects to book appointments.',
    config: {
      brandName: 'Our Business',
      welcomeMessage: 'Welcome! How can our team help you today?',
      serviceOptions: [
        {
          id: 'svc_book',
          title: 'Book Appointment',
          description: 'Pick a date and time for a session or consultation.',
          keywords: ['book', 'appointment', 'slot', 'visit', 'session'],
        },
        {
          id: 'svc_pricing',
          title: 'Services & Pricing',
          description: 'Learn about our packages and transparent rates.',
          keywords: ['price', 'cost', 'rate', 'service', 'package'],
        },
        {
          id: 'svc_support',
          title: 'Ask a Question',
          description: 'Get quick answers from our assistant or team.',
          keywords: ['help', 'question', 'hours', 'location', 'open'],
        },
      ],
      discoveryQuestion: 'What service or issue can we help you with?',
      offerQuestion: 'Which option works best for you right now?',
      offerButtons: {
        customLabel: 'Book Consultation',
        signupLabel: 'View Packages',
        nurtureLabel: 'Stay Updated',
      },
      customOffer: {
        feeLabel: 'Booking',
        pitchMessage: 'Would you like me to send you our online booking link to reserve a slot?',
        yesButtonLabel: 'Yes, Send Link',
        questionButtonLabel: 'Ask a Question',
        linkIntroMessage: 'You can pick your preferred slot right here:',
        bookingBaseUrl: 'https://www.cillah.dev/go/{channel}/consultation',
      },
      signupOffer: {
        pitchMessage: 'Get started quickly using this link:',
        signupBaseUrl: 'https://www.cillah.dev/go/{channel}/signup',
      },
      nurtureOffer: {
        askOptInMessage: 'Would you like helpful tips on {problem} sent to your email?',
        yesButtonLabel: 'Yes, Add Me',
        noButtonLabel: 'No Thanks',
        declinedMessage: 'No problem at all! Message us anytime you need us.',
        askNameMessage: 'What is your full name?',
        askEmailMessage: 'Thanks {name}! What email address should we send updates to?',
        askPhoneMessage: 'Should we save this WhatsApp number ({phone}), or another number?',
        samePhoneButtonLabel: 'Use This Number',
        confirmationMessage: "You're all set, {name}! We'll stay in touch with helpful tips.",
      },
      escalationKeywords: ['emergency', 'complaint', 'refund', 'speak to human', 'doctor'],
      useFrontEndFaqs: false,
      customFaqs: [],
      tools: {
        createCrmLead: true,
        draftPreCallNotes: true,
        roundRobinAssign: true,
        autoLabelChats: true,
        sendReminderPrefButtons: true,
      },
    },
  },
}

export function getDefaultPlaybook(orgSlug: string): AiPlaybookRecord {
  const cleanOrg = String(orgSlug || 'cillah-dev').toLowerCase().trim()
  const tplId: PlaybookTemplateId =
    cleanOrg === 'cillah-dev' ? 'cillah_agency' : 'service_business'
  const tpl = PLAYBOOK_TEMPLATES[tplId]
  return {
    organization_slug: cleanOrg,
    enabled: false,
    channels: {
      whatsapp: true,
      instagram: false,
      facebook: false,
      email: false,
    },
    template_id: tplId,
    config: JSON.parse(JSON.stringify(tpl.config)) as AiPlaybookConfig,
  }
}

export function mergePlaybookConfig(
  base: AiPlaybookConfig,
  override?: Partial<AiPlaybookConfig> | null
): AiPlaybookConfig {
  if (!override || typeof override !== 'object') return base
  return {
    ...base,
    ...override,
    serviceOptions:
      Array.isArray(override.serviceOptions) && override.serviceOptions.length > 0
        ? override.serviceOptions.slice(0, 3).map((s, idx) => ({
            id: String(s?.id || `svc_${idx + 1}`).trim(),
            title: String(s?.title || base.serviceOptions[idx]?.title || `Option ${idx + 1}`)
              .trim()
              .slice(0, 20),
            description: String(s?.description || '').trim(),
            keywords: Array.isArray(s?.keywords)
              ? s.keywords.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean)
              : [],
          }))
        : base.serviceOptions,
    offerButtons: {
      ...base.offerButtons,
      ...(override.offerButtons || {}),
    },
    customOffer: {
      ...base.customOffer,
      ...(override.customOffer || {}),
    },
    signupOffer: {
      ...base.signupOffer,
      ...(override.signupOffer || {}),
    },
    nurtureOffer: {
      ...base.nurtureOffer,
      ...(override.nurtureOffer || {}),
    },
    escalationKeywords: Array.isArray(override.escalationKeywords)
      ? override.escalationKeywords.map((k) => String(k || '').trim()).filter(Boolean)
      : base.escalationKeywords,
    customFaqs: Array.isArray(override.customFaqs)
      ? override.customFaqs
          .filter((f) => f && f.question && f.answer)
          .map((f) => ({ question: String(f.question).trim(), answer: String(f.answer).trim() }))
      : base.customFaqs,
    tools: {
      ...base.tools,
      ...(override.tools || {}),
    },
  }
}

export async function getOrgPlaybook(
  db: SupabaseClient,
  orgSlug: string
): Promise<AiPlaybookRecord> {
  const cleanOrg = String(orgSlug || 'cillah-dev').toLowerCase().trim()
  const fallback = getDefaultPlaybook(cleanOrg)

  try {
    const { data, error } = await db
      .from('marketing_ai_playbooks')
      .select('*')
      .eq('organization_slug', cleanOrg)
      .maybeSingle()

    if (error || !data) return fallback

    const tplId = (
      data.template_id && data.template_id in PLAYBOOK_TEMPLATES
        ? data.template_id
        : fallback.template_id
    ) as PlaybookTemplateId
    const tplBase = PLAYBOOK_TEMPLATES[tplId].config
    const rawChannels = (data.channels || {}) as Partial<AiPlaybookChannels>

    return {
      organization_slug: cleanOrg,
      enabled: Boolean(data.enabled),
      channels: {
        whatsapp: rawChannels.whatsapp !== false,
        instagram: Boolean(rawChannels.instagram),
        facebook: Boolean(rawChannels.facebook),
        email: Boolean(rawChannels.email),
      },
      template_id: tplId,
      config: mergePlaybookConfig(tplBase, data.config as Partial<AiPlaybookConfig>),
      updated_by: data.updated_by || null,
      updated_at: data.updated_at || null,
    }
  } catch (err) {
    console.warn('[AI Playbook] Load warning, using defaults:', err)
    return fallback
  }
}

/**
 * Resolves the organization's own encrypted OpenAI API key (BYOK).
 * Falls back to platform process.env.OPENAI_API_KEY strictly for `cillah-dev`.
 */
export async function getOrgOpenAiConfig(
  db: SupabaseClient,
  orgSlug: string
): Promise<{
  apiKey: string | null
  model: string
  source: 'org_byok' | 'platform_env' | 'none'
}> {
  const cleanOrg = String(orgSlug || 'cillah-dev').toLowerCase().trim()

  try {
    const { data } = await db
      .from('marketing_org_ai_settings')
      .select('openai_api_key_enc, model_name')
      .eq('organization_slug', cleanOrg)
      .maybeSingle()

    const model = String(data?.model_name || process.env.OPENAI_MODEL || 'gpt-4o-mini').trim()
    if (data?.openai_api_key_enc) {
      const decrypted = decryptToken(String(data.openai_api_key_enc))
      if (decrypted && decrypted.trim()) {
        return { apiKey: decrypted.trim(), model, source: 'org_byok' }
      }
    }

    if (cleanOrg === 'cillah-dev' && process.env.OPENAI_API_KEY?.trim()) {
      return {
        apiKey: process.env.OPENAI_API_KEY.trim(),
        model,
        source: 'platform_env',
      }
    }

    return { apiKey: null, model, source: 'none' }
  } catch {
    if (cleanOrg === 'cillah-dev' && process.env.OPENAI_API_KEY?.trim()) {
      return {
        apiKey: process.env.OPENAI_API_KEY.trim(),
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        source: 'platform_env',
      }
    }
    return { apiKey: null, model: 'gpt-4o-mini', source: 'none' }
  }
}

/**
 * Picks the active sales rep in the organization who has waited longest since their last lead
 * (`staff_members.last_assigned_at ASC NULLS FIRST`) and stamps `last_assigned_at = now()`.
 * For `cillah-dev`, currently routes to Atulah until more sales reps are added.
 */
export async function assignNextSalesRepRoundRobin(
  db: SupabaseClient,
  orgSlug: string
): Promise<{ id: string | null; email: string; fullName: string; orgId: string | null }> {
  const cleanOrg = String(orgSlug || 'cillah-dev').toLowerCase().trim()
  const nowIso = new Date().toISOString()

  try {
    const { data: orgRow } = await db
      .from('organizations')
      .select('id')
      .eq('slug', cleanOrg)
      .maybeSingle()

    const orgId: string | null = orgRow?.id || (cleanOrg === 'cillah-dev' ? 'a1b2c3d4-e5f6-7890-abcd-222222222222' : null)

    if (orgId) {
      const { data: rep } = await db
        .from('staff_members')
        .select('id, email, full_name, last_assigned_at')
        .eq('org_id', orgId)
        .eq('is_active', true)
        .ilike('role', '%sales%')
        .order('last_assigned_at', { ascending: true, nullsFirst: true })
        .limit(1)
        .maybeSingle()

      if (rep?.email) {
        await db
          .from('staff_members')
          .update({ last_assigned_at: nowIso, updated_at: nowIso })
          .eq('id', rep.id)

        return {
          id: rep.id,
          email: String(rep.email),
          fullName: String(rep.full_name || rep.email.split('@')[0]),
          orgId,
        }
      }
    }
  } catch (err) {
    console.warn('[Round-Robin] Lookup warning:', err)
  }

  return {
    id: null,
    email: 'atulah@cillah.dev',
    fullName: 'Atulah',
    orgId: cleanOrg === 'cillah-dev' ? 'a1b2c3d4-e5f6-7890-abcd-222222222222' : null,
  }
}

/**
 * Generates concise 4-5 bullet pre-call notes for the assigned sales rep from the chat transcript.
 * Falls back cleanly to a structured summary if no OpenAI API key is configured.
 */
export async function draftSalesPreCallNotes(params: {
  db: SupabaseClient
  orgSlug: string
  contactName: string
  businessSummary?: string | null
  selectedService?: string | null
  recentMessages: InboxMessageRecord[]
}): Promise<string> {
  const { db, orgSlug, contactName, businessSummary, selectedService, recentMessages } = params
  const transcript = recentMessages
    .slice(-16)
    .map((m) => `${m.direction === 'inbound' ? contactName || 'Client' : m.sender_name}: ${m.body}`)
    .join('\n')

  if (!transcript.trim()) {
    return [
      `• Contact: ${contactName}`,
      selectedService ? `• Service Interest: ${selectedService}` : null,
      businessSummary ? `• Business: ${businessSummary}` : null,
    ]
      .filter(Boolean)
      .join('\n')
  }

  const openaiCfg = await getOrgOpenAiConfig(db, orgSlug)
  if (openaiCfg.apiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiCfg.apiKey}`,
        },
        body: JSON.stringify({
          model: openaiCfg.model,
          temperature: 0.2,
          max_tokens: 280,
          messages: [
            {
              role: 'system',
              content:
                'Summarize this WhatsApp sales conversation into 4 to 5 concise bullet points so the sales rep is fully prepared before jumping on a call. Include: Business type, Service interest, Key problem/goal, Timeline or urgency, and Suggested talking point. Plain text bullets only starting with "• ".',
            },
            {
              role: 'user',
              content: `Contact: ${contactName}\nSelected service: ${selectedService || 'N/A'}\nBusiness summary: ${businessSummary || 'N/A'}\n\nTranscript:\n${transcript}`,
            },
          ],
        }),
      })
      const json = await res.json().catch(() => ({}))
      const drafted = String(json?.choices?.[0]?.message?.content || '').trim()
      if (drafted) return drafted
    } catch (err) {
      console.warn('[AI Pre-Call Notes] OpenAI fallback:', err)
    }
  }

  const clientLines = recentMessages
    .filter((m) => m.direction === 'inbound')
    .slice(-4)
    .map((m) => m.body.trim())
    .filter(Boolean)
  return [
    `• Contact: ${contactName}`,
    selectedService ? `• Service Interest: ${selectedService}` : null,
    businessSummary ? `• Business: ${businessSummary}` : null,
    clientLines.length > 0 ? `• Recent Messages: ${clientLines.join(' | ').slice(0, 320)}` : null,
  ]
    .filter(Boolean)
    .join('\n')
}

/**
 * Adds or removes preset/custom chat labels inside `marketing_inbox_threads.metadata.chat_labels`
 * while keeping `handler_mode` intact (stays `'ai'` unless `setHandlerMode` is passed).
 */
export async function applyChatLabelsToThread(
  db: SupabaseClient,
  threadId: string,
  labelIdsToAdd: PresetLabelSpec['id'][],
  options?: {
    setHandlerMode?: 'ai' | 'request_human' | 'human'
    humanRequestedReason?: string | null
    extraMeta?: Record<string, any>
  }
): Promise<InboxThreadRecord | null> {
  const { data: existing } = await db
    .from('marketing_inbox_threads')
    .select('*')
    .eq('id', threadId)
    .maybeSingle()

  if (!existing) return null

  const prevMeta = ((existing.metadata || {}) as Record<string, any>)
  const existingLabels: Array<{ id: string; name: string; color: string }> = Array.isArray(
    prevMeta.chat_labels
  )
    ? [...prevMeta.chat_labels]
    : []
  const byId = new Map<string, { id: string; name: string; color: string }>()
  for (const item of existingLabels) {
    if (item?.id && item?.name) {
      byId.set(String(item.id), {
        id: String(item.id),
        name: String(item.name),
        color: String(item.color || 'blue'),
      })
    }
  }
  for (const presetId of labelIdsToAdd) {
    const spec = PRESET_LABEL_SPECS[presetId]
    if (spec) {
      byId.set(spec.id, { id: spec.id, name: spec.name, color: spec.color })
    }
  }

  const nextMeta: Record<string, any> = {
    ...prevMeta,
    ...(options?.extraMeta || {}),
    chat_labels: Array.from(byId.values()),
    handler_mode: options?.setHandlerMode || prevMeta.handler_mode || 'ai',
  }

  if (options?.setHandlerMode === 'request_human') {
    nextMeta.assigned_to_name = null
    nextMeta.human_requested_reason =
      options.humanRequestedReason || prevMeta.human_requested_reason || 'Requested human agent.'
  }

  const updatePayload: Record<string, any> = {
    metadata: nextMeta,
    updated_at: new Date().toISOString(),
  }
  if (options?.setHandlerMode === 'request_human') {
    updatePayload.assigned_to_email = null
  }

  const { data: updated } = await db
    .from('marketing_inbox_threads')
    .update(updatePayload)
    .eq('id', threadId)
    .select('*')
    .single()

  return (updated as InboxThreadRecord) || null
}

/**
 * Saves or upgrades a Nurture lead in `sales_leads` (stage: 'nurture') with Round-Robin assignment.
 */
export async function upsertNurtureLeadToCrm(params: {
  db: SupabaseClient
  orgSlug: string
  fullName: string
  email: string
  phone: string
  businessSummary?: string | null
  selectedService?: string | null
  source?: string
  roundRobin?: boolean
  notes?: string
}): Promise<{ leadId: string | null; assignedRepName: string; assignedRepEmail: string }> {
  const { db, orgSlug, fullName, email, phone, businessSummary, selectedService, notes } = params
  const cleanEmail = email.toLowerCase().trim()
  const nowIso = new Date().toISOString()

  const rep =
    params.roundRobin !== false
      ? await assignNextSalesRepRoundRobin(db, orgSlug)
      : { id: null, email: 'atulah@cillah.dev', fullName: 'Atulah', orgId: null }

  const noteBody = [
    `Source: WhatsApp AI Agent (Nurture Opt-In)`,
    selectedService ? `Service Interest: ${selectedService}` : null,
    businessSummary ? `Business / Bottleneck: ${businessSummary}` : null,
    notes || null,
  ]
    .filter(Boolean)
    .join('\n')

  try {
    const { data: existingLead } = await db
      .from('sales_leads')
      .select('id, stage, company_name, phone_number, full_name')
      .ilike('email', cleanEmail)
      .neq('stage', 'trash')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    let leadId: string | null = null
    if (existingLead?.id) {
      await db
        .from('sales_leads')
        .update({
          full_name: fullName || existingLead.full_name,
          phone_number: phone || existingLead.phone_number,
          company_name: businessSummary || existingLead.company_name,
          last_interaction_at: nowIso,
          updated_at: nowIso,
        })
        .eq('id', existingLead.id)
      leadId = existingLead.id
    } else {
      const { data: inserted } = await db
        .from('sales_leads')
        .insert({
          full_name: fullName,
          email: cleanEmail,
          phone_number: phone,
          company_name: businessSummary || null,
          source: params.source || 'whatsapp_ai',
          stage: 'nurture',
          assigned_agent_email: rep.email,
          assigned_agent_id: rep.id,
          is_qualified: false,
          estimated_value: 0,
          initial_note: noteBody,
          followup_status: 'active',
          followup_title: 'Nurture: AI Insights Email List',
          last_interaction_at: nowIso,
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select('id')
        .single()
      leadId = inserted?.id || null
    }

    if (leadId) {
      await db.from('lead_notes').insert({
        lead_id: leadId,
        author_email: rep.email,
        author_name: 'WhatsApp AI Agent',
        source: params.source || 'whatsapp_ai',
        note_text: noteBody,
      })
    }

    return { leadId, assignedRepName: rep.fullName, assignedRepEmail: rep.email }
  } catch (err) {
    console.error('[AI Playbook] Nurture lead upsert error:', err)
    return { leadId: null, assignedRepName: rep.fullName, assignedRepEmail: rep.email }
  }
}

/**
 * Resolves per-org decrypted WhatsApp Cloud API credentials for sending interactive messages.
 */
export async function resolveOrgWhatsAppCredentials(
  db: SupabaseClient,
  orgSlug: string,
  preferredPhoneNumberId?: string | null
): Promise<{ phoneNumberId: string | null; accessToken: string | null; accountName: string }> {
  try {
    const { data: rows } = await db
      .from('marketing_social_connections')
      .select('account_id, account_name, access_token_enc, metadata')
      .eq('organization_slug', orgSlug)
      .eq('provider', 'whatsapp')
      .eq('status', 'connected')
      .order('updated_at', { ascending: false })

    const list = Array.isArray(rows) ? rows : []
    const preferred = preferredPhoneNumberId
      ? list.find(
          (r: any) =>
            String(r?.metadata?.phone_number_id || '').trim() === preferredPhoneNumberId ||
            String(r?.account_id || '').trim() === preferredPhoneNumberId
        )
      : undefined
    const chosen = preferred || list[0]

    if (chosen) {
      const phoneId =
        String(chosen?.metadata?.phone_number_id || chosen?.account_id || '').trim() || null
      const token = chosen?.access_token_enc
        ? decryptToken(String(chosen.access_token_enc))
        : process.env.WHATSAPP_ACCESS_TOKEN || null
      return {
        phoneNumberId: phoneId || process.env.WHATSAPP_PHONE_NUMBER_ID || null,
        accessToken: token ? token.trim() : null,
        accountName: String(chosen.account_name || 'WhatsApp Business'),
      }
    }
  } catch (err) {
    console.warn('[AI Playbook] WhatsApp creds lookup warning:', err)
  }

  return {
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || null,
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN || null,
    accountName: 'WhatsApp Business',
  }
}
