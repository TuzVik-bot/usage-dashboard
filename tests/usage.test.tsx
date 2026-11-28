import type { On, SessionUsage } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import type { RequestRecord } from '../types'
import {
  formatDate,
  formatMs,
  formatReset,
  formatTokens,
  percentColor,
  sparkline,
  textBar,
  tokensPerSecond,
} from '../hooks/format'
import { addRequestToDays, parseProject, summarizePeriod } from '../hooks/state'
import { bandText } from '../hooks/ui/data'
import { requestRow } from '../hooks/ui/requests'

const PANE = {
  plugin: 'usage-dashboard',
  component: 'Pane',
  requestId: 'usage-dashboard',
  props: {
    title: 'Квота и расход',
    isFocused: false,
    bodyColumns: 60,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 60 },
    view: {},
  },
} as const

const HOUR_MS = 3_600_000
const NOW = Date.parse('2026-11-28T12:00:00Z')

const USAGE: SessionUsage = {
  startedAt: 0,
  context: { tokens: 84_200, window: 200_000, percent: 42 },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 66, resetsAt: new Date(NOW + 2 * HOUR_MS).toISOString() },
    { kind: 'seven_day', percentUsed: 73 },
  ],
  cost: { usd: 1.23 },
}

function request(overrides: Partial<RequestRecord> = {}): RequestRecord {
  return {
    at: NOW,
    model: 'claude-opus-5-5',
    input: 100,
    output: 600,
    cacheRead: 900,
    cacheWrite: 0,
    ms: 11_000,
    ttftMs: 1_000,
    isOk: true,
    isSubagent: false,
    ...overrides,
  }
}

// Stands for the engine beneath the mod: clock, store, log and the usage figures.
function engine(on: On, usage: SessionUsage = USAGE, store: Record<string, unknown> = {}): void {
  mock.clock(on, { now: NOW })
  mock.store(on, store)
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
  expect(formatReset(new Date(NOW + 2 * HOUR_MS + 13 * 60_000).toISOString(), NOW)).toBe('сброс через 2ч 13м')
  expect(formatReset(undefined, NOW)).toBe('')
  expect(formatMs(850)).toBe('850 мс')
  expect(formatMs(16_030)).toBe('16.03 с')
  expect(formatMs(null)).toBe('—')
  expect(formatDate('2026-11-22')).toBe('22.11.2026')
  expect(percentColor(30)).toBe('success')
  expect(percentColor(66)).toBe('warning')
  expect(percentColor(90)).toBe('error')
  expect(sparkline([0, 50, 100])).toBe('▁▅█')
  expect(textBar(42)).toBe('████████░░░░░░░░░░░░')
})

test('speed is timed from the first token', () => {
  expect(tokensPerSecond(request())).toBe(60)
  expect(Math.round((tokensPerSecond(request({ ttftMs: null })) ?? 0) * 10)).toBe(545)
  expect(tokensPerSecond(request({ output: 0 }))).toBe(null)
})

test('days add up requests, errors and first-token waits', () => {
  const once = addRequestToDays([], '2026-11-28', request())
  const twice = addRequestToDays(once, '2026-11-28', request({ isOk: false, ttftMs: null, output: 0 }))
  expect(twice.length).toBe(1)
  expect(twice[0]?.steps).toBe(2)
  expect(twice[0]?.errors).toBe(1)
  expect(twice[0]?.input).toBe(2_000)
  expect(twice[0]?.ttftCount).toBe(1)
})

test('a period sums today alone or the last seven days', () => {
  const days = [
    { date: '2026-11-20', input: 9, output: 9, steps: 9, errors: 0, cacheRead: 0, ttftMsSum: 0, ttftCount: 0, costUsd: 9 },
    { date: '2026-11-22', input: 100, output: 50, steps: 4, errors: 1, cacheRead: 0, ttftMsSum: 2_000, ttftCount: 2, costUsd: 1 },
    { date: '2026-11-28', input: 300, output: 50, steps: 6, errors: 0, cacheRead: 0, ttftMsSum: 6_000, ttftCount: 2, costUsd: 2 },
  ]
  const week = summarizePeriod(days, '2026-11-28', 'week')
  expect(week.from).toBe('2026-11-22')
  expect(week.requests).toBe(10)
  expect(week.successRate).toBe(0.9)
  expect(week.tokens).toBe(500)
  expect(week.costUsd).toBe(3)
  expect(week.avgTtftMs).toBe(2_000)
  const today = summarizePeriod(days, '2026-11-28', 'today')
  expect(today.requests).toBe(6)
  expect(today.successRate).toBe(1)
})

test('totals an older version stored are read with the new counters at zero', () => {
  const old = { cwd: '/w', input: 1, output: 2, sessions: 3, firstAt: 0, days: [{ date: '2026-11-27', input: 5, output: 6, steps: 1 }] }
  const parsed = parseProject(old, '/w')
  expect(parsed?.sessions).toBe(3)
  expect(parsed?.days[0]?.errors).toBe(0)
  expect(parsed?.days[0]?.costUsd).toBe(0)
  expect(parseProject(old, '/other')).toBe(null)
  expect(parseProject('junk', '/w')).toBe(null)
})

test('the band joins limits, speed, cache and context', () => {
  const line = bandText({
    snapshot: { contextTokens: 84_200, contextWindow: 200_000, contextPercent: 42, limits: [{ kind: 'five_hour', percentUsed: 66 }, { kind: 'seven_day', percentUsed: 73 }], costUsd: null, updatedAt: NOW },
    breakdown: [],
    session: { input: 100, output: 600, cacheRead: 900, cacheWrite: 0, steps: 1 },
    requests: [request()],
    project: null,
    now: NOW,
    tab: 'overview',
    period: 'week',
    columns: 60,
  })
  expect(line).toBe('5 ч 66% · Неделя 73% · ↗ 60 tok/s · Кэш 90% · Контекст 42%')
})

test('a failed request reads as an error row', () => {
  expect(requestRow(request({ isOk: false, output: 0, ttftMs: null }))).toContain('ошибка')
})

test('the overview shows limits, chat and project on every surface', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/work/demo', surface: 'desktop', isInteractive: true })

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    expect(await ui.find({ text: /Лимиты подписки/ })).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /^66%$/ }))?.text).toBe('66%')
    expect(await ui.find({ text: /Заполнено/ })).toBeDefined()
    expect(await ui.find({ text: /Средняя скорость/ })).toBeDefined()
    expect((await ui.find({ type: 'Text', text: /Проект demo/ }))?.text).toBe('Проект demo')
    await ui.unmount()
  }
})

test('the tabs and the period switch redraw the pane', async ($, on) => {
  engine(on)
  await $.session.start({ cwd: '/work/demo', surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })

  await ui.press({ key: 'choice-today' })
  expect((await ui.find({ type: 'Text', text: /сессий/ }))?.text).toBe('28.11.2026 · сессий 1')

  await ui.press({ key: 'tab-requests' })
  expect(await ui.find({ text: /Запросов к модели в этой сессии ещё не было/ })).toBeDefined()
  await ui.unmount()
})

test('the pane says when there is no data yet', async ($, on) => {
  engine(on, { startedAt: 0, context: { window: 200_000 }, rateLimits: [] })
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect(await ui.find({ text: /Лимиты придут/ })).toBeDefined()
  expect(await ui.find({ text: /Данные появятся/ })).toBeDefined()
  await ui.unmount()
})

test('a project stored by an older version is counted on, once per session', async ($, on) => {
  const stored = { cwd: '/work/demo', input: 0, output: 0, sessions: 3, firstAt: 0, days: [] }
  engine(on, USAGE, { 'project:/work/demo': stored })
  await $.session.start({ cwd: '/work/demo', surface: 'desktop', isInteractive: true })
  await $.session.start({ cwd: '/work/demo', surface: 'desktop', isInteractive: true })

  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /сессий/ }))?.text).toMatch(/сессий 4$/)
  await ui.unmount()
})
