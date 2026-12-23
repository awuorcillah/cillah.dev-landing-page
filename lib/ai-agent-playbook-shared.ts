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
  title: string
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
    customLabel: string
    signupLabel: string
    nurtureLabel: string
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
