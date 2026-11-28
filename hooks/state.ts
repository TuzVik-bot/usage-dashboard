import type { ModelUsage } from 'claude-code'

import type { DayTotals, ProjectTotals, SpeedSample, TokenTotals } from '../types'

export const MAX_SPEED_SAMPLES = 30
export const MAX_DAYS = 30
export const STORE_PREFIX = 'project:'

export function emptyTotals(): TokenTotals {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, steps: 0 }
}

export function emptyProject(cwd: string, now: number): ProjectTotals {
  return { ...emptyTotals(), cwd, sessions: 0, firstAt: now, days: [] }
}

export function addUsage<T extends TokenTotals>(totals: T, usage: ModelUsage): T {
  return {
    ...totals,
    input: totals.input + usage.input_tokens,
    output: totals.output + usage.output_tokens,
    cacheRead: totals.cacheRead + usage.cache_read_input_tokens,
    cacheWrite: totals.cacheWrite + usage.cache_creation_input_tokens,
    steps: totals.steps + 1,
  }
}

export function allInput(totals: TokenTotals): number {
  return totals.input + totals.cacheRead + totals.cacheWrite
}

export function addDay(days: readonly DayTotals[], date: string, usage: ModelUsage): DayTotals[] {
  const input =
    usage.input_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens
  const today = days.find(day => day.date === date)
  const updated: DayTotals = today
    ? { ...today, input: today.input + input, output: today.output + usage.output_tokens, steps: today.steps + 1 }
    : { date, input, output: usage.output_tokens, steps: 1 }
  const rest = days.filter(day => day.date !== date)

  return [...rest, updated].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_DAYS)
}

export function addSample(samples: readonly SpeedSample[], sample: SpeedSample): SpeedSample[] {
  return [...samples, sample].slice(-MAX_SPEED_SAMPLES)
}

export function addStepToProject(
  current: ProjectTotals | null,
  usage: ModelUsage,
  date: string,
): ProjectTotals | null {
  if (current === null) {
    return null
  }

  return { ...addUsage(current, usage), days: addDay(current.days, date, usage) }
}

export function isProjectTotals(value: unknown, cwd: string): value is ProjectTotals {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  const candidate = value as Partial<ProjectTotals>

  return (
    candidate.cwd === cwd &&
    typeof candidate.output === 'number' &&
    typeof candidate.sessions === 'number' &&
    Array.isArray(candidate.days)
  )
}
