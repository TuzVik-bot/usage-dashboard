import type { RequestRecord } from '../types'

const MS_PER_MINUTE = 60_000
const MINUTES_PER_HOUR = 60
const HOURS_PER_DAY = 24
const SPARK_GLYPHS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'] as const
const MIN_SAMPLE_MS = 250
const BAR_CELLS = 20
const WARNING_PERCENT = 60
const ERROR_PERCENT = 85

export function formatTokens(count: number): string {
  if (count < 1_000) {
    return String(Math.round(count))
  }
  if (count < 1_000_000) {
    return `${(count / 1_000).toFixed(1)}k`
  }

  return `${(count / 1_000_000).toFixed(2)}M`
}

export function formatUsd(usd: number): string {
  return `$${usd.toFixed(2)}`
}

export function formatMs(ms: number | null): string {
  if (ms === null) {
    return '—'
  }
  if (ms < 1000) {
    return `${Math.round(ms)} мс`
  }

  return `${(ms / 1000).toFixed(2)} с`
}

export function formatPercent(fraction: number | null): string {
  return fraction === null ? '—' : `${Math.round(fraction * 100)}%`
}

/** dd.mm.yyyy from an ISO date. */
export function formatDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-')

  return `${day}.${month}.${year}`
}

export function formatClock(ms: number): string {
  const offsetMs = new Date(ms).getTimezoneOffset() * MS_PER_MINUTE

  return new Date(ms - offsetMs).toISOString().slice(11, 19)
}

/** The theme color a used share of a limit is drawn in. */
export function percentColor(percent: number): 'success' | 'warning' | 'error' {
  if (percent >= ERROR_PERCENT) {
    return 'error'
  }

  return percent >= WARNING_PERCENT ? 'warning' : 'success'
}

export function formatReset(resetsAt: string | undefined, now: number): string {
  if (resetsAt === undefined) {
    return ''
  }
  const at = Date.parse(resetsAt)
  if (!Number.isFinite(at)) {
    return ''
  }
  const minutes = Math.max(0, Math.round((at - now) / MS_PER_MINUTE))
  const hours = Math.floor(minutes / MINUTES_PER_HOUR)
  const days = Math.floor(hours / HOURS_PER_DAY)

  if (days > 0) {
    return `сброс через ${days}д ${hours % HOURS_PER_DAY}ч`
  }
  if (hours > 0) {
    return `сброс через ${hours}ч ${minutes % MINUTES_PER_HOUR}м`
  }

  return `сброс через ${minutes}м`
}

export function localDate(ms: number): string {
  const offsetMs = new Date(ms).getTimezoneOffset() * MS_PER_MINUTE

  return new Date(ms - offsetMs).toISOString().slice(0, 10)
}

/**
 * Output tokens per second of generation: timed from the first piece where it
 * is known, so the wait for the first token does not count.
 */
export function tokensPerSecond(record: RequestRecord): number | null {
  const ms = record.ttftMs === null ? record.ms : record.ms - record.ttftMs
  if (ms < MIN_SAMPLE_MS || record.output === 0) {
    return null
  }

  return record.output / (ms / 1000)
}

export function averageSpeed(records: readonly RequestRecord[]): number | null {
  const speeds = records.map(tokensPerSecond).filter((speed): speed is number => speed !== null)
  if (speeds.length === 0) {
    return null
  }

  return speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length
}

export function averageTtft(records: readonly RequestRecord[]): number | null {
  const waits = records.map(record => record.ttftMs).filter((ms): ms is number => ms !== null)
  if (waits.length === 0) {
    return null
  }

  return waits.reduce((sum, ms) => sum + ms, 0) / waits.length
}

export function sparkline(values: readonly number[]): string {
  const max = Math.max(0, ...values)
  if (max === 0) {
    return ''
  }
  const top = SPARK_GLYPHS.length - 1

  return values
    .map(value => SPARK_GLYPHS[Math.round((value / max) * top)] ?? SPARK_GLYPHS[0])
    .join('')
}

export function textBar(percent: number): string {
  const clamped = Math.min(100, Math.max(0, percent))
  const filled = Math.round((clamped / 100) * BAR_CELLS)

  return `${'█'.repeat(filled)}${'░'.repeat(BAR_CELLS - filled)}`
}

export function baseName(path: string): string {
  const parts = path.split('/').filter(part => part.length > 0)

  return parts.at(-1) ?? path
}

/** A model id without its vendor prefix: claude-opus-5-5 reads opus-5-5. */
export function shortModel(model: string): string {
  return model.replace(/^claude-/, '')
}

const LIMIT_LABELS: Readonly<Record<string, string>> = {
  five_hour: '5 ч',
  seven_day: 'Неделя',
  spend_limit: 'Расходы',
}

/** A rate-limit window's name as the pane and band print it. */
export function shortLimitLabel(kind: string): string {
  return LIMIT_LABELS[kind] ?? kind.replaceAll('_', ' ')
}
