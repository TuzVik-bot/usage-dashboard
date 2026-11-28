import { atom, read, update } from 'claude-code'
import type { EngineInterface, ModelUsage, Register, TurnStepChunk } from 'claude-code'

import type { CategoryReading, ProjectTotals, RequestRecord, Snapshot } from '../types'
import { localDate } from './format'
import {
  addCostToDays,
  addRequest,
  addRequestToProject,
  addUsage,
  emptyProject,
  emptyTotals,
  parseProject,
  STORE_PREFIX,
} from './state'
import type { DashboardActions, DashboardData } from './ui/data'
import { bandText } from './ui/data'
import { BandView, PaneView } from './ui/pane'

const PANE = 'usage-dashboard'
const PANE_TITLE = 'Квота и расход'
const COMMAND = 'usage-stats'
const REFRESH_MS = 30_000
const MAX_CATEGORIES = 8
const DEFAULT_COLUMNS = 60

// Bump a tag when the shape of its value changes: an older stored value is
// then read as the initial one instead of breaking the drawing.
const snapshot = atom({ plugin: 'usage-dashboard', key: 'snapshot' } as const, null, { shape: 'snapshot-1' })
const breakdown = atom({ plugin: 'usage-dashboard', key: 'breakdown' } as const, [], { shape: 'breakdown-1' })
const sessionTotals = atom({ plugin: 'usage-dashboard', key: 'session' } as const, emptyTotals(), {
  shape: 'session-1',
})
const requests = atom({ plugin: 'usage-dashboard', key: 'requests' } as const, [], { shape: 'requests-1' })
const project = atom({ plugin: 'usage-dashboard', key: 'project' } as const, null, { shape: 'project-2' })
const lastCostUsd = atom({ plugin: 'usage-dashboard', key: 'lastCostUsd' } as const, null)
const isCounted = atom({ plugin: 'usage-dashboard', key: 'isCounted' } as const, false)
const isBandHidden = atom({ plugin: 'usage-dashboard', key: 'isBandHidden' } as const, false)
const tab = atom({ plugin: 'usage-dashboard', key: 'tab' } as const, 'overview')
const period = atom({ plugin: 'usage-dashboard', key: 'period' } as const, 'week')

async function readData($: EngineInterface, columns: number): Promise<DashboardData> {
  return {
    snapshot: await read($, snapshot),
    breakdown: await read($, breakdown),
    session: await read($, sessionTotals),
    requests: await read($, requests),
    project: await read($, project),
    now: await $.clock.now(),
    tab: await read($, tab),
    period: await read($, period),
    columns,
  }
}

async function refreshSnapshot($: EngineInterface): Promise<void> {
  const usage = await $.session.usage()
  const next: Snapshot = {
    contextTokens: usage.context.tokens ?? null,
    contextWindow: usage.context.window,
    contextPercent: usage.context.percent ?? null,
    limits: usage.rateLimits.map(limit => ({
      kind: limit.kind,
      percentUsed: limit.percentUsed,
      ...(limit.resetsAt === undefined ? {} : { resetsAt: limit.resetsAt }),
    })),
    costUsd: usage.cost?.usd ?? null,
    updatedAt: await $.clock.now(),
  }
  await update($, snapshot, () => next)
}

async function refreshBreakdown($: EngineInterface): Promise<void> {
  const usage = await $.session.usage({ breakdown: 'summary' })
  const rows: CategoryReading[] = (usage.context.breakdown?.categories ?? [])
    .filter(category => category.tokens > 0 && !category.isDeferred)
    .map(category => ({ name: category.name, tokens: category.tokens }))
    .sort((a, b) => b.tokens - a.tokens)
    .slice(0, MAX_CATEGORIES)
  await update($, breakdown, () => rows)
}

async function refreshAll($: EngineInterface): Promise<void> {
  await refreshSnapshot($)
  await refreshBreakdown($)
}

/** Credits what the session's cost estimate grew by since the last reading to today. */
async function creditCost($: EngineInterface): Promise<void> {
  const usd = (await read($, snapshot))?.costUsd ?? null
  const before = await read($, lastCostUsd)
  await update($, lastCostUsd, () => usd)
  if (usd === null || before === null || usd <= before) {
    return
  }
  const date = localDate(await $.clock.now())
  await update($, project, current =>
    current === null ? null : { ...current, days: addCostToDays(current.days, date, usd - before) },
  )
}

/**
 * Loads this folder's totals from the cross-session store and counts the
 * session once: a hot reload runs session.start again and must not recount.
 */
async function loadProject($: EngineInterface, cwd: string): Promise<void> {
  const held = await read($, project)
  const wasCounted = await read($, isCounted)
  if (held !== null && held.cwd === cwd && wasCounted) {
    return
  }
  const stored = parseProject(await $.store.get(STORE_PREFIX + cwd), cwd)
  const base = stored ?? emptyProject(cwd, await $.clock.now())
  const loaded: ProjectTotals = wasCounted ? base : { ...base, sessions: base.sessions + 1 }
  await update($, project, () => loaded)
  await update($, isCounted, () => true)
  await $.store.set(STORE_PREFIX + cwd, loaded)
}

async function saveProject($: EngineInterface): Promise<void> {
  const current = await read($, project)
  if (current !== null) {
    await $.store.set(STORE_PREFIX + current.cwd, current)
  }
}

async function recordRequest($: EngineInterface, record: RequestRecord, usage: ModelUsage | null): Promise<void> {
  const date = localDate(record.at)
  if (usage !== null) {
    await update($, sessionTotals, totals => addUsage(totals, usage))
  }
  await update($, project, current => addRequestToProject(current, record, usage, date))
  await update($, requests, records => addRequest(records, record))
}

/**
 * Runs a refresh whose failure must not break the turn or the command that
 * triggered it; the reason goes to the debug log instead.
 */
async function guarded($: EngineInterface, label: string, work: () => Promise<void>): Promise<boolean> {
  try {
    await work()

    return true
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    $.ui.log(`usage-dashboard: ${label} failed: ${reason}`, { to: 'debug' })

    return false
  }
}

async function openPane($: EngineInterface): Promise<void> {
  await $.ui.open({ id: PANE, title: PANE_TITLE })
}

function isContent(chunk: TurnStepChunk): boolean {
  return chunk.kind === 'text' || chunk.kind === 'thinking' || chunk.kind === 'tool'
}

function paneActions($: EngineInterface): DashboardActions {
  return {
    setTab: async value => {
      await update($, tab, () => value)
    },
    setPeriod: async value => {
      await update($, period, () => value)
    },
    refresh: async () => {
      await guarded($, 'button refresh', () => refreshAll($))
    },
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await $.command.register({
      name: COMMAND,
      description: 'Open the usage pane: limits, context, token speed, project totals',
    })
    await guarded($, 'load project', () => loadProject($, e.cwd))
    await guarded($, 'refresh', () => refreshSnapshot($))
    // The cost so far is the baseline: only what later turns add is credited to a day.
    const costAtStart = (await read($, snapshot))?.costUsd ?? null
    await update($, lastCostUsd, current => current ?? costAtStart)
    $.clock.every(REFRESH_MS, () => guarded($, 'timer refresh', () => refreshSnapshot($)))
    void openPane($)

    return result
  })

  on('command.run', { command: COMMAND }, async $ => {
    const isFresh = await guarded($, 'command refresh', () => refreshAll($))
    await guarded($, 'open pane', () => openPane($))
    await update($, isBandHidden, () => false)
    const line = bandText(await readData($, DEFAULT_COLUMNS))
    const note = isFresh ? '' : ' (данные не обновились, подробности в debug-логе)'

    return { text: (line.length > 0 ? line : 'Панель открыта.') + note }
  })

  on('turn.step', async function* ($, e, next) {
    const startedAt = await $.clock.now()
    let firstAt: number | null = null
    const stream = next(e)
    try {
      for await (const chunk of stream) {
        if (firstAt === null && isContent(chunk)) {
          firstAt = await $.clock.now()
        }
        yield chunk
      }
    } catch (error) {
      const failedAt = await $.clock.now()
      const failed: RequestRecord = {
        at: failedAt, model: e.model, input: 0, output: 0, cacheRead: 0, cacheWrite: 0,
        ms: failedAt - startedAt, ttftMs: null, isOk: false, isSubagent: e.agentId !== undefined,
      }
      await guarded($, 'record failed request', () => recordRequest($, failed, null))
      throw error
    }
    const response = await stream.result
    const endedAt = await $.clock.now()
    const usage = response.usage
    const record: RequestRecord = {
      at: endedAt,
      model: usage?.model ?? e.model,
      input: usage?.input_tokens ?? 0,
      output: usage?.output_tokens ?? 0,
      cacheRead: usage?.cache_read_input_tokens ?? 0,
      cacheWrite: usage?.cache_creation_input_tokens ?? 0,
      ms: endedAt - startedAt,
      ttftMs: firstAt === null ? null : firstAt - startedAt,
      isOk: usage !== null || response.stopReason !== null,
      isSubagent: e.agentId !== undefined,
    }
    await guarded($, 'record request', () => recordRequest($, record, usage))

    return response
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    await guarded($, 'turn refresh', () => refreshAll($))
    await guarded($, 'credit cost', () => creditCost($))
    await guarded($, 'save project', () => saveProject($))

    return result
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const data = await readData($, e.props.bodyColumns ?? DEFAULT_COLUMNS)

    return PaneView($.ui.resolve(e), data, paneActions($))
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const data = await readData($, e.props.bodyColumns ?? DEFAULT_COLUMNS)
    const isEmpty = bandText(data).length === 0
    if (e.props.hasSurvey || isEmpty || (await read($, isBandHidden))) {
      return next(e)
    }

    return BandView(
      $.ui.resolve(e),
      data,
      () => openPane($),
      async () => {
        await update($, isBandHidden, () => true)
      },
    )
  })
}
