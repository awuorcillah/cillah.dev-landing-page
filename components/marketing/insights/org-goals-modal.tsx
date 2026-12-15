'use client'

import { useState, useEffect } from 'react'
import { X, SlidersHorizontal, Check } from 'lucide-react'
import { toast } from 'sonner'
import {
  ORG_GOAL_PRESETS,
  type OrgGoalPresetId,
  type OrgInsightsGoals,
} from '@/lib/org-insights-goals'

interface OrgGoalsModalProps {
  open: boolean
  organizationSlug: string
  currentGoals: OrgInsightsGoals
  onClose: () => void
  onSaved: (nextGoals: OrgInsightsGoals) => void
}

export function OrgGoalsModal({
  open,
  organizationSlug,
  currentGoals,
  onClose,
  onSaved,
}: OrgGoalsModalProps) {
  const [form, setForm] = useState<OrgInsightsGoals>(currentGoals)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (open) {
      setForm(currentGoals)
    }
  }, [open, currentGoals])

  if (!open) return null

  const applyPreset = (presetId: Exclude<OrgGoalPresetId, 'custom'>) => {
    setForm({ ...ORG_GOAL_PRESETS[presetId].goals })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/marketing/insights/goals', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          goals: form,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not save goals.')
        return
      }
      const savedGoals: OrgInsightsGoals = json.goals || form
      try {
        window.localStorage.setItem(
          `cillah_org_insights_goals:${organizationSlug}`,
          JSON.stringify(savedGoals)
        )
      } catch {}
      onSaved(savedGoals)
      toast.success('Insights goals updated!')
      onClose()
    } catch {
      toast.error('Network error saving organization goals.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#C9A66B]" /> Customize Insights Goals
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Choose an industry preset or rename the metrics shown on cards, funnels, and tables.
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

        {/* Industry Presets */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#C9A66B]">
            1-Click Industry Presets
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(
              Object.entries(ORG_GOAL_PRESETS) as [
                Exclude<OrgGoalPresetId, 'custom'>,
                (typeof ORG_GOAL_PRESETS)['saas_agency']
              ][]
            ).map(([presetId, cfg]) => {
              const active = form.preset === presetId
              return (
                <button
                  key={presetId}
                  type="button"
                  onClick={() => applyPreset(presetId)}
                  className={`text-left rounded-xl p-2.5 border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#C9A66B]/15 border-[#C9A66B]/60 text-white'
                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold">{cfg.name}</span>
                    {active && <Check className="w-3.5 h-3.5 text-[#E5C992]" />}
                  </div>
                  <p className="text-[10px] text-slate-400 mt-0.5">{cfg.description}</p>
                </button>
              )
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-xs pt-2 border-t border-slate-800">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Primary Goal (Card 1)
              </label>
              <input
                type="text"
                required
                value={form.primaryGoalLabel}
                onChange={(e) =>
                  setForm({ ...form, preset: 'custom', primaryGoalLabel: e.target.value })
                }
                placeholder="e.g., Booked Consultations"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Primary Subtitle
              </label>
              <input
                type="text"
                value={form.primaryGoalSublabel}
                onChange={(e) =>
                  setForm({ ...form, preset: 'custom', primaryGoalSublabel: e.target.value })
                }
                placeholder="e.g., Custom systems & websites"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Secondary Goal (Card 2)
              </label>
              <input
                type="text"
                required
                value={form.secondaryGoalLabel}
                onChange={(e) =>
                  setForm({ ...form, preset: 'custom', secondaryGoalLabel: e.target.value })
                }
                placeholder="e.g., Signups or Property Leads"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Secondary Subtitle
              </label>
              <input
                type="text"
                value={form.secondaryGoalSublabel}
                onChange={(e) =>
                  setForm({ ...form, preset: 'custom', secondaryGoalSublabel: e.target.value })
                }
                placeholder="e.g., Ready-made SaaS plans"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
              />
            </div>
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
              {saving ? 'Saving...' : 'Save Goals'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
