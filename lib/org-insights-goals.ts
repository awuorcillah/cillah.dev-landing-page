export type OrgGoalPresetId =
  | 'saas_agency'
  | 'real_estate'
  | 'healthcare'
  | 'b2b_advisory'
  | 'ecommerce'
  | 'custom'

export interface OrgInsightsGoals {
  preset: OrgGoalPresetId
  primaryGoalLabel: string
  primaryGoalSublabel: string
  secondaryGoalLabel: string
  secondaryGoalSublabel: string
  wonLabel: string
}

export const ORG_GOAL_PRESETS: Record<
  Exclude<OrgGoalPresetId, 'custom'>,
  { name: string; description: string; goals: OrgInsightsGoals }
> = {
  saas_agency: {
    name: 'SaaS & Agency',
    description: 'Tracks Signups (ready-made SaaS) + Booked Consultations (custom builds)',
    goals: {
      preset: 'saas_agency',
      primaryGoalLabel: 'Booked Consultations',
      primaryGoalSublabel: 'Custom systems & websites',
      secondaryGoalLabel: 'Signups',
      secondaryGoalSublabel: 'Ready-made SaaS plans',
      wonLabel: 'won deals',
    },
  },
  real_estate: {
    name: 'Real Estate',
    description: 'Tracks Property Leads + Booked Viewings',
    goals: {
      preset: 'real_estate',
      primaryGoalLabel: 'Booked Viewings',
      primaryGoalSublabel: 'Scheduled property visits',
      secondaryGoalLabel: 'Property Leads',
      secondaryGoalSublabel: 'Buyer & tenant inquiries',
      wonLabel: 'closed sales',
    },
  },
  healthcare: {
    name: 'Healthcare',
    description: 'Tracks Patient Inquiries + Booked Appointments',
    goals: {
      preset: 'healthcare',
      primaryGoalLabel: 'Booked Appointments',
      primaryGoalSublabel: 'Confirmed patient visits',
      secondaryGoalLabel: 'Patient Inquiries',
      secondaryGoalSublabel: 'New patient requests',
      wonLabel: 'completed visits',
    },
  },
  b2b_advisory: {
    name: 'B2B Advisory',
    description: 'Tracks Inbound Leads + Booked Calls',
    goals: {
      preset: 'b2b_advisory',
      primaryGoalLabel: 'Booked Calls',
      primaryGoalSublabel: 'Decision-maker calls',
      secondaryGoalLabel: 'Inbound Leads',
      secondaryGoalSublabel: 'Qualified CRM leads',
      wonLabel: 'won deals',
    },
  },
  ecommerce: {
    name: 'E-commerce',
    description: 'Tracks Store Leads + Orders & Sales',
    goals: {
      preset: 'ecommerce',
      primaryGoalLabel: 'Orders & Sales',
      primaryGoalSublabel: 'Completed purchases',
      secondaryGoalLabel: 'Store Leads',
      secondaryGoalSublabel: 'Product inquiries & clicks',
      wonLabel: 'completed orders',
    },
  },
}

export function getDefaultOrgInsightsGoals(orgSlug?: string | null): OrgInsightsGoals {
  const s = (orgSlug || '').toLowerCase().trim()
  if (s === 'cillah-dev' || s.includes('cillah')) {
    return { ...ORG_GOAL_PRESETS.saas_agency.goals }
  }
  if (
    s === 'rosy-realtors' ||
    s === 'stage-properties' ||
    s.includes('realt') ||
    s.includes('propert') ||
    s.includes('estate')
  ) {
    return { ...ORG_GOAL_PRESETS.real_estate.goals }
  }
  if (
    s === 'chetu-healthcare' ||
    s.includes('health') ||
    s.includes('clinic') ||
    s.includes('med')
  ) {
    return { ...ORG_GOAL_PRESETS.healthcare.goals }
  }
  return { ...ORG_GOAL_PRESETS.b2b_advisory.goals }
}

export function sanitizeOrgInsightsGoals(
  raw: unknown,
  orgSlug?: string | null
): OrgInsightsGoals {
  const fallback = getDefaultOrgInsightsGoals(orgSlug)
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback
  }
  const obj = raw as Record<string, unknown>
  const cleanText = (v: unknown, def: string, max = 50) =>
    typeof v === 'string' && v.trim().length > 0 ? v.trim().slice(0, max) : def

  const validPresets: OrgGoalPresetId[] = [
    'saas_agency',
    'real_estate',
    'healthcare',
    'b2b_advisory',
    'ecommerce',
    'custom',
  ]
  const rawPreset = String(obj.preset || '').trim() as OrgGoalPresetId
  const preset: OrgGoalPresetId = validPresets.includes(rawPreset)
    ? rawPreset
    : fallback.preset

  return {
    preset,
    primaryGoalLabel: cleanText(obj.primaryGoalLabel, fallback.primaryGoalLabel, 48),
    primaryGoalSublabel: cleanText(obj.primaryGoalSublabel, fallback.primaryGoalSublabel, 72),
    secondaryGoalLabel: cleanText(obj.secondaryGoalLabel, fallback.secondaryGoalLabel, 48),
    secondaryGoalSublabel: cleanText(obj.secondaryGoalSublabel, fallback.secondaryGoalSublabel, 72),
    wonLabel: cleanText(obj.wonLabel, fallback.wonLabel, 32),
  }
}
