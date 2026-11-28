import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { CategoryReading, ProjectTotals, Snapshot } from '../types'
import { localDate } from './format'
import {
  addSample,
  addStepToProject,
  addUsage,
  emptyProject,
  emptyTotals,
  isProjectTotals,
  STORE_PREFIX,
} from './state'
import type { DashboardData } from './views'
import { bandText, PaneView } from './views'

const PANE = 'usage-dashboard'
const PANE_TITLE = 'Usage'
const COMMAND = 'usage-stats'
const REFRESH_MS = 30_000
const MAX_CATEGORIES = 8

// Bump a tag when the shape of its value changes: an older stored value is
// then read as the initial one instead of breaking the drawing.
const snapshot = atom({ plugin: 'usage-dashboard', key: 'snapshot' } as const, null, {
  shape: 'snapshot-1',
})
const breakdown = atom({ plugin: 'usage-dashboard', key: 'breakdown' } as const, [], {
  shape: 'breakdown-1',
})
const sessionTotals = atom({ plugin: 'usage-dashboard', key: 'session' } as const, emptyTotals(), {
  shape: 'session-1',
})
const speed = atom({ plugin: 'usage-dashboard', key: 'speed' } as const, [], { shape: 'speed-1' })
const project = atom({ plugin: 'usage-dashboard', key: 'project' } as const, null, {
  shape: 'project-1',
})
const isCounted = atom({ plugin: 'usage-dashboard', key: 'isCounted' } as const, false)
const isBandHidden = atom({ plugin: 'usage-dashboard', key: 'isBandHidden' } as const, false)

async function readData($: EngineInterface): Promise<DashboardData> {
  return {
    snapshot: await read($, snapshot),
    breakdown: await read($, breakdown),
    session: await read($, sessionTotals),
    speed: await read($, speed),
    project: await read($, project),
    now: await $.clock.now(),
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

/**
 * Loads this folder's totals from the cross-session store and counts the
 * session once: a hot reload runs session.start again and must not recount.
 */
async function loadProject($: EngineInterface, cwd: string): Promise<void> {
  const held = await read($, project)
  if (held !== null && held.cwd === cwd && (await read($, isCounted))) {
    return
  }
  const stored = await $.store.get(STORE_PREFIX + cwd)
  const base = isProjectTotals(stored, cwd) ? stored : emptyProject(cwd, await $.clock.now())
  const counted: ProjectTotals = { ...base, sessions: base.sessions + 1 }
  await update($, project, () => counted)
  await update($, isCounted, () => true)
  await $.store.set(STORE_PREFIX + cwd, counted)
}

async function saveProject($: EngineInterface): Promise<void> {
  const current = await read($, project)
  if (current !== null) {
    await $.store.set(STORE_PREFIX + current.cwd, current)
  }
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

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await $.command.register({
      name: COMMAND,
      description: 'Open the usage pane: context, limits, token speed, project totals',
    })
    await guarded($, 'load project', () => loadProject($, e.cwd))
    await guarded($, 'refresh', () => refreshSnapshot($))
    $.clock.every(REFRESH_MS, () => guarded($, 'timer refresh', () => refreshSnapshot($)))
    void openPane($)

    return result
  })

  on('command.run', { command: COMMAND }, async $ => {
    const isFresh = await guarded($, 'command refresh', () => refreshAll($))
    await openPane($)
    await update($, isBandHidden, () => false)
    const line = bandText(await readData($))

    const note = isFresh ? '' : ' (данные не обновились, подробности в debug-логе)'

    return { text: (line.length > 0 ? line : 'Панель Usage открыта.') + note }
  })

  on('turn.step', async function* ($, e, next) {
    const startedAt = await $.clock.now()
    const response = yield* next(e)
    const usage = response.usage
    if (usage === null) {
      return response
    }
    const endedAt = await $.clock.now()
    await update($, sessionTotals, totals => addUsage(totals, usage))
    await update($, project, current => addStepToProject(current, usage, localDate(endedAt)))
    if (e.agentId === undefined) {
      const sample = {
        at: endedAt,
        outputTokens: usage.output_tokens,
        ms: endedAt - startedAt,
        model: usage.model,
      }
      await update($, speed, samples => addSample(samples, sample))
    }

    return response
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    await guarded($, 'turn refresh', () => refreshAll($))
    await guarded($, 'save project', () => saveProject($))

    return result
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    return PaneView($.ui.resolve(e), await readData($), async () => {
      await guarded($, 'button refresh', () => refreshAll($))
    })
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const line = bandText(await readData($))
    if (e.props.hasSurvey || line.length === 0 || (await read($, isBandHidden))) {
      return next(e)
    }
    const { Box, Button, Text } = $.ui.resolve(e)

    return (
      <Box>
        <Text dimColor>{line} </Text>
        <Button key="open" label="Панель" onPress={() => openPane($)} />
        <Button key="hide" label="Скрыть" onPress={() => update($, isBandHidden, () => true)} />
      </Box>
    )
  })
}
