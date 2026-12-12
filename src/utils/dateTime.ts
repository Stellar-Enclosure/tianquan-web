export function getBrowserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export function parseToDate(value: unknown): Date | null {
  if (value === null || value === undefined || value === '') return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value
  }
  if (typeof value === 'number') {
    const ms = value < 1e11 ? value * 1000 : value
    const d = new Date(ms)
    return Number.isNaN(d.getTime()) ? null : d
  }
  const raw = String(value).trim()
  if (!raw) return null
  if (/^\d{10,13}$/.test(raw)) {
    const num = Number(raw)
    const ms = raw.length === 10 ? num * 1000 : num
    const d = new Date(ms)
    return Number.isNaN(d.getTime()) ? null : d
  }
  // Normalize SQL-like UTC timestamps without explicit timezone offset to ISO-8601 UTC
  const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw)
  const iso = raw.includes('T') ? raw : raw.replace(' ', 'T')
  const normalized = hasOffset ? iso : `${iso}Z`
  const d = new Date(normalized)
  return Number.isNaN(d.getTime()) ? null : d
}

export function formatLocalDateTime(value: unknown): string {
  const date = parseToDate(value)
  if (!date) return value ? String(value) : '—'
  const timeZone = getBrowserTimeZone()
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date)
    const map: Record<string, string> = {}
    for (const p of parts) {
      map[p.type] = p.value
    }
    if (map.year && map.month && map.day && map.hour && map.minute && map.second) {
      return `${map.year}-${map.month}-${map.day} ${map.hour}:${map.minute}:${map.second}`
    }
  } catch {
    // Fallback to native local getters
  }
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}
