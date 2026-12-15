'use client'

import { useState, useRef, useEffect } from 'react'
import { X, Sparkles, Send, Loader2, Trash2 } from 'lucide-react'
import { toast } from 'sonner'

interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

interface InsightsAiDrawerProps {
  open: boolean
  organizationSlug: string
  activeChannelLabel: string
  activeDurationLabel: string
  insightsSnapshot: Record<string, any>
  onClose: () => void
}

const STARTER_PROMPTS = [
  'Which post performed best so far?',
  'Explain my numbers in simple terms',
  'Which channel is bringing real leads or messages?',
  'What content should I make next based on this data?',
]

export function InsightsAiDrawer({
  open,
  organizationSlug,
  activeChannelLabel,
  activeDurationLabel,
  insightsSnapshot,
  onClose,
}: InsightsAiDrawerProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [asking, setAsking] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, asking])

  if (!open) return null

  const sendQuestion = async (questionText: string) => {
    const q = questionText.trim()
    if (!q || asking) return

    const nextMessages: ChatMessage[] = [...messages, { role: 'user', content: q }]
    setMessages(nextMessages)
    setInput('')
    setAsking(true)

    try {
      const res = await fetch('/api/marketing/insights/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organization_slug: organizationSlug,
          question: q,
          history: messages,
          insights_snapshot: insightsSnapshot,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error || 'Could not get an answer.')
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: json.error || 'Sorry, I could not analyze your insights right now.',
          },
        ])
        return
      }
      setMessages((prev) => [...prev, { role: 'assistant', content: json.reply }])
    } catch {
      toast.error('Network error reaching AI Analyst.')
    } finally {
      setAsking(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-md bg-slate-900 border-l border-slate-800 h-full flex flex-col shadow-2xl">
        {/* Header */}
        <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C9A66B]" /> Ask AI About Your Insights
            </h3>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              Reading live data: {activeChannelLabel} ({activeDurationLabel})
            </p>
          </div>
          <div className="flex items-center gap-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => setMessages([])}
                title="Clear chat"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.length === 0 ? (
            <div className="space-y-4 pt-2">
              <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-4 text-xs text-slate-300 leading-relaxed">
                Ask me anything about the numbers on your screen right now—which channel is winning, which post brought the most views or shares, or what to post next.
              </div>
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Quick Questions
                </p>
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => sendQuestion(prompt)}
                    className="w-full text-left px-3.5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 hover:border-[#C9A66B]/40 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#C9A66B] text-slate-950 font-semibold'
                      : 'bg-slate-950 border border-slate-800 text-slate-200'
                  }`}
                >
                  {m.content}
                </div>
              </div>
            ))
          )}

          {asking && (
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin text-[#C9A66B]" /> Analyzing your live metrics...
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            sendQuestion(input)
          }}
          className="p-3 border-t border-slate-800 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about your views, leads, or posts..."
            className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#C9A66B]"
          />
          <button
            type="submit"
            disabled={asking || !input.trim()}
            className="p-2.5 rounded-xl bg-[#C9A66B] hover:bg-[#d8b87d] text-slate-950 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  )
}
