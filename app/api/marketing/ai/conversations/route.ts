import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'

const createConvSchema = z.object({
  organization_slug: z.string().trim().min(1).default('cillah-dev'),
  title: z.string().trim().min(1).max(120).optional(),
})

const patchSchema = z.object({
  organization_slug: z.string().trim().min(1).default('cillah-dev'),
  message_id: z.string().uuid().optional(),
  conversation_id: z.string().uuid().optional(),
  title: z.string().trim().min(1).max(120).optional(),
})

export async function GET(request: NextRequest) {
  try {
    const orgSlug = (request.nextUrl.searchParams.get('org') || 'cillah-dev').toLowerCase().trim()
    const conversationId = request.nextUrl.searchParams.get('conversationId')

    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const db = getServiceRoleClient() || supabase
    const { data: conversations, error: convErr } = await db
      .from('marketing_ai_conversations')
      .select('id, organization_slug, user_id, title, created_at, updated_at')
      .eq('organization_slug', orgSlug)
      .eq('user_id', context.userId)
      .order('updated_at', { ascending: false })
      .limit(50)

    if (convErr) {
      return NextResponse.json({ error: convErr.message }, { status: 500 })
    }

    let messages: any[] = []
    if (conversationId) {
      const owned = (conversations || []).find((c: any) => c.id === conversationId)
      if (owned) {
        const { data: msgRows, error: msgErr } = await db
          .from('marketing_ai_messages')
          .select('id, conversation_id, role, content, draft_payload, applied_at, created_at')
          .eq('conversation_id', conversationId)
          .eq('user_id', context.userId)
          .order('created_at', { ascending: true })
          .limit(200)
        if (msgErr) {
          return NextResponse.json({ error: msgErr.message }, { status: 500 })
        }
        messages = msgRows || []
      }
    }

    return NextResponse.json({
      conversations: conversations || [],
      messages,
    })
  } catch (err: any) {
    console.error('[Marketing AI Conversations GET Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to load AI chat history.' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json()
    const parsed = createConvSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid conversation payload.' }, { status: 400 })
    }

    const orgSlug = parsed.data.organization_slug.toLowerCase().trim()
    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const db = getServiceRoleClient() || supabase
    const nowIso = new Date().toISOString()
    const { data, error: insErr } = await db
      .from('marketing_ai_conversations')
      .insert({
        organization_slug: orgSlug,
        user_id: context.userId,
        user_email: context.email,
        title: parsed.data.title || 'New Marketing Idea',
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('id, organization_slug, user_id, title, created_at, updated_at')
      .single()

    if (insErr) {
      return NextResponse.json({ error: insErr.message }, { status: 500 })
    }

    return NextResponse.json({ conversation: data }, { status: 201 })
  } catch (err: any) {
    console.error('[Marketing AI Conversations POST Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to create conversation.' },
      { status: 500 }
    )
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const rawBody = await request.json()
    const parsed = patchSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid update payload.' }, { status: 400 })
    }

    const { message_id, conversation_id, title } = parsed.data
    const orgSlug = parsed.data.organization_slug.toLowerCase().trim()
    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const db = getServiceRoleClient() || supabase
    const nowIso = new Date().toISOString()

    if (message_id) {
      const { data: updatedMsg, error: msgErr } = await db
        .from('marketing_ai_messages')
        .update({ applied_at: nowIso })
        .eq('id', message_id)
        .eq('user_id', context.userId)
        .eq('organization_slug', orgSlug)
        .select('id, applied_at')
        .maybeSingle()

      if (msgErr) {
        return NextResponse.json({ error: msgErr.message }, { status: 500 })
      }
      return NextResponse.json({ updatedMessage: updatedMsg })
    }

    if (conversation_id && title) {
      const { data: updatedConv, error: convErr } = await db
        .from('marketing_ai_conversations')
        .update({ title, updated_at: nowIso })
        .eq('id', conversation_id)
        .eq('user_id', context.userId)
        .eq('organization_slug', orgSlug)
        .select('id, title, updated_at')
        .maybeSingle()

      if (convErr) {
        return NextResponse.json({ error: convErr.message }, { status: 500 })
      }
      return NextResponse.json({ conversation: updatedConv })
    }

    return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 })
  } catch (err: any) {
    console.error('[Marketing AI Conversations PATCH Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to update conversation.' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const orgSlug = (request.nextUrl.searchParams.get('org') || 'cillah-dev').toLowerCase().trim()
    const id = request.nextUrl.searchParams.get('id')
    if (!id) {
      return NextResponse.json({ error: 'Conversation id is required.' }, { status: 400 })
    }

    const { context, supabase, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const db = getServiceRoleClient() || supabase
    const { error: delErr } = await db
      .from('marketing_ai_conversations')
      .delete()
      .eq('id', id)
      .eq('user_id', context.userId)
      .eq('organization_slug', orgSlug)

    if (delErr) {
      return NextResponse.json({ error: delErr.message }, { status: 500 })
    }

    return NextResponse.json({ deleted: true, id })
  } catch (err: any) {
    console.error('[Marketing AI Conversations DELETE Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to delete conversation.' },
      { status: 500 }
    )
  }
}
