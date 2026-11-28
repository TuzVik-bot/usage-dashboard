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

export type SpeedSample = { at: number; outputTokens: number; ms: number; model: string }

export type DayTotals = { date: string; input: number; output: number; steps: number }

export type ProjectTotals = TokenTotals & {
  cwd: string
  sessions: number
  firstAt: number
  days: DayTotals[]
}

declare module 'claude-code' {
  interface PluginState {
    'usage-dashboard': {
      snapshot: Shaped<Snapshot | null>
      breakdown: Shaped<CategoryReading[]>
      session: Shaped<TokenTotals>
      speed: Shaped<SpeedSample[]>
      project: Shaped<ProjectTotals | null>
      isCounted: boolean
      isBandHidden: boolean
    }
  }
}
