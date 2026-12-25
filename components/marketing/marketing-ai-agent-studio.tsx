'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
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
  Shield,
  Globe,
  FileText,
  Table2,
  AlignLeft,
  ShoppingBag,
  RefreshCw,
  Upload,
  ChevronDown,
  Eye,
  AlertCircle,
  Headphones,
  Layers,
  Map,
} from 'lucide-react'
import type { getRolePermissions } from '@/lib/marketing-config'
import AiWorkflowCanvas from '@/components/marketing/ai-workflow-canvas'
import {
  DEFAULT_GUARDRAILS,
  DEFAULT_SPAM_REPLY,
  DEFAULT_SPAM_RULES,
  DEFAULT_SYSTEM_TOOLS,
  GLOBAL_TOOL_CATALOG,
  PUBLISH_CHANNEL_META,
  SYSTEM_VARIABLES,
  WORKFLOW_TEMPLATES,
  type AiAgentProjectRecord,
  type GlobalCustomTool,
  type GlobalToolProvider,
  type KnowledgeRefreshMode,
  type KnowledgeSourceItem,
  type KnowledgeSourceType,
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
  ctaLink?: { label: string; url: string } | null
  note?: string | null
}

const LABEL_PILL_CLASSES: Record<string, string> = {
  booked: 'bg-purple-500/20 border-purple-400/50 text-purple-200',
  paid: 'bg-amber-500/20 border-amber-400/55 text-amber-200',
  signed_up: 'bg-teal-500/20 border-teal-400/50 text-teal-200',
  nurture: 'bg-blue-500/20 border-blue-400/50 text-blue-200',
  hot_lead: 'bg-orange-500/20 border-orange-400/55 text-orange-200',
  request_human: 'bg-red-500/20 border-red-400/55 text-red-200',
  resolved: 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200',
  spam: 'bg-pink-500/20 border-pink-400/55 text-pink-200',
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
  const [newProjChannels, setNewProjChannels] = useState<PublishChannelId[]>(['whatsapp'])
  const [creating, setCreating] = useState(false)
  const [buildWithCillahOpen, setBuildWithCillahOpen] = useState(false)

  const [publishModalOpen, setPublishModalOpen] = useState(false)
  const [publishSelection, setPublishSelection] = useState<PublishChannelId[]>([])
  const [publishing, setPublishing] = useState(false)

  // Channels & Webhooks selection
  const [selectedWebhookChannel, setSelectedWebhookChannel] = useState<PublishChannelId>('whatsapp')

  // Forms inside Knowledge / Variables / Tools / Guardrails / Fullscreen
  const [newGuardrailText, setNewGuardrailText] = useState('')
  const [canvasFullscreen, setCanvasFullscreen] = useState(false)

  const [kbMenuOpen, setKbMenuOpen] = useState(false)
  const [kbAddType, setKbAddType] = useState<KnowledgeSourceType | null>(null)
  const [kbFormName, setKbFormName] = useState('')
  const [kbFormUrl, setKbFormUrl] = useState('')
  const [kbFormText, setKbFormText] = useState('')
  const [kbFormToken, setKbFormToken] = useState('')
  const [kbFormRefresh, setKbFormRefresh] = useState<KnowledgeRefreshMode>('live_on_demand')
  const [kbFormFile, setKbFormFile] = useState<File | null>(null)
  const [kbSubmitting, setKbSubmitting] = useState(false)
  const [kbSyncingId, setKbSyncingId] = useState<string | null>(null)
  const [kbPreviewId, setKbPreviewId] = useState<string | null>(null)

  const [selectedToolChip, setSelectedToolChip] = useState<GlobalToolProvider | null>(null)
  const [faqQ, setFaqQ] = useState('')
  const [faqA, setFaqA] = useState('')
  const [varNameInput, setVarNameInput] = useState('')
  const [varDescInput, setVarDescInput] = useState('')
  const [toolName, setToolName] = useState('')
  const [toolKind, setToolKind] = useState<'api' | 'function' | 'mcp' | 'integration'>('api')
  const [toolEndpoint, setToolEndpoint] = useState('')
  const [toolDesc, setToolDesc] = useState('')
  const [newRuleText, setNewRuleText] = useState('')
  const [keywordsText, setKeywordsText] = useState('')

  // Run Simulator slide-over drawer
  const [runOpen, setRunOpen] = useState(false)
  const [simMessages, setSimMessages] = useState<SimMsg[]>([])
  const [simState, setSimState] = useState<WorkflowExecutionState>({ variables: {} })
  const [simVisited, setSimVisited] = useState<string[]>([])
  const [simActiveNodeId, setSimActiveNodeId] = useState<string | null>(null)
  const [simLabels, setSimLabels] = useState<string[]>([])
  const [simInput, setSimInput] = useState('')
  const [simRunning, setSimRunning] = useState(false)
  const simEndRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!runOpen) return
    simEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [simMessages.length, runOpen])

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
    const chList = Array.isArray(proj.published_channels) ? proj.published_channels : []
    setActiveProject(proj)
    setSection(initialSection)
    setActiveWorkflowId(proj.workflows?.[0]?.id || '')
    setKeywordsText((proj.agent_config?.behaviour?.escalationKeywords || []).join(', '))
    setSelectedWebhookChannel(chList[0] || 'whatsapp')
    setPublishSelection(chList.length > 0 ? chList : ['whatsapp'])
    setSimMessages([])
    setSimState({ variables: {} })
    setSimVisited([])
    setSimActiveNodeId(null)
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
          channels: opts.templateId
            ? undefined
            : newProjChannels.length > 0
              ? newProjChannels
              : ['whatsapp'],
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

  const openKbAddModal = (type: KnowledgeSourceType) => {
    setKbMenuOpen(false)
    setKbAddType(type)
    setKbFormName('')
    setKbFormUrl('')
    setKbFormText('')
    setKbFormToken('')
    setKbFormFile(null)
    setKbFormRefresh(
      type === 'plain_text' || type === 'doc' || type === 'table' ? 'manual' : 'live_on_demand'
    )
  }

  const handleSubmitKbSource = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeProject || !kbAddType || kbSubmitting) return
    setKbSubmitting(true)
    try {
      let res: Response
      if (kbAddType === 'doc' || kbAddType === 'table') {
        if (!kbFormFile) {
          toast.error('Please choose a file to upload.')
          setKbSubmitting(false)
          return
        }
        const fd = new FormData()
        fd.append('organization_slug', organizationSlug)
        fd.append('type', kbAddType)
        fd.append('name', kbFormName.trim())
        fd.append('file', kbFormFile)
        res = await fetch(
          `/api/marketing/ai/projects/${encodeURIComponent(activeProject.id)}/knowledge`,
          { method: 'POST', body: fd }
        )
      } else {
        res = await fetch(
          `/api/marketing/ai/projects/${encodeURIComponent(activeProject.id)}/knowledge`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              organization_slug: organizationSlug,
              type: kbAddType,
              name: kbFormName.trim(),
              url: kbFormUrl.trim(),
              shopifyDomain: kbFormUrl.trim(),
              subdomain: kbFormUrl.trim(),
              storefrontToken: kbFormToken.trim(),
              content: kbFormText,
              refreshMode: kbFormRefresh,
            }),
          }
        )
      }
      const json = await res.json()
      if (!res.ok || !json.project) {
        toast.error(json.error || 'Could not add data source.')
        return
      }
      setActiveProject(json.project)
      setProjects((prev) => prev.map((p) => (p.id === json.project.id ? json.project : p)))
      setKbAddType(null)
      toast.success(`Added "${json.source?.name || 'data source'}" to Knowledge Base!`)
    } catch {
      toast.error('Network error adding knowledge source.')
    } finally {
      setKbSubmitting(false)
    }
  }

  const handleResyncKbSource = async (sourceId: string) => {
    if (!activeProject || kbSyncingId) return
    setKbSyncingId(sourceId)
    try {
      const res = await fetch(
        `/api/marketing/ai/projects/${encodeURIComponent(activeProject.id)}/knowledge`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            organization_slug: organizationSlug,
            action: 'resync',
            sourceId,
          }),
        }
      )
      const json = await res.json()
      if (!res.ok || !json.project) {
        toast.error(json.error || 'Could not re-sync source.')
        return
      }
      setActiveProject(json.project)
      setProjects((prev) => prev.map((p) => (p.id === json.project.id ? json.project : p)))
      toast.success('Synced fresh data!')
    } catch {
      toast.error('Network error syncing source.')
    } finally {
      setKbSyncingId(null)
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
      if (Array.isArray(json.visitedNodeIds) && json.visitedNodeIds.length > 0) {
        setSimVisited((prev) => Array.from(new Set([...prev, ...json.visitedNodeIds])))
      }
      const nextActiveId: string | null = json.nextState?.awaitingHandoffDetails
        ? json.nextState?.handoffNodeId ||
          json.visitedNodeIds?.[json.visitedNodeIds.length - 1] ||
          null
        : json.nextState?.currentNodeId ||
          json.visitedNodeIds?.[json.visitedNodeIds.length - 1] ||
          null
      setSimActiveNodeId(nextActiveId)
      if (Array.isArray(json.labelsToAdd) && json.labelsToAdd.length > 0) {
        setSimLabels((prev) => Array.from(new Set([...prev, ...json.labelsToAdd])))
      }
      const botText = json.escalate
        ? json.reply
          ? String(json.reply)
          : `🚨 Handed off to human team: ${json.escalationReason || 'Escalated'}`
        : json.stoppedAsSpam && !json.reply
          ? '🔇 Chat labeled Spam — AI stopped replying (0 tokens used).'
          : String(json.reply || '')
      const noteText = json.openAiMissingWarning
        ? '⚠️ Add your OpenAI API key in Channels & Webhooks to enable full 24/7 Global Prompt AI reasoning.'
        : json.escalate && json.reply
          ? `🚨 Tagged Request Human — Details captured: ${json.escalationReason || ''}`
          : json.crmActionPreview || null
      setSimMessages((prev) => [
        ...prev,
        {
          id: `b_${Date.now()}`,
          role: 'bot',
          text: botText,
          buttons: Array.isArray(json.buttons) ? json.buttons : [],
          ctaLink: json.ctaLink || null,
          note: noteText,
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

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-300">Channels you&apos;re building for</label>
                  <span className="text-[10px] text-slate-500">Pick 1 or more</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {PUBLISH_CHANNEL_META.map((ch) => {
                    const active = newProjChannels.includes(ch.id)
                    const isConn = Boolean(connectedChannels[ch.id]?.connected)
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() =>
                          setNewProjChannels((prev) =>
                            prev.includes(ch.id)
                              ? prev.filter((x) => x !== ch.id)
                              : [...prev, ch.id]
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#C9A66B]/20 border-[#C9A66B] text-[#E5C687]'
                            : 'bg-[#090B12] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {isConn && (
                          <span
                            className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0"
                            title="Connected"
                          />
                        )}
                        <span>{ch.label}</span>
                      </button>
                    )
                  })}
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
          {(activeProject.published_channels || []).map((chId) => {
            const chMeta = PUBLISH_CHANNEL_META.find((c) => c.id === chId)
            return (
              <button
                key={chId}
                type="button"
                onClick={() => {
                  setSelectedWebhookChannel(chId)
                  setSection('channels')
                }}
                title="Open channel & webhook settings"
                className="px-2 py-0.5 rounded-full bg-[#C9A66B]/15 hover:bg-[#C9A66B]/25 border border-[#C9A66B]/40 text-[#E5C687] text-[10px] font-bold shrink-0 cursor-pointer"
              >
                {chMeta?.label || chId}
              </button>
            )
          })}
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

                  {/* GUARDRAILS SECTION */}
                  <div className="pt-4 border-t border-white/[0.08] space-y-2.5">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#C9A66B]" />
                      <label className="text-sm font-black text-white">Guardrails</label>
                    </div>
                    <p className="text-xs text-slate-400">
                      Strict safety rules your AI agent must always follow on every channel.
                    </p>
                    <div className="space-y-2">
                      {(
                        activeProject.agent_config.globalPrompt.guardrails ?? DEFAULT_GUARDRAILS
                      ).map((rule, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="text-sm text-[#C9A66B] font-bold">•</span>
                          <input
                            type="text"
                            value={rule}
                            onChange={(e) => {
                              const currentList = [
                                ...(activeProject.agent_config.globalPrompt.guardrails ??
                                  DEFAULT_GUARDRAILS),
                              ]
                              currentList[idx] = e.target.value
                              setActiveProject({
                                ...activeProject,
                                agent_config: {
                                  ...activeProject.agent_config,
                                  globalPrompt: {
                                    ...activeProject.agent_config.globalPrompt,
                                    guardrails: currentList,
                                  },
                                },
                              })
                            }}
                            className="flex-1 h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const currentList =
                                activeProject.agent_config.globalPrompt.guardrails ??
                                DEFAULT_GUARDRAILS
                              setActiveProject({
                                ...activeProject,
                                agent_config: {
                                  ...activeProject.agent_config,
                                  globalPrompt: {
                                    ...activeProject.agent_config.globalPrompt,
                                    guardrails: currentList.filter((_, i) => i !== idx),
                                  },
                                },
                              })
                            }}
                            className="p-1.5 text-slate-500 hover:text-red-300 cursor-pointer"
                            title="Remove guardrail"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2 pt-1">
                      <input
                        type="text"
                        value={newGuardrailText}
                        onChange={(e) => setNewGuardrailText(e.target.value)}
                        placeholder="Add a guardrail rule (e.g. Never offer discounts over 10%)..."
                        className="flex-1 h-9 px-3 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newGuardrailText.trim()) return
                          const currentList =
                            activeProject.agent_config.globalPrompt.guardrails ??
                            DEFAULT_GUARDRAILS
                          setActiveProject({
                            ...activeProject,
                            agent_config: {
                              ...activeProject.agent_config,
                              globalPrompt: {
                                ...activeProject.agent_config.globalPrompt,
                                guardrails: [...currentList, newGuardrailText.trim()],
                              },
                            },
                          })
                          setNewGuardrailText('')
                        }}
                        className="inline-flex items-center gap-1 px-3 h-9 rounded-xl bg-[#C9A66B]/20 border border-[#C9A66B]/50 text-[#E5C687] text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Guardrail
                      </button>
                    </div>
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

                  {/* RELEVANCE & SPAM GUARD */}
                  <div className="pt-4 border-t border-white/[0.08] space-y-3">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-pink-400" />
                      <h4 className="text-sm font-black text-white">Relevance &amp; Spam Guard</h4>
                    </div>
                    <label className="flex items-start gap-3 p-3 rounded-xl bg-[#090B12] border border-pink-500/25 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={activeProject.agent_config.behaviour.spamGuardEnabled !== false}
                        onChange={(e) =>
                          setActiveProject({
                            ...activeProject,
                            agent_config: {
                              ...activeProject.agent_config,
                              behaviour: {
                                ...activeProject.agent_config.behaviour,
                                spamGuardEnabled: e.target.checked,
                              },
                            },
                          })
                        }
                        className="mt-0.5 accent-pink-400"
                      />
                      <div>
                        <p className="text-xs font-bold text-white">
                          Auto-label non-customers as Spam &amp; stop replying
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Sends one polite closing message, labels the chat <strong className="text-pink-300">Spam</strong>, and silences the AI permanently to save tokens.
                        </p>
                      </div>
                    </label>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300">
                        Who is NOT a customer (Spam / Irrelevant Rules)
                      </label>
                      <textarea
                        rows={3}
                        value={
                          activeProject.agent_config.behaviour.spamRules ?? DEFAULT_SPAM_RULES
                        }
                        onChange={(e) =>
                          setActiveProject({
                            ...activeProject,
                            agent_config: {
                              ...activeProject.agent_config,
                              behaviour: {
                                ...activeProject.agent_config.behaviour,
                                spamRules: e.target.value,
                              },
                            },
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-pink-400"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-300">
                        Polite Closing Message (sent once, then AI goes silent)
                      </label>
                      <textarea
                        rows={2}
                        value={
                          activeProject.agent_config.behaviour.spamReplyMessage ??
                          DEFAULT_SPAM_REPLY
                        }
                        onChange={(e) =>
                          setActiveProject({
                            ...activeProject,
                            agent_config: {
                              ...activeProject.agent_config,
                              behaviour: {
                                ...activeProject.agent_config.behaviour,
                                spamReplyMessage: e.target.value,
                              },
                            },
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-[#090B12] border border-white/10 text-xs text-white focus:outline-none focus:border-pink-400"
                      />
                    </div>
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
                  activeNodeId={runOpen ? simActiveNodeId : null}
                  simOpen={runOpen}
                  targetChannels={activeProject.published_channels || []}
                  onEnsureVariable={(varName) => {
                    const clean = varName.trim().replace(/[^a-zA-Z0-9_]/g, '_')
                    if (!clean) return
                    const lower = clean.toLowerCase()
                    const exists = [...SYSTEM_VARIABLES, ...(activeProject.variables || [])].some(
                      (v) => v.name.toLowerCase() === lower
                    )
                    if (exists) return
                    setActiveProject((prev) =>
                      prev
                        ? {
                            ...prev,
                            variables: [
                              ...(prev.variables || []),
                              { name: clean, description: 'Captured from workflow' },
                            ],
                          }
                        : prev
                    )
                    toast.success(`Added {{${clean}}} to Variables!`)
                  }}
                  isFullscreen={canvasFullscreen}
                  onToggleFullscreen={() => setCanvasFullscreen((v) => !v)}
                  projectName={activeProject.name}
                  workflows={activeProject.workflows}
                  activeWorkflowId={activeWf.id}
                  onSelectWorkflow={(id) => setActiveWorkflowId(id)}
                  onAddWorkflow={() => {
                    const wfId = `wf_${Date.now().toString(36)}`
                    const nextWf: WorkflowDefinition = {
                      id: wfId,
                      name: `Workflow ${activeProject.workflows.length + 1}`,
                      triggerDescription: 'Custom workflow',
                      nodes: [
                        { id: 'start', type: 'start', title: 'Start', x: 100, y: 160, data: {} },
                      ],
                      edges: [],
                    }
                    setActiveProject({
                      ...activeProject,
                      workflows: [...activeProject.workflows, nextWf],
                    })
                    setActiveWorkflowId(wfId)
                  }}
                  onSave={() => handleSaveProject()}
                  onRun={() => setRunOpen(true)}
                  onPublish={() => {
                    setPublishSelection(activeProject.published_channels || [])
                    setPublishModalOpen(true)
                  }}
                  saving={saving}
                  canEdit={canEdit}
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

          {/* 3. TOOLS (Voiceflow-style Global Tools chips + System Tools toggles) */}
          {section === 'tools' && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* GLOBAL TOOLS */}
              <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-black text-white">Global tools</h3>
                    <p className="text-[11px] text-slate-400">
                      Connect APIs, Functions, MCP servers, or third-party apps your workflows can call.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedToolChip('api')
                      setToolKind('api')
                      setToolName('')
                      setToolEndpoint('')
                      setToolDesc('')
                    }}
                    className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-white cursor-pointer"
                    title="Add global tool"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {/* 13-Chip Catalog matching Voiceflow screenshot */}
                <div className="flex flex-wrap gap-2">
                  {GLOBAL_TOOL_CATALOG.map((chip) => {
                    const isConfigured = (activeProject.tools_config?.globalTools || []).some(
                      (t) => t.provider === chip.id || (t.kind === chip.id && chip.category === 'core')
                    )
                    const isSelected = selectedToolChip === chip.id
                    return (
                      <button
                        key={chip.id}
                        type="button"
                        onClick={() => {
                          setSelectedToolChip(chip.id)
                          setToolKind(chip.kind)
                          setToolName(chip.category === 'integration' ? chip.label : '')
                          setToolEndpoint('')
                          setToolDesc(chip.description)
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#C9A66B]/20 border-[#C9A66B] text-[#E5C687]'
                            : isConfigured
                              ? 'bg-emerald-500/10 border-emerald-400/45 text-emerald-200'
                              : 'bg-[#090B12] border-white/10 text-slate-200 hover:border-white/25 hover:bg-white/[0.05]'
                        }`}
                      >
                        {isConfigured && (
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                        )}
                        <span>{chip.label}</span>
                      </button>
                    )
                  })}
                </div>

                {/* Active tool configuration box */}
                {selectedToolChip && (() => {
                  const meta = GLOBAL_TOOL_CATALOG.find((c) => c.id === selectedToolChip)
                  if (!meta) return null
                  return (
                    <div className="p-3.5 rounded-xl bg-[#090B12] border border-[#C9A66B]/40 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-black text-[#E5C687]">
                          Configure {meta.label}
                        </p>
                        <button
                          type="button"
                          onClick={() => setSelectedToolChip(null)}
                          className="text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-400">{meta.description}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={toolName}
                          onChange={(e) => setToolName(e.target.value)}
                          placeholder={`${meta.label} tool name`}
                          className="h-8 px-2.5 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                        />
                        <input
                          type="text"
                          value={toolEndpoint}
                          onChange={(e) => setToolEndpoint(e.target.value)}
                          placeholder={meta.placeholderEndpoint}
                          className="h-8 px-2.5 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                        />
                      </div>
                      <input
                        type="text"
                        value={toolDesc}
                        onChange={(e) => setToolDesc(e.target.value)}
                        placeholder="What should this tool do?"
                        className="w-full h-8 px-2.5 rounded-lg bg-[#0F1422] border border-white/10 text-xs text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const finalName = toolName.trim() || meta.label
                          const item: GlobalCustomTool = {
                            id: `tool_${Date.now().toString(36)}`,
                            kind: meta.kind,
                            provider: meta.id,
                            name: finalName,
                            description: toolDesc.trim() || meta.description,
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
                          setSelectedToolChip(null)
                          setToolName('')
                          setToolEndpoint('')
                          setToolDesc('')
                          toast.success(`Added ${finalName} — remember to Save!`)
                        }}
                        className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[#C9A66B] text-[#090B12] text-xs font-black cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add {meta.label}
                      </button>
                    </div>
                  )
                })()}

                {/* Saved Global Tools List */}
                {(activeProject.tools_config?.globalTools || []).length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-white/[0.07]">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Connected Global Tools
                    </p>
                    {(activeProject.tools_config?.globalTools || []).map((t) => (
                      <div
                        key={t.id}
                        className="p-3 rounded-xl bg-[#090B12] border border-white/10 flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                            <span className="uppercase text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300">
                              {t.provider || t.kind}
                            </span>
                            <span>{t.name}</span>
                          </p>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {t.endpoint || t.description}
                          </p>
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
                  </div>
                )}
              </div>

              {/* SYSTEM TOOLS */}
              <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 space-y-4">
                <div className="space-y-2.5">
                  <h3 className="text-sm font-black text-white">System tools</h3>
                  {(
                    [
                      { key: 'knowledgeBase', label: 'Knowledge base' },
                      { key: 'buttons', label: 'Buttons' },
                      { key: 'cards', label: 'Cards' },
                      { key: 'carousels', label: 'Carousels' },
                      { key: 'webSearch', label: 'Web search' },
                      { key: 'endConversation', label: 'End' },
                    ] as const
                  ).map((item) => {
                    const isChecked =
                      activeProject.tools_config?.systemTools?.[item.key] ??
                      DEFAULT_SYSTEM_TOOLS[item.key]
                    const kbEmptyWarn =
                      item.key === 'knowledgeBase' &&
                      isChecked &&
                      (activeProject.knowledge_base?.sources?.length || 0) === 0 &&
                      !activeProject.knowledge_base?.useFrontEndFaqs &&
                      (activeProject.knowledge_base?.customFaqs?.length || 0) === 0
                    return (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[#090B12] border border-white/[0.08]"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-white">{item.label}</span>
                          {kbEmptyWarn && (
                            <span
                              title="Add a Knowledge Base data source or FAQ so the AI has accurate company info."
                              className="text-red-400"
                            >
                              <AlertCircle className="w-4 h-4" />
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(isChecked)}
                          onClick={() =>
                            setActiveProject({
                              ...activeProject,
                              tools_config: {
                                ...activeProject.tools_config,
                                systemTools: {
                                  ...DEFAULT_SYSTEM_TOOLS,
                                  ...activeProject.tools_config?.systemTools,
                                  [item.key]: !isChecked,
                                },
                              },
                            })
                          }
                          className={`w-10 h-5.5 rounded-full p-0.5 transition-colors cursor-pointer relative ${
                            isChecked ? 'bg-blue-500' : 'bg-slate-700'
                          }`}
                          style={{ height: '22px' }}
                        >
                          <span
                            className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                              isChecked ? 'translate-x-[18px]' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>
                    )
                  })}
                </div>

                {/* Cillah CRM & Booking System Tools */}
                <div className="pt-3 border-t border-white/[0.08] space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#C9A66B]">
                    Cillah CRM &amp; Booking Tools
                  </p>
                  {(
                    [
                      { key: 'createCrmLead', label: 'Save Leads to CRM (Nurture / Hot Lead)' },
                      { key: 'draftPreCallNotes', label: 'AI Pre-Call Prep Notes' },
                      { key: 'roundRobinAssign', label: 'Round-Robin Sales Rep Assignment' },
                      { key: 'autoLabelChats', label: 'Auto-Label Chats (keeps AI active)' },
                      { key: 'sendReminderPrefButtons', label: 'WhatsApp Reminder-Choice Buttons' },
                      { key: 'trackedLinks', label: 'Tracked Attribution Links (/go/...)' },
                    ] as const
                  ).map((item) => {
                    const isChecked =
                      activeProject.tools_config?.systemTools?.[item.key] ??
                      DEFAULT_SYSTEM_TOOLS[item.key]
                    return (
                      <label
                        key={item.key}
                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-[#090B12] border border-white/[0.07] cursor-pointer text-xs font-semibold text-slate-200"
                      >
                        <span>{item.label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(isChecked)}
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
                    )
                  })}
                </div>

                <div className="pt-2 border-t border-white/[0.07] space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Sales Rep Round-Robin Queue
                  </p>
                  {salesReps.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Defaults to Atulah until more reps are added.
                    </p>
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
            </div>
          )}

          {/* 4. KNOWLEDGE BASE (URLs, Sitemap, Docs, Tables, Plain Text, Shopify, Zendesk, Kustomer) */}
          {section === 'knowledge' && (() => {
            const kbSources: KnowledgeSourceItem[] = activeProject.knowledge_base?.sources || []
            return (
              <div className="rounded-2xl bg-[#0F1422] border border-white/10 p-4 sm:p-5 space-y-5">
                {/* Header + Add Data Source Dropdown */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-black text-white">Knowledge base</h3>
                      <span className="px-2 py-0.5 rounded-full bg-white/[0.07] text-[10px] font-bold text-slate-300">
                        {kbSources.length} source{kbSources.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Train your agent on websites, documents, tables, plain text, or live Shopify stores.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 relative">
                    <button
                      type="button"
                      onClick={() => setKbMenuOpen((v) => !v)}
                      className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-black cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add data source</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </button>

                    {kbMenuOpen && (
                      <div className="absolute right-0 top-11 z-40 w-64 rounded-2xl bg-[#0D1220] border border-white/15 shadow-2xl p-2 space-y-1">
                        <p className="px-2.5 pt-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                          URLs
                        </p>
                        <button
                          type="button"
                          onClick={() => openKbAddModal('web_page')}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.07] text-left text-xs font-bold text-white cursor-pointer"
                        >
                          <Globe className="w-4 h-4 text-cyan-300" />
                          <span>Web page(s)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openKbAddModal('sitemap')}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.07] text-left text-xs font-bold text-white cursor-pointer"
                        >
                          <Map className="w-4 h-4 text-sky-300" />
                          <span>Sitemap</span>
                        </button>

                        <p className="px-2.5 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-t border-white/[0.06]">
                          Files
                        </p>
                        <button
                          type="button"
                          onClick={() => openKbAddModal('doc')}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-white/[0.07] text-left text-xs font-bold text-white cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <FileText className="w-4 h-4 text-amber-300" />
                            <span>Docs</span>
                          </span>
                          <span className="text-[10px] text-slate-400 font-normal">
                            pdf, txt, docx, md
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openKbAddModal('table')}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl hover:bg-white/[0.07] text-left text-xs font-bold text-white cursor-pointer"
                        >
                          <span className="inline-flex items-center gap-2.5">
                            <Table2 className="w-4 h-4 text-emerald-300" />
                            <span>Table</span>
                          </span>
                          <span className="text-[10px] text-slate-400 font-normal">csv, xlsx</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openKbAddModal('plain_text')}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.07] text-left text-xs font-bold text-white cursor-pointer"
                        >
                          <AlignLeft className="w-4 h-4 text-slate-300" />
                          <span>Plain text</span>
                        </button>

                        <p className="px-2.5 pt-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 border-t border-white/[0.06]">
                          Connect to
                        </p>
                        <button
                          type="button"
                          onClick={() => openKbAddModal('shopify')}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.07] text-left text-xs font-bold text-emerald-200 cursor-pointer"
                        >
                          <ShoppingBag className="w-4 h-4 text-emerald-400" />
                          <span>Shopify</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openKbAddModal('zendesk')}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.07] text-left text-xs font-bold text-white cursor-pointer"
                        >
                          <Headphones className="w-4 h-4 text-teal-300" />
                          <span>Zendesk</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openKbAddModal('kustomer')}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-white/[0.07] text-left text-xs font-bold text-white cursor-pointer"
                        >
                          <Layers className="w-4 h-4 text-yellow-300" />
                          <span>Kustomer</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Add Data Source Inline Form Card */}
                {kbAddType && (
                  <form
                    onSubmit={handleSubmitKbSource}
                    className="rounded-2xl bg-[#090B12] border border-blue-500/45 p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-black text-white uppercase tracking-wide">
                        Add{' '}
                        {kbAddType === 'web_page'
                          ? 'Web Page URL'
                          : kbAddType === 'sitemap'
                            ? 'Website Sitemap'
                            : kbAddType === 'doc'
                              ? 'Document (PDF, TXT, DOCX, MD)'
                              : kbAddType === 'table'
                                ? 'Table (CSV, XLSX)'
                                : kbAddType === 'plain_text'
                                  ? 'Plain Text'
                                  : kbAddType === 'shopify'
                                    ? 'Shopify Store (Live Catalog)'
                                    : kbAddType === 'zendesk'
                                      ? 'Zendesk Help Center'
                                      : 'Kustomer Knowledge Base'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setKbAddType(null)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <input
                      type="text"
                      value={kbFormName}
                      onChange={(e) => setKbFormName(e.target.value)}
                      placeholder="Label / Name (optional — auto-detected from page or file)"
                      className="w-full h-9 px-3 rounded-xl bg-[#0F1422] border border-white/10 text-xs text-white"
                    />

                    {(kbAddType === 'web_page' ||
                      kbAddType === 'sitemap' ||
                      kbAddType === 'shopify' ||
                      kbAddType === 'zendesk' ||
                      kbAddType === 'kustomer') && (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          required
                          value={kbFormUrl}
                          onChange={(e) => setKbFormUrl(e.target.value)}
                          placeholder={
                            kbAddType === 'shopify'
                              ? 'yourstore.myshopify.com or store domain'
                              : kbAddType === 'sitemap'
                                ? 'https://yourwebsite.com/sitemap.xml'
                                : kbAddType === 'zendesk'
                                  ? 'yourcompany.zendesk.com'
                                  : 'https://yourwebsite.com/about'
                          }
                          className="w-full h-9 px-3 rounded-xl bg-[#0F1422] border border-white/10 text-xs text-white"
                        />
                        {kbAddType === 'shopify' && (
                          <input
                            type="password"
                            value={kbFormToken}
                            onChange={(e) => setKbFormToken(e.target.value)}
                            placeholder="Optional Storefront Access Token (only needed for private stores)"
                            className="w-full h-9 px-3 rounded-xl bg-[#0F1422] border border-white/10 text-xs text-white"
                          />
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-bold text-slate-400">
                            Data Freshness:
                          </span>
                          {(
                            [
                              { id: 'live_on_demand', label: 'Live On-Demand' },
                              { id: 'daily', label: 'Daily Auto-Sync' },
                              { id: 'manual', label: 'Manual Only' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setKbFormRefresh(opt.id)}
                              className={`px-2.5 h-7 rounded-lg text-[10px] font-bold border cursor-pointer ${
                                kbFormRefresh === opt.id
                                  ? 'bg-emerald-500/20 border-emerald-400/55 text-emerald-200'
                                  : 'bg-[#0F1422] border-white/10 text-slate-400 hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <p className="text-[10px] text-slate-400">
                          {kbAddType === 'shopify'
                            ? 'Live On-Demand re-checks prices & stock automatically whenever a customer asks about a product (max 1-min cache).'
                            : 'Live On-Demand checks freshness automatically before AI answers, so updated website details stay accurate.'}
                        </p>
                      </div>
                    )}

                    {kbAddType === 'plain_text' && (
                      <textarea
                        rows={5}
                        required
                        value={kbFormText}
                        onChange={(e) => setKbFormText(e.target.value)}
                        placeholder="Paste policies, pricing tables, service details, or internal guides (public customer-safe info)..."
                        className="w-full px-3 py-2.5 rounded-xl bg-[#0F1422] border border-white/10 text-xs text-white"
                      />
                    )}

                    {(kbAddType === 'doc' || kbAddType === 'table') && (
                      <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border-2 border-dashed border-white/15 hover:border-[#C9A66B]/60 bg-[#0F1422]/60 cursor-pointer">
                        <Upload className="w-5 h-5 text-[#E5C687]" />
                        <span className="text-xs font-bold text-white">
                          {kbFormFile
                            ? kbFormFile.name
                            : kbAddType === 'table'
                              ? 'Click to upload .csv or .xlsx (max 5 MB)'
                              : 'Click to upload .pdf, .txt, .docx, or .md (max 5 MB)'}
                        </span>
                        <input
                          type="file"
                          className="hidden"
                          accept={kbAddType === 'table' ? '.csv,.xlsx' : '.pdf,.txt,.docx,.md'}
                          onChange={(e) => setKbFormFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    )}

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setKbAddType(null)}
                        className="px-3.5 h-8 rounded-lg bg-white/[0.06] text-slate-300 text-xs font-bold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={kbSubmitting}
                        className="inline-flex items-center gap-1.5 px-4 h-8 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-black cursor-pointer disabled:opacity-50"
                      >
                        {kbSubmitting ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Syncing...
                          </>
                        ) : (
                          'Add & Sync Data'
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {/* Connected Data Sources List */}
                {kbSources.length === 0 ? (
                  <div className="rounded-2xl bg-[#090B12] border border-dashed border-white/15 py-10 px-4 text-center space-y-2">
                    <BookOpen className="w-7 h-7 text-slate-500 mx-auto" />
                    <p className="text-sm font-bold text-white">No data sources yet</p>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      Click <strong className="text-white">+ Add data source</strong> above to scrape a website link, upload documents/tables, paste plain text, or connect a live Shopify store.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {kbSources.map((src) => {
                      const canResync =
                        src.type === 'web_page' ||
                        src.type === 'sitemap' ||
                        src.type === 'shopify' ||
                        src.type === 'zendesk' ||
                        src.type === 'kustomer'
                      const isPreview = kbPreviewId === src.id
                      return (
                        <div
                          key={src.id}
                          className="rounded-xl bg-[#090B12] border border-white/10 p-3 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="uppercase text-[9px] font-black px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-400/30">
                                  {src.type.replace('_', ' ')}
                                </span>
                                <span className="text-xs font-bold text-white truncate">
                                  {src.name}
                                </span>
                                <span
                                  className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full border ${
                                    src.refreshMode === 'live_on_demand'
                                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                                      : src.refreshMode === 'daily'
                                        ? 'bg-blue-500/15 border-blue-400/40 text-blue-300'
                                        : 'bg-slate-800 border-white/10 text-slate-400'
                                  }`}
                                >
                                  {src.refreshMode === 'live_on_demand'
                                    ? 'Live On-Demand'
                                    : src.refreshMode === 'daily'
                                      ? 'Daily Sync'
                                      : 'Static'}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-400 mt-1 truncate">
                                {src.url ? `${src.url} · ` : ''}
                                {src.charCount.toLocaleString()} chars
                                {src.itemCount && src.itemCount > 1
                                  ? ` · ${src.itemCount} items`
                                  : ''}
                                {src.lastSyncedAt
                                  ? ` · Synced ${new Date(src.lastSyncedAt).toLocaleString('en-US', {
                                      month: 'short',
                                      day: 'numeric',
                                      hour: 'numeric',
                                      minute: '2-digit',
                                    })}`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setKbPreviewId(isPreview ? null : src.id)}
                                className="inline-flex items-center gap-1 px-2 h-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[10px] font-bold text-slate-200 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" /> {isPreview ? 'Hide' : 'Preview'}
                              </button>
                              {canResync && (
                                <button
                                  type="button"
                                  disabled={kbSyncingId === src.id}
                                  onClick={() => handleResyncKbSource(src.id)}
                                  className="inline-flex items-center gap-1 px-2 h-7 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-[10px] font-bold text-emerald-200 cursor-pointer disabled:opacity-50"
                                >
                                  <RefreshCw
                                    className={`w-3 h-3 ${kbSyncingId === src.id ? 'animate-spin' : ''}`}
                                  />
                                  Sync
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setActiveProject({
                                    ...activeProject,
                                    knowledge_base: {
                                      ...activeProject.knowledge_base,
                                      sources: kbSources.filter((x) => x.id !== src.id),
                                    },
                                  })
                                }
                                className="p-1.5 rounded-lg text-slate-500 hover:text-red-300 cursor-pointer"
                                title="Delete source (click Save to persist)"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                          {isPreview && (
                            <pre className="mt-2 p-2.5 rounded-lg bg-[#0F1422] border border-white/[0.06] text-[10px] text-slate-300 whitespace-pre-wrap max-h-44 overflow-y-auto font-mono">
                              {src.content.slice(0, 2200)}
                              {src.content.length > 2200 ? '\n…(truncated preview)' : ''}
                            </pre>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* Front-End Website FAQs + Quick Q&A Pairs */}
                <div className="pt-4 border-t border-white/[0.08] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-black text-white">Quick Q&amp;A FAQs</p>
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
                              {
                                id: `faq_${Date.now().toString(36)}`,
                                question: faqQ.trim(),
                                answer: faqA.trim(),
                              },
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
              </div>
            )
          })()}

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
        <div className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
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

      {/* SIDE-BY-SIDE ▶ RUN TEST SIMULATOR DRAWER (no backdrop blur so audience sees glowing nodes live!) */}
      {runOpen && (
        <div className="fixed top-14 sm:top-5 right-2 sm:right-5 bottom-4 sm:bottom-16 z-[100] w-[calc(100vw-16px)] sm:w-[400px] flex pointer-events-auto">
          <div className="w-full h-full max-h-[calc(100dvh-5rem)] rounded-2xl bg-[#0B141A] border border-cyan-400/40 shadow-[0_12px_50px_rgba(0,0,0,0.75)] flex flex-col overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0F1422] flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-black text-white">Run &amp; Test Workflow</p>
                {simActiveNodeId && activeWf?.nodes.find((n) => n.id === simActiveNodeId) ? (
                  <p className="text-[10px] font-bold text-cyan-300 flex items-center gap-1.5 mt-0.5 truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-ping shrink-0" />
                    <span className="truncate">
                      Now at: {activeWf.nodes.find((n) => n.id === simActiveNodeId)?.title}
                    </span>
                  </p>
                ) : (
                  <p className="text-[10px] text-slate-400">
                    Side-by-side live test · active node glows cyan
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setSimMessages([])
                    setSimState({ variables: {} })
                    setSimVisited([])
                    setSimActiveNodeId(null)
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

            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 space-y-2.5">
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
                    {m.ctaLink?.url && (
                      <div className="max-w-[90%] space-y-1">
                        <a
                          href={m.ctaLink.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C9A66B] hover:bg-[#D9B97E] text-[#090B12] text-xs font-black shadow-lg"
                        >
                          <span>🔗 {m.ctaLink.label}</span>
                          <span>↗</span>
                        </a>
                        <p className="text-[10px] text-slate-400 font-mono break-all px-1">
                          {m.ctaLink.url}
                        </p>
                      </div>
                    )}
                    {m.note && (
                      <p className="text-[10px] text-[#E5C687]/90 px-1 max-w-[90%]">⚡ {m.note}</p>
                    )}
                  </div>
                ))
              )}
              <div ref={simEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                if (simInput.trim() && !simRunning) runSimTurn(simInput)
              }}
              className="p-3 pb-3.5 border-t border-cyan-400/20 bg-[#111927] flex items-end gap-2 shrink-0"
            >
              <textarea
                rows={2}
                value={simInput}
                onChange={(e) => setSimInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    if (simInput.trim() && !simRunning) runSimTurn(simInput)
                  }
                }}
                placeholder="Type a customer message... (Enter to send)"
                className="flex-1 min-h-[48px] max-h-28 px-3 py-2 rounded-xl bg-[#090E17] border border-white/20 focus:border-cyan-400/70 focus:ring-2 focus:ring-cyan-400/20 focus:outline-none text-sm text-white placeholder:text-slate-400 leading-snug resize-none"
              />
              <button
                type="submit"
                disabled={simRunning || !simInput.trim()}
                className="h-11 px-3.5 rounded-xl bg-[#C9A66B] hover:bg-[#D9B97E] text-[#090B12] font-black text-xs inline-flex items-center justify-center cursor-pointer disabled:opacity-40 shrink-0"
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
