import type { SpeedSample } from '../types'

const MS_PER_MINUTE = 60_000
const MINUTES_PER_HOUR = 60
const HOURS_PER_DAY = 24
const SPARK_GLYPHS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'] as const
const MIN_SAMPLE_MS = 250

export function formatTokens(count: number): string {
  if (count < 1_000) {
    return String(count)
  }
  if (count < 1_000_000) {
    return `${(count / 1_000).toFixed(1)}k`
  }

  return `${(count / 1_000_000).toFixed(2)}M`
}

export function formatUsd(usd: number): string {
  return `$${usd.toFixed(2)}`
}

export function limitLabel(kind: string): string {
  if (kind === 'five_hour') {
    return 'Лимит 5 ч'
  }
  if (kind === 'seven_day') {
    return 'Лимит 7 дней'
  }
  if (kind === 'spend_limit') {
    return 'Лимит расходов'
  }

  return `Лимит ${kind.replaceAll('_', ' ')}`
}

export function shortLimitLabel(kind: string): string {
  if (kind === 'five_hour') {
    return '5ч'
  }
  if (kind === 'seven_day') {
    return '7д'
  }

  return kind.replaceAll('_', ' ')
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

export function tokensPerSecond(sample: SpeedSample): number | null {
  if (sample.ms < MIN_SAMPLE_MS || sample.outputTokens === 0) {
    return null
  }

  return sample.outputTokens / (sample.ms / 1000)
}

export function averageSpeed(samples: readonly SpeedSample[]): number | null {
  const tokens = samples.reduce((sum, sample) => sum + sample.outputTokens, 0)
  const ms = samples.reduce((sum, sample) => sum + sample.ms, 0)
  if (ms < MIN_SAMPLE_MS || tokens === 0) {
    return null
  }

  return tokens / (ms / 1000)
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

export function baseName(path: string): string {
  const parts = path.split('/').filter(part => part.length > 0)

  return parts.at(-1) ?? path
}

const BAR_CELLS = 20

export function textBar(percent: number): string {
  const clamped = Math.min(100, Math.max(0, percent))
  const filled = Math.round((clamped / 100) * BAR_CELLS)

  return `${'█'.repeat(filled)}${'░'.repeat(BAR_CELLS - filled)}`
}
