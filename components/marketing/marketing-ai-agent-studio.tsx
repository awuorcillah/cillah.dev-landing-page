'use client'

import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import {
  Bot,
  Sparkles,
  Save,
  Loader2,
  ArrowDown,
  BookOpen,
  Users,
  KeyRound,
  Plus,
  Trash2,
  RotateCcw,
  Send,
  CheckCircle2,
  AlertTriangle,
  Layers,
  Tag,
  MessageSquare,
} from 'lucide-react'
import type { getRolePermissions } from '@/lib/marketing-config'
import {
  PLAYBOOK_TEMPLATES,
  type AiFlowState,
  type AiPlaybookChannels,
  type AiPlaybookConfig,
  type AiPlaybookRecord,
  type PlaybookTemplateId,
} from '@/lib/ai-agent-playbook-shared'

interface MarketingAiAgentStudioProps {
  organizationSlug: string
  permissions: ReturnType<typeof getRolePermissions>
}

type StudioTab = 'flow' | 'knowledge' | 'crm' | 'channels'

interface SalesRepRow {
  id: string
  full_name: string
  email: string
  role: string
  last_assigned_at: string | null
}

interface SimMessage {
  id: string
  role: 'user' | 'bot'
  text: string
  buttons?: Array<{ id: string; title: string }>
  labels?: string[]
  note?: string | null
}

const LABEL_PREVIEW_COLORS: Record<string, string> = {
  booked: 'bg-purple-500/20 border-purple-400/50 text-purple-200',
  signed_up: 'bg-teal-500/20 border-teal-400/50 text-teal-200',
  nurture: 'bg-blue-500/20 border-blue-400/50 text-blue-200',
  hot_lead: 'bg-orange-500/20 border-orange-400/55 text-orange-200',
  request_human: 'bg-red-500/20 border-red-400/55 text-red-200',
}

export default function MarketingAiAgentStudio({
  organizationSlug,
  permissions,
}: MarketingAiAgentStudioProps) {
  const [tab, setTab] = useState<StudioTab>('flow')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [canEdit, setCanEdit] = useState(Boolean(permissions.canPublishDirectly))

  const [enabled, setEnabled] = useState(false)
  const [channels, setChannels] = useState<AiPlaybookChannels>({
    whatsapp: true,
    instagram: false,
    facebook: false,
    email: false,
  })
  const [templateId, setTemplateId] = useState<PlaybookTemplateId>('cillah_agency')
  const [config, setConfig] = useState<AiPlaybookConfig>(PLAYBOOK_TEMPLATES.cillah_agency.config)

  // Status info from server
  const [hasOpenAiKey, setHasOpenAiKey] = useState(false)
  const [openAiKeySource, setOpenAiKeySource] = useState<'org_byok' | 'platform_env' | 'none'>('none')
  const [keyLast4, setKeyLast4] = useState<string | null>(null)
  const [modelName, setModelName] = useState('gpt-4o-mini')
  const [newApiKey, setNewApiKey] = useState('')
  const [savingKey, setSavingKey] = useState(false)

  const [whatsappConnected, setWhatsappConnected] = useState(false)
  const [whatsappAccountName, setWhatsappAccountName] = useState<string | null>(null)
  const [salesReps, setSalesReps] = useState<SalesRepRow[]>([])

  // Custom FAQ builder
  const [faqQ, setFaqQ] = useState('')
  const [faqA, setFaqA] = useState('')
  const [keywordsText, setKeywordsText] = useState('')

  // Built-in WhatsApp Test Simulator
  const [simMessages, setSimMessages] = useState<SimMessage[]>([])
  const [simFlowState, setSimFlowState] = useState<AiFlowState>({})
  const [simInput, setSimInput] = useState('')
  const [simRunning, setSimRunning] = useState(false)
  const [simActiveLabels, setSimActiveLabels] = useState<string[]>([])

  const loadPlaybook = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(
        `/api/marketing/ai/playbook?org=${encodeURIComponent(organizationSlug)}`,
        { cache: 'no-store' }
      )
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not load AI Agent settings.')
        return
      }
      const pb = json.playbook as AiPlaybookRecord
      setEnabled(Boolean(pb.enabled))
      setChannels(pb.channels)
      setTemplateId(pb.template_id)
      setConfig(pb.config)
      setKeywordsText((pb.config.escalationKeywords || []).join(', '))
      setHasOpenAiKey(Boolean(json.hasOpenAiKey))
      setOpenAiKeySource(json.openAiKeySource || 'none')
      setKeyLast4(json.keyLast4 || null)
      setModelName(json.modelName || 'gpt-4o-mini')
      setWhatsappConnected(Boolean(json.whatsappConnected))
      setWhatsappAccountName(json.whatsappAccountName || null)
      setSalesReps(Array.isArray(json.salesReps) ? json.salesReps : [])
      setCanEdit(Boolean(json.canEdit))
    } catch {
      toast.error('Network error loading AI Agent Studio.')
    } finally {
      setLoading(false)
    }
  }, [organizationSlug])

  useEffect(() => {
    loadPlaybook()
  }, [loadPlaybook])

  const handleSave = async (overrideEnabled?: boolean) => {
    if (!canEdit || saving) return
    setSaving(true)
    const nextEnabled = overrideEnabled !== undefined ? overrideEnabled : enabled
    const nextConfig: AiPlaybookConfig = {
      ...config,
      escalationKeywords: keywordsText
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
    }
    try {
      const res = await fetch('/api/marketing/ai/playbook', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          enabled: nextEnabled,
          channels,
          template_id: templateId,
          config: nextConfig,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not save AI Agent playbook.')
        return
      }
      setEnabled(nextEnabled)
      setConfig(nextConfig)
      toast.success(
        nextEnabled
          ? 'AI Agent saved & WhatsApp auto-reply is ON!'
          : 'AI Agent draft saved (auto-reply paused).'
      )
    } catch {
      toast.error('Network error saving playbook.')
    } finally {
      setSaving(false)
    }
  }

  const handleApplyTemplate = (id: PlaybookTemplateId) => {
    const tpl = PLAYBOOK_TEMPLATES[id]
    if (!tpl) return
    const cloned = JSON.parse(JSON.stringify(tpl.config)) as AiPlaybookConfig
    setTemplateId(id)
    setConfig(cloned)
    setKeywordsText(cloned.escalationKeywords.join(', '))
    toast.success(`Loaded "${tpl.label}" template — review & click Save.`)
  }

  const handleSaveApiKey = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newApiKey.trim() || savingKey) return
    setSavingKey(true)
    try {
      const res = await fetch('/api/marketing/ai/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          openai_api_key: newApiKey.trim(),
          model_name: modelName,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not save OpenAI API key.')
        return
      }
      setNewApiKey('')
      toast.success('Organization OpenAI API key encrypted & saved!')
      loadPlaybook()
    } catch {
      toast.error('Network error saving API key.')
    } finally {
      setSavingKey(false)
    }
  }

  const runSimTurn = async (text: string, interactiveId?: string | null) => {
    const clean = text.trim()
    if ((!clean && !interactiveId) || simRunning) return
    const userMsg: SimMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: clean || interactiveId || '',
    }
    const nextHistory = [...simMessages, userMsg]
    setSimMessages(nextHistory)
    setSimInput('')
    setSimRunning(true)

    try {
      const res = await fetch('/api/marketing/ai/playbook/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          config: {
            ...config,
            escalationKeywords: keywordsText
              .split(',')
              .map((k) => k.trim())
              .filter(Boolean),
          },
          flowState: simFlowState,
          outboundCount: simMessages.filter((m) => m.role === 'bot').length,
          transcript: nextHistory.map((m) => ({ role: m.role, text: m.text })),
          latestText: clean || interactiveId || '',
          interactiveId: interactiveId || null,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Simulator error.')
        return
      }
      setSimFlowState(json.nextState || {})
      if (Array.isArray(json.labelsToAdd) && json.labelsToAdd.length > 0) {
        setSimActiveLabels((prev) => Array.from(new Set([...prev, ...json.labelsToAdd])))
      }
      const botText = json.escalate
        ? `🚨 Handed off to human team: ${json.escalationReason || 'Escalated'}`
        : String(json.reply || '')
      setSimMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          role: 'bot',
          text: botText,
          buttons: Array.isArray(json.buttons) ? json.buttons : [],
          labels: Array.isArray(json.labelsToAdd) ? json.labelsToAdd : [],
          note: json.crmActionPreview || null,
        },
      ])
    } catch {
      toast.error('Network error running simulator.')
    } finally {
      setSimRunning(false)
    }
  }

  const resetSimulator = () => {
    setSimMessages([])
    setSimFlowState({})
    setSimActiveLabels([])
    setSimInput('')
  }

  if (loading) {
    return (
      <div className="rounded-3xl bg-[#0F1422] border border-white/10 py-20 flex items-center justify-center gap-2.5 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#C9A66B]" />
        <span>Loading AI Agent Studio...</span>
      </div>
    )
  }

  return (
    <div className="space-y-4 w-full min-w-0">
      {/* Top Status & Master Switch Card */}
      <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5 text-cyan-300" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-black text-white">AI Agent Studio</h2>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                  enabled && channels.whatsapp
                    ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                    : 'bg-slate-800 border-white/10 text-slate-400'
                }`}
              >
                {enabled && channels.whatsapp ? 'WhatsApp Live' : 'Draft / Paused'}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Visual step-by-step builder (no n8n required). Every reply asks at most{' '}
              <strong className="text-slate-200">1 question at a time</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canEdit || saving}
            onClick={() => handleSave(!enabled)}
            className={`px-3.5 h-9 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
              enabled
                ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200 hover:bg-emerald-500/30'
                : 'bg-[#090B12] border-white/15 text-slate-300 hover:text-white'
            }`}
          >
            {enabled ? 'Auto-Reply: ON' : 'Auto-Reply: OFF'}
          </button>
          <button
            type="button"
            disabled={!canEdit || saving}
            onClick={() => handleSave()}
            className="inline-flex items-center gap-1.5 px-4 h-9 rounded-xl bg-[#C9A66B] hover:bg-[#D9B97E] text-[#090B12] text-xs font-black transition-colors cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save Playbook</span>
          </button>
        </div>
      </div>

      {/* 4 Clean Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'flow', label: 'Visual Flow', Icon: Layers },
            { id: 'knowledge', label: 'Knowledge & FAQs', Icon: BookOpen },
            { id: 'crm', label: 'CRM & Round-Robin', Icon: Users },
            { id: 'channels', label: 'Channels, Key & Test Chat', Icon: KeyRound },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = tab === id
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? 'bg-[#C9A66B]/20 border-[#C9A66B]/60 text-[#E5C687]'
                  : 'bg-[#0F1422] border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          )
        })}
      </div>

      {/* TAB 1: VISUAL FLOW (No-n8n step-by-step cards) */}
      {tab === 'flow' && (
        <div className="space-y-4">
          {/* 1-Click Starter Templates */}
          <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-black uppercase tracking-wider text-[#C9A66B]">
                1-Click Starter Templates
              </p>
              <span className="text-[10px] text-slate-400">Pick one &amp; customize below</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {(Object.keys(PLAYBOOK_TEMPLATES) as PlaybookTemplateId[]).map((id) => {
                const tpl = PLAYBOOK_TEMPLATES[id]
                const active = templateId === id
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => handleApplyTemplate(id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer disabled:opacity-60 ${
                      active
                        ? 'bg-[#C9A66B]/15 border-[#C9A66B]/60'
                        : 'bg-[#090B12] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <p className="text-xs font-bold text-white">{tpl.label}</p>
                    <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">{tpl.description}</p>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Connected Step Cards */}
          <div className="max-w-3xl mx-auto space-y-2">
            {/* Step 1 */}
            <div className="rounded-2xl bg-[#0F1422] border border-emerald-500/35 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-black uppercase">
                  Step 1 · Welcome &amp; Service Buttons
                </span>
                <span className="text-[10px] text-slate-400">0 AI tokens</span>
              </div>
              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-slate-300">Welcome Message</label>
                <textarea
                  rows={2}
                  value={config.welcomeMessage}
                  onChange={(e) => setConfig({ ...config, welcomeMessage: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {config.serviceOptions.map((svc, idx) => (
                  <div
                    key={svc.id}
                    className="rounded-xl bg-[#090B12] border border-white/10 p-2.5 space-y-1.5"
                  >
                    <p className="text-[10px] font-bold text-slate-400">Button {idx + 1} (max 20 chars)</p>
                    <input
                      type="text"
                      maxLength={20}
                      value={svc.title}
                      onChange={(e) => {
                        const next = [...config.serviceOptions]
                        next[idx] = { ...svc, title: e.target.value }
                        setConfig({ ...config, serviceOptions: next })
                      }}
                      className="w-full h-8 px-2 rounded-lg bg-[#0F1422] border border-white/10 text-xs font-bold text-white focus:outline-none focus:border-[#C9A66B]"
                    />
                    <textarea
                      rows={2}
                      value={svc.description}
                      onChange={(e) => {
                        const next = [...config.serviceOptions]
                        next[idx] = { ...svc, description: e.target.value }
                        setConfig({ ...config, serviceOptions: next })
                      }}
                      placeholder="Short plain-English summary..."
                      className="w-full px-2 py-1.5 rounded-lg bg-[#0F1422] border border-white/10 text-[10px] text-slate-300 focus:outline-none focus:border-[#C9A66B]"
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-center py-0.5">
              <ArrowDown className="w-4 h-4 text-[#C9A66B]/70" />
            </div>

            {/* Step 2 */}
            <div className="rounded-2xl bg-[#0F1422] border border-cyan-500/35 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/40 text-cyan-300 text-[10px] font-black uppercase">
                  Step 2 · Discovery (1 Question Only)
                </span>
              </div>
              <input
                type="text"
                value={config.discoveryQuestion}
                onChange={(e) => setConfig({ ...config, discoveryQuestion: e.target.value })}
                className="w-full h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
              />
            </div>

            <div className="flex justify-center py-0.5">
              <ArrowDown className="w-4 h-4 text-[#C9A66B]/70" />
            </div>

            {/* Step 3 */}
            <div className="rounded-2xl bg-[#0F1422] border border-purple-500/35 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="px-2.5 py-0.5 rounded-full bg-purple-500/15 border border-purple-400/40 text-purple-300 text-[10px] font-black uppercase">
                  Step 3 · Offer Fork (Custom · Sign Up · Nurture)
                </span>
              </div>
              <input
                type="text"
                value={config.offerQuestion}
                onChange={(e) => setConfig({ ...config, offerQuestion: e.target.value })}
                className="w-full h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
              />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#090B12] border border-orange-500/30 p-3 space-y-2">
                  <p className="text-[10px] font-black uppercase text-orange-300">
                    Path A · Custom Solution
                  </p>
                  <input
                    type="text"
                    maxLength={20}
                    value={config.offerButtons.customLabel}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        offerButtons: { ...config.offerButtons, customLabel: e.target.value },
                      })
                    }
                    className="w-full h-8 px-2 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                  />
                  <textarea
                    rows={3}
                    value={config.customOffer.pitchMessage}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        customOffer: { ...config.customOffer, pitchMessage: e.target.value },
                      })
                    }
                    className="w-full px-2 py-1.5 rounded-lg bg-[#0F1422] border border-white/10 text-[11px] text-slate-300"
                  />
                  <p className="text-[10px] text-slate-500">
                    Sends tracked booking link → labels <strong className="text-orange-300">Hot Lead</strong>, then <strong className="text-purple-300">Booked</strong> on payment.
                  </p>
                </div>

                <div className="rounded-xl bg-[#090B12] border border-teal-500/30 p-3 space-y-2">
                  <p className="text-[10px] font-black uppercase text-teal-300">
                    Path B · Ready-Made Sign Up
                  </p>
                  <input
                    type="text"
                    maxLength={20}
                    value={config.offerButtons.signupLabel}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        offerButtons: { ...config.offerButtons, signupLabel: e.target.value },
                      })
                    }
                    className="w-full h-8 px-2 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                  />
                  <textarea
                    rows={3}
                    value={config.signupOffer.pitchMessage}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        signupOffer: { ...config.signupOffer, pitchMessage: e.target.value },
                      })
                    }
                    className="w-full px-2 py-1.5 rounded-lg bg-[#0F1422] border border-white/10 text-[11px] text-slate-300"
                  />
                  <p className="text-[10px] text-slate-500">
                    Sends tracked signup link → labels <strong className="text-teal-300">Signed Up</strong> once finished.
                  </p>
                </div>

                <div className="rounded-xl bg-[#090B12] border border-blue-500/30 p-3 space-y-2">
                  <p className="text-[10px] font-black uppercase text-blue-300">
                    Path C · Nurture (1 by 1)
                  </p>
                  <input
                    type="text"
                    maxLength={20}
                    value={config.offerButtons.nurtureLabel}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        offerButtons: { ...config.offerButtons, nurtureLabel: e.target.value },
                      })
                    }
                    className="w-full h-8 px-2 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                  />
                  <textarea
                    rows={3}
                    value={config.nurtureOffer.askOptInMessage}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        nurtureOffer: { ...config.nurtureOffer, askOptInMessage: e.target.value },
                      })
                    }
                    className="w-full px-2 py-1.5 rounded-lg bg-[#0F1422] border border-white/10 text-[11px] text-slate-300"
                  />
                  <p className="text-[10px] text-slate-500">
                    Asks Name → Email → Phone (1 question each), saves to CRM &amp; labels <strong className="text-blue-300">Nurture</strong>.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-center py-0.5">
              <ArrowDown className="w-4 h-4 text-[#C9A66B]/70" />
            </div>

            {/* Step 4 */}
            <div className="rounded-2xl bg-[#0F1422] border border-red-500/35 p-4 space-y-2">
              <span className="px-2.5 py-0.5 rounded-full bg-red-500/15 border border-red-400/40 text-red-300 text-[10px] font-black uppercase">
                Step 4 · Human Escalation Rules
              </span>
              <p className="text-[11px] text-slate-400">
                Comma-separated keywords that immediately flag the chat{' '}
                <strong className="text-red-300">Request Human</strong>:
              </p>
              <input
                type="text"
                value={keywordsText}
                onChange={(e) => setKeywordsText(e.target.value)}
                placeholder="speak to human, refund, complaint..."
                className="w-full h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
              />
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KNOWLEDGE & FAQS */}
      {tab === 'knowledge' && (
        <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
            <div>
              <h3 className="text-sm font-bold text-white">Public Knowledge &amp; FAQs</h3>
              <p className="text-xs text-slate-400">
                The AI only reads public FAQs — never private CRM or internal admin data.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.useFrontEndFaqs}
                onChange={(e) => setConfig({ ...config, useFrontEndFaqs: e.target.checked })}
                className="rounded border-white/20 accent-[#C9A66B]"
              />
              <span>Use Front-End Website FAQs</span>
            </label>
          </div>

          <div className="space-y-2">
            {config.customFaqs.length === 0 ? (
              <p className="text-xs text-slate-500 py-3">
                No custom Q&amp;As added yet. Add business-specific answers below.
              </p>
            ) : (
              config.customFaqs.map((item, idx) => (
                <div
                  key={`${idx}-${item.question.slice(0, 10)}`}
                  className="rounded-xl bg-[#090B12] border border-white/10 p-3 flex items-start justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-bold text-[#E5C687]">Q: {item.question}</p>
                    <p className="text-xs text-slate-300 leading-relaxed">A: {item.answer}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setConfig({
                        ...config,
                        customFaqs: config.customFaqs.filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1.5 rounded-lg text-slate-500 hover:text-red-300 hover:bg-red-500/10 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl bg-[#090B12] border border-white/10 p-3.5 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Add Custom Q&amp;A
            </p>
            <input
              type="text"
              value={faqQ}
              onChange={(e) => setFaqQ(e.target.value)}
              placeholder="Question (e.g. How long does setup take?)"
              className="w-full h-9 px-3 rounded-xl bg-[#0F1422] border border-white/10 text-xs text-white"
            />
            <textarea
              rows={2}
              value={faqA}
              onChange={(e) => setFaqA(e.target.value)}
              placeholder="Short, plain-English answer..."
              className="w-full px-3 py-2 rounded-xl bg-[#0F1422] border border-white/10 text-xs text-white"
            />
            <button
              type="button"
              onClick={() => {
                if (!faqQ.trim() || !faqA.trim()) return
                setConfig({
                  ...config,
                  customFaqs: [
                    ...config.customFaqs,
                    { question: faqQ.trim(), answer: faqA.trim() },
                  ],
                })
                setFaqQ('')
                setFaqA('')
                toast.success('Added Q&A — remember to click Save Playbook.')
              }}
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-xl bg-[#C9A66B]/20 border border-[#C9A66B]/50 text-[#E5C687] text-xs font-bold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add FAQ</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: CRM & ROUND-ROBIN */}
      {tab === 'crm' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 space-y-3">
            <h3 className="text-sm font-bold text-white">Automated CRM Actions</h3>
            {(
              [
                {
                  key: 'createCrmLead',
                  label: 'Save Nurture Leads to CRM (Name, Email & Phone)',
                  desc: 'Adds "not ready yet" leads directly to sales_leads under stage Nurture.',
                },
                {
                  key: 'draftPreCallNotes',
                  label: 'Draft AI Pre-Call Prep Notes',
                  desc: 'Summarizes the WhatsApp chat into 4–5 bullets before the rep jumps on the call.',
                },
                {
                  key: 'roundRobinAssign',
                  label: 'Round-Robin Sales Rep Assignment',
                  desc: 'Automatically assigns each lead to the active sales rep who waited longest.',
                },
                {
                  key: 'autoLabelChats',
                  label: 'Auto-Label Chats (keeps AI Bot as handler)',
                  desc: 'Applies Booked (Purple), Signed Up (Teal), Nurture (Blue), Hot Lead (Orange), Request Human (Red).',
                },
                {
                  key: 'sendReminderPrefButtons',
                  label: 'Send WhatsApp Reminder-Choice Buttons',
                  desc: 'After payment, asks [WhatsApp] [Email] [Both] for 24h & 1h reminders.',
                },
              ] as const
            ).map((opt) => (
              <label
                key={opt.key}
                className="flex items-start gap-3 p-3 rounded-xl bg-[#090B12] border border-white/[0.07] cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={config.tools[opt.key]}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      tools: { ...config.tools, [opt.key]: e.target.checked },
                    })
                  }
                  className="mt-0.5 accent-[#C9A66B]"
                />
                <div>
                  <p className="text-xs font-bold text-white">{opt.label}</p>
                  <p className="text-[11px] text-slate-400">{opt.desc}</p>
                </div>
              </label>
            ))}
          </div>

          <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 space-y-3">
            <div>
              <h3 className="text-sm font-bold text-white">Active Sales Reps (Round-Robin Queue)</h3>
              <p className="text-xs text-slate-400">
                The next lead always goes to the rep at the top (oldest &ldquo;Last Assigned&rdquo; time).
              </p>
            </div>
            {salesReps.length === 0 ? (
              <div className="rounded-xl bg-[#090B12] border border-white/10 p-4 text-xs text-slate-400">
                No sales reps found yet — leads currently default to <strong className="text-white">Atulah</strong>.
              </div>
            ) : (
              <div className="space-y-2">
                {salesReps.map((rep, idx) => (
                  <div
                    key={rep.id}
                    className="rounded-xl bg-[#090B12] border border-white/10 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-[#C9A66B]/20 text-[#E5C687]">
                          #{idx + 1}
                        </span>
                        <p className="text-xs font-bold text-white truncate">{rep.full_name}</p>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{rep.email}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[10px] text-slate-500 uppercase font-bold">Last Lead</p>
                      <p className="text-[11px] text-slate-200">
                        {rep.last_assigned_at
                          ? new Date(rep.last_assigned_at).toLocaleDateString('en-US', {
                              month: 'short',
                              day: 'numeric',
                              hour: 'numeric',
                              minute: '2-digit',
                            })
                          : 'Never'}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: CHANNELS, BYOK KEY & TEST SIMULATOR */}
      {tab === 'channels' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-4">
            {/* Channels */}
            <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 space-y-3">
              <h3 className="text-sm font-bold text-white">Connected Channels</h3>
              <label className="flex items-center justify-between p-3 rounded-xl bg-[#090B12] border border-emerald-500/30 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-white">WhatsApp Business</p>
                  <p className="text-[11px] text-slate-400">
                    {whatsappConnected
                      ? `Connected: ${whatsappAccountName}`
                      : 'Not connected yet — connect via + Connect → WhatsApp'}
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={channels.whatsapp}
                  onChange={(e) => setChannels({ ...channels, whatsapp: e.target.checked })}
                  className="accent-emerald-400 w-4 h-4"
                />
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['instagram', 'facebook', 'email'] as const).map((ch) => (
                  <label
                    key={ch}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#090B12] border border-white/10 text-xs text-slate-300 capitalize cursor-pointer"
                  >
                    <span>{ch}</span>
                    <input
                      type="checkbox"
                      checked={channels[ch]}
                      onChange={(e) => setChannels({ ...channels, [ch]: e.target.checked })}
                      className="accent-[#C9A66B]"
                    />
                  </label>
                ))}
              </div>
            </div>

            {/* Per-Org BYOK OpenAI Key */}
            <form
              onSubmit={handleSaveApiKey}
              className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">Organization OpenAI API Key (BYOK)</h3>
                {hasOpenAiKey ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
                    <CheckCircle2 className="w-3 h-3" />
                    {openAiKeySource === 'org_byok'
                      ? `Own Key ••••${keyLast4 || ''}`
                      : 'Platform Default'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[10px] font-bold">
                    <AlertTriangle className="w-3 h-3" /> Missing Key
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                Every signed-up organization uses its own encrypted OpenAI key so each client pays strictly for their own AI usage.
              </p>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={newApiKey}
                  onChange={(e) => setNewApiKey(e.target.value)}
                  placeholder="sk-..."
                  className="flex-1 h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white"
                />
                <button
                  type="submit"
                  disabled={!newApiKey.trim() || savingKey}
                  className="px-3.5 h-9 rounded-xl bg-[#C9A66B] text-[#090B12] text-xs font-black cursor-pointer disabled:opacity-40"
                >
                  {savingKey ? 'Saving...' : 'Save Key'}
                </button>
              </div>
            </form>
          </div>

          {/* Built-in WhatsApp Test Simulator */}
          <div className="rounded-2xl bg-[#0F1422] border border-cyan-500/30 flex flex-col overflow-hidden h-[500px]">
            <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0B141A] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white truncate">WhatsApp Test Simulator</p>
                  <p className="text-[10px] text-slate-400">
                    Try the full flow &amp; buttons safely before going live
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={resetSimulator}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[10px] font-bold text-slate-300 cursor-pointer shrink-0"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>

            {simActiveLabels.length > 0 && (
              <div className="px-3 py-1.5 bg-[#090B12] border-b border-white/[0.06] flex flex-wrap items-center gap-1.5">
                <Tag className="w-3 h-3 text-slate-400" />
                {simActiveLabels.map((lbl) => (
                  <span
                    key={lbl}
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold capitalize ${
                      LABEL_PREVIEW_COLORS[lbl] || 'bg-slate-800 border-white/10 text-slate-200'
                    }`}
                  >
                    {lbl.replace('_', ' ')}
                  </span>
                ))}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5 bg-[#0B141A]">
              {simMessages.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Sparkles className="w-5 h-5 text-cyan-300 mx-auto" />
                  <p className="text-xs font-bold text-slate-300">Send &ldquo;Hi&rdquo; to test your agent</p>
                  <p className="text-[11px] text-slate-500">
                    Click buttons or type FAQs to preview every branch &amp; auto-label.
                  </p>
                </div>
              ) : (
                simMessages.map((m) => (
                  <div
                    key={m.id}
                    className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'} gap-1.5`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-3 py-2 text-xs whitespace-pre-wrap leading-relaxed ${
                        m.role === 'user'
                          ? 'bg-emerald-600/30 border border-emerald-500/40 text-white'
                          : 'bg-[#1F2C34] border border-white/10 text-slate-100'
                      }`}
                    >
                      {m.text}
                    </div>
                    {m.buttons && m.buttons.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 max-w-[90%]">
                        {m.buttons.map((btn) => (
                          <button
                            key={btn.id}
                            type="button"
                            disabled={simRunning}
                            onClick={() => runSimTurn(btn.title, btn.id)}
                            className="px-2.5 py-1 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/45 text-cyan-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {btn.title}
                          </button>
                        ))}
                      </div>
                    )}
                    {m.note && (
                      <p className="text-[10px] text-[#E5C687]/90 px-1 max-w-[88%]">
                        ⚡ {m.note}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                runSimTurn(simInput)
              }}
              className="p-2.5 border-t border-white/[0.08] bg-[#0F1422] flex items-center gap-2"
            >
              <input
                type="text"
                value={simInput}
                onChange={(e) => setSimInput(e.target.value)}
                placeholder="Type as a customer (e.g. Hi)..."
                className="flex-1 h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
              />
              <button
                type="submit"
                disabled={simRunning || !simInput.trim()}
                className="h-9 px-3 rounded-xl bg-[#C9A66B] text-[#090B12] font-black text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                {simRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
