import type { ElementTable } from 'claude-code'

import type { CategoryReading, ProjectTotals, Snapshot, SpeedSample, TokenTotals } from '../types'
import {
  averageSpeed,
  baseName,
  formatReset,
  formatTokens,
  formatUsd,
  limitLabel,
  shortLimitLabel,
  sparkline,
  textBar,
  tokensPerSecond,
} from './format'
import { allInput } from './state'

const DAYS_SHOWN = 7
const SPEED_WINDOW = 10

export type DashboardData = {
  snapshot: Snapshot | null
  breakdown: readonly CategoryReading[]
  session: TokenTotals
  speed: readonly SpeedSample[]
  project: ProjectTotals | null
  now: number
}

/**
 * A labelled meter: the surface's Progress where the engine has one, and a
 * text bar on older engines whose element table lacks it.
 */
function Meter(els: ElementTable, label: string, percent: number, valueText: string) {
  const { Progress, Text } = els
  if (Progress === undefined) {
    return (
      <Text>
        {label}: {textBar(percent)} {valueText}
      </Text>
    )
  }

  return <Progress label={label} value={percent} max={100} valueText={valueText} />
}

function ContextSection(els: ElementTable, data: DashboardData) {
  const { Box, Text } = els
  const shot = data.snapshot
  if (shot === null || shot.contextTokens === null) {
    return <Text dimColor>Контекст: данных пока нет, появятся после первого ответа.</Text>
  }

  return (
    <Box flexDirection="column">
      {Meter(
        els,
        'Контекстное окно',
        shot.contextPercent ?? 0,
        `${shot.contextPercent ?? 0}% · ${formatTokens(shot.contextTokens)} из ${formatTokens(shot.contextWindow)}`,
      )}
      {data.breakdown.map(row => (
        <Text dimColor>
          {'  '}
          {row.name}: {formatTokens(row.tokens)}
        </Text>
      ))}
    </Box>
  )
}

function LimitsSection(els: ElementTable, data: DashboardData) {
  const { Box, Text } = els
  const limits = data.snapshot?.limits ?? []
  if (limits.length === 0) {
    return <Text dimColor>Подписка: лимиты придут с ответом API.</Text>
  }

  return (
    <Box flexDirection="column">
      {limits.map(limit =>
        Meter(
          els,
          limitLabel(limit.kind),
          limit.percentUsed,
          `${limit.percentUsed}% ${formatReset(limit.resetsAt, data.now)}`.trim(),
        ),
      )}
    </Box>
  )
}

function SpeedSection(els: ElementTable, data: DashboardData) {
  const { Box, Text } = els
  const last = data.speed.at(-1)
  if (last === undefined) {
    return <Text dimColor>Скорость: ещё не было ответов модели.</Text>
  }
  const lastTps = tokensPerSecond(last)
  const recent = data.speed.slice(-SPEED_WINDOW)
  const avg = averageSpeed(recent)
  const spark = sparkline(data.speed.map(sample => tokensPerSecond(sample) ?? 0))

  return (
    <Box flexDirection="column">
      <Text>
        Последний шаг: {lastTps === null ? '—' : `${Math.round(lastTps)} ток/с`} (
        {formatTokens(last.outputTokens)} за {(last.ms / 1000).toFixed(1)} с)
      </Text>
      <Text>
        Среднее за {recent.length} шагов: {avg === null ? '—' : `${Math.round(avg)} ток/с`}
      </Text>
      {spark.length > 0 && <Text dimColor>{spark}</Text>}
      <Text dimColor>Модель: {last.model}</Text>
    </Box>
  )
}

function TotalsLines(els: ElementTable, totals: TokenTotals) {
  const { Box, Text } = els

  return (
    <Box flexDirection="column">
      <Text>
        Вход: {formatTokens(allInput(totals))} (кэш {formatTokens(totals.cacheRead)}, запись{' '}
        {formatTokens(totals.cacheWrite)}, новые {formatTokens(totals.input)})
      </Text>
      <Text>
        Выход: {formatTokens(totals.output)} · шагов модели: {totals.steps}
      </Text>
    </Box>
  )
}

function ProjectSection(els: ElementTable, data: DashboardData) {
  const { Box, Text } = els
  const totals = data.project
  if (totals === null) {
    return <Text dimColor>Проект: нет данных.</Text>
  }

  return (
    <Box flexDirection="column">
      <Text bold>Проект {baseName(totals.cwd)}</Text>
      <Text dimColor>Сессий: {totals.sessions}</Text>
      {TotalsLines(els, totals)}
      {totals.days.slice(-DAYS_SHOWN).map(day => (
        <Text dimColor>
          {day.date}: вход {formatTokens(day.input)}, выход {formatTokens(day.output)}
        </Text>
      ))}
    </Box>
  )
}

export function PaneView(els: ElementTable, data: DashboardData, onRefresh: () => Promise<void>) {
  const { Box, Text, Button } = els
  const cost = data.snapshot?.costUsd

  return (
    <Box flexDirection="column" gap={1}>
      {ContextSection(els, data)}
      {LimitsSection(els, data)}
      {SpeedSection(els, data)}
      <Box flexDirection="column">
        <Text bold>Эта сессия</Text>
        {TotalsLines(els, data.session)}
        {cost !== null && cost !== undefined && (
          <Text dimColor>Стоимость по API-ценам (оценка): {formatUsd(cost)}</Text>
        )}
      </Box>
      {ProjectSection(els, data)}
      <Button key="refresh" label="Обновить" onPress={onRefresh} />
    </Box>
  )
}

export function bandText(data: DashboardData): string {
  const parts: string[] = []
  const shot = data.snapshot
  if (shot?.contextPercent !== undefined && shot.contextPercent !== null) {
    parts.push(`Контекст ${shot.contextPercent}%`)
  }
  for (const limit of shot?.limits ?? []) {
    parts.push(`${shortLimitLabel(limit.kind)} ${limit.percentUsed}%`)
  }
  const last = data.speed.at(-1)
  const tps = last === undefined ? null : tokensPerSecond(last)
  if (tps !== null) {
    parts.push(`${Math.round(tps)} ток/с`)
  }

  return parts.join(' · ')
}
