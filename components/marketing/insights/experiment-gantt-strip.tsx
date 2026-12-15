'use client'

import { useState } from 'react'
import { CalendarRange, Plus, CheckCircle2, RefreshCw, Archive, Trash2, X } from 'lucide-react'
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
  externalOpenAdd?: boolean
  onExternalCloseAdd?: () => void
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
  format_test: 'Format Test (3-Wk)',
  delayed_wave: 'Delayed Wave Window',
  outreach_checkpoint: 'Outreach Day 7/14',
  campaign_window: 'Campaign Window',
}

export function ExperimentGanttStrip({
  organizationSlug,
  selectedChannel,
  experiments,
  canEdit,
  externalOpenAdd,
  onExternalCloseAdd,
  onChanged,
}: ExperimentGanttStripProps) {
  const [internalOpenAdd, setInternalOpenAdd] = useState(false)
  const addOpen = Boolean(externalOpenAdd || internalOpenAdd)
  const closeAdd = () => {
    setInternalOpenAdd(false)
    onExternalCloseAdd?.()
  }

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

  // Rolling 30-day Gantt window centered around active timeline (-7d to +23d from today)
  const windowStart = addDaysIso(todayIso, -7)
  const windowDays = 30
  const windowEnd = addDaysIso(windowStart, windowDays)
  const todayOffsetPct = Math.min(100, Math.max(0, (7 / windowDays) * 100))

  const visibleExperiments =
    selectedChannel === 'all'
      ? experiments
      : experiments.filter((e) => e.channel === selectedChannel)

  const applyPreset = (preset: 'li_3wk' | 'delayed_14d' | 'outreach_7_14') => {
    if (preset === 'li_3wk') {
      setForm({
        channel: 'linkedin',
        title: 'LinkedIn How-To Carousel / Framework Test (3 Weeks)',
        experiment_type: 'format_test',
        start_date: todayIso,
        end_date: addDaysIso(todayIso, 21),
        checkpoint_date: addDaysIso(todayIso, 14),
        hypothesis: 'Step-by-step format drives Saves (#1 signal) & Email signups over 3 weeks before judging.',
      })
    } else if (preset === 'delayed_14d') {
      setForm({
        channel: selectedChannel === 'youtube' ? 'youtube' : 'tiktok',
        title: 'Short-Form Hook & Delayed Wave Hold Window (14 Days)',
        experiment_type: 'delayed_wave',
        start_date: todayIso,
        end_date: addDaysIso(todayIso, 14),
        checkpoint_date: addDaysIso(todayIso, 7),
        hypothesis: 'Preserve video live/private without deleting while delayed test waves finish.',
      })
    } else {
      setForm({
        channel: 'outreach',
        title: 'Outreach Sequence Wave (Day 7 Escalate → Day 14 Binary)',
        experiment_type: 'outreach_checkpoint',
        start_date: todayIso,
        end_date: addDaysIso(todayIso, 14),
        checkpoint_date: addDaysIso(todayIso, 7),
        hypothesis: 'Escalate silent threads once at Day 7; resolve Booked vs Nurture/Close at Day 14.',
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
        toast.error(json.error || 'Could not save experiment.')
        return
      }
      toast.success('Experiment window added to Gantt timeline!')
      closeAdd()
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
      toast.error('Network error creating experiment.')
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
        toast.error(json.error || 'Could not update experiment.')
        return
      }
      toast.success('Feedback loop updated.')
      setEditingNoteId(null)
      onChanged()
    } catch {
      toast.error('Failed to update experiment.')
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
        toast.error('Could not delete experiment.')
        return
      }
      toast.success('Experiment removed.')
      onChanged()
    } catch {
      toast.error('Failed to delete experiment.')
    } finally {
      setUpdatingId(null)
    }
  }

  return (
    <div className="rounded-2xl bg-slate-900/80 border border-slate-800 p-5 space-y-4 shadow-xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-white flex items-center gap-2">
            <CalendarRange className="w-4 h-4 text-[#C9A66B]" />
            Feedback Loop &amp; Experiment Gantt Timeline
          </h4>
          <p className="text-xs text-slate-400 mt-0.5">
            Track 3-week LinkedIn format tests, delayed TikTok/YouTube distribution waves, and Outreach Day 7 / Day 14 checkpoints so nothing is judged prematurely.
          </p>
        </div>

        {canEdit && (
          <button
            type="button"
            onClick={() => setInternalOpenAdd(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C9A66B]/15 hover:bg-[#C9A66B]/25 border border-[#C9A66B]/40 text-[#E5C992] text-xs font-bold transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" /> Add Experiment Window
          </button>
        )}
      </div>

      {/* Gantt Header Axis */}
      <div className="rounded-xl bg-slate-950/70 border border-slate-800/80 p-4 space-y-3 overflow-x-auto">
        <div className="min-w-[640px] space-y-3">
          <div className="grid grid-cols-12 items-center text-[10px] font-semibold text-slate-500 uppercase tracking-wider pb-2 border-b border-slate-800/80">
            <div className="col-span-4">Experiment &amp; Channel</div>
            <div className="col-span-6 relative flex justify-between px-1">
              <span>{windowStart}</span>
              <span className="text-[#E5C992] font-bold">Today ({todayIso})</span>
              <span>{windowEnd}</span>
            </div>
            <div className="col-span-2 text-right">Status &amp; Loop</div>
          </div>

          {visibleExperiments.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">
              No active test windows or checkpoints yet. Add a 3-week LinkedIn format test, 14-day delayed wave, or Outreach Day 7 → 14 sequence above.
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
                        {ch?.shortLabel || exp.channel} · {TYPE_LABEL[exp.experiment_type]} ·{' '}
                        {exp.start_date} → {exp.end_date}
                      </p>
                      {(exp.outcome_note || exp.hypothesis) && (
                        <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                          {exp.outcome_note || exp.hypothesis}
                        </p>
                      )}
                    </div>

                    {/* Gantt Bar Track */}
                    <div className="col-span-6 relative h-7 rounded-lg bg-slate-900/90 border border-slate-800/80 overflow-hidden">
                      {/* Today Vertical Line */}
                      <div
                        className="absolute top-0 bottom-0 w-px bg-[#C9A66B]/60 z-10"
                        style={{ left: `${todayOffsetPct}%` }}
                      />
                      {/* Duration Bar */}
                      <div
                        className="absolute top-1.5 bottom-1.5 rounded-md opacity-85 transition-all"
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                          backgroundColor: accent,
                        }}
                        title={`${exp.start_date} → ${exp.end_date}`}
                      />
                      {/* Checkpoint Diamond */}
                      {cpPct !== null && (
                        <div
                          className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-amber-300 border border-slate-950 z-20"
                          style={{ left: `${cpPct}%` }}
                          title={`Checkpoint: ${exp.checkpoint_date}`}
                        />
                      )}
                    </div>

                    {/* Status & Quick Actions */}
                    <div className="col-span-2 flex flex-col items-end gap-1">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${STATUS_BADGE[effectiveStatus]}`}
                      >
                        {effectiveStatus === 'checkpoint_due'
                          ? 'Checkpoint Due'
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
                            title="Mark Won & Log Outcome"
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

      {/* Inline Outcome Note Editor */}
      {editingNoteId && (
        <div className="rounded-xl bg-slate-950 border border-emerald-500/35 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 text-xs">
          <input
            type="text"
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Record what worked (e.g., How-To carousel doubled Saves & drove 4 email signups)..."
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

      {/* Add Experiment Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">Add Experiment / Checkpoint Window</h3>
                <p className="text-xs text-slate-400">
                  Turn analytics into an emotion-free feedback loop.
                </p>
              </div>
              <button
                type="button"
                onClick={closeAdd}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1-Click Presets */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#C9A66B]">
                Quick Playbook Presets
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => applyPreset('li_3wk')}
                  className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-200 text-[11px] font-semibold cursor-pointer hover:bg-sky-500/25"
                >
                  LinkedIn 3-Week Format Test
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('delayed_14d')}
                  className="px-2.5 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/30 text-cyan-200 text-[11px] font-semibold cursor-pointer hover:bg-cyan-500/25"
                >
                  TikTok / YT Delayed Wave (14d)
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset('outreach_7_14')}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-200 text-[11px] font-semibold cursor-pointer hover:bg-amber-500/25"
                >
                  Outreach Day 7 → Day 14 Wave
                </button>
              </div>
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
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Window Type</label>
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
                    <option value="delayed_wave">Delayed Distribution Wave</option>
                    <option value="outreach_checkpoint">Outreach Day 7 / 14 Checkpoint</option>
                    <option value="campaign_window">Campaign Window</option>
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
                  placeholder="e.g., LinkedIn Step-by-Step How-To Format Test"
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Start Date</label>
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
                  <label className="block text-slate-300 font-semibold mb-1">End Date</label>
                  <input
                    type="date"
                    required
                    value={form.end_date}
                    onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Hypothesis / Decision Rule
                </label>
                <textarea
                  rows={2}
                  value={form.hypothesis}
                  onChange={(e) => setForm({ ...form, hypothesis: e.target.value })}
                  placeholder="What are we testing and what signal decides if we repeat or iterate?"
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={closeAdd}
                  className="px-4 py-2 rounded-lg border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg bg-[#C9A66B] hover:bg-[#d8b87d] text-slate-950 font-bold cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Create Window'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
