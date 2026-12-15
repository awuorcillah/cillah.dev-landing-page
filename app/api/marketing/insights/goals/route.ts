import { NextRequest, NextResponse } from 'next/server'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import {
  getDefaultOrgInsightsGoals,
  sanitizeOrgInsightsGoals,
} from '@/lib/org-insights-goals'

export async function GET(request: NextRequest) {
  const orgSlug = (request.nextUrl.searchParams.get('org') || 'cillah-dev')
    .toLowerCase()
    .trim()

  const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
  if (!context) {
    return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
  }

  const db = getServiceRoleClient() || supabase
  let goals = getDefaultOrgInsightsGoals(orgSlug)
  let persistedInDb = false

  try {
    const { data, error: fetchErr } = await db
      .from('marketing_org_ai_settings')
      .select('insights_goals')
      .eq('organization_slug', orgSlug)
      .maybeSingle()

    if (!fetchErr) {
      persistedInDb = true
      if (data?.insights_goals) {
        goals = sanitizeOrgInsightsGoals(data.insights_goals, orgSlug)
      }
    }
  } catch {
    // Graceful fallback when insights_goals column is not yet migrated
  }

  return NextResponse.json({ goals, persistedInDb })
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}))
    const orgSlug = String(body.organization_slug || 'cillah-dev')
      .toLowerCase()
      .trim()

    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    if (!context.permissions.canPublishDirectly && !context.permissions.canManageRoles) {
      return NextResponse.json(
        { error: 'Only Admins and Publishers can update organization Insights goals.' },
        { status: 403 }
      )
    }

    const goals = sanitizeOrgInsightsGoals(body.goals, orgSlug)
    const db = getServiceRoleClient() || supabase

    let persistedInDb = false
    try {
      const nowIso = new Date().toISOString()
      const { error: upsertErr } = await db
        .from('marketing_org_ai_settings')
        .upsert(
          {
            organization_slug: orgSlug,
            insights_goals: goals,
            updated_by: context.email,
            updated_at: nowIso,
          },
          { onConflict: 'organization_slug' }
        )

      if (!upsertErr) {
        persistedInDb = true
      }
    } catch {
      persistedInDb = false
    }

    return NextResponse.json({ goals, persistedInDb })
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Failed to save organization goals.' },
      { status: 500 }
    )
  }
}
