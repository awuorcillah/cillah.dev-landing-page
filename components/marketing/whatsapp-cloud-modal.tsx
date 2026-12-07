'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import {
  MessageCircle,
  Send,
  FileText,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  X,
  Plus,
  Link2,
} from 'lucide-react'

interface WhatsAppTemplateItem {
  id: string
  name: string
  status: string
  category: string
  language: string
  components?: Array<{ type: string; text?: string; format?: string }>
}

interface WhatsAppAccountInfo {
  account_name: string | null
  waba_id: string | null
  phone_number_id: string | null
  display_phone_number: string | null
}

interface WhatsAppCloudModalProps {
  open: boolean
  onClose: () => void
  organizationSlug: string
  organizationName: string
  canPublishDirectly: boolean
  onConnectEmbeddedSignup: () => void
}

export function WhatsAppCloudModal({
  open,
  onClose,
  organizationSlug,
  organizationName,
  canPublishDirectly,
  onConnectEmbeddedSignup,
}: WhatsAppCloudModalProps) {
  const [activeTab, setActiveTab] = useState<'send' | 'templates'>('send')
  const [loading, setLoading] = useState(false)
  const [connected, setConnected] = useState(false)
  const [account, setAccount] = useState<WhatsAppAccountInfo>({
    account_name: null,
    waba_id: null,
    phone_number_id: null,
    display_phone_number: null,
  })
  const [templates, setTemplates] = useState<WhatsAppTemplateItem[]>([])
  const [templatesError, setTemplatesError] = useState<string | null>(null)

  // Send message state
  const [messageType, setMessageType] = useState<'text' | 'template'>('text')
  const [toPhone, setToPhone] = useState('')
  const [messageText, setMessageText] = useState('')
  const [selectedTemplate, setSelectedTemplate] = useState('hello_world')
  const [templateLanguage, setTemplateLanguage] = useState('en_US')
  const [sending, setSending] = useState(false)
  const [lastSentResult, setLastSentResult] = useState<{
    messageId: string | null
    to: string
  } | null>(null)

  // Create template state
  const [tplName, setTplName] = useState('')
  const [tplCategory, setTplCategory] = useState<'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>('UTILITY')
  const [tplLanguage, setTplLanguage] = useState('en_US')
  const [tplHeader, setTplHeader] = useState('')
  const [tplBody, setTplBody] = useState('')
  const [tplFooter, setTplFooter] = useState('')
  const [manualWabaId, setManualWabaId] = useState('')
  const [creatingTpl, setCreatingTpl] = useState(false)
  const [createdTplResult, setCreatedTplResult] = useState<{
    name: string
    status: string
    id: string | null
  } | null>(null)

  const loadWhatsAppState = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(
        `/api/marketing/whatsapp?org=${encodeURIComponent(organizationSlug)}`
      )
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || 'Could not load WhatsApp Cloud status.')
        return
      }
      setConnected(Boolean(json.connected))
      setAccount(
        json.account || {
          account_name: null,
          waba_id: null,
          phone_number_id: null,
          display_phone_number: null,
        }
      )
      const loadedTemplates = Array.isArray(json.templates) ? json.templates : []
      setTemplates(loadedTemplates)
      setTemplatesError(json.templatesError || null)
      if (loadedTemplates.length > 0) {
        setSelectedTemplate((current) => {
          const currentMatch = loadedTemplates.find((t: WhatsAppTemplateItem) => t.name === current)
          if (currentMatch) {
            if (currentMatch.language) setTemplateLanguage(currentMatch.language)
            return current
          }
          const preferred =
            loadedTemplates.find((t: WhatsAppTemplateItem) => t.name === 'hello_world') ||
            loadedTemplates.find((t: WhatsAppTemplateItem) => t.status === 'APPROVED') ||
            loadedTemplates[0]
          if (preferred?.language) setTemplateLanguage(preferred.language)
          return preferred?.name || current
        })
      }
    } catch {
      toast.error('Network error loading WhatsApp Cloud details.')
    } finally {
      setLoading(false)
    }
  }, [organizationSlug])

  useEffect(() => {
    if (open) {
      loadWhatsAppState()
    }
  }, [open, loadWhatsAppState])

  if (!open) return null

  const formattedTplPreview = tplName
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canPublishDirectly) return
    setSending(true)
    setLastSentResult(null)
    try {
      const res = await fetch('/api/marketing/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'send_message',
          org: organizationSlug,
          to: toPhone,
          message_type: messageType,
          text: messageType === 'text' ? messageText : undefined,
          template_name: messageType === 'template' ? selectedTemplate : undefined,
          template_language: messageType === 'template' ? templateLanguage : 'en_US',
          phone_number_id: account.phone_number_id || undefined,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || 'Failed to send WhatsApp message.')
        return
      }
      setLastSentResult({
        messageId: json.message_id || null,
        to: json.to || toPhone,
      })
      toast.success('WhatsApp message sent!')
      if (messageType === 'text') setMessageText('')
    } catch {
      toast.error('Network error sending WhatsApp message.')
    } finally {
      setSending(false)
    }
  }

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canPublishDirectly) return
    setCreatingTpl(true)
    setCreatedTplResult(null)
    try {
      const res = await fetch('/api/marketing/whatsapp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_template',
          org: organizationSlug,
          name: tplName,
          category: tplCategory,
          language: tplLanguage,
          header_text: tplHeader,
          body_text: tplBody,
          footer_text: tplFooter,
          waba_id: (!account.waba_id && manualWabaId.trim()) ? manualWabaId.trim() : undefined,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error || 'Failed to create WhatsApp template.')
        return
      }
      setCreatedTplResult({
        name: json.template?.name || formattedTplPreview,
        status: json.template?.status || 'PENDING',
        id: json.template?.id || null,
      })
      toast.success(`Template "${json.template?.name || formattedTplPreview}" created!`)
      setTplName('')
      setTplHeader('')
      setTplBody('')
      setTplFooter('')
      await loadWhatsAppState()
    } catch {
      toast.error('Network error creating template.')
    } finally {
      setCreatingTpl(false)
    }
  }

  const getStatusBadge = (status: string) => {
    const upper = String(status || '').toUpperCase()
    if (upper === 'APPROVED') {
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
    }
    if (upper === 'REJECTED') {
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30'
    }
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30'
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 my-8">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-emerald-400" />
              <h3 className="text-base font-bold text-white">
                WhatsApp Cloud — Templates & Send Message
              </h3>
            </div>
            <p className="text-xs text-slate-400">
              {organizationName} — Send live WhatsApp messages & manage message templates.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadWhatsAppState}
              disabled={loading}
              className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white cursor-pointer"
              title="Refresh WhatsApp status"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Account Connection Banner */}
        <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {connected ? (
            <div className="space-y-1 text-xs">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  <CheckCircle2 className="w-3 h-3" /> Connected
                </span>
                <span className="font-semibold text-white">
                  {account.account_name || 'WhatsApp Business'}
                </span>
                {account.display_phone_number && (
                  <span className="text-slate-400">({account.display_phone_number})</span>
                )}
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-400 font-mono">
                <span>Phone ID: {account.phone_number_id || '—'}</span>
                <span>WABA ID: {account.waba_id || '—'}</span>
              </div>
            </div>
          ) : (
            <div className="flex items-start gap-2.5 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">No WhatsApp Cloud API account connected yet</p>
                <p className="text-[11px] text-slate-400">
                  Connect your business number via Meta Embedded Signup to send messages & templates.
                </p>
              </div>
            </div>
          )}

          {canPublishDirectly && (
            <button
              type="button"
              onClick={onConnectEmbeddedSignup}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-300 text-xs font-bold shrink-0 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{connected ? 'Reconnect Embedded Signup' : 'Connect via Meta Embedded Signup'}</span>
            </button>
          )}
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('send')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'send'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send Message</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('templates')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              activeTab === 'templates'
                ? 'bg-emerald-500 text-slate-950'
                : 'bg-slate-950 border border-slate-800 text-slate-300 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Message Templates ({templates.length})</span>
          </button>
        </div>

        {/* Tab 1: Send Message */}
        {activeTab === 'send' && (
          <form onSubmit={handleSendMessage} className="space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMessageType('text')}
                className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                  messageType === 'text'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Text Message
              </button>
              <button
                type="button"
                onClick={() => setMessageType('template')}
                className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
                  messageType === 'template'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                Template Message
              </button>
            </div>

            <div>
              <label className="block text-slate-300 font-semibold mb-1">
                Recipient WhatsApp Number *
              </label>
              <input
                type="text"
                required
                value={toPhone}
                onChange={(e) => setToPhone(e.target.value)}
                placeholder="+254712345678"
                className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
              />
            </div>

            {messageType === 'text' ? (
              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Message Text *
                </label>
                <textarea
                  rows={4}
                  required
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Hello! Thanks for reaching out..."
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-slate-300 font-semibold mb-1">
                    Template *
                  </label>
                  <select
                    value={selectedTemplate}
                    onChange={(e) => {
                      const val = e.target.value
                      setSelectedTemplate(val)
                      const match = templates.find((t) => t.name === val)
                      if (match?.language) setTemplateLanguage(match.language)
                    }}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  >
                    {!templates.some((t) => t.name === 'hello_world') && (
                      <option value="hello_world">hello_world (default)</option>
                    )}
                    {templates.map((t) => (
                      <option key={`${t.id}-${t.name}-${t.language}`} value={t.name}>
                        {t.name} ({t.status} · {t.language})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    Language Code
                  </label>
                  <input
                    type="text"
                    required
                    value={templateLanguage}
                    onChange={(e) => setTemplateLanguage(e.target.value)}
                    placeholder="en_US"
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
              </div>
            )}

            {lastSentResult && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-200 space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Message accepted by WhatsApp Cloud API</span>
                </div>
                <p className="text-[11px] font-mono text-emerald-300/90">
                  To: {lastSentResult.to} · Message ID: {lastSentResult.messageId || 'sent'}
                </p>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                disabled={sending || !canPublishDirectly}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{sending ? 'Sending...' : 'Send WhatsApp Message'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Tab 2: Message Templates */}
        {activeTab === 'templates' && (
          <div className="space-y-5 text-xs">
            <form
              onSubmit={handleCreateTemplate}
              className="rounded-xl bg-slate-950 border border-slate-800 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-white flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-emerald-400" />
                  Create Message Template
                </h4>
                {formattedTplPreview && (
                  <span className="text-[11px] font-mono text-slate-400">
                    ID name: <span className="text-emerald-300">{formattedTplPreview}</span>
                  </span>
                )}
              </div>

              {!account.waba_id && (
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    WhatsApp Business Account (WABA) ID
                  </label>
                  <input
                    type="text"
                    value={manualWabaId}
                    onChange={(e) => setManualWabaId(e.target.value)}
                    placeholder="Enter WABA ID if not auto-detected"
                    className="w-full rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-white font-mono"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">
                    Template Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="viewing_confirmation"
                    className="w-full rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Category *</label>
                  <select
                    value={tplCategory}
                    onChange={(e) =>
                      setTplCategory(e.target.value as 'UTILITY' | 'MARKETING' | 'AUTHENTICATION')
                    }
                    className="w-full rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                  >
                    <option value="UTILITY">UTILITY</option>
                    <option value="MARKETING">MARKETING</option>
                    <option value="AUTHENTICATION">AUTHENTICATION</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-300 font-semibold mb-1">Language *</label>
                  <input
                    type="text"
                    required
                    value={tplLanguage}
                    onChange={(e) => setTplLanguage(e.target.value)}
                    placeholder="en_US"
                    className="w-full rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Header Text (Optional)
                </label>
                <input
                  type="text"
                  value={tplHeader}
                  onChange={(e) => setTplHeader(e.target.value)}
                  placeholder="Booking Confirmed"
                  className="w-full rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Body Text * (supports {'{{1}}'} variables)
                </label>
                <textarea
                  rows={3}
                  required
                  value={tplBody}
                  onChange={(e) => setTplBody(e.target.value)}
                  placeholder="Hi {{1}}, your property viewing is confirmed for {{2}}. Reply to reschedule."
                  className="w-full rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                />
              </div>

              <div>
                <label className="block text-slate-300 font-semibold mb-1">
                  Footer Text (Optional)
                </label>
                <input
                  type="text"
                  value={tplFooter}
                  onChange={(e) => setTplFooter(e.target.value)}
                  placeholder="Thank you for choosing us"
                  className="w-full rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-white"
                />
              </div>

              {createdTplResult && (
                <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>
                      Template <strong>{createdTplResult.name}</strong> submitted (Status:{' '}
                      <strong>{createdTplResult.status}</strong>)
                    </span>
                  </div>
                  {createdTplResult.id && (
                    <span className="font-mono text-[11px] text-emerald-300">
                      ID: {createdTplResult.id}
                    </span>
                  )}
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={creatingTpl || !canPublishDirectly}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                >
                  {creatingTpl ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>{creatingTpl ? 'Creating...' : 'Create Template'}</span>
                </button>
              </div>
            </form>

            {/* Existing Templates List */}
            <div className="space-y-2">
              <h4 className="font-bold text-slate-300">Existing Templates</h4>

              {templatesError && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-amber-200 text-[11px]">
                  {templatesError}
                </div>
              )}

              {templates.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 text-center text-slate-400">
                  {loading ? 'Loading templates...' : 'No message templates found for this WABA yet.'}
                </div>
              ) : (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {templates.map((tpl) => {
                    const bodyComp = tpl.components?.find((c) => c.type === 'BODY')
                    return (
                      <div
                        key={`${tpl.id}-${tpl.name}-${tpl.language}`}
                        className="rounded-xl border border-slate-800 bg-slate-950 p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-white">{tpl.name}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                              {tpl.category}
                            </span>
                            <span className="text-[10px] text-slate-500">{tpl.language}</span>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getStatusBadge(
                              tpl.status
                            )}`}
                          >
                            {tpl.status}
                          </span>
                        </div>
                        {bodyComp?.text && (
                          <p className="text-[11px] text-slate-400 line-clamp-2">{bodyComp.text}</p>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
