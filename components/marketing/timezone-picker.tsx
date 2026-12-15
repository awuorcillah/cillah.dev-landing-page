'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Globe, ChevronDown, Search, LocateFixed, Check } from 'lucide-react'
import {
  formatTimeZoneCompactLabel,
  formatTimeZoneOptionLabel,
  getAllSupportedTimeZones,
  getBrowserTimeZone,
} from '@/lib/timezone-utils'

interface TimezonePickerProps {
  value: string
  onChange: (timeZone: string) => void
  disabled?: boolean
  accent?: 'sky' | 'amber'
}

export function TimezonePicker({
  value,
  onChange,
  disabled = false,
  accent = 'sky',
}: TimezonePickerProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const detectedTz = useMemo(() => getBrowserTimeZone(), [])
  const allTimeZones = useMemo(() => getAllSupportedTimeZones(), [])

  const optionItems = useMemo(() => {
    const now = new Date()
    return allTimeZones.map((tz) => {
      const label = formatTimeZoneOptionLabel(tz, now)
      return {
        tz,
        label,
        searchKey: `${tz} ${label}`.toLowerCase(),
      }
    })
  }, [allTimeZones])

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) {
      return optionItems.slice(0, 120)
    }
    return optionItems.filter((item) => item.searchKey.includes(q))
  }, [optionItems, query])

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('keydown', handleKey)
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus()
    }, 30)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('keydown', handleKey)
      window.clearTimeout(timer)
    }
  }, [open])

  const accentBorder =
    accent === 'amber'
      ? 'border-amber-500/35 hover:border-amber-400/60 focus:border-amber-400'
      : 'border-sky-500/35 hover:border-sky-400/60 focus:border-sky-400'

  const accentIcon = accent === 'amber' ? 'text-amber-400' : 'text-sky-400'

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={`inline-flex items-center gap-2 rounded-lg bg-slate-900 border px-3 py-2 text-xs text-white transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${accentBorder}`}
        title={`Selected timezone: ${value}`}
      >
        <Globe className={`w-3.5 h-3.5 shrink-0 ${accentIcon}`} />
        <span className="truncate max-w-[190px] font-medium">
          {formatTimeZoneCompactLabel(value)}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute right-0 sm:left-0 mt-1.5 w-80 max-w-[calc(100vw-2rem)] z-50 rounded-xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden">
          <div className="p-2.5 border-b border-slate-800 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search city, region, or UTC offset..."
                className="w-full rounded-lg bg-slate-950 border border-slate-800 pl-8 pr-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#C9A66B]"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                onChange(detectedTz)
                setOpen(false)
                setQuery('')
              }}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-200 cursor-pointer transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0">
                <LocateFixed className={`w-3.5 h-3.5 shrink-0 ${accentIcon}`} />
                <span className="truncate">
                  Use my detected location:{' '}
                  <strong className="text-white">{formatTimeZoneCompactLabel(detectedTz)}</strong>
                </span>
              </span>
              {value === detectedTz && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
            </button>
          </div>

          <div className="max-h-60 overflow-y-auto p-1.5 space-y-0.5">
            {filteredItems.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-slate-500">
                No matching timezones found.
              </p>
            ) : (
              filteredItems.map((item) => {
                const selected = item.tz === value
                return (
                  <button
                    key={item.tz}
                    type="button"
                    onClick={() => {
                      onChange(item.tz)
                      setOpen(false)
                      setQuery('')
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-left text-[11px] cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#C9A66B]/20 text-[#E5C992] font-semibold'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-[#E5C992] shrink-0" />}
                  </button>
                )
              })
            )}
          </div>
        </div>
      )}
    </div>
  )
}
