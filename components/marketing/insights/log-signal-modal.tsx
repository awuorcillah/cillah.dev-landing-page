'use client'

import { useState, useEffect } from 'react'
import { X, ChevronDown, ChevronUp, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import {
  CHANNEL_PLAYBOOK_META,
  INSIGHTS_CHANNELS,
  type InsightsChannelId,
  type SignalMetricKey,
} from '@/lib/marketing-insights-config'

interface LogSignalModalProps {
  open: boolean
  organizationSlug: string
  defaultChannel: 'all' | InsightsChannelId
  onClose: () => void
  onSaved: () => void
}

export function LogSignalModal({
  open,
  organizationSlug,
  defaultChannel,
  onClose,
  onSaved,
}: LogSignalModalProps) {
  const [channel, setChannel] = useState<InsightsChannelId>(
    defaultChannel === 'all' ? 'instagram' : defaultChannel
  )
  const [metricDate, setMetricDate] = useState(new Date().toISOString().split('T')[0])
  const [signalValues, setSignalValues] = useState<Partial<Record<SignalMetricKey, string>>>({})
  const [baseline, setBaseline] = useState({
    reach: '',
    impressions: '',
    clicks: '',
    leads_generated: '',
    conversions: '',
    spend_kes: '',
  })
  const [showBaseline, setShowBaseline] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open && defaultChannel !== 'all') {
      setChannel(defaultChannel)
    }
  }, [open, defaultChannel])

  if (!open) return null

  const playbook = CHANNEL_PLAYBOOK_META[channel]

  const handleChannelChange = (next: InsightsChannelId) => {
    setChannel(next)
    setSignalValues({})
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/marketing/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          channel,
          metric_date: metricDate,
          reach: baseline.reach,
          impressions: baseline.impressions,
          clicks: baseline.clicks,
          leads_generated: baseline.leads_generated,
          conversions: baseline.conversions,
          spend_kes: baseline.spend_kes,
          signal_metrics: signalValues,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not save channel signals.')
        return
      }
      toast.success(`Saved ${channel.toUpperCase()} high-signal metrics!`)
      setSignalValues({})
      setBaseline({
        reach: '',
        impressions: '',
        clicks: '',
        leads_generated: '',
        conversions: '',
        spend_kes: '',
      })
      onSaved()
      onClose()
    } catch {
      toast.error('Network error saving channel signals.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C9A66B]" /> Log Channel Signal Snapshot
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Only the signals that actually move pipeline on {playbook.platformJob}.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">Channel</label>
              <select
                value={channel}
                onChange={(e) => handleChannelChange(e.target.value as InsightsChannelId)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
              >
                {INSIGHTS_CHANNELS.map((c) => (
                  <option key={c.id} value={c.id} className="bg-slate-900">
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">Date</label>
              <input
                type="date"
                required
                value={metricDate}
                onChange={(e) => setMetricDate(e.target.value)}
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#C9A66B]/10 border border-[#C9A66B]/30 px-3.5 py-2.5 text-[11px] text-[#E5C992]">
            <strong>Platform Job:</strong> {playbook.platformJob} ·{' '}
            <span className="text-slate-300">Ignored Noise: {playbook.noiseIgnored}</span>
          </div>

          {/* Dynamic Channel-Specific High-Signal Field Groups */}
          {playbook.logFieldGroups.map((group) => (
            <div key={group.title} className="space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                {group.title}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {group.fields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-slate-300 font-semibold mb-1">
                      {field.label}
                    </label>
                    <input
                      type="number"
                      min="0"
                      max={field.unit === 'pct' ? 100 : undefined}
                      step={field.unit === 'pct' ? '0.1' : '1'}
                      placeholder={field.placeholder || '0'}
                      value={signalValues[field.key] ?? ''}
                      onChange={(e) =>
                        setSignalValues({ ...signalValues, [field.key]: e.target.value })
                      }
                      className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                    />
                    {field.hint && (
                      <p className="text-[10px] text-slate-500 mt-0.5">{field.hint}</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* Collapsible Baseline / Reach / Spend */}
          <div className="border-t border-slate-800 pt-3">
            <button
              type="button"
              onClick={() => setShowBaseline((v) => !v)}
              className="flex items-center justify-between w-full text-left text-[11px] font-semibold text-slate-400 hover:text-white cursor-pointer"
            >
              <span>Optional: Baseline Reach, Clicks, Leads &amp; Ad Spend (KES)</span>
              {showBaseline ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showBaseline && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Reach / Views</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={baseline.reach}
                    onChange={(e) => setBaseline({ ...baseline, reach: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Impressions</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={baseline.impressions}
                    onChange={(e) => setBaseline({ ...baseline, impressions: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Link Clicks</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={baseline.clicks}
                    onChange={(e) => setBaseline({ ...baseline, clicks: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">CRM Leads</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={baseline.leads_generated}
                    onChange={(e) =>
                      setBaseline({ ...baseline, leads_generated: e.target.value })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Won Deals</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={baseline.conversions}
                    onChange={(e) => setBaseline({ ...baseline, conversions: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Spend (KES)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={baseline.spend_kes}
                    onChange={(e) => setBaseline({ ...baseline, spend_kes: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-[#C9A66B] hover:bg-[#d8b87d] text-slate-950 font-bold cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Signal Snapshot'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
