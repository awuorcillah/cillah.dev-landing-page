'use client'

import { useMemo, useState } from 'react'
import { Search, X } from 'lucide-react'
import {
  EMOJI_CATEGORIES,
  getRecentEmojis,
  recordRecentEmoji,
} from '@/components/marketing/inbox-emoji-data'

interface InboxEmojiPopoverProps {
  onSelect: (emoji: string) => void
  onClose?: () => void
  className?: string
  title?: string
}

export default function InboxEmojiPopover({
  onSelect,
  onClose,
  className = '',
  title,
}: InboxEmojiPopoverProps) {
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState<string>('smileys')
  const [recents, setRecents] = useState<string[]>(() => getRecentEmojis())

  const filteredBySearch = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return null
    const results: string[] = []
    const seen = new Set<string>()
    for (const cat of EMOJI_CATEGORIES) {
      for (const item of cat.emojis) {
        if (item.keywords.includes(q) && !seen.has(item.char)) {
          seen.add(item.char)
          results.push(item.char)
        }
      }
    }
    return results
  }, [search])

  const currentCategory =
    EMOJI_CATEGORIES.find((c) => c.id === activeCategory) || EMOJI_CATEGORIES[0]

  const pickEmoji = (emoji: string) => {
    setRecents(recordRecentEmoji(emoji))
    onSelect(emoji)
  }

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className={`w-[280px] sm:w-[300px] rounded-2xl bg-[#131C26] border border-white/15 shadow-2xl overflow-hidden flex flex-col ${className}`}
    >
      {/* Header + Search */}
      <div className="p-2 border-b border-white/[0.08] space-y-1.5">
        {(title || onClose) && (
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-bold text-slate-200">{title || 'Emojis'}</span>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close emoji picker"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search emoji..."
            className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#090B12] border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#00A884]"
          />
        </div>
      </div>

      {/* Scrollable Emoji Grid */}
      <div className="h-[220px] overflow-y-auto p-2 space-y-2.5 [scrollbar-width:thin]">
        {filteredBySearch ? (
          filteredBySearch.length === 0 ? (
            <p className="text-center text-[11px] text-slate-500 py-8">No matching emojis</p>
          ) : (
            <div className="grid grid-cols-8 gap-0.5">
              {filteredBySearch.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => pickEmoji(emoji)}
                  className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-white/10 text-lg transition-transform active:scale-90 cursor-pointer"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )
        ) : (
          <>
            <div>
              <p className="text-[10px] font-semibold text-slate-400 px-1 mb-1">Recents</p>
              <div className="grid grid-cols-8 gap-0.5">
                {recents.map((emoji, idx) => (
                  <button
                    key={`rec-${emoji}-${idx}`}
                    type="button"
                    onClick={() => pickEmoji(emoji)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-white/10 text-lg transition-transform active:scale-90 cursor-pointer"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-[10px] font-semibold text-slate-400 px-1 mb-1">
                {currentCategory.label}
              </p>
              <div className="grid grid-cols-8 gap-0.5">
                {currentCategory.emojis.map((item) => (
                  <button
                    key={`${currentCategory.id}-${item.char}`}
                    type="button"
                    onClick={() => pickEmoji(item.char)}
                    className="h-8 w-8 flex items-center justify-center rounded-lg hover:bg-white/10 text-lg transition-transform active:scale-90 cursor-pointer"
                  >
                    {item.char}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bottom Category Strip */}
      {!filteredBySearch && (
        <div className="flex items-center justify-between px-1.5 py-1 border-t border-white/[0.08] bg-[#0E161E]">
          {EMOJI_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              title={cat.label}
              className={`h-7 w-7 flex items-center justify-center rounded-lg text-sm transition-colors cursor-pointer ${
                activeCategory === cat.id
                  ? 'bg-white/15 ring-1 ring-[#00A884]/70'
                  : 'opacity-70 hover:opacity-100 hover:bg-white/10'
              }`}
            >
              {cat.icon}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
