import type { ModelUsage } from 'claude-code'

import type { DayTotals, Period, ProjectTotals, RequestRecord, TokenTotals } from '../types'

export const MAX_REQUESTS = 50
export const MAX_DAYS = 30
export const WEEK_DAYS = 7
export const STORE_PREFIX = 'project:'

const MS_PER_DAY = 86_400_000

export function emptyTotals(): TokenTotals {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, steps: 0 }
}

export function emptyProject(cwd: string, now: number): ProjectTotals {
  return { ...emptyTotals(), cwd, sessions: 0, firstAt: now, days: [] }
}

export function emptyDay(date: string): DayTotals {
  return { date, input: 0, output: 0, steps: 0, errors: 0, cacheRead: 0, ttftMsSum: 0, ttftCount: 0, costUsd: 0 }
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

export function allInput(totals: Pick<TokenTotals, 'input' | 'cacheRead' | 'cacheWrite'>): number {
  return totals.input + totals.cacheRead + totals.cacheWrite
}

function withDay(
  days: readonly DayTotals[],
  date: string,
  change: (day: DayTotals) => DayTotals,
): DayTotals[] {
  const current = days.find(day => day.date === date) ?? emptyDay(date)
  const rest = days.filter(day => day.date !== date)

  return [...rest, change(current)].sort((a, b) => a.date.localeCompare(b.date)).slice(-MAX_DAYS)
}

/** Adds one model request, answered or failed, to the day it ended on. */
export function addRequestToDays(
  days: readonly DayTotals[],
  date: string,
  request: RequestRecord,
): DayTotals[] {
  return withDay(days, date, day => ({
    ...day,
    input: day.input + allInput(request),
    output: day.output + request.output,
    cacheRead: day.cacheRead + request.cacheRead,
    steps: day.steps + 1,
    errors: day.errors + (request.isOk ? 0 : 1),
    ttftMsSum: day.ttftMsSum + (request.ttftMs ?? 0),
    ttftCount: day.ttftCount + (request.ttftMs === null ? 0 : 1),
  }))
}

export function addCostToDays(days: readonly DayTotals[], date: string, usd: number): DayTotals[] {
  return withDay(days, date, day => ({ ...day, costUsd: day.costUsd + usd }))
}

export function addRequest(records: readonly RequestRecord[], record: RequestRecord): RequestRecord[] {
  return [...records, record].slice(-MAX_REQUESTS)
}

export function addRequestToProject(
  current: ProjectTotals | null,
  request: RequestRecord,
  usage: ModelUsage | null,
  date: string,
): ProjectTotals | null {
  if (current === null) {
    return null
  }
  const totals = usage === null ? current : addUsage(current, usage)

  return { ...totals, days: addRequestToDays(current.days, date, request) }
}

function numberOr0(field: unknown): number {
  return typeof field === 'number' && Number.isFinite(field) ? field : 0
}

/** Day rows an older version stored lack the newer counters: they read as zero. */
function normalizeDay(value: unknown): DayTotals | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const raw = value as Record<string, unknown>
  if (typeof raw.date !== 'string') {
    return null
  }

  return {
    date: raw.date,
    input: numberOr0(raw.input),
    output: numberOr0(raw.output),
    steps: numberOr0(raw.steps),
    errors: numberOr0(raw.errors),
    cacheRead: numberOr0(raw.cacheRead),
    ttftMsSum: numberOr0(raw.ttftMsSum),
    ttftCount: numberOr0(raw.ttftCount),
    costUsd: numberOr0(raw.costUsd),
  }
}

/** Reads a project's totals from the store, or null when they are not this folder's or are malformed. */
export function parseProject(value: unknown, cwd: string): ProjectTotals | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const raw = value as Record<string, unknown>
  if (raw.cwd !== cwd || typeof raw.sessions !== 'number' || !Array.isArray(raw.days)) {
    return null
  }
  const days = raw.days.map(normalizeDay).filter((day): day is DayTotals => day !== null)

  return {
    cwd,
    input: numberOr0(raw.input),
    output: numberOr0(raw.output),
    cacheRead: numberOr0(raw.cacheRead),
    cacheWrite: numberOr0(raw.cacheWrite),
    steps: numberOr0(raw.steps),
    sessions: numberOr0(raw.sessions),
    firstAt: numberOr0(raw.firstAt),
    days,
  }
}

export type PeriodSummary = {
  from: string
  to: string
  requests: number
  successRate: number | null
  tokens: number
  costUsd: number
  avgTtftMs: number | null
}

/** Moves an ISO date (YYYY-MM-DD) by whole days. */
export function shiftDate(date: string, days: number): string {
  const ms = Date.parse(`${date}T00:00:00Z`) + days * MS_PER_DAY

  return new Date(ms).toISOString().slice(0, 10)
}

/** Sums the days of a period: today alone, or the last seven dates up to today. */
export function summarizePeriod(days: readonly DayTotals[], today: string, period: Period): PeriodSummary {
  const from = period === 'today' ? today : shiftDate(today, -(WEEK_DAYS - 1))
  const inRange = days.filter(day => day.date >= from && day.date <= today)
  const sum = (pick: (day: DayTotals) => number) => inRange.reduce((total, day) => total + pick(day), 0)
  const requests = sum(day => day.steps)
  const errors = sum(day => day.errors)
  const ttftCount = sum(day => day.ttftCount)

  return {
    from,
    to: today,
    requests,
    successRate: requests === 0 ? null : (requests - errors) / requests,
    tokens: sum(day => day.input + day.output),
    costUsd: sum(day => day.costUsd),
    avgTtftMs: ttftCount === 0 ? null : sum(day => day.ttftMsSum) / ttftCount,
  }
}
