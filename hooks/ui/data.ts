import type { Color, ElementTable } from 'claude-code'

import type {
  CategoryReading,
  PaneTab,
  Period,
  ProjectTotals,
  RequestRecord,
  Snapshot,
  TokenTotals,
} from '../../types'
import { averageSpeed, averageTtft, percentColor, shortLimitLabel, tokensPerSecond } from '../format'
import { allInput } from '../state'

export const SPEED_WINDOW = 10

export type DashboardData = {
  snapshot: Snapshot | null
  breakdown: readonly CategoryReading[]
  session: TokenTotals
  requests: readonly RequestRecord[]
  project: ProjectTotals | null
  now: number
  tab: PaneTab
  period: Period
  columns: number
}

/** What the pane's controls do; the state they write lives with the hooks. */
export type DashboardActions = {
  setTab: (tab: PaneTab) => Promise<void>
  setPeriod: (period: Period) => Promise<void>
  refresh: () => Promise<void>
}

export type Els = ElementTable

export type ChatStats = {
  model: string | null
  speed: number | null
  cacheHit: number | null
  ttftMs: number | null
}

export function chatStats(data: DashboardData): ChatStats {
  const main = data.requests.filter(record => !record.isSubagent && record.isOk)
  const recent = main.slice(-SPEED_WINDOW)
  const input = allInput(data.session)

  return {
    model: main.at(-1)?.model ?? null,
    speed: averageSpeed(recent),
    cacheHit: input === 0 ? null : data.session.cacheRead / input,
    ttftMs: averageTtft(recent),
  }
}

export type BandSegment = { label: string; value: string; color?: Color }

/** The band's pieces: limits, speed, cache hit and context fill, each only once known. */
export function bandSegments(data: DashboardData): BandSegment[] {
  const segments: BandSegment[] = []
  for (const limit of data.snapshot?.limits ?? []) {
    segments.push({
      label: shortLimitLabel(limit.kind),
      value: `${limit.percentUsed}%`,
      color: percentColor(limit.percentUsed),
    })
  }
  const last = data.requests.filter(record => !record.isSubagent && record.isOk).at(-1)
  const speed = last === undefined ? null : tokensPerSecond(last)
  if (speed !== null) {
    segments.push({ label: '↗', value: `${Math.round(speed)} tok/s` })
  }
  const { cacheHit } = chatStats(data)
  if (cacheHit !== null) {
    segments.push({ label: 'Кэш', value: `${Math.round(cacheHit * 100)}%` })
  }
  const percent = data.snapshot?.contextPercent
  if (percent !== undefined && percent !== null) {
    segments.push({ label: 'Контекст', value: `${percent}%`, color: percentColor(percent) })
  }

  return segments
}

export function bandText(data: DashboardData): string {
  return bandSegments(data)
    .map(segment => `${segment.label} ${segment.value}`)
    .join(' · ')
}
