import { notifyOwnerOfError } from '@/lib/error-notify'
import type { ChannelDeliveryStatus } from '@/lib/marketing-config'

export type PublishFailureSource = 'scheduled_cron' | 'publish_now' | 'retry_failed_channels'

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Sends an immediate email alert via Resend (and backup Google Calendar alert for scheduled cron)
 * whenever one or more marketing channels fail to publish. Never throws.
 */
export async function notifyMarketingPublishFailure(params: {
  db: any
  organizationSlug: string
  postId: string
  postTitle: string
  authorEmail?: string | null
  scheduledAt?: string | null
  channelStatuses: Record<string, ChannelDeliveryStatus>
  source: PublishFailureSource
  unexpectedError?: string | null
}): Promise<void> {
  try {
    const {
      db,
      organizationSlug,
      postId,
      postTitle,
      authorEmail,
      scheduledAt,
      channelStatuses,
      source,
      unexpectedError,
    } = params

    const entries = Object.entries(channelStatuses || {})
    const failedEntries = entries.filter(([, st]) => st?.state === 'failed')

    if (failedEntries.length === 0 && !unexpectedError) {
      return
    }

    const recipientSet = new Set<string>()
    if (authorEmail && authorEmail.includes('@')) {
      recipientSet.add(authorEmail.trim().toLowerCase())
    }

    const platformAlertEmail = (process.env.MARKETING_ALERT_EMAIL || 'awuorcillah@gmail.com')
      .trim()
      .toLowerCase()
    if (platformAlertEmail && platformAlertEmail.includes('@')) {
      recipientSet.add(platformAlertEmail)
    }

    if (db) {
      try {
        const { data: adminRows } = await db
          .from('marketing_role_assignments')
          .select('user_email')
          .eq('organization_slug', organizationSlug)
          .eq('marketing_role', 'marketing_admin')
          .eq('is_active', true)

        if (Array.isArray(adminRows)) {
          for (const row of adminRows) {
            const em = String(row?.user_email || '').trim().toLowerCase()
            if (em && em.includes('@')) {
              recipientSet.add(em)
            }
          }
        }
      } catch {
        // Non-fatal if role table is unavailable
      }
    }

    const recipients = Array.from(recipientSet)
    const failedLabels =
      failedEntries.length > 0
        ? failedEntries.map(([ch]) => ch).join(', ')
        : 'dispatch_error'
    const sourceLabel =
      source === 'scheduled_cron'
        ? 'Scheduled Auto-Publish'
        : source === 'retry_failed_channels'
        ? 'Retry Failed Channels'
        : 'Manual Publish'

    const succeededEntries = entries.filter(
      ([, st]) => st?.state === 'live' || st?.state === 'dispatched' || st?.state === 'scheduled'
    )

    const hubUrl = 'https://www.cillah.dev/admin/marketing?marketing_tab=post'
    const resendKey = process.env.RESEND_API_KEY

    if (resendKey && recipients.length > 0) {
      const fromAddr =
        process.env.RESEND_FROM_EMAIL || 'Cillah Marketing Alerts <atulah@cillah.dev>'

      const failedHtmlRows = failedEntries
        .map(
          ([ch, st]) =>
            `<li style="margin-bottom:8px;"><strong style="text-transform:uppercase;">${escapeHtml(
              ch
            )}:</strong> ${escapeHtml(st?.note || 'Upload failed')}</li>`
        )
        .join('')

      const unexpectedHtml = unexpectedError
        ? `<li style="margin-bottom:8px;"><strong>Unexpected Error:</strong> ${escapeHtml(
            unexpectedError
          )}</li>`
        : ''

      const succeededHtml =
        succeededEntries.length > 0
          ? `<p style="margin:16px 0 6px;font-weight:600;color:#10b981;">Channels that succeeded:</p><ul style="margin:0 0 16px;padding-left:18px;color:#334155;">${succeededEntries
              .map(
                ([ch, st]) =>
                  `<li><strong style="text-transform:uppercase;">${escapeHtml(ch)}:</strong> ${escapeHtml(
                    st?.note || st?.state || 'live'
                  )}</li>`
              )
              .join('')}</ul>`
          : ''

      const html = `
        <div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:0 auto;padding:24px;background:#0f172a;color:#e2e8f0;border-radius:12px;">
          <h2 style="margin:0 0 12px;color:#f87171;">⚠️ Marketing Publish Failed (${escapeHtml(
            failedLabels
          )})</h2>
          <p style="margin:0 0 16px;color:#cbd5e1;font-size:14px;">
            One or more channels failed to publish. Open the Marketing Hub and click <strong>Retry Failed Channels</strong> to push only the failed channel(s) live.
          </p>
          <div style="background:#1e293b;padding:16px;border-radius:8px;margin-bottom:16px;font-size:13px;">
            <div><strong>Organization:</strong> ${escapeHtml(organizationSlug)}</div>
            <div><strong>Post Title:</strong> ${escapeHtml(postTitle)}</div>
            <div><strong>Post ID:</strong> ${escapeHtml(postId)}</div>
            <div><strong>Trigger:</strong> ${escapeHtml(sourceLabel)}</div>
            ${
              scheduledAt
                ? `<div><strong>Scheduled At:</strong> ${escapeHtml(scheduledAt)}</div>`
                : ''
            }
          </div>
          <p style="margin:0 0 6px;font-weight:600;color:#f87171;">Failed Channels:</p>
          <ul style="margin:0 0 16px;padding-left:18px;color:#fecaca;font-size:13px;">
            ${failedHtmlRows}
            ${unexpectedHtml}
          </ul>
          ${
            succeededEntries.length > 0
              ? `<div style="background:#0f2922;padding:12px 16px;border-radius:8px;margin-bottom:16px;font-size:13px;">${succeededHtml.replace(
                  'color:#334155;',
                  'color:#cbd5e1;'
                )}</div>`
              : ''
          }
          <a href="${hubUrl}" style="display:inline-block;padding:12px 20px;background:#C9A66B;color:#090B12;font-weight:700;text-decoration:none;border-radius:8px;font-size:13px;">
            Open Marketing Hub &amp; Retry Failed Channels
          </a>
        </div>
      `

      const plainLines = [
        `Publish Failed (${failedLabels}) — ${postTitle} [${organizationSlug}]`,
        `Trigger: ${sourceLabel}`,
        `Post ID: ${postId}`,
        scheduledAt ? `Scheduled At: ${scheduledAt}` : null,
        '',
        'Failed Channels:',
        ...failedEntries.map(([ch, st]) => `- ${ch}: ${st?.note || 'Upload failed'}`),
        unexpectedError ? `- Unexpected Error: ${unexpectedError}` : null,
        '',
        succeededEntries.length > 0 ? 'Succeeded Channels:' : null,
        ...succeededEntries.map(
          ([ch, st]) => `- ${ch}: ${st?.note || st?.state || 'live'}`
        ),
        '',
        `Open Marketing Hub to retry: ${hubUrl}`,
      ]
        .filter((v) => v !== null)
        .join('\n')

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromAddr,
          reply_to: 'atulah@cillah.dev',
          to: recipients,
          subject: `⚠️ Publish Failed (${failedLabels}) — ${postTitle} [${organizationSlug}]`,
          html,
          text: plainLines,
        }),
      })

      if (!res.ok) {
        const errBody = await res.text().catch(() => '')
        console.error('[Marketing Failure Notify] Resend error:', res.status, errBody)
      }
    }

    if (source === 'scheduled_cron') {
      const summaryErrors = [
        ...failedEntries.map(([ch, st]) => `${ch}: ${st?.note || 'failed'}`),
        ...(unexpectedError ? [unexpectedError] : []),
      ].join(' | ')

      await notifyOwnerOfError({
        source: `Marketing Scheduler (${organizationSlug})`,
        errorMessage: summaryErrors || 'Channel publish failed',
        extraDetails: `Post: "${postTitle}" (${postId}) — Retry in Marketing Hub: ${hubUrl}`,
      }).catch(() => null)
    }
  } catch (err: any) {
    console.error('[Marketing Failure Notify] Unexpected error:', err?.message || err)
  }
}
