import type { On, SessionUsage } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { formatReset, formatTokens, sparkline, textBar } from '../hooks/format'
import { addDay } from '../hooks/state'
import { bandText } from '../hooks/views'

const PANE = {
  plugin: 'usage-dashboard',
  component: 'Pane',
  requestId: 'usage-dashboard',
  props: {
    title: 'Usage',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

const HOUR_MS = 3_600_000
const NOW = Date.parse('2026-11-28T12:00:00Z')

const USAGE: SessionUsage = {
  startedAt: 0,
  context: { tokens: 84_200, window: 200_000, percent: 42 },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 18, resetsAt: new Date(NOW + 2 * HOUR_MS).toISOString() },
    { kind: 'seven_day', percentUsed: 9 },
  ],
  cost: { usd: 1.23 },
}

// Stands for the engine beneath the mod: clock, store, log and the usage figures.
function engine(on: On, usage: SessionUsage = USAGE): void {
  mock.clock(on, { now: NOW })
  mock.store(on)
  on('ui.log', () => ({ value: undefined }))
  on('command.register', () => ({ value: { command: 'usage-stats' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.usage', () => ({ value: usage }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
}

test('formatters give readable figures', () => {
  expect(formatTokens(950)).toBe('950')
  expect(formatTokens(84_200)).toBe('84.2k')
  expect(formatTokens(1_250_000)).toBe('1.25M')
  expect(formatReset(new Date(NOW + 2 * HOUR_MS + 13 * 60_000).toISOString(), NOW)).toBe(
    'сброс через 2ч 13м',
  )
  expect(formatReset(undefined, NOW)).toBe('')
  expect(sparkline([0, 50, 100])).toBe('▁▅█')
  expect(textBar(42)).toBe('████████░░░░░░░░░░░░')
})

test('day totals merge into one row per date', () => {
  const usage = { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 80, cache_creation_input_tokens: 10 }
  const once = addDay([], '2026-11-28', usage)
  const twice = addDay(once, '2026-11-28', usage)
  expect(twice.length).toBe(1)
  expect(twice[0]?.input).toBe(200)
  expect(twice[0]?.output).toBe(10)
  expect(twice[0]?.steps).toBe(2)
})

test('the band line joins context, limits and speed', () => {
  const line = bandText({
    snapshot: {
      contextTokens: 84_200,
      contextWindow: 200_000,
      contextPercent: 42,
      limits: [{ kind: 'five_hour', percentUsed: 18 }],
      costUsd: null,
      updatedAt: NOW,
    },
    breakdown: [],
    session: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, steps: 0 },
    speed: [{ at: NOW, outputTokens: 600, ms: 10_000, model: 'claude-opus-5-5' }],
    project: null,
    now: NOW,
  })
  expect(line).toBe('Контекст 42% · 5ч 18% · 60 ток/с')
})

test('the pane shows the context window and limits on every surface', async ($, on) => {
  engine(on)

  await $.session.start({ cwd: '/work/demo', surface: 'desktop', isInteractive: true })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect((await ui.find({ type: 'Text', text: /Проект demo/ }))?.text).toBe('Проект demo')
    expect((await ui.find({ type: 'Text', text: /Сессий/ }))?.text).toBe('Сессий: 1')
    expect(await ui.find({ text: /Контекстное окно/ })).toBeDefined()
    expect(await ui.find({ text: /Лимит 5 ч.*18%.*сброс через 2ч 0м/ })).toBeDefined()
    await ui.unmount()
  }
})

test('the pane says when there is no data yet', async ($, on) => {
  engine(on, { startedAt: 0, context: { window: 200_000 }, rateLimits: [] })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /Контекст/ }))?.text).toBe(
    'Контекст: данных пока нет, появятся после первого ответа.',
  )
  await ui.unmount()
})

test('a second session.start in one session counts the project once', async ($, on) => {
  engine(on)

  await $.session.start({ cwd: '/work/demo', surface: 'desktop', isInteractive: true })
  await $.session.start({ cwd: '/work/demo', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /Сессий/ }))?.text).toBe('Сессий: 1')
  await ui.unmount()
})
