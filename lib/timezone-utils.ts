export const TIMEZONE_STORAGE_KEY = 'cillah_marketing_timezone'

const FALLBACK_TIMEZONES: string[] = [
  'Africa/Nairobi',
  'Africa/Lagos',
  'Africa/Johannesburg',
  'Africa/Cairo',
  'Africa/Accra',
  'Africa/Casablanca',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Madrid',
  'Europe/Amsterdam',
  'Europe/Zurich',
  'Europe/Istanbul',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'America/Mexico_City',
  'America/Bogota',
  'America/Argentina/Buenos_Aires',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Asia/Qatar',
  'Asia/Kolkata',
  'Asia/Karachi',
  'Asia/Bangkok',
  'Asia/Singapore',
  'Asia/Hong_Kong',
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Manila',
  'Asia/Jakarta',
  'Australia/Sydney',
  'Australia/Melbourne',
  'Pacific/Auckland',
  'UTC',
]

function isValidTimeZone(tz: string): boolean {
  if (!tz || !tz.trim()) return false
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz.trim() })
    return true
  } catch {
    return false
  }
}

export function getAllSupportedTimeZones(): string[] {
  try {
    const supported = (Intl as any).supportedValuesOf?.('timeZone')
    if (Array.isArray(supported) && supported.length > 0) {
      const set = new Set<string>(supported)
      set.add('UTC')
      return Array.from(set)
    }
  } catch {
    // ignore and use fallback list
  }
  return [...FALLBACK_TIMEZONES]
}

export function getBrowserTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone
    if (tz && isValidTimeZone(tz)) return tz
  } catch {
    // ignore
  }
  return 'UTC'
}

export function getSavedOrBrowserTimeZone(): string {
  if (typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(TIMEZONE_STORAGE_KEY)
      if (saved && isValidTimeZone(saved)) {
        return saved.trim()
      }
    } catch {
      // ignore localStorage access errors
    }
  }
  return getBrowserTimeZone()
}

export function savePreferredTimeZone(tz: string): void {
  if (typeof window === 'undefined' || !isValidTimeZone(tz)) return
  try {
    window.localStorage.setItem(TIMEZONE_STORAGE_KEY, tz.trim())
  } catch {
    // ignore localStorage write errors
  }
}

export function getUtcOffsetLabel(timeZone: string, date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(date)
    const tzPart = parts.find((p) => p.type === 'timeZoneName')?.value || ''
    if (!tzPart) return 'UTC'
    const normalized = tzPart.replace(/^GMT/, 'UTC')
    return normalized === 'UTC' ? 'UTC+0' : normalized
  } catch {
    return 'UTC'
  }
}

export function getCityLabelFromTimeZone(timeZone: string): string {
  if (timeZone === 'UTC') return 'UTC'
  const segments = timeZone.split('/')
  const city = segments[segments.length - 1] || timeZone
  return city.replace(/_/g, ' ')
}

export function formatTimeZoneOptionLabel(timeZone: string, date = new Date()): string {
  const offset = getUtcOffsetLabel(timeZone, date)
  if (timeZone === 'UTC') return `UTC (${offset})`
  const city = getCityLabelFromTimeZone(timeZone)
  return `${city} — ${timeZone} (${offset})`
}

export function formatTimeZoneCompactLabel(timeZone: string, date = new Date()): string {
  const offset = getUtcOffsetLabel(timeZone, date)
  const city = getCityLabelFromTimeZone(timeZone)
  return `${city} (${offset})`
}

export function zonedDateTimeLocalToIso(dateTimeLocal: string, timeZone: string): string | null {
  const trimmed = (dateTimeLocal || '').trim()
  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const second = Number(match[6] || '0')

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null
  }

  const targetTz = isValidTimeZone(timeZone) ? timeZone : 'UTC'
  try {
    const dtf = new Intl.DateTimeFormat('en-US', {
      timeZone: targetTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })

    const targetAsUtcMs = Date.UTC(year, month - 1, day, hour, minute, second)
    const getZonedAsUtcMs = (utcMs: number) => {
      const parts = dtf.formatToParts(new Date(utcMs))
      const map: Record<string, number> = {}
      for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = Number(p.value)
      }
      const h = map.hour === 24 ? 0 : map.hour
      return Date.UTC(map.year, map.month - 1, map.day, h, map.minute, map.second)
    }

    let guess = targetAsUtcMs
    for (let i = 0; i < 2; i += 1) {
      const diff = getZonedAsUtcMs(guess) - targetAsUtcMs
      guess -= diff
      if (diff === 0) break
    }
    const result = new Date(guess)
    return Number.isNaN(result.getTime()) ? null : result.toISOString()
  } catch {
    return null
  }
}

export function isoToZonedDateTimeLocal(
  iso: string | null | undefined,
  timeZone: string
): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''

  const targetTz = isValidTimeZone(timeZone) ? timeZone : getBrowserTimeZone()
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: targetTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(d)

    const map: Record<string, string> = {}
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = p.value
    }
    const hour = map.hour === '24' ? '00' : (map.hour || '00').padStart(2, '0')
    return `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}`
  } catch {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
      d.getHours()
    )}:${pad(d.getMinutes())}`
  }
}

export function formatDateInTimeZone(
  iso: string | null | undefined,
  timeZone?: string | null
): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''

  const targetTz =
    timeZone && isValidTimeZone(timeZone) ? timeZone : getBrowserTimeZone()
  try {
    const formatted = new Intl.DateTimeFormat(undefined, {
      timeZone: targetTz,
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(d)
    const offset = getUtcOffsetLabel(targetTz, d)
    return `${formatted} (${targetTz} · ${offset})`
  } catch {
    return d.toLocaleString()
  }
}
