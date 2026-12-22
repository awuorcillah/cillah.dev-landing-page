'use client'

import { useState, useEffect, useCallback } from 'react'
import { toast } from 'sonner'
import {
  Bot,
  Sparkles,
  Plus,
  Loader2,
  Save,
  Play,
  Zap,
  ArrowLeft,
  Trash2,
  GitBranch,
  Wrench,
  BookOpen,
  Braces,
  Radio,
  MessageSquare,
  Phone,
  Target,
  CheckCircle2,
  Copy,
  X,
  RotateCcw,
  Send,
  Tag,
  KeyRound,
  AlertTriangle,
  LayoutGrid,
} from 'lucide-react'
import type { getRolePermissions } from '@/lib/marketing-config'
import AiWorkflowCanvas from '@/components/marketing/ai-workflow-canvas'
import {
  DEFAULT_SYSTEM_TOOLS,
  PUBLISH_CHANNEL_META,
  SYSTEM_VARIABLES,
  WORKFLOW_TEMPLATES,
  type AiAgentProjectRecord,
  type GlobalCustomTool,
  type ProjectObjective,
  type ProjectType,
  type PublishChannelId,
  type WorkflowDefinition,
} from '@/lib/ai-workflow-types'
import type { WorkflowExecutionState } from '@/lib/ai-workflow-engine'

interface MarketingAiAgentStudioProps {
  organizationSlug: string
  permissions: ReturnType<typeof getRolePermissions>
}

type HomeTab = 'projects' | 'templates'
type EditorSection = 'agent' | 'workflows' | 'tools' | 'knowledge' | 'variables' | 'channels'
type AgentSubTab = 'global_prompt' | 'instructions' | 'behaviour'

interface SalesRepRow {
  id: string
  full_name: string
  email: string
  role: string
  last_assigned_at: string | null
}

interface SimMsg {
  id: string
  role: 'user' | 'bot'
  text: string
  buttons?: Array<{ id: string; title: string }>
  note?: string | null
}

const LABEL_PILL_CLASSES: Record<string, string> = {
  booked: 'bg-purple-500/20 border-purple-400/50 text-purple-200',
  signed_up: 'bg-teal-500/20 border-teal-400/50 text-teal-200',
  nurture: 'bg-blue-500/20 border-blue-400/50 text-blue-200',
  hot_lead: 'bg-orange-500/20 border-orange-400/55 text-orange-200',
  request_human: 'bg-red-500/20 border-red-400/55 text-red-200',
  resolved: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
}

export default function MarketingAiAgentStudio({
  organizationSlug,
  permissions,
}: MarketingAiAgentStudioProps) {
  const [loading, setLoading] = useState(true)
  const [projects, setProjects] = useState<AiAgentProjectRecord[]>([])
  const [activeProject, setActiveProject] = useState<AiAgentProjectRecord | null>(null)
  const [homeTab, setHomeTab] = useState<HomeTab>('projects')
  const [canEdit, setCanEdit] = useState(Boolean(permissions.canPublishDirectly))

  // Editor nav
  const [section, setSection] = useState<EditorSection>('agent')
  const [agentSubTab, setAgentSubTab] = useState<AgentSubTab>('global_prompt')
  const [activeWorkflowId, setActiveWorkflowId] = useState<string>('')
  const [saving, setSaving] = useState(false)

  // Org metadata
  const [hasOpenAiKey, setHasOpenAiKey] = useState(false)
  const [openAiKeySource, setOpenAiKeySource] = useState<'org_byok' | 'platform_env' | 'none'>('none')
  const [keyLast4, setKeyLast4] = useState<string | null>(null)
  const [newApiKey, setNewApiKey] = useState('')
  const [savingKey, setSavingKey] = useState(false)
  const [salesReps, setSalesReps] = useState<SalesRepRow[]>([])
  const [connectedChannels, setConnectedChannels] = useState<Record<string, { connected: boolean; name: string | null; handle?: string | null }>>({})
  const [webhookConfig, setWebhookConfig] = useState({
    metaCallbackUrl: 'https://www.cillah.dev/api/marketing/webhooks/meta',
    metaVerifyToken: 'cillah_meta_webhook_2026',
  })

  // Modals
  const [newModalOpen, setNewModalOpen] = useState(false)
  const [newProjName, setNewProjName] = useState('')
  const [newProjType, setNewProjType] = useState<ProjectType>('chat')
  const [newProjObjective, setNewProjObjective] = useState<ProjectObjective>('conversion')
  const [creating, setCreating] = useState(false)
  const [buildWithCillahOpen, setBuildWithCillahOpen] = useState(false)

  const [publishModalOpen, setPublishModalOpen] = useState(false)
  const [publishSelection, setPublishSelection] = useState<PublishChannelId[]>([])
  const [publishing, setPublishing] = useState(false)

  // Channels & Webhooks selection
  const [selectedWebhookChannel, setSelectedWebhookChannel] = useState<PublishChannelId>('whatsapp')

  // Forms inside Knowledge / Variables / Tools
  const [faqQ, setFaqQ] = useState('')
  const [faqA, setFaqA] = useState('')
  const [varNameInput, setVarNameInput] = useState('')
  const [varDescInput, setVarDescInput] = useState('')
  const [toolName, setToolName] = useState('')
  const [toolKind, setToolKind] = useState<'api' | 'function' | 'mcp'>('api')
  const [toolEndpoint, setToolEndpoint] = useState('')
  const [toolDesc, setToolDesc] = useState('')
  const [newRuleText, setNewRuleText] = useState('')
  const [keywordsText, setKeywordsText] = useState('')

  // Run Simulator slide-over drawer
  const [runOpen, setRunOpen] = useState(false)
  const [simMessages, setSimMessages] = useState<SimMsg[]>([])
  const [simState, setSimState] = useState<WorkflowExecutionState>({ variables: {} })
  const [simVisited, setSimVisited] = useState<string[]>([])
  const [simLabels, setSimLabels] = useState<string[]>([])
  const [simInput, setSimInput] = useState('')
  const [simRunning, setSimRunning] = useState(false)

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(
        `/api/marketing/ai/projects?org=${encodeURIComponent(organizationSlug)}`,
        { cache: 'no-store' }
      )
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not load AI projects.')
        return
      }
      setProjects(Array.isArray(json.projects) ? json.projects : [])
      setHasOpenAiKey(Boolean(json.hasOpenAiKey))
      setOpenAiKeySource(json.openAiKeySource || 'none')
      setKeyLast4(json.keyLast4 || null)
      setSalesReps(Array.isArray(json.salesReps) ? json.salesReps : [])
      setConnectedChannels(json.connectedChannels || {})
      if (json.webhookConfig) setWebhookConfig(json.webhookConfig)
      setCanEdit(Boolean(json.canEdit))
    } catch {
      toast.error('Network error loading AI Agent Studio.')
    } finally {
      setLoading(false)
    }
  }, [organizationSlug])

  useEffect(() => {
    loadData()
  }, [loadData])

  const openProjectEditor = (proj: AiAgentProjectRecord, initialSection: EditorSection = 'agent') => {
    setActiveProject(proj)
    setSection(initialSection)
    setActiveWorkflowId(proj.workflows?.[0]?.id || '')
    setKeywordsText((proj.agent_config?.behaviour?.escalationKeywords || []).join(', '))
    setPublishSelection(Array.isArray(proj.published_channels) ? proj.published_channels : [])
    setSimMessages([])
    setSimState({ variables: {} })
    setSimVisited([])
    setSimLabels([])
  }

  const handleCreateProject = async (opts: { templateId?: string }) => {
    if (creating) return
    setCreating(true)
    try {
      const res = await fetch('/api/marketing/ai/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          name:
            newProjName.trim() ||
            (opts.templateId
              ? WORKFLOW_TEMPLATES.find((t) => t.id === opts.templateId)?.name
              : 'Untitled Agent'),
          type: newProjType,
          objective: newProjObjective,
          templateId: opts.templateId || null,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.project) {
        toast.error(json.error || 'Could not create project.')
        return
      }
      setProjects((prev) => [json.project, ...prev])
      setNewModalOpen(false)
      setNewProjName('')
      openProjectEditor(json.project, opts.templateId ? 'workflows' : 'agent')
      toast.success(`Created "${json.project.name}"!`)
    } catch {
      toast.error('Network error creating project.')
    } finally {
      setCreating(false)
    }
  }

  const handleSaveProject = async (override?: Partial<AiAgentProjectRecord>) => {
    if (!activeProject || !canEdit || saving) return false
    setSaving(true)
    const nextProject: AiAgentProjectRecord = {
      ...activeProject,
      ...override,
      agent_config: {
        ...activeProject.agent_config,
        behaviour: {
          ...activeProject.agent_config.behaviour,
          escalationKeywords: keywordsText
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean),
        },
      },
    }
    try {
      const res = await fetch(`/api/marketing/ai/projects/${encodeURIComponent(activeProject.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          name: nextProject.name,
          type: nextProject.type,
          objective: nextProject.objective,
          status: nextProject.status,
          published_channels: nextProject.published_channels,
          agent_config: nextProject.agent_config,
          workflows: nextProject.workflows,
          tools_config: nextProject.tools_config,
          knowledge_base: nextProject.knowledge_base,
          variables: nextProject.variables,
        }),
      })
      const json = await res.json()
      if (!res.ok || !json.project) {
        toast.error(json.error || 'Could not save project.')
        return false
      }
      setActiveProject(json.project)
      setProjects((prev) => prev.map((p) => (p.id === json.project.id ? json.project : p)))
      if (!override) toast.success('Project saved!')
      return true
    } catch {
      toast.error('Network error saving project.')
      return false
    } finally {
      setSaving(false)
    }
  }

  const handlePublish = async () => {
    if (!activeProject || publishing) return
    setPublishing(true)
    const nextStatus = publishSelection.length > 0 ? 'published' : 'draft'
    const ok = await handleSaveProject({
      status: nextStatus,
      published_channels: publishSelection,
    })
    setPublishing(false)
    if (ok) {
      setPublishModalOpen(false)
      toast.success(
        publishSelection.length > 0
          ? `Published live on ${publishSelection.join(', ')}!`
          : 'Project set back to Draft (all channels paused).'
      )
    }
  }

  const handleDeleteProject = async (id: string, name: string) => {
    if (!confirm(`Delete project "${name}"? This cannot be undone.`)) return
    try {
      const res = await fetch(
        `/api/marketing/ai/projects/${encodeURIComponent(id)}?org=${encodeURIComponent(organizationSlug)}`,
        { method: 'DELETE' }
      )
      if (!res.ok) {
        toast.error('Could not delete project.')
        return
      }
      setProjects((prev) => prev.filter((p) => p.id !== id))
      if (activeProject?.id === id) setActiveProject(null)
      toast.success(`Deleted "${name}".`)
    } catch {
      toast.error('Network error deleting project.')
    }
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
          model_name: activeProject?.agent_config?.behaviour?.model || 'gpt-4o-mini',
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not save OpenAI API key.')
        return
      }
      setNewApiKey('')
      toast.success('API key encrypted & saved for this organization!')
      loadData()
    } catch {
      toast.error('Network error saving API key.')
    } finally {
      setSavingKey(false)
    }
  }

  const runSimTurn = async (text: string, interactiveId?: string | null) => {
    if (!activeProject || simRunning) return
    const clean = text.trim()
    if (!clean && !interactiveId) return
    const userMsg: SimMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean || interactiveId || '',
    }
    const nextHist = [...simMessages, userMsg]
    setSimMessages(nextHist)
    setSimInput('')
    setSimRunning(true)

    try {
      const res = await fetch(
        `/api/marketing/ai/projects/${encodeURIComponent(activeProject.id)}/run`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organization_slug: organizationSlug,
            project: activeProject,
            workflowId: activeWorkflowId || activeProject.workflows[0]?.id,
            state: simState,
            transcript: nextHist.map((m) => ({ role: m.role, text: m.text })),
            latestText: clean || interactiveId || '',
            interactiveId: interactiveId || null,
          }),
        }
      )
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Test run failed.')
        return
      }
      setSimState(json.nextState || { variables: {} })
      if (Array.isArray(json.visitedNodeIds)) {
        setSimVisited(json.visitedNodeIds)
      }
      if (Array.isArray(json.labelsToAdd) && json.labelsToAdd.length > 0) {
        setSimLabels((prev) => Array.from(new Set([...prev, ...json.labelsToAdd])))
      }
      const botText = json.escalate
        ? `🚨 Handed off to human team: ${json.escalationReason || 'Escalated'}`
        : String(json.reply || '')
      setSimMessages((prev) => [
        ...prev,
        {
          id: `b_${Date.now()}`,
          role: 'bot',
          text: botText,
          buttons: Array.isArray(json.buttons) ? json.buttons : [],
          note: json.crmActionPreview || null,
        },
      ])
    } catch {
      toast.error('Network error running simulator.')
    } finally {
      setSimRunning(false)
    }
  }

  const copyText = (val: string, label: string) => {
    try {
      navigator.clipboard.writeText(val)
      toast.success(`${label} copied!`)
    } catch {
      toast.error('Could not copy.')
    }
  }

  if (loading) {
    return (
      <div className="rounded-3xl bg-[#0F1422] border border-white/10 py-20 flex items-center justify-center gap-2.5 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-[#C9A66B]" />
        <span>Loading AI Agent Studio...</span>
      </div>
    )
  }

  // =========================================================================
  // HOME VIEW: Projects | Templates + New Project Modal
  // =========================================================================
  if (!activeProject) {
    return (
      <div className="space-y-5 w-full min-w-0">
        <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5 text-cyan-300" />
            </div>
            <div>
              <h2 className="text-base font-black text-white">AI Agent Studio</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Build visual workflows on a canvas, test with Run, and publish to WhatsApp &amp; social channels.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!canEdit}
            onClick={() => setNewModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 h-10 rounded-xl bg-[#C9A66B] hover:bg-[#D9B97E] text-[#090B12] text-xs font-black transition-colors cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            <span>New Project</span>
          </button>
        </div>

        {/* Projects / Templates switcher */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setHomeTab('projects')}
            className={`inline-flex items-center gap-1.5 px-4 h-9 rounded-xl border text-xs font-bold cursor-pointer ${
              homeTab === 'projects'
                ? 'bg-[#C9A66B]/20 border-[#C9A66B]/60 text-[#E5C687]'
                : 'bg-[#0F1422] border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>Projects ({projects.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setHomeTab('templates')}
            className={`inline-flex items-center gap-1.5 px-4 h-9 rounded-xl border text-xs font-bold cursor-pointer ${
              homeTab === 'templates'
                ? 'bg-[#C9A66B]/20 border-[#C9A66B]/60 text-[#E5C687]'
                : 'bg-[#0F1422] border-white/10 text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Templates ({WORKFLOW_TEMPLATES.length})</span>
          </button>
        </div>

        {homeTab === 'projects' ? (
          projects.length === 0 ? (
            <div className="rounded-3xl bg-[#0F1422] border border-dashed border-white/15 py-16 px-4 text-center space-y-3">
              <Bot className="w-8 h-8 text-slate-500 mx-auto" />
              <p className="text-sm font-bold text-white">No AI agent projects yet</p>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Click <strong>+ New Project</strong> to build from scratch or explore <strong>Templates</strong> to launch in seconds.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {projects.map((p) => (
                <div
                  key={p.id}
                  onClick={() => openProjectEditor(p, 'workflows')}
                  className="rounded-2xl bg-[#0F1422] hover:bg-[#13192B] border border-white/10 hover:border-[#C9A66B]/55 p-4 flex flex-col justify-between gap-4 cursor-pointer transition-all"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border ${
                          p.status === 'published'
                            ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                            : 'bg-slate-800 border-white/10 text-slate-400'
                        }`}
                      >
                        {p.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDeleteProject(p.id, p.name)
                          }}
                          className="p-1 rounded-lg text-slate-500 hover:text-red-300 hover:bg-red-500/10 cursor-pointer"
                          title="Delete project"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <h3 className="text-sm font-black text-white">{p.name}</h3>
                    <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                      <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-slate-300 capitalize inline-flex items-center gap-1">
                        {p.type === 'voice' ? <Phone className="w-2.5 h-2.5" /> : <MessageSquare className="w-2.5 h-2.5" />}
                        {p.type}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-200 capitalize inline-flex items-center gap-1">
                        <Target className="w-2.5 h-2.5" />
                        {p.objective}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-white/[0.07] text-[11px] text-slate-400">
                    <span>
                      {p.workflows?.[0]?.nodes?.length || 0} nodes ·{' '}
                      {p.published_channels?.length
                        ? p.published_channels.join(', ')
                        : 'Not published'}
                    </span>
                    <span className="text-[#E5C687] font-bold">Open →</span>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {WORKFLOW_TEMPLATES.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-2xl bg-[#0F1422] border border-white/10 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-[10px] font-bold capitalize">
                      {tpl.objective}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-300 text-[10px] font-bold capitalize">
                      {tpl.type}
                    </span>
                  </div>
                  <h3 className="text-sm font-black text-white">{tpl.name}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{tpl.tagline}</p>
                </div>
                <button
                  type="button"
                  disabled={!canEdit || creating}
                  onClick={() => handleCreateProject({ templateId: tpl.id })}
                  className="inline-flex items-center justify-center gap-1.5 px-4 h-9 rounded-xl bg-[#C9A66B] hover:bg-[#D9B97E] text-[#090B12] text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Use Template</span>
                </button>
              </div>
            ))}
          </div>
        )}

        {/* CREATE NEW PROJECT MODAL (Matches user's Voiceflow reference!) */}
        {newModalOpen && (
          <div className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-[#0F1422] border border-white/15 shadow-2xl p-6 space-y-5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-white">Create new project</h3>
                <button
                  type="button"
                  onClick={() => setNewModalOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Name</label>
                <input
                  type="text"
                  value={newProjName}
                  onChange={(e) => setNewProjName(e.target.value)}
                  placeholder="Enter project name"
                  className="w-full h-10 px-3 rounded-xl bg-[#090B12] border border-white/15 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Type</label>
                <div className="grid grid-cols-2 gap-2.5">
                  {(
                    [
                      { id: 'chat', label: 'Chat', Icon: MessageSquare },
                      { id: 'voice', label: 'Voice', Icon: Phone },
                    ] as const
                  ).map(({ id, label, Icon }) => {
                    const active = newProjType === id
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setNewProjType(id)}
                        className={`h-11 px-3 rounded-xl border text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                            : 'bg-[#090B12] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-300">Objective</label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNewProjObjective('resolution')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                      newProjObjective === 'resolution'
                        ? 'bg-sky-500/15 border-sky-400 text-sky-100'
                        : 'bg-[#090B12] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <p className="text-xs font-bold">Resolution</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Support &amp; solving issues
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewProjObjective('conversion')}
                    className={`p-3 rounded-xl border text-left cursor-pointer transition-colors ${
                      newProjObjective === 'conversion'
                        ? 'bg-sky-500/15 border-sky-400 text-sky-100'
                        : 'bg-[#090B12] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <p className="text-xs font-bold">Conversion</p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Leads, bookings &amp; sales
                    </p>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => handleCreateProject({})}
                  className="h-10 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/15 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Start from scratch'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewModalOpen(false)
                    setBuildWithCillahOpen(true)
                  }}
                  className="h-10 rounded-xl bg-[#C9A66B] hover:bg-[#D9B97E] text-[#090B12] text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Build with Cillah</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* BUILD WITH CILLAH MODAL (BYOK API key step) */}
        {buildWithCillahOpen && (
          <div className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="w-full max-w-md rounded-3xl bg-[#0F1422] border border-[#C9A66B]/40 shadow-2xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C9A66B]" />
                  <h3 className="text-base font-black text-white">Build with Cillah</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setBuildWithCillahOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Connect your organization&apos;s OpenAI API key below. Automated AI workflow generation is coming next — once your key is saved, you can start from scratch or launch one of our pre-built templates right away.
              </p>
              <form onSubmit={handleSaveApiKey} className="space-y-3">
                <input
                  type="password"
                  value={newApiKey}
                  onChange={(e) => setNewApiKey(e.target.value)}
                  placeholder="sk-..."
                  className="w-full h-10 px-3 rounded-xl bg-[#090B12] border border-white/15 text-xs text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={!newApiKey.trim() || savingKey}
                    className="flex-1 h-9 rounded-xl bg-[#C9A66B] text-[#090B12] text-xs font-black cursor-pointer disabled:opacity-40"
                  >
                    {savingKey ? 'Saving...' : 'Save API Key'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBuildWithCillahOpen(false)
                      setHomeTab('templates')
                    }}
                    className="flex-1 h-9 rounded-xl bg-white/[0.08] text-white text-xs font-bold cursor-pointer"
                  >
                    Browse Templates
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    )
  }

  // =========================================================================
  // PROJECT EDITOR VIEW (Voiceflow-inspired Sidebar + Top Bar + Canvas)
  // =========================================================================
  const activeWf: WorkflowDefinition | undefined =
    activeProject.workflows.find((w) => w.id === activeWorkflowId) || activeProject.workflows[0]

  return (
    <div className="space-y-4 w-full min-w-0">
      {/* EDITOR TOP BAR */}
      <div className="rounded-2xl bg-[#0F1422] border border-white/10 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setActiveProject(null)}
            className="inline-flex items-center gap-1 px-2.5 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-bold text-slate-200 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Projects</span>
          </button>
          <input
            type="text"
            value={activeProject.name}
            onChange={(e) => setActiveProject({ ...activeProject, name: e.target.value })}
            className="bg-transparent text-sm font-black text-white focus:outline-none border-b border-transparent focus:border-[#C9A66B] min-w-[140px] max-w-[240px]"
          />
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase border shrink-0 ${
              activeProject.status === 'published'
                ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                : 'bg-slate-800 border-white/10 text-slate-400'
            }`}
          >
            {activeProject.status === 'published' ? 'Published' : 'Draft'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving || !canEdit}
            onClick={() => handleSaveProject()}
            className="inline-flex items-center gap-1.5 px-3 h-8 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/10 text-xs font-bold text-white cursor-pointer disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>Save</span>
          </button>
          <button
            type="button"
            onClick={() => setRunOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Run</span>
          </button>
          <button
            type="button"
            disabled={!canEdit}
            onClick={() => {
              setPublishSelection(activeProject.published_channels || [])
              setPublishModalOpen(true)
            }}
            className="inline-flex items-center gap-1.5 px-3.5 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
          >
            <Zap className="w-3.5 h-3.5 fill-current" />
            <span>Publish</span>
          </button>
        </div>
      </div>

      {/* MAIN EDITOR GRID: Sidebar + Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[200px_1fr] gap-4 min-w-0">
        {/* LEFT SIDEBAR (NO Playbooks!) */}
        <aside className="rounded-2xl bg-[#0F1422] border border-white/10 p-2.5 flex lg:flex-col gap-1 overflow-x-auto [scrollbar-width:none] h-fit">
          <p className="hidden lg:block px-2.5 pt-1 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Build
          </p>
          {(
            [
              { id: 'agent', label: 'Agent', Icon: Bot },
              { id: 'workflows', label: 'Workflows', Icon: GitBranch },
              { id: 'tools', label: 'Tools', Icon: Wrench },
              { id: 'knowledge', label: 'Knowledge Base', Icon: BookOpen },
              { id: 'variables', label: 'Variables', Icon: Braces },
              { id: 'channels', label: 'Channels & Webhooks', Icon: Radio },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = section === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSection(id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#C9A66B]/20 text-[#E5C687] border border-[#C9A66B]/45'
                    : 'text-slate-300 hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            )
          })}
        </aside>

        {/* WORKSPACE AREA */}
        <div className="min-w-0">
          {/* 1. AGENT (Global prompt | Instructions | Behaviour) */}
          {section === 'agent' && (
            <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] pb-3">
                {(
                  [
                    { id: 'global_prompt', label: 'Global prompt' },
                    { id: 'instructions', label: 'Instructions' },
                    { id: 'behaviour', label: 'Behaviour' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAgentSubTab(t.id)}
                    className={`px-3.5 h-8 rounded-lg text-xs font-bold cursor-pointer ${
                      agentSubTab === t.id
                        ? 'bg-white/[0.12] text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {agentSubTab === 'global_prompt' && (
                <div className="space-y-4 max-w-2xl">
                  <div className="space-y-1.5">
                    <label className="text-sm font-black text-white">Role</label>
                    <textarea
                      rows={3}
                      value={activeProject.agent_config.globalPrompt.role}
                      onChange={(e) =>
                        setActiveProject({
                          ...activeProject,
                          agent_config: {
                            ...activeProject.agent_config,
                            globalPrompt: {
                              ...activeProject.agent_config.globalPrompt,
                              role: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-black text-white">Goal</label>
                    <textarea
                      rows={3}
                      value={activeProject.agent_config.globalPrompt.goal}
                      onChange={(e) =>
                        setActiveProject({
                          ...activeProject,
                          agent_config: {
                            ...activeProject.agent_config,
                            globalPrompt: {
                              ...activeProject.agent_config.globalPrompt,
                              goal: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-black text-white">Tone</label>
                    <textarea
                      rows={2}
                      value={activeProject.agent_config.globalPrompt.tone}
                      onChange={(e) =>
                        setActiveProject({
                          ...activeProject,
                          agent_config: {
                            ...activeProject.agent_config,
                            globalPrompt: {
                              ...activeProject.agent_config.globalPrompt,
                              tone: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <span className="text-xs text-slate-400">
                      Timezone: <strong className="text-white">{activeProject.agent_config.globalPrompt.timezone}</strong>
                    </span>
                    <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeProject.agent_config.globalPrompt.defaultGuidelines}
                        onChange={(e) =>
                          setActiveProject({
                            ...activeProject,
                            agent_config: {
                              ...activeProject.agent_config,
                              globalPrompt: {
                                ...activeProject.agent_config.globalPrompt,
                                defaultGuidelines: e.target.checked,
                              },
                            },
                          })
                        }
                        className="accent-[#C9A66B]"
                      />
                      <span>Default guidelines</span>
                    </label>
                  </div>
                </div>
              )}

              {agentSubTab === 'instructions' && (
                <div className="space-y-4 max-w-2xl">
                  <div className="space-y-1.5">
                    <label className="text-sm font-black text-white">Starting message</label>
                    <textarea
                      rows={3}
                      value={activeProject.agent_config.instructions.startingMessage}
                      onChange={(e) =>
                        setActiveProject({
                          ...activeProject,
                          agent_config: {
                            ...activeProject.agent_config,
                            instructions: {
                              ...activeProject.agent_config.instructions,
                              startingMessage: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full px-3 py-2.5 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-black text-white">Tools &amp; Rules</label>
                    <p className="text-xs text-slate-400">
                      Tell the agent when to trigger tools instead of answering from the Global Prompt alone.
                    </p>
                    {activeProject.agent_config.instructions.toolRules.map((rule, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="text-xs text-[#C9A66B]">•</span>
                        <input
                          type="text"
                          value={rule}
                          onChange={(e) => {
                            const next = [...activeProject.agent_config.instructions.toolRules]
                            next[idx] = e.target.value
                            setActiveProject({
                              ...activeProject,
                              agent_config: {
                                ...activeProject.agent_config,
                                instructions: {
                                  ...activeProject.agent_config.instructions,
                                  toolRules: next,
                                },
                              },
                            })
                          }}
                          className="flex-1 h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setActiveProject({
                              ...activeProject,
                              agent_config: {
                                ...activeProject.agent_config,
                                instructions: {
                                  ...activeProject.agent_config.instructions,
                                  toolRules: activeProject.agent_config.instructions.toolRules.filter(
                                    (_, i) => i !== idx
                                  ),
                                },
                              },
                            })
                          }
                          className="p-1.5 text-slate-500 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newRuleText}
                        onChange={(e) => setNewRuleText(e.target.value)}
                        placeholder="Use /tool when..."
                        className="flex-1 h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newRuleText.trim()) return
                          setActiveProject({
                            ...activeProject,
                            agent_config: {
                              ...activeProject.agent_config,
                              instructions: {
                                ...activeProject.agent_config.instructions,
                                toolRules: [
                                  ...activeProject.agent_config.instructions.toolRules,
                                  newRuleText.trim(),
                                ],
                              },
                            },
                          })
                          setNewRuleText('')
                        }}
                        className="px-3 h-9 rounded-xl bg-[#C9A66B]/20 border border-[#C9A66B]/50 text-[#E5C687] text-xs font-bold cursor-pointer"
                      >
                        Add Rule
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {agentSubTab === 'behaviour' && (
                <div className="space-y-4 max-w-xl">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300">AI Model</label>
                    <select
                      value={activeProject.agent_config.behaviour.model}
                      onChange={(e) =>
                        setActiveProject({
                          ...activeProject,
                          agent_config: {
                            ...activeProject.agent_config,
                            behaviour: {
                              ...activeProject.agent_config.behaviour,
                              model: e.target.value,
                            },
                          },
                        })
                      }
                      className="w-full h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white"
                    >
                      <option value="gpt-4o-mini">gpt-4o-mini (Fast &amp; Low Cost)</option>
                      <option value="gpt-4o">gpt-4o (High Reasoning)</option>
                      <option value="gpt-4.1-mini">gpt-4.1-mini</option>
                    </select>
                  </div>
                  <label className="flex items-start gap-3 p-3 rounded-xl bg-[#090B12] border border-white/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={activeProject.agent_config.behaviour.oneQuestionAtATime}
                      onChange={(e) =>
                        setActiveProject({
                          ...activeProject,
                          agent_config: {
                            ...activeProject.agent_config,
                            behaviour: {
                              ...activeProject.agent_config.behaviour,
                              oneQuestionAtATime: e.target.checked,
                            },
                          },
                        })
                      }
                      className="mt-0.5 accent-[#C9A66B]"
                    />
                    <div>
                      <p className="text-xs font-bold text-white">Ask 1 question at a time</p>
                      <p className="text-[11px] text-slate-400">
                        Prevents overwhelming customers with multiple questions in one message.
                      </p>
                    </div>
                  </label>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-300">
                      Human Escalation Keywords (comma separated)
                    </label>
                    <input
                      type="text"
                      value={keywordsText}
                      onChange={(e) => setKeywordsText(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 2. WORKFLOWS (Drag-and-Drop Canvas) */}
          {section === 'workflows' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {activeProject.workflows.map((wf) => (
                  <button
                    key={wf.id}
                    type="button"
                    onClick={() => setActiveWorkflowId(wf.id)}
                    className={`px-3 h-8 rounded-xl border text-xs font-bold cursor-pointer ${
                      activeWf?.id === wf.id
                        ? 'bg-[#C9A66B]/20 border-[#C9A66B]/55 text-[#E5C687]'
                        : 'bg-[#0F1422] border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {wf.name}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const wfId = `wf_${Date.now().toString(36)}`
                    const nextWf: WorkflowDefinition = {
                      id: wfId,
                      name: `Workflow ${activeProject.workflows.length + 1}`,
                      triggerDescription: 'Custom workflow',
                      nodes: [{ id: 'start', type: 'start', title: 'Start', x: 100, y: 160, data: {} }],
                      edges: [],
                    }
                    setActiveProject({
                      ...activeProject,
                      workflows: [...activeProject.workflows, nextWf],
                    })
                    setActiveWorkflowId(wfId)
                  }}
                  className="inline-flex items-center gap-1 px-3 h-8 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> New Workflow
                </button>
              </div>

              {activeWf && (
                <AiWorkflowCanvas
                  workflow={activeWf}
                  variables={[...SYSTEM_VARIABLES, ...(activeProject.variables || [])]}
                  visitedNodeIds={simVisited}
                  onChange={(nextWf) =>
                    setActiveProject({
                      ...activeProject,
                      workflows: activeProject.workflows.map((w) =>
                        w.id === nextWf.id ? nextWf : w
                      ),
                    })
                  }
                />
              )}
            </div>
          )}

          {/* 3. TOOLS (System Tools + Global Tools) */}
          {section === 'tools' && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 space-y-3">
                <h3 className="text-sm font-black text-white">System Tools</h3>
                {(
                  [
                    { key: 'createCrmLead', label: 'Save Leads to CRM (Nurture / Hot Lead)' },
                    { key: 'draftPreCallNotes', label: 'AI Pre-Call Prep Notes before consultations' },
                    { key: 'roundRobinAssign', label: 'Round-Robin Sales Rep Assignment' },
                    { key: 'autoLabelChats', label: 'Auto-Label Chats (keeps AI Bot active)' },
                    { key: 'sendReminderPrefButtons', label: 'WhatsApp Reminder-Choice Buttons' },
                    { key: 'trackedLinks', label: 'Tracked Attribution Links (/go/whatsapp/...)' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#090B12] border border-white/[0.08] cursor-pointer text-xs font-semibold text-white"
                  >
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={
                        activeProject.tools_config?.systemTools?.[item.key] ??
                        DEFAULT_SYSTEM_TOOLS[item.key]
                      }
                      onChange={(e) =>
                        setActiveProject({
                          ...activeProject,
                          tools_config: {
                            ...activeProject.tools_config,
                            systemTools: {
                              ...DEFAULT_SYSTEM_TOOLS,
                              ...activeProject.tools_config?.systemTools,
                              [item.key]: e.target.checked,
                            },
                          },
                        })
                      }
                      className="accent-[#C9A66B] w-4 h-4"
                    />
                  </label>
                ))}

                <div className="pt-2 border-t border-white/[0.07] space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Sales Rep Round-Robin Queue
                  </p>
                  {salesReps.length === 0 ? (
                    <p className="text-xs text-slate-500">Defaults to Atulah until more reps are added.</p>
                  ) : (
                    salesReps.map((r, i) => (
                      <div
                        key={r.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#090B12] border border-white/[0.07] text-xs"
                      >
                        <span className="text-white font-bold">
                          #{i + 1} {r.full_name}
                        </span>
                        <span className="text-slate-400 text-[11px]">
                          {r.last_assigned_at
                            ? new Date(r.last_assigned_at).toLocaleDateString('en-US', {
                                month: 'short',
                                day: 'numeric',
                              })
                            : 'Never'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 space-y-3">
                <h3 className="text-sm font-black text-white">Global Tools (API / Function / MCP)</h3>
                {(activeProject.tools_config?.globalTools || []).map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-xl bg-[#090B12] border border-white/10 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-white">
                        <span className="uppercase text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 mr-1.5">
                          {t.kind}
                        </span>
                        {t.name}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{t.endpoint || t.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveProject({
                          ...activeProject,
                          tools_config: {
                            ...activeProject.tools_config,
                            globalTools: activeProject.tools_config.globalTools.filter(
                              (x) => x.id !== t.id
                            ),
                          },
                        })
                      }
                      className="p-1 text-slate-500 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                <div className="p-3 rounded-xl bg-[#090B12] border border-white/10 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={toolName}
                      onChange={(e) => setToolName(e.target.value)}
                      placeholder="Tool name"
                      className="h-8 px-2.5 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                    />
                    <select
                      value={toolKind}
                      onChange={(e) => setToolKind(e.target.value as any)}
                      className="h-8 px-2 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                    >
                      <option value="api">API</option>
                      <option value="function">Function</option>
                      <option value="mcp">MCP</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={toolEndpoint}
                    onChange={(e) => setToolEndpoint(e.target.value)}
                    placeholder="Endpoint URL (optional)"
                    className="w-full h-8 px-2.5 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={toolDesc}
                    onChange={(e) => setToolDesc(e.target.value)}
                    placeholder="What does this tool do?"
                    className="w-full h-8 px-2.5 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!toolName.trim()) return
                      const item: GlobalCustomTool = {
                        id: `tool_${Date.now().toString(36)}`,
                        kind: toolKind,
                        name: toolName.trim(),
                        description: toolDesc.trim(),
                        endpoint: toolEndpoint.trim(),
                        method: 'POST',
                        enabled: true,
                      }
                      setActiveProject({
                        ...activeProject,
                        tools_config: {
                          ...activeProject.tools_config,
                          globalTools: [...(activeProject.tools_config?.globalTools || []), item],
                        },
                      })
                      setToolName('')
                      setToolEndpoint('')
                      setToolDesc('')
                    }}
                    className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[#C9A66B]/20 border border-[#C9A66B]/50 text-[#E5C687] text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Global Tool
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4. KNOWLEDGE BASE */}
          {section === 'knowledge' && (
            <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.07]">
                <div>
                  <h3 className="text-sm font-black text-white">Knowledge Base</h3>
                  <p className="text-xs text-slate-400">
                    Public FAQs only — never internal admin or private CRM data.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(activeProject.knowledge_base?.useFrontEndFaqs)}
                    onChange={(e) =>
                      setActiveProject({
                        ...activeProject,
                        knowledge_base: {
                          ...activeProject.knowledge_base,
                          useFrontEndFaqs: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#C9A66B]"
                  />
                  <span>Use Front-End Website FAQs</span>
                </label>
              </div>
              <div className="space-y-2">
                {(activeProject.knowledge_base?.customFaqs || []).map((f) => (
                  <div
                    key={f.id}
                    className="rounded-xl bg-[#090B12] border border-white/10 p-3 flex items-start justify-between gap-2"
                  >
                    <div>
                      <p className="text-xs font-bold text-[#E5C687]">Q: {f.question}</p>
                      <p className="text-xs text-slate-300 mt-1">A: {f.answer}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveProject({
                          ...activeProject,
                          knowledge_base: {
                            ...activeProject.knowledge_base,
                            customFaqs: activeProject.knowledge_base.customFaqs.filter(
                              (x) => x.id !== f.id
                            ),
                          },
                        })
                      }
                      className="p-1 text-slate-500 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-[#090B12] border border-white/10 p-3 space-y-2">
                <input
                  type="text"
                  value={faqQ}
                  onChange={(e) => setFaqQ(e.target.value)}
                  placeholder="Question..."
                  className="w-full h-9 px-3 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                />
                <textarea
                  rows={2}
                  value={faqA}
                  onChange={(e) => setFaqA(e.target.value)}
                  placeholder="Short plain-English answer..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!faqQ.trim() || !faqA.trim()) return
                    setActiveProject({
                      ...activeProject,
                      knowledge_base: {
                        ...activeProject.knowledge_base,
                        customFaqs: [
                          ...(activeProject.knowledge_base?.customFaqs || []),
                          { id: `faq_${Date.now().toString(36)}`, question: faqQ.trim(), answer: faqA.trim() },
                        ],
                      },
                    })
                    setFaqQ('')
                    setFaqA('')
                  }}
                  className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[#C9A66B]/20 border border-[#C9A66B]/50 text-[#E5C687] text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add FAQ
                </button>
              </div>
            </div>
          )}

          {/* 5. VARIABLES */}
          {section === 'variables' && (
            <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 sm:p-5 space-y-4">
              <h3 className="text-sm font-black text-white">Variables</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {[...SYSTEM_VARIABLES, ...(activeProject.variables || [])].map((v) => (
                  <div
                    key={v.name}
                    className="rounded-xl bg-[#090B12] border border-white/10 p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-sky-300 font-mono">{`{{${v.name}}}`}</p>
                      <p className="text-[11px] text-slate-400 truncate">{v.description}</p>
                    </div>
                    {v.isSystem ? (
                      <span className="text-[9px] uppercase font-bold px-1.5 py-0.5 rounded bg-white/[0.06] text-slate-400">
                        System
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setActiveProject({
                            ...activeProject,
                            variables: activeProject.variables.filter((x) => x.name !== v.name),
                          })
                        }
                        className="p-1 text-slate-500 hover:text-red-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-[#090B12] border border-white/10 p-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={varNameInput}
                  onChange={(e) => setVarNameInput(e.target.value.replace(/\s+/g, '_'))}
                  placeholder="variable_name"
                  className="flex-1 min-w-[140px] h-9 px-3 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-sky-300"
                />
                <input
                  type="text"
                  value={varDescInput}
                  onChange={(e) => setVarDescInput(e.target.value)}
                  placeholder="Description..."
                  className="flex-[2] min-w-[180px] h-9 px-3 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!varNameInput.trim()) return
                    setActiveProject({
                      ...activeProject,
                      variables: [
                        ...(activeProject.variables || []),
                        { name: varNameInput.trim(), description: varDescInput.trim() || 'Custom variable' },
                      ],
                    })
                    setVarNameInput('')
                    setVarDescInput('')
                  }}
                  className="px-3 h-9 rounded-lg bg-[#C9A66B]/20 border border-[#C9A66B]/50 text-[#E5C687] text-xs font-bold cursor-pointer"
                >
                  + Add
                </button>
              </div>
            </div>
          )}

          {/* 6. CHANNELS & WEBHOOKS (WhatsApp Webhook Configuration + BYOK Key) */}
          {section === 'channels' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {PUBLISH_CHANNEL_META.map((ch) => {
                  const active = selectedWebhookChannel === ch.id
                  const isPub =
                    activeProject.status === 'published' &&
                    activeProject.published_channels.includes(ch.id)
                  const conn = connectedChannels[ch.id]
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      onClick={() => setSelectedWebhookChannel(ch.id)}
                      className={`p-3 rounded-2xl border text-left cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#C9A66B]/15 border-[#C9A66B]/60'
                          : 'bg-[#0F1422] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black text-white">{ch.label}</span>
                        {isPub && (
                          <span className="w-2 h-2 rounded-full bg-emerald-400" title="Live" />
                        )}
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1">
                        {conn?.connected ? 'Connected' : 'Not linked'}
                      </p>
                    </button>
                  )
                })}
              </div>

              <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black text-white capitalize">
                      {selectedWebhookChannel} Webhook &amp; Connection
                    </h3>
                    <p className="text-xs text-slate-400">
                      {connectedChannels[selectedWebhookChannel]?.connected
                        ? `Connected to ${connectedChannels[selectedWebhookChannel]?.name}`
                        : `Connect ${selectedWebhookChannel} via + Connect at the top of Marketing Hub.`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPublishSelection(activeProject.published_channels || [])
                      setPublishModalOpen(true)
                    }}
                    className="px-3.5 h-8 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
                  >
                    Manage Publish Channels
                  </button>
                </div>

                {(selectedWebhookChannel === 'whatsapp' ||
                  selectedWebhookChannel === 'instagram' ||
                  selectedWebhookChannel === 'facebook') && (
                  <div className="space-y-3 pt-2 border-t border-white/[0.07]">
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-[#C9A66B]">
                        Meta Webhook Callback URL
                      </label>
                      <div className="flex gap-2">
                        <input
                          readOnly
                          value={webhookConfig.metaCallbackUrl}
                          className="flex-1 h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-slate-200 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => copyText(webhookConfig.metaCallbackUrl, 'Callback URL')}
                          className="px-3 h-9 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-[#C9A66B]">
                        Verify Token
                      </label>
                      <div className="flex gap-2">
                        <input
                          readOnly
                          value={webhookConfig.metaVerifyToken}
                          className="flex-1 h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-slate-200 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => copyText(webhookConfig.metaVerifyToken, 'Verify Token')}
                          className="px-3 h-9 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" /> Copy
                        </button>
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Every incoming WhatsApp message &amp; button tap hitting this webhook automatically routes through your published workflow canvas — giving you full visual control over the conversation.
                    </p>
                  </div>
                )}

                {/* Per-Org BYOK OpenAI Key */}
                <form
                  onSubmit={handleSaveApiKey}
                  className="pt-3 border-t border-white/[0.07] space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-white">
                      <KeyRound className="w-3.5 h-3.5 text-[#C9A66B]" />
                      Organization OpenAI API Key (BYOK)
                    </span>
                    {hasOpenAiKey ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        {openAiKeySource === 'org_byok'
                          ? `Own Key ••••${keyLast4 || ''}`
                          : 'Platform Default'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-[10px] font-bold">
                        <AlertTriangle className="w-3 h-3" /> Key Needed
                      </span>
                    )}
                  </div>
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
            </div>
          )}
        </div>
      </div>

      {/* PUBLISH MODAL (Choose channels before going live!) */}
      {publishModalOpen && (
        <div className="fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#0F1422] border border-emerald-500/40 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-emerald-400" />
                <h3 className="text-base font-black text-white">Publish to Channels</h3>
              </div>
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Choose which channels should run <strong className="text-white">{activeProject.name}</strong> live:
            </p>
            <div className="space-y-2">
              {PUBLISH_CHANNEL_META.map((ch) => {
                const checked = publishSelection.includes(ch.id)
                return (
                  <label
                    key={ch.id}
                    className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer ${
                      checked
                        ? 'bg-emerald-500/15 border-emerald-400/50'
                        : 'bg-[#090B12] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold text-white">{ch.label}</p>
                      <p className="text-[10px] text-slate-400">{ch.subtitle}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setPublishSelection((prev) =>
                          prev.includes(ch.id)
                            ? prev.filter((x) => x !== ch.id)
                            : [...prev, ch.id]
                        )
                      }
                      className="accent-emerald-400 w-4 h-4"
                    />
                  </label>
                )
              })}
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPublishModalOpen(false)}
                className="flex-1 h-10 rounded-xl bg-white/[0.06] text-slate-300 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={handlePublish}
                className="flex-1 h-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {publishing
                  ? 'Publishing...'
                  : publishSelection.length > 0
                    ? `Publish Live (${publishSelection.length})`
                    : 'Save as Draft'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SLIDE-OVER ▶ RUN TEST SIMULATOR DRAWER */}
      {runOpen && (
        <div
          className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-sm flex justify-end"
          onClick={() => setRunOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md h-[100dvh] bg-[#0B141A] border-l border-white/10 shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0F1422] flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-black text-white">Run &amp; Test Workflow</p>
                <p className="text-[10px] text-slate-400">
                  Live preview of unsaved changes · visited nodes glow green
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setSimMessages([])
                    setSimState({ variables: {} })
                    setSimVisited([])
                    setSimLabels([])
                  }}
                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg bg-white/[0.07] text-slate-200 text-[10px] font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" /> Reset
                </button>
                <button
                  type="button"
                  onClick={() => setRunOpen(false)}
                  className="p-1.5 rounded-lg bg-white/[0.07] text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {(simLabels.length > 0 || Object.keys(simState.variables || {}).length > 0) && (
              <div className="px-3 py-2 border-b border-white/[0.06] bg-[#090B12] space-y-1.5">
                {simLabels.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    <Tag className="w-3 h-3 text-slate-400" />
                    {simLabels.map((lbl) => (
                      <span
                        key={lbl}
                        className={`px-2 py-0.5 rounded-full border text-[9px] font-bold capitalize ${
                          LABEL_PILL_CLASSES[lbl] || 'bg-slate-800 border-white/10 text-slate-200'
                        }`}
                      >
                        {lbl.replace('_', ' ')}
                      </span>
                    ))}
                  </div>
                )}
                {Object.entries(simState.variables || {}).filter(([k]) => !['channel', 'thread_id'].includes(k)).length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(simState.variables || {})
                      .filter(([k, v]) => v && !['channel', 'thread_id'].includes(k))
                      .map(([k, v]) => (
                        <span
                          key={k}
                          className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-200 text-[9px] font-mono"
                        >
                          {k}={v.slice(0, 22)}
                        </span>
                      ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
              {simMessages.length === 0 ? (
                <div className="py-16 text-center space-y-2">
                  <Sparkles className="w-6 h-6 text-cyan-300 mx-auto" />
                  <p className="text-xs font-bold text-white">Send &ldquo;Hi&rdquo; to start testing</p>
                  <button
                    type="button"
                    onClick={() => runSimTurn('Hi')}
                    className="mt-2 px-4 h-8 rounded-xl bg-blue-600 text-white text-xs font-bold cursor-pointer"
                  >
                    Start with &ldquo;Hi&rdquo;
                  </button>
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
                        {m.buttons.map((b) => (
                          <button
                            key={b.id}
                            type="button"
                            disabled={simRunning}
                            onClick={() => runSimTurn(b.title, b.id)}
                            className="px-2.5 py-1 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/45 text-cyan-200 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                          >
                            {b.title}
                          </button>
                        ))}
                      </div>
                    )}
                    {m.note && (
                      <p className="text-[10px] text-[#E5C687]/90 px-1 max-w-[90%]">⚡ {m.note}</p>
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
              className="p-2.5 border-t border-white/[0.08] bg-[#0F1422] flex gap-2"
            >
              <input
                type="text"
                value={simInput}
                onChange={(e) => setSimInput(e.target.value)}
                placeholder="Type as a customer..."
                className="flex-1 h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white"
              />
              <button
                type="submit"
                disabled={simRunning || !simInput.trim()}
                className="h-9 px-3 rounded-xl bg-[#C9A66B] text-[#090B12] font-black text-xs inline-flex items-center cursor-pointer disabled:opacity-40"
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
