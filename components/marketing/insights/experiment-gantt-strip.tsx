'use client'

import { useState } from 'react'
import {
  CalendarRange,
  Plus,
  CheckCircle2,
  RefreshCw,
  Archive,
  Trash2,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  INSIGHTS_CHANNELS,
  getInsightsChannelConfig,
  type InsightsChannelId,
} from '@/lib/marketing-insights-config'
import type { ExperimentRecord } from './types'

interface ExperimentGanttStripProps {
  organizationSlug: string
  selectedChannel: 'all' | InsightsChannelId
  experiments: ExperimentRecord[]
  canEdit: boolean
  onChanged: () => void
}

function addDaysIso(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

function daysBetween(startIso: string, endIso: string): number {
  const s = new Date(`${startIso}T00:00:00Z`).getTime()
  const e = new Date(`${endIso}T00:00:00Z`).getTime()
  return Math.round((e - s) / (1000 * 60 * 60 * 24))
}

const STATUS_BADGE: Record<ExperimentRecord['status'], string> = {
  active: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  checkpoint_due: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
  won: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
  iterating: 'bg-purple-500/15 text-purple-300 border-purple-500/35',
  archived: 'bg-slate-800 text-slate-400 border-slate-700',
}

const TYPE_LABEL: Record<ExperimentRecord['experiment_type'], string> = {
  format_test: '3-Wk Format Test',
  delayed_wave: 'Delayed Wave',
  outreach_checkpoint: 'Day 7/14 Wave',
  campaign_window: 'Campaign',
}

export function ExperimentGanttStrip({
  organizationSlug,
  selectedChannel,
  experiments,
  canEdit,
  onChanged,
}: ExperimentGanttStripProps) {
  const visibleExperiments =
    selectedChannel === 'all'
      ? experiments
      : experiments.filter((e) => e.channel === selectedChannel)

  const [expanded, setExpanded] = useState(visibleExperiments.length > 0)
  const [addOpen, setAddOpen] = useState(false)

  const todayIso = new Date().toISOString().slice(0, 10)
  const [saving, setSaving] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [noteDraft, setNoteDraft] = useState('')

  const [form, setForm] = useState({
    channel: (selectedChannel === 'all' ? 'linkedin' : selectedChannel) as InsightsChannelId,
    title: '',
    experiment_type: 'format_test' as ExperimentRecord['experiment_type'],
    start_date: todayIso,
    end_date: addDaysIso(todayIso, 21),
    checkpoint_date: addDaysIso(todayIso, 7),
    hypothesis: '',
  })

  const windowStart = addDaysIso(todayIso, -7)
  const windowDays = 30
  const windowEnd = addDaysIso(windowStart, windowDays)
  const todayOffsetPct = Math.min(100, Math.max(0, (7 / windowDays) * 100))

  const isExpanded = expanded || visibleExperiments.length > 0

  const applyPreset = (preset: 'li_3wk' | 'delayed_14d' | 'outreach_7_14') => {
    if (preset === 'li_3wk') {
      setForm({
        channel: 'linkedin',
        title: 'LinkedIn Format Test (3 Weeks)',
        experiment_type: 'format_test',
        start_date: todayIso,
        end_date: addDaysIso(todayIso, 21),
        checkpoint_date: addDaysIso(todayIso, 14),
        hypothesis: 'Test Saves & Email signups for 3 weeks before judging.',
      })
    } else if (preset === 'delayed_14d') {
      setForm({
        channel: selectedChannel === 'youtube' ? 'youtube' : 'tiktok',
        title: 'Short-Form Test Wave (14 Days)',
        experiment_type: 'delayed_wave',
        start_date: todayIso,
        end_date: addDaysIso(todayIso, 14),
        checkpoint_date: addDaysIso(todayIso, 7),
        hypothesis: 'Wait 14 days for delayed test waves before judging.',
      })
    } else {
      setForm({
        channel: 'outreach',
        title: 'Outreach Sequence (Day 7 → Day 14)',
        experiment_type: 'outreach_checkpoint',
        start_date: todayIso,
        end_date: addDaysIso(todayIso, 14),
        checkpoint_date: addDaysIso(todayIso, 7),
        hypothesis: 'Follow up at Day 7; resolve Booked vs Nurture at Day 14.',
      })
    }
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/marketing/insights/experiments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          ...form,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not save test.')
        return
      }
      toast.success('Test added!')
      setAddOpen(false)
      setExpanded(true)
      setForm({
        channel: selectedChannel === 'all' ? 'linkedin' : selectedChannel,
        title: '',
        experiment_type: 'format_test',
        start_date: todayIso,
        end_date: addDaysIso(todayIso, 21),
        checkpoint_date: addDaysIso(todayIso, 7),
        hypothesis: '',
      })
      onChanged()
    } catch {
      toast.error('Network error saving test.')
    } finally {
      setSaving(false)
    }
  }

  const handleUpdateStatus = async (
    id: string,
    status: ExperimentRecord['status'],
    outcomeNote?: string
  ) => {
    setUpdatingId(id)
    try {
      const res = await fetch('/api/marketing/insights/experiments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          id,
          status,
          ...(outcomeNote !== undefined ? { outcome_note: outcomeNote } : {}),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not update test.')
        return
      }
      toast.success('Test updated.')
      setEditingNoteId(null)
      onChanged()
    } catch {
      toast.error('Failed to update test.')
    } finally {
      setUpdatingId(null)
    }
  }

  const handleDelete = async (id: string) => {
    setUpdatingId(id)
    try {
      const res = await fetch(
        `/api/marketing/insights/experiments?org=${encodeURIComponent(organizationSlug)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE' }
      )
      if (!res.ok) {
        toast.error('Could not delete test.')
        return
      }
      toast.success('Test removed.')
      onChanged()
    } catch {
      toast.error('Failed to delete test.')
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-4 sm:p-5 space-y-4 shadow-xl">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex items-center gap-2 text-left cursor-pointer"
        >
          <CalendarRange className="w-4 h-4 text-[#C9A66B]" />
          <span className="text-sm font-bold text-white">
            Active Tests &amp; Checkpoints ({visibleExperiments.length})
          </span>
          {visibleExperiments.length === 0 && (
            expanded ? (
              <ChevronUp className="w-4 h-4 text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-400" />
            )
          )}
        </button>

        {canEdit && (
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#C9A66B]/15 hover:bg-[#C9A66B]/25 border border-[#C9A66B]/40 text-[#E5C992] text-xs font-bold transition-colors cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Add Test
          </button>
        )}
      </div>

      {isExpanded && (
        <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-4 space-y-3 overflow-x-auto">
          <div className="min-w-[640px] space-y-3">
            <div className="grid grid-cols-12 items-center text-[10px] font-semibold text-slate-500 uppercase tracking-wider pb-2 border-b border-slate-800/80">
              <div className="col-span-4">Test</div>
              <div className="col-span-6 relative flex justify-between px-1">
                <span>{windowStart}</span>
                <span className="text-[#E5C992] font-bold">Today ({todayIso})</span>
                <span>{windowEnd}</span>
              </div>
              <div className="col-span-2 text-right">Status</div>
            </div>

            {visibleExperiments.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-400">
                No active tests yet. Click &ldquo;+ Add Test&rdquo; to track a 2- or 3-week experiment window.
              </div>
            ) : (
              <div className="space-y-3">
                {visibleExperiments.map((exp) => {
                  const ch = getInsightsChannelConfig(exp.channel)
                  const accent = ch?.accentHex || '#C9A66B'
                  const startOffset = daysBetween(windowStart, exp.start_date)
                  const endOffset = daysBetween(windowStart, exp.end_date)
                  const leftPct = Math.min(98, Math.max(0, (startOffset / windowDays) * 100))
                  const rightPct = Math.min(100, Math.max(leftPct + 3, (endOffset / windowDays) * 100))
                  const widthPct = Math.max(4, rightPct - leftPct)

                  const cpOffset = exp.checkpoint_date
                    ? daysBetween(windowStart, exp.checkpoint_date)
                    : null
                  const cpPct =
                    cpOffset !== null
                      ? Math.min(98, Math.max(2, (cpOffset / windowDays) * 100))
                      : null

                  const isCheckpointDue =
                    exp.status === 'active' &&
                    exp.checkpoint_date &&
                    exp.checkpoint_date <= todayIso

                  const effectiveStatus: ExperimentRecord['status'] = isCheckpointDue
                    ? 'checkpoint_due'
                    : exp.status

                  return (
                    <div
                      key={exp.id}
                      className="grid grid-cols-12 items-center gap-2 py-1.5 border-b border-slate-900/80 last:border-b-0"
                    >
                      <div className="col-span-4 min-w-0 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: accent }}
                          />
                          <p className="text-xs font-bold text-white truncate">{exp.title}</p>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5 truncate">
                          {ch?.shortLabel || exp.channel} · {TYPE_LABEL[exp.experiment_type]}
                        </p>
                      </div>

                      <div className="col-span-6 relative h-7 rounded-lg bg-slate-900/90 border border-slate-800/80 overflow-hidden">
                        <div
                          className="absolute top-0 bottom-0 w-px bg-[#C9A66B]/60 z-10"
                          style={{ left: `${todayOffsetPct}%` }}
                        />
                        <div
                          className="absolute top-1.5 bottom-1.5 rounded-md opacity-85 transition-all"
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                            backgroundColor: accent,
                          }}
                          title={`${exp.start_date} → ${exp.end_date}`}
                        />
                        {cpPct !== null && (
                          <div
                            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-amber-300 border border-slate-950 z-20"
                            style={{ left: `${cpPct}%` }}
                            title={`Checkpoint: ${exp.checkpoint_date}`}
                          />
                        )}
                      </div>

                      <div className="col-span-2 flex flex-col items-end gap-1">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${STATUS_BADGE[effectiveStatus]}`}
                        >
                          {effectiveStatus === 'checkpoint_due'
                            ? 'Due'
                            : effectiveStatus.charAt(0).toUpperCase() + effectiveStatus.slice(1)}
                        </span>

                        {canEdit && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={updatingId === exp.id}
                              onClick={() => {
                                setEditingNoteId(exp.id)
                                setNoteDraft(exp.outcome_note || '')
                              }}
                              title="Mark Won"
                              className="p-1 rounded hover:bg-emerald-500/20 text-emerald-400 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === exp.id}
                              onClick={() => handleUpdateStatus(exp.id, 'iterating')}
                              title="Mark Iterating"
                              className="p-1 rounded hover:bg-purple-500/20 text-purple-300 cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === exp.id}
                              onClick={() => handleUpdateStatus(exp.id, 'archived')}
                              title="Archive"
                              className="p-1 rounded hover:bg-slate-800 text-slate-400 cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={updatingId === exp.id}
                              onClick={() => handleDelete(exp.id)}
                              title="Delete"
                              className="p-1 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {editingNoteId && (
        <div className="rounded-xl bg-slate-950 border border-emerald-500/35 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 text-xs">
          <input
            type="text"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="What worked?"
            className="flex-1 rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleUpdateStatus(editingNoteId, 'won', noteDraft)}
              className="px-3 py-2 rounded-lg bg-emerald-500 text-slate-950 font-bold cursor-pointer"
            >
              Save &amp; Mark Won
            </button>
            <button
              type="button"
              onClick={() => setEditingNoteId(null)}
              className="px-3 py-2 rounded-lg border border-slate-700 text-slate-300 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {addOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-white">Add Test Window</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applyPreset('li_3wk')}
                className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-200 text-[11px] font-semibold cursor-pointer"
              >
                LinkedIn 3-Week Test
              </button>
              <button
                type="button"
                onClick={() => applyPreset('delayed_14d')}
                className="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 text-[11px] font-semibold cursor-pointer"
              >
                14-Day Video Test
              </button>
              <button
                type="button"
                onClick={() => applyPreset('outreach_7_14')}
                className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[11px] font-semibold cursor-pointer"
              >
                Outreach Day 7 → 14
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Channel</label>
                  <select
                    value={form.channel}
                    onChange={(e) =>
                      setForm({ ...form, channel: e.target.value as InsightsChannelId })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  >
                    {INSIGHTS_CHANNELS.map((c) => (
                      <option key={c.id} value={c.id} className="bg-slate-900">
                        {c.shortLabel}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Type</label>
                  <select
                    value={form.experiment_type}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        experiment_type: e.target.value as ExperimentRecord['experiment_type'],
                      })
                    }
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  >
                    <option value="format_test">3-Week Format Test</option>
                    <option value="delayed_wave">14-Day Video Test</option>
                    <option value="outreach_checkpoint">Outreach Day 7 / 14</option>
                    <option value="campaign_window">Campaign</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder="e.g., LinkedIn How-To Carousel Test"
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Start</label>
                  <input
                    type="date"
                    required
                    value={form.start_date}
                    onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Checkpoint</label>
                  <input
                    type="date"
                    value={form.checkpoint_date}
                    onChange={(e) => setForm({ ...form, checkpoint_date: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">End</label>
                  <input
                    type="date"
                    required
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="px-4 py-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#C9A66B] hover:bg-[#d8b87d] text-slate-950 font-bold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Test'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
