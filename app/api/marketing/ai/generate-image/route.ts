import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { resolveMarketingAuth, getServiceRoleClient } from '@/lib/marketing-auth'
import { decryptToken } from '@/lib/social-crypto'
import { createR2PresignedPutUrl, isR2Configured } from '@/lib/r2-storage'

export const maxDuration = 60

const generateImageSchema = z.object({
  organization_slug: z.string().trim().min(1).default('cillah-dev'),
  prompt: z.string().trim().min(4, 'Please provide an image description prompt.').max(2000),
  aspect: z.enum(['portrait', 'landscape', 'square']).default('portrait'),
  message_id: z.string().uuid().nullable().optional(),
})

function getSizeForModel(model: string, aspect: 'portrait' | 'landscape' | 'square'): string {
  if (model === 'dall-e-3') {
    if (aspect === 'portrait') return '1024x1792'
    if (aspect === 'landscape') return '1792x1024'
    return '1024x1024'
  }
  if (aspect === 'portrait') return '1024x1536'
  if (aspect === 'landscape') return '1536x1024'
  return '1024x1024'
}

async function callOpenAiImageGen(
  apiKey: string,
  model: 'gpt-image-1' | 'dall-e-3',
  prompt: string,
  aspect: 'portrait' | 'landscape' | 'square'
) {
  const size = getSizeForModel(model, aspect)
  const payload: Record<string, any> = {
    model,
    prompt,
    n: 1,
    size,
  }
  if (model === 'dall-e-3') {
    payload.response_format = 'b64_json'
    payload.quality = 'standard'
  } else {
    payload.quality = 'medium'
  }

  const res = await fetch('https://api.openai.com/v1/images/generations', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
  const json = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, json }
}

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.json()
    const parsed = generateImageSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid image request.' },
        { status: 400 }
      )
    }

    const input = parsed.data
    const orgSlug = input.organization_slug.toLowerCase().trim()
    const { context, error, status } = await resolveMarketingAuth(orgSlug)
    if (!context) {
      return NextResponse.json({ error: error || 'Unauthorized' }, { status: status || 401 })
    }

    const db = getServiceRoleClient()
    if (!db) {
      return NextResponse.json(
        { error: 'Server service role configuration is required.' },
        { status: 500 }
      )
    }

    const { data: settingsRow } = await db
      .from('marketing_org_ai_settings')
      .select('openai_api_key_enc, image_model')
      .eq('organization_slug', orgSlug)
      .maybeSingle()

    const openAiKey = decryptToken(settingsRow?.openai_api_key_enc)
    if (!openAiKey) {
      return NextResponse.json(
        {
          code: 'OPENAI_KEY_MISSING',
          error:
            'No OpenAI API key is connected for this organization yet. Ask your Organization Admin to connect an OpenAI key first.',
        },
        { status: 400 }
      )
    }

    const preferredModel: 'gpt-image-1' | 'dall-e-3' =
      settingsRow?.image_model === 'dall-e-3' ? 'dall-e-3' : 'gpt-image-1'

    let modelUsed: 'gpt-image-1' | 'dall-e-3' = preferredModel
    let genRes = await callOpenAiImageGen(openAiKey, preferredModel, input.prompt, input.aspect)

    // If org isn't verified for gpt-image-1 yet, transparently fall back to dall-e-3
    if (!genRes.ok && preferredModel === 'gpt-image-1' && genRes.status !== 401) {
      modelUsed = 'dall-e-3'
      genRes = await callOpenAiImageGen(openAiKey, 'dall-e-3', input.prompt, input.aspect)
    }

    if (!genRes.ok) {
      const apiMsg = String(genRes.json?.error?.message || '')
      return NextResponse.json(
        {
          error:
            genRes.status === 401
              ? 'OpenAI rejected your organization’s API key.'
              : apiMsg || `Image generation failed (HTTP ${genRes.status}).`,
        },
        { status: genRes.status >= 400 && genRes.status < 500 ? genRes.status : 502 }
      )
    }

    let imgBuffer: Buffer | null = null
    const firstItem = genRes.json?.data?.[0]
    if (typeof firstItem?.b64_json === 'string' && firstItem.b64_json) {
      imgBuffer = Buffer.from(firstItem.b64_json, 'base64')
    } else if (typeof firstItem?.url === 'string' && firstItem.url) {
      const dlRes = await fetch(firstItem.url)
      if (dlRes.ok) {
        imgBuffer = Buffer.from(await dlRes.arrayBuffer())
      }
    }

    if (!imgBuffer || imgBuffer.byteLength === 0) {
      return NextResponse.json(
        { error: 'OpenAI did not return image data.' },
        { status: 502 }
      )
    }

    const fileName = `ai-thumbnail-${Date.now()}.png`
    let publicUrl = ''

    if (isR2Configured()) {
      const storagePath = `marketing/${orgSlug}/${context.userId}/${fileName}`
      const { signedUrl, publicUrl: r2PublicUrl } = createR2PresignedPutUrl(storagePath, 3600)
      const putRes = await fetch(signedUrl, {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png' },
        body: new Uint8Array(imgBuffer),
      })
      if (!putRes.ok) {
        return NextResponse.json(
          { error: `Failed to store generated thumbnail in Cloudflare R2 (HTTP ${putRes.status}).` },
          { status: 500 }
        )
      }
      publicUrl = r2PublicUrl
    } else {
      const supaPath = `${orgSlug}/${context.userId}/${fileName}`
      const { error: uploadErr } = await db.storage
        .from('marketing-media')
        .upload(supaPath, imgBuffer, {
          contentType: 'image/png',
          upsert: true,
        })
      if (uploadErr) {
        return NextResponse.json({ error: uploadErr.message }, { status: 500 })
      }
      const { data: pub } = db.storage.from('marketing-media').getPublicUrl(supaPath)
      publicUrl = pub.publicUrl
    }

    if (input.message_id) {
      const { data: msgRow } = await db
        .from('marketing_ai_messages')
        .select('id, draft_payload')
        .eq('id', input.message_id)
        .eq('user_id', context.userId)
        .eq('organization_slug', orgSlug)
        .maybeSingle()

      if (msgRow) {
        const nextPayload = {
          ...(msgRow.draft_payload && typeof msgRow.draft_payload === 'object'
            ? msgRow.draft_payload
            : {}),
          thumbnail_url: publicUrl,
          thumbnail_name: fileName,
        }
        await db
          .from('marketing_ai_messages')
          .update({ draft_payload: nextPayload })
          .eq('id', msgRow.id)
          .eq('user_id', context.userId)
      }
    }

    return NextResponse.json({
      url: publicUrl,
      name: fileName,
      modelUsed,
    })
  } catch (err: any) {
    console.error('[Marketing AI Generate Image Error]:', err)
    return NextResponse.json(
      { error: err?.message || 'Failed to generate thumbnail image.' },
      { status: 500 }
    )
  }
}
