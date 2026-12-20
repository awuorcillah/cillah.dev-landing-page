'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  Check,
  CheckCircle2,
  History,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  MessageSquarePlus,
  Send,
  Settings,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import type { MarketingChannelId } from '@/lib/marketing-config'

export interface MarketingAiDraftPayload {
  title?: string | null
  caption?: string | null
  hashtags?: string | null
  first_comment?: string | null
  thumbnail_prompt?: string | null
  thumbnail_url?: string | null
  thumbnail_name?: string | null
}

interface AiConversation {
  id: string
  organization_slug: string
  title: string
  created_at: string
  updated_at: string
}

interface AiMessage {
  id: string
  conversation_id: string
  role: 'user' | 'assistant'
  content: string
  draft_payload?: MarketingAiDraftPayload | null
  applied_at?: string | null
  created_at: string
}

interface AiSettingsState {
  configured: boolean
  keyLast4: string | null
  modelName: 'gpt-4o-mini' | 'gpt-4o' | 'gpt-4.1-mini' | 'gpt-4.1'
  imageModel: 'gpt-image-1' | 'dall-e-3'
  brandSystemPrompt: string
  canManageAiSettings: boolean
  tiktokMcpConnected?: boolean
  tiktokMcpAccountName?: string | null
  tiktokMcpToolCount?: number
}

interface MarketingAiDrawerProps {
  organizationSlug: string
  open: boolean
  onClose: () => void
  selectedChannels: MarketingChannelId[]
  currentDraft: {
    title: string
    caption: string
    hashtags: string
    firstComment: string
    hasVideo: boolean
    mediaCount: number
  }
  canApplyToComposer: boolean
  onApplyDraft: (draft: MarketingAiDraftPayload) => void
}

const STARTER_PROMPTS = [
  'Write a scroll-stopping caption & hashtags for my selected channels',
  'Give me 3 strong opening hooks + a thumbnail idea',
  'Draft a full post + first comment + thumbnail image prompt',
  'Polish and tighten the current draft I wrote in the composer',
]

export default function MarketingAiDrawer({
  organizationSlug,
  open,
  onClose,
  selectedChannels,
  currentDraft,
  canApplyToComposer,
  onApplyDraft,
}: MarketingAiDrawerProps) {
  const [settings, setSettings] = useState<AiSettingsState | null>(null)
  const [loadingSettings, setLoadingSettings] = useState(false)
  const [subView, setSubView] = useState<'chat' | 'history' | 'settings'>('chat')

  // Conversation & message state (strictly private per logged-in user)
  const [conversations, setConversations] = useState<AiConversation[]>([])
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null)
  const [messages, setMessages] = useState<AiMessage[]>([])
  const [loadingHistory, setLoadingHistory] = useState(false)

  // Chat composer
  const [promptInput, setPromptInput] = useState('')
  const [sending, setSending] = useState(false)
  const [generatingImgMsgId, setGeneratingImgMsgId] = useState<string | null>(null)
  const [imageAspectByMsg, setImageAspectByMsg] = useState<
    Record<string, 'portrait' | 'landscape' | 'square'>
  >({})

  // Admin settings form
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [modelInput, setModelInput] = useState<AiSettingsState['modelName']>('gpt-4o-mini')
  const [imageModelInput, setImageModelInput] =
    useState<AiSettingsState['imageModel']>('gpt-image-1')
  const [brandPromptInput, setBrandPromptInput] = useState('')
  const [savingSettings, setSavingSettings] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)

  const loadSettings = useCallback(async () => {
    setLoadingSettings(true)
    try {
      const res = await fetch(
        `/api/marketing/ai/settings?org=${encodeURIComponent(organizationSlug)}`,
        { cache: 'no-store' }
      )
      const json = await res.json().catch(() => ({}))
      if (res.ok) {
        setSettings(json)
        setModelInput(json.modelName || 'gpt-4o-mini')
        setImageModelInput(json.imageModel || 'gpt-image-1')
        setBrandPromptInput(json.brandSystemPrompt || '')
      }
    } catch {
      // Non-fatal
    } finally {
      setLoadingSettings(false)
    }
  }, [organizationSlug])

  const loadConversations = useCallback(
    async (convId?: string | null) => {
      setLoadingHistory(true)
      try {
        const qs = new URLSearchParams({ org: organizationSlug })
        if (convId) qs.set('conversationId', convId)
        const res = await fetch(`/api/marketing/ai/conversations?${qs.toString()}`, {
          cache: 'no-store',
        })
        const json = await res.json().catch(() => ({}))
        if (res.ok) {
          setConversations(json.conversations || [])
          if (convId) {
            setMessages(json.messages || [])
          }
        }
      } catch {
        // Non-fatal
      } finally {
        setLoadingHistory(false)
      }
    },
    [organizationSlug]
  )

  useEffect(() => {
    if (!open) return
    loadSettings()
    loadConversations(activeConversationId)
  }, [open, organizationSlug]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (open && subView === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages.length, sending, open, subView])

  const handleStartNewChat = () => {
    setActiveConversationId(null)
    setMessages([])
    setSubView('chat')
  }

  const handleSelectConversation = async (convId: string) => {
    setActiveConversationId(convId)
    setSubView('chat')
    await loadConversations(convId)
  }

  const handleDeleteConversation = async (convId: string) => {
    try {
      const res = await fetch(
        `/api/marketing/ai/conversations?org=${encodeURIComponent(
          organizationSlug
        )}&id=${encodeURIComponent(convId)}`,
        { method: 'DELETE' }
      )
      if (!res.ok) {
        toast.error('Could not delete conversation.')
        return
      }
      setConversations((prev) => prev.filter((c) => c.id !== convId))
      if (activeConversationId === convId) {
        setActiveConversationId(null)
        setMessages([])
      }
      toast.success('Conversation deleted.')
    } catch {
      toast.error('Network error deleting conversation.')
    }
  }

  const handleSendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? promptInput).trim()
    if (!text || sending) return

    if (!settings?.configured) {
      toast.error(
        settings?.canManageAiSettings
          ? 'Please connect your OpenAI API key first in AI Studio Settings.'
          : 'Ask your Organization Admin to connect an OpenAI API key first.'
      )
      if (settings?.canManageAiSettings) setSubView('settings')
      return
    }

    if (!overrideText) setPromptInput('')
    setSending(true)

    const optimisticUserMsg: AiMessage = {
      id: `temp-${Date.now()}`,
      conversation_id: activeConversationId || 'pending',
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, optimisticUserMsg])

    try {
      const res = await fetch('/api/marketing/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          conversation_id: activeConversationId,
          message: text,
          composer_context: {
            selected_channels: selectedChannels,
            title: currentDraft.title,
            caption: currentDraft.caption,
            hashtags: currentDraft.hashtags,
            first_comment: currentDraft.firstComment,
            has_video: currentDraft.hasVideo,
            media_count: currentDraft.mediaCount,
          },
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id))
        if (!overrideText) setPromptInput(text)
        toast.error(json.error || 'AI Studio could not generate a reply.')
        if (json.code === 'OPENAI_KEY_MISSING' && settings?.canManageAiSettings) {
          setSubView('settings')
        }
        return
      }

      const conv: AiConversation | undefined = json.conversation
      if (conv?.id) {
        setActiveConversationId(conv.id)
        setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)])
      }

      setMessages((prev) => [
        ...prev.filter((m) => m.id !== optimisticUserMsg.id),
        json.userMessage,
        json.assistantMessage,
      ])
      if (Array.isArray(json.tiktokResearchToolsUsed) && json.tiktokResearchToolsUsed.length > 0) {
        toast.success(`Live TikTok research used (${json.tiktokResearchToolsUsed.length} tool${json.tiktokResearchToolsUsed.length === 1 ? '' : 's'})`)
      }
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticUserMsg.id))
      if (!overrideText) setPromptInput(text)
      toast.error('Network error reaching AI Studio.')
    } finally {
      setSending(false)
    }
  }

  const handleGenerateThumbnail = async (msg: AiMessage) => {
    const prompt =
      msg.draft_payload?.thumbnail_prompt?.trim() ||
      `Clean modern social media cover image for: ${msg.draft_payload?.title || msg.content.slice(0, 140)}`
    const aspect = imageAspectByMsg[msg.id] || 'portrait'
    setGeneratingImgMsgId(msg.id)
    try {
      const res = await fetch('/api/marketing/ai/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          prompt,
          aspect,
          message_id: msg.id,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok || !json.url) {
        toast.error(json.error || 'Could not generate thumbnail image.')
        return
      }
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? {
                ...m,
                draft_payload: {
                  ...(m.draft_payload || {}),
                  thumbnail_url: json.url,
                  thumbnail_name: json.name || 'ai-thumbnail.png',
                },
              }
            : m
        )
      )
      toast.success('Thumbnail generated! Click "Approve & Apply to Post" to attach it.')
    } catch {
      toast.error('Network error generating thumbnail.')
    } finally {
      setGeneratingImgMsgId(null)
    }
  }

  const handleApproveDraft = async (msg: AiMessage) => {
    if (!msg.draft_payload || !canApplyToComposer) return
    onApplyDraft(msg.draft_payload)

    const nowIso = new Date().toISOString()
    setMessages((prev) =>
      prev.map((m) => (m.id === msg.id ? { ...m, applied_at: nowIso } : m))
    )

    try {
      await fetch('/api/marketing/ai/conversations', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          message_id: msg.id,
        }),
      })
    } catch {
      // Non-fatal
    }
  }

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSettings(true)
    try {
      const res = await fetch('/api/marketing/ai/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          openai_api_key: apiKeyInput.trim() || undefined,
          model_name: modelInput,
          image_model: imageModelInput,
          brand_system_prompt: brandPromptInput,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || 'Could not save OpenAI settings.')
        return
      }
      setSettings(json)
      setApiKeyInput('')
      toast.success('OpenAI settings saved securely!')
      setSubView('chat')
    } catch {
      toast.error('Network error saving AI settings.')
    } finally {
      setSavingSettings(false)
    }
  }

  const handleRemoveKey = async () => {
    setSavingSettings(true)
    try {
      const res = await fetch(
        `/api/marketing/ai/settings?org=${encodeURIComponent(organizationSlug)}`,
        { method: 'DELETE' }
      )
      if (!res.ok) {
        toast.error('Could not remove OpenAI key.')
        return
      }
      setSettings((prev) =>
        prev ? { ...prev, configured: false, keyLast4: null } : prev
      )
      toast.success('OpenAI key removed.')
    } catch {
      toast.error('Network error removing OpenAI key.')
    } finally {
      setSavingSettings(false)
    }
  }

  if (!open) return null

  return (
    <aside className="flex flex-col h-full rounded-2xl bg-[#0F1422] border border-[#C9A66B]/30 shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-white/[0.08] bg-[#0B0D14]/90 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#C9A66B] to-[#E5C687] text-[#090B12] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h3 className="text-xs sm:text-sm font-black text-white truncate">
                AI Marketing Studio
              </h3>
              <span
                title="Private per-user chat history — teammates cannot see your conversations"
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-[9px] font-bold text-emerald-300 shrink-0"
              >
                <Lock className="w-2.5 h-2.5" /> Private
              </span>
            </div>
            <p className="text-[10px] text-slate-400 truncate">
              {settings?.configured
                ? `Connected (${settings.modelName} • ••••${settings.keyLast4})`
                : 'Powered by your org’s OpenAI key'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleStartNewChat}
            title="New Chat"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSubView((v) => (v === 'history' ? 'chat' : 'history'))}
            title="Your Private Chat History"
            className={`p-1.5 rounded-lg cursor-pointer ${
              subView === 'history'
                ? 'bg-[#C9A66B]/20 text-[#E5C992]'
                : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <History className="w-4 h-4" />
          </button>
          {settings?.canManageAiSettings && (
            <button
              type="button"
              onClick={() => setSubView((v) => (v === 'settings' ? 'chat' : 'settings'))}
              title="OpenAI Key & Brand Prompt Settings"
              className={`p-1.5 rounded-lg cursor-pointer ${
                subView === 'settings'
                  ? 'bg-[#C9A66B]/20 text-[#E5C992]'
                  : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            title="Close AI Studio"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sub-view 1: Admin OpenAI Key & System Prompt Settings */}
      {subView === 'settings' && (
        <form onSubmit={handleSaveSettings} className="flex-1 overflow-y-auto p-4 space-y-4">
          <div className="rounded-xl bg-[#0B0D14] border border-[#C9A66B]/25 p-3.5 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#E5C992]">
              <KeyRound className="w-3.5 h-3.5" />
              <span>Bring Your Own OpenAI Key (Organization-Wide)</span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Paste your OpenAI API key once. It is encrypted on the server and shared securely with your marketing team—each agent still keeps 100% private chat history.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-300 block">
              OpenAI API Key {settings?.configured ? `(Saved: ••••${settings.keyLast4})` : ''}
            </label>
            <input
              type="password"
              value={apiKeyInput}
              onChange={(e) => setApiKeyInput(e.target.value)}
              placeholder={
                settings?.configured
                  ? 'Paste a new sk-... key to replace existing key'
                  : 'sk-proj-...'
              }
              className="w-full h-9 px-3 rounded-lg bg-[#0B0D14] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-300 block">
                Chat Model
              </label>
              <select
                value={modelInput}
                onChange={(e) =>
                  setModelInput(e.target.value as AiSettingsState['modelName'])
                }
                className="w-full h-9 px-2.5 rounded-lg bg-[#0B0D14] border border-slate-700 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
              >
                <option value="gpt-4o-mini">gpt-4o-mini (Fast &amp; Low Cost)</option>
                <option value="gpt-4o">gpt-4o (Flagship Copy)</option>
                <option value="gpt-4.1-mini">gpt-4.1-mini</option>
                <option value="gpt-4.1">gpt-4.1</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-300 block">
                Thumbnail Model
              </label>
              <select
                value={imageModelInput}
                onChange={(e) =>
                  setImageModelInput(e.target.value as AiSettingsState['imageModel'])
                }
                className="w-full h-9 px-2.5 rounded-lg bg-[#0B0D14] border border-slate-700 text-xs text-white focus:outline-none focus:border-[#C9A66B]"
              >
                <option value="gpt-image-1">gpt-image-1</option>
                <option value="dall-e-3">dall-e-3</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-slate-300 block">
              Brand Voice System Prompt (Optional)
            </label>
            <textarea
              rows={5}
              value={brandPromptInput}
              onChange={(e) => setBrandPromptInput(e.target.value)}
              placeholder="Example: We are a Nairobi business automation agency. Write in confident, simple English, avoid buzzwords, and always end with one clear question."
              className="w-full p-3 rounded-lg bg-[#0B0D14] border border-slate-700 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            {settings?.configured ? (
              <button
                type="button"
                disabled={savingSettings}
                onClick={handleRemoveKey}
                className="px-3 py-2 rounded-lg border border-red-500/35 bg-red-500/10 text-[11px] font-semibold text-red-300 hover:bg-red-500/20 cursor-pointer"
              >
                Remove Key
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSubView('chat')}
                className="px-3 py-2 rounded-lg border border-slate-700 text-[11px] font-semibold text-slate-300 hover:text-white cursor-pointer"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={savingSettings}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#C9A66B] hover:bg-[#DFBE82] text-[#090B12] text-xs font-black cursor-pointer disabled:opacity-50"
              >
                {savingSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Settings</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Sub-view 2: Private Per-User Conversation History */}
      {subView === 'history' && (
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h4 className="text-xs font-bold text-white">Your Private Chat History</h4>
              <p className="text-[10px] text-slate-400">
                Only visible to your account inside this workspace.
              </p>
            </div>
            <button
              type="button"
              onClick={handleStartNewChat}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#C9A66B]/20 border border-[#C9A66B]/40 text-[11px] font-bold text-[#E5C992] cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" /> New
            </button>
          </div>

          {loadingHistory ? (
            <div className="py-10 flex items-center justify-center text-slate-400 text-xs gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-[#C9A66B]" /> Loading history...
            </div>
          ) : conversations.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No saved chats yet. Start brainstorming ideas in the chat tab!
            </div>
          ) : (
            <div className="space-y-2">
              {conversations.map((conv) => {
                const isActive = conv.id === activeConversationId
                return (
                  <div
                    key={conv.id}
                    className={`flex items-center justify-between gap-2 p-2.5 rounded-xl border transition-colors ${
                      isActive
                        ? 'bg-[#C9A66B]/15 border-[#C9A66B]/50'
                        : 'bg-[#0B0D14] border-white/[0.07] hover:border-white/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectConversation(conv.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <p className="text-xs font-semibold text-white truncate">{conv.title}</p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        {new Date(conv.updated_at).toLocaleString()}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteConversation(conv.id)}
                      title="Delete conversation"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-view 3: Main Chat + Approve & Apply Draft Cards */}
      {subView === 'chat' && (
        <>
          {!loadingSettings && settings && (
            <div className="px-3.5 py-2 border-b border-white/[0.06] bg-[#0B0D14]/60 flex items-center justify-between gap-2 shrink-0">
              {settings.tiktokMcpConnected ? (
                <div className="flex items-center gap-2 min-w-0">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold text-emerald-300 shrink-0">
                    TikTok Research MCP Live
                  </span>
                  <span className="text-[10px] text-slate-400 truncate">
                    {settings.tiktokMcpAccountName || 'Connected'}
                    {settings.tiktokMcpToolCount ? ` • ${settings.tiktokMcpToolCount} tools` : ''}
                  </span>
                </div>
              ) : (
                <>
                  <span className="text-[10.5px] text-slate-400 truncate">
                    Add live TikTok trends, keywords &amp; comments research
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const ret =
                        typeof window !== 'undefined'
                          ? `${window.location.pathname}?marketing_tab=post`
                          : '/user/dashboard?marketing_tab=post'
                      window.location.href = `/api/marketing/oauth/tiktok-mcp/connect?org=${encodeURIComponent(
                        organizationSlug
                      )}&returnTo=${encodeURIComponent(ret)}`
                    }}
                    className="px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/35 text-[10px] font-bold text-purple-200 shrink-0 cursor-pointer"
                  >
                    Connect TikTok Research (MCP)
                  </button>
                </>
              )}
            </div>
          )}

          {!loadingSettings && settings && !settings.configured && (
            <div className="m-3 p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-start justify-between gap-2.5 shrink-0">
              <div className="text-[11px] text-amber-200 leading-relaxed">
                <strong>Connect OpenAI Key:</strong>{' '}
                {settings.canManageAiSettings
                  ? 'Paste your organization’s OpenAI API key to start generating captions, hashtags, and thumbnails.'
                  : 'Ask your Organization Admin to paste your organization’s OpenAI API key in Organization Settings.'}
              </div>
              {settings.canManageAiSettings && (
                <button
                  type="button"
                  onClick={() => setSubView('settings')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#C9A66B] text-[#090B12] text-[10px] font-black shrink-0 cursor-pointer"
                >
                  Add Key
                </button>
              )}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5">
            {messages.length === 0 ? (
              <div className="space-y-4 pt-2">
                <div className="rounded-xl bg-[#0B0D14] border border-white/[0.07] p-3.5 space-y-1.5">
                  <p className="text-xs font-bold text-white">
                    Brainstorm right next to your post
                  </p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    Chat back and forth until the caption, hashtags, and thumbnail look great—then click{' '}
                    <strong className="text-[#E5C992]">Approve &amp; Apply</strong> to fill your composer automatically.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-1">
                    Quick Starters
                  </p>
                  {(settings?.tiktokMcpConnected
                    ? [
                        'Research trending TikTok search keywords & hashtags for my niche and draft a post',
                        'Check comments & performance on my recent TikTok videos and suggest our next video',
                        ...STARTER_PROMPTS,
                      ]
                    : STARTER_PROMPTS
                  ).map((starter) => (
                    <button
                      key={starter}
                      type="button"
                      onClick={() => handleSendMessage(starter)}
                      className="w-full text-left px-3 py-2.5 rounded-xl bg-[#0B0D14] hover:bg-[#141A2C] border border-white/[0.08] hover:border-[#C9A66B]/45 text-[11.5px] text-slate-200 transition-colors cursor-pointer flex items-center gap-2"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-[#C9A66B] shrink-0" />
                      <span>{starter}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user'
                const draft = msg.draft_payload
                const hasDraft = Boolean(
                  draft &&
                    (draft.title ||
                      draft.caption ||
                      draft.hashtags ||
                      draft.first_comment ||
                      draft.thumbnail_prompt ||
                      draft.thumbnail_url)
                )
                const isGeneratingImg = generatingImgMsgId === msg.id
                const aspect = imageAspectByMsg[msg.id] || 'portrait'

                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} space-y-2`}
                  >
                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                        isUser
                          ? 'bg-[#C9A66B] text-[#090B12] font-semibold rounded-br-sm'
                          : 'bg-[#0B0D14] border border-white/[0.08] text-slate-200 rounded-bl-sm'
                      }`}
                    >
                      {msg.content}
                    </div>

                    {!isUser && hasDraft && draft && (
                      <div className="w-full rounded-xl bg-[#0B0D14] border border-[#C9A66B]/35 p-3 space-y-2.5 shadow-lg">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#E5C992]">
                            <Sparkles className="w-3.5 h-3.5" /> Draft Ready for Post
                          </span>
                          {msg.applied_at && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300">
                              <CheckCircle2 className="w-3 h-3" /> Applied
                            </span>
                          )}
                        </div>

                        {draft.title && (
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                              Title
                            </span>
                            <p className="text-xs font-bold text-white mt-0.5">{draft.title}</p>
                          </div>
                        )}

                        {draft.caption && (
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                              Caption
                            </span>
                            <p className="text-[11.5px] text-slate-200 mt-0.5 whitespace-pre-wrap max-h-36 overflow-y-auto pr-1">
                              {draft.caption}
                            </p>
                          </div>
                        )}

                        {draft.hashtags && (
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                              Hashtags
                            </span>
                            <p className="text-[11px] text-sky-300 mt-0.5">{draft.hashtags}</p>
                          </div>
                        )}

                        {draft.first_comment && (
                          <div>
                            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                              First Comment
                            </span>
                            <p className="text-[11px] text-slate-300 mt-0.5">
                              {draft.first_comment}
                            </p>
                          </div>
                        )}

                        {draft.thumbnail_url && (
                          <div className="space-y-1">
                            <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                              Generated Thumbnail
                            </span>
                            <img
                              src={draft.thumbnail_url}
                              alt="AI generated thumbnail"
                              className="w-full max-h-48 object-cover rounded-lg border border-white/10"
                            />
                          </div>
                        )}

                        {(draft.thumbnail_prompt || draft.title || draft.caption) && (
                          <div className="pt-1 border-t border-white/[0.06] space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1">
                                {(
                                  [
                                    ['portrait', '9:16 Reels'],
                                    ['landscape', '16:9 YT'],
                                    ['square', '1:1'],
                                  ] as const
                                ).map(([val, lbl]) => (
                                  <button
                                    key={val}
                                    type="button"
                                    onClick={() =>
                                      setImageAspectByMsg((prev) => ({
                                        ...prev,
                                        [msg.id]: val,
                                      }))
                                    }
                                    className={`px-2 py-1 rounded text-[10px] font-semibold cursor-pointer ${
                                      aspect === val
                                        ? 'bg-[#C9A66B]/25 text-[#E5C992] border border-[#C9A66B]/45'
                                        : 'bg-slate-900 text-slate-400 border border-slate-800'
                                    }`}
                                  >
                                    {lbl}
                                  </button>
                                ))}
                              </div>

                              <button
                                type="button"
                                disabled={isGeneratingImg || !settings?.configured}
                                onClick={() => handleGenerateThumbnail(msg)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-[11px] font-semibold text-white cursor-pointer disabled:opacity-50"
                              >
                                {isGeneratingImg ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C9A66B]" />
                                ) : (
                                  <ImageIcon className="w-3.5 h-3.5 text-[#C9A66B]" />
                                )}
                                <span>
                                  {isGeneratingImg
                                    ? 'Generating...'
                                    : draft.thumbnail_url
                                    ? 'Regenerate Thumbnail'
                                    : 'Generate Thumbnail'}
                                </span>
                              </button>
                            </div>
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={!canApplyToComposer}
                          onClick={() => handleApproveDraft(msg)}
                          className="w-full py-2 px-3 rounded-lg bg-gradient-to-r from-[#C9A66B] to-[#E5C687] hover:brightness-105 text-[#090B12] font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {msg.applied_at
                              ? 'Re-Apply to Post Composer'
                              : 'Approve & Apply to Post'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )
              })
            )}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-[#E5C992] px-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Thinking...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <div className="p-3 border-t border-white/[0.08] bg-[#0B0D14]/90 shrink-0">
            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSendMessage()
                  }
                }}
                placeholder="Ask ChatGPT for captions, hooks, hashtags, or thumbnail ideas..."
                className="flex-1 resize-none rounded-xl bg-[#13192B] border border-white/10 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]"
              />
              <button
                type="button"
                disabled={sending || !promptInput.trim()}
                onClick={() => handleSendMessage()}
                className="h-10 w-10 rounded-xl bg-[#C9A66B] hover:bg-[#DFBE82] text-[#090B12] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                title="Send"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </aside>
  )
}
