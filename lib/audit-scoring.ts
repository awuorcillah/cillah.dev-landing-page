import type { OnboardingDepartmentId } from '@/lib/onboarding-plans'

export type AuditBudgetTier = 'exploring' | 'starter_saas' | 'growth_custom' | 'enterprise'
export type AuditTeamSize = 'solo' | 'small_2_10' | 'growing_11_50' | 'enterprise_50_plus'
export type AuditBottleneckId =
  | 'slow_lead_followup'
  | 'messy_socials_chats'
  | 'manual_invoicing'
  | 'custom_ai_system'

export interface AuditSubmissionInput {
  industry: string
  teamSize: AuditTeamSize
  bottlenecks: AuditBottleneckId[]
  budgetTier: AuditBudgetTier
  fullName: string
  email: string
  phonePrefix?: string
  phone?: string
  companyName?: string
  website?: string
  primaryGoal?: string
  sourceChannel?: string
}

export type AuditQualificationTier = 'hot' | 'warm' | 'nurture'

export interface AuditEvaluationResult {
  score: number
  tier: AuditQualificationTier
  tierLabel: string
  isQualified: boolean
  estimatedValueKes: number
  hoursSavedPerWeek: number
  recommendedDepartments: OnboardingDepartmentId[]
  recommendedPath: 'consultation' | 'signup' | 'nurture'
  headline: string
  summary: string
  findings: string[]
  recommendedInvestmentLabel: string
}

export const AUDIT_INDUSTRIES = [
  { id: 'real_estate', label: 'Real Estate & Property', icon: '🏢' },
  { id: 'healthcare', label: 'Healthcare & Clinics', icon: '🩺' },
  { id: 'ecommerce', label: 'E-commerce & Retail', icon: '🛍️' },
  { id: 'agency_b2b', label: 'Agency / Consulting / B2B', icon: '💼' },
  { id: 'hospitality', label: 'Hospitality & Events', icon: '✨' },
  { id: 'other', label: 'Other Growing Business', icon: '🚀' },
] as const

export const AUDIT_TEAM_SIZES: Array<{
  id: AuditTeamSize
  label: string
  subtitle: string
}> = [
  { id: 'solo', label: 'Solo Founder', subtitle: 'Just me wearing every hat' },
  { id: 'small_2_10', label: '2 – 10 Team Members', subtitle: 'Growing team ready to systemize' },
  { id: 'growing_11_50', label: '11 – 50 Team Members', subtitle: 'Multi-department operations' },
  { id: 'enterprise_50_plus', label: '50+ Enterprise', subtitle: 'High volume & custom integrations' },
]

export const AUDIT_BOTTLENECKS: Array<{
  id: AuditBottleneckId
  label: string
  subtitle: string
  mapsToDept?: OnboardingDepartmentId
}> = [
  {
    id: 'slow_lead_followup',
    label: 'No Central CRM to Nurture & Follow Up Leads',
    subtitle:
      'No follow-up reminders — customer data is scattered across different channel inboxes, making it hard to follow up and resell',
    mapsToDept: 'sales',
  },
  {
    id: 'messy_socials_chats',
    label: 'Inconsistent Socials, Comments & DMs',
    subtitle: 'Posting manually across platforms & replying late to IG/FB/WhatsApp chats',
    mapsToDept: 'marketing',
  },
  {
    id: 'manual_invoicing',
    label: 'Manual Invoicing & Chasing M-Pesa/Card',
    subtitle: 'Wasting hours creating invoices, tracking payments & reconciling revenue',
    mapsToDept: 'finance',
  },
  {
    id: 'custom_ai_system',
    label: 'Need a Custom AI Agent / Bespoke Software',
    subtitle: 'Want tailored AI workflows, dedicated hosting, or custom system integrations',
  },
]

export const AUDIT_BUDGET_TIERS: Array<{
  id: AuditBudgetTier
  label: string
  subtitle: string
}> = [
  {
    id: 'exploring',
    label: 'Just Exploring (Under KES 15,000 / mo)',
    subtitle: 'Learning what AI automation can do before investing',
  },
  {
    id: 'starter_saas',
    label: 'Ready to Automate (KES 15,000 – 40,000 / mo)',
    subtitle: 'Looking for ready-to-launch Sales, Marketing, or Finance software',
  },
  {
    id: 'growth_custom',
    label: 'Scaling Fast / Custom Build (KES 50,000 – 150,000+)',
    subtitle: 'Want a custom roadmap, AI agents & full team rollout',
  },
  {
    id: 'enterprise',
    label: 'Enterprise Transformation (KES 200,000+)',
    subtitle: 'Dedicated architecture, custom integrations & priority support',
  },
]

export function evaluateAuditSubmission(input: AuditSubmissionInput): AuditEvaluationResult {
  let score = 20

  // 1. Budget readiness (strongest qualification signal)
  if (input.budgetTier === 'enterprise') score += 45
  else if (input.budgetTier === 'growth_custom') score += 40
  else if (input.budgetTier === 'starter_saas') score += 30
  else score += 5

  // 2. Team size
  if (input.teamSize === 'enterprise_50_plus') score += 20
  else if (input.teamSize === 'growing_11_50') score += 18
  else if (input.teamSize === 'small_2_10') score += 14
  else score += 6

  // 3. Pain clarity & breadth
  const bottleneckCount = input.bottlenecks.length
  score += Math.min(15, bottleneckCount * 5)
  if (input.bottlenecks.includes('custom_ai_system')) score += 5

  score = Math.max(15, Math.min(98, score))

  // Map bottlenecks -> recommended departments
  const deptSet = new Set<OnboardingDepartmentId>()
  for (const b of input.bottlenecks) {
    if (b === 'slow_lead_followup') deptSet.add('sales')
    if (b === 'messy_socials_chats') deptSet.add('marketing')
    if (b === 'manual_invoicing') deptSet.add('finance')
  }
  if (deptSet.size === 0) {
    deptSet.add('sales')
    deptSet.add('marketing')
  }
  const recommendedDepartments = Array.from(deptSet)

  // Estimate weekly hours saved
  const baseHours =
    input.teamSize === 'enterprise_50_plus'
      ? 24
      : input.teamSize === 'growing_11_50'
      ? 16
      : input.teamSize === 'small_2_10'
      ? 11
      : 7
  const hoursSavedPerWeek = baseHours + Math.min(12, bottleneckCount * 3)

  // Tailored diagnostic findings
  const findings: string[] = []
  if (input.bottlenecks.includes('slow_lead_followup')) {
    findings.push(
      'Without a central CRM to nurture leads with automatic follow-up reminders, prospects go cold across scattered WhatsApp, Instagram, LinkedIn, and email inboxes. Bringing all customer data into one place makes it far easier to follow up on time, close more deals, and resell to existing customers.'
    )
  }
  if (input.bottlenecks.includes('messy_socials_chats')) {
    findings.push(
      'Switching between Instagram, Facebook, TikTok, YouTube & WhatsApp costs 10+ hours/week. One Marketing Hub with AI-first inbox & auto human-handoff captures every inquiry 24/7.'
    )
  }
  if (input.bottlenecks.includes('manual_invoicing')) {
    findings.push(
      'Manual invoicing delays cash collection. Automated M-Pesa Express & Paystack payment links cut invoice settlement time from days to minutes.'
    )
  }
  if (input.bottlenecks.includes('custom_ai_system')) {
    findings.push(
      'Your operational scope qualifies for a tailored AI architecture roadmap — mapping out exact ROI, integrations, and phased rollout before you build.'
    )
  }
  if (findings.length === 0) {
    findings.push(
      'Connecting your lead capture, content distribution, and billing into one workspace creates an instant compounding growth loop.'
    )
  }

  // Qualification tier & smart routing
  if (
    input.budgetTier === 'enterprise' ||
    input.budgetTier === 'growth_custom' ||
    (input.budgetTier === 'starter_saas' && input.bottlenecks.includes('custom_ai_system'))
  ) {
    const estimatedValueKes =
      input.budgetTier === 'enterprise'
        ? 300000
        : input.budgetTier === 'growth_custom'
        ? 120000
        : 40000
    return {
      score,
      tier: 'hot',
      tierLabel: 'Priority Qualified',
      isQualified: true,
      estimatedValueKes,
      hoursSavedPerWeek,
      recommendedDepartments,
      recommendedPath: 'consultation',
      headline: `High-Impact Fit — Save ~${hoursSavedPerWeek} hrs/week with Automated AI Operations`,
      summary:
        'Your business is in the exact sweet spot for a 1-on-1 AI Architecture & Strategy Call with Cillah. Walk away with a clear implementation blueprint and exact ROI projection.',
      findings,
      recommendedInvestmentLabel:
        input.budgetTier === 'enterprise'
          ? 'KES 200,000+ Custom Build or KES 40,000/mo All-in-One Workspace'
          : 'KES 40,000/mo All-in-One Workspace or Custom AI Build',
    }
  }

  if (input.budgetTier === 'starter_saas') {
    const estimatedValueKes =
      recommendedDepartments.length === 3
        ? 40000
        : recommendedDepartments.includes('marketing')
        ? 20000
        : 15000
    return {
      score,
      tier: 'warm',
      tierLabel: 'Qualified — Ready to Launch',
      isQualified: true,
      estimatedValueKes,
      hoursSavedPerWeek,
      recommendedDepartments,
      recommendedPath: 'signup',
      headline: `Strong Automation Fit — Launch Your Workspace in 3 Minutes`,
      summary:
        'You do not need a long custom build to start saving hours this week. You can activate your isolated Sales, Marketing, or Finance workspace immediately — or book a 1-on-1 strategy call first.',
      findings,
      recommendedInvestmentLabel: `KES ${estimatedValueKes.toLocaleString('en-US')} / month (Modular Self-Serve)`,
    }
  }

  // Nurture tier (under budget / exploring — protects Cillah's 1-on-1 calendar!)
  return {
    score,
    tier: 'nurture',
    tierLabel: 'Early Stage / Explorer',
    isQualified: false,
    estimatedValueKes: 5000,
    hoursSavedPerWeek,
    recommendedDepartments,
    recommendedPath: 'nurture',
    headline: `Great Starting Point — Build Your AI Foundation Step by Step`,
    summary:
      'You are in the discovery phase — explore our real Kenyan AI automation case studies and guides first so you know the exact ROI before investing in software or custom builds.',
    findings,
    recommendedInvestmentLabel: 'Free Case Studies & Guides → Upgrade anytime from KES 15,000/mo',
  }
}
