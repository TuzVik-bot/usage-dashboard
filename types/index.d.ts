export type LimitReading = { kind: string; percentUsed: number; resetsAt?: string }

export type Snapshot = {
  contextTokens: number | null
  contextWindow: number
  contextPercent: number | null
  limits: LimitReading[]
  costUsd: number | null
  updatedAt: number
}

export type CategoryReading = { name: string; tokens: number }

export type TokenTotals = {
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  steps: number
}

/** One model request: its tokens, how long it took and how long until its first piece. */
export type RequestRecord = {
  at: number
  model: string
  input: number
  output: number
  cacheRead: number
  cacheWrite: number
  ms: number
  ttftMs: number | null
  isOk: boolean
  isSubagent: boolean
}

export type DayTotals = {
  date: string
  input: number
  output: number
  steps: number
  errors: number
  cacheRead: number
  ttftMsSum: number
  ttftCount: number
  costUsd: number
}

export type ProjectTotals = TokenTotals & {
  cwd: string
  sessions: number
  firstAt: number
  days: DayTotals[]
}

export type PaneTab = 'overview' | 'requests'
export type Period = 'today' | 'week'

declare module 'claude-code' {
  interface PluginState {
    'usage-dashboard': {
      snapshot: Shaped<Snapshot | null>
      breakdown: Shaped<CategoryReading[]>
      session: Shaped<TokenTotals>
      requests: Shaped<RequestRecord[]>
      project: Shaped<ProjectTotals | null>
      lastCostUsd: number | null
      isCounted: boolean
      isBandHidden: boolean
      tab: PaneTab
      period: Period
    }
  }
}
