import type { LimitReading } from '../../types'
import {
  baseName,
  formatDate,
  formatMs,
  formatPercent,
  formatReset,
  formatTokens,
  formatUsd,
  localDate,
  percentColor,
  shortModel,
} from '../format'
import { summarizePeriod } from '../state'
import type { DashboardActions, DashboardData, Els } from './data'
import { chatStats } from './data'
import { Divider, Meter, Segmented, SectionTitle, TileRow } from './parts'

const PLAN_WIDTH = '40%'
const WINDOW_WIDTH = '30%'
const MAX_BREAKDOWN = 4
const PERIODS = [
  { value: 'today', label: 'Сегодня' },
  { value: 'week', label: 'За 7 дней' },
] as const

function LimitCell(els: Els, limit: LimitReading | undefined, now: number) {
  const { Box, Text } = els
  if (limit === undefined) {
    return (
      <Box width={WINDOW_WIDTH} alignItems="center">
        <Text dimColor>—</Text>
      </Box>
    )
  }

  return (
    <Box width={WINDOW_WIDTH} flexDirection="column" alignItems="center">
      <Text color={percentColor(limit.percentUsed)} weight="semibold" tabular>
        {limit.percentUsed}%
      </Text>
      <Text dimColor size="footnote">
        {formatReset(limit.resetsAt, now)}
      </Text>
    </Box>
  )
}

function LimitsSection(els: Els, data: DashboardData) {
  const { Box, Text } = els
  const limits = data.snapshot?.limits ?? []
  const byKind = (kind: string) => limits.find(limit => limit.kind === kind)
  const others = limits.filter(limit => limit.kind !== 'five_hour' && limit.kind !== 'seven_day')

  return (
    <Box flexDirection="column" gap={1}>
      {SectionTitle(els, 'Лимиты подписки', 'suggestion')}
      {limits.length === 0 ? (
        <Text dimColor>Лимиты придут с первым ответом API.</Text>
      ) : (
        <Box flexDirection="column">
          <Box flexDirection="row">
            <Box width={PLAN_WIDTH}>
              <Text dimColor size="caption">План</Text>
            </Box>
            <Box width={WINDOW_WIDTH} alignItems="center">
              <Text dimColor size="caption">5 ч</Text>
            </Box>
            <Box width={WINDOW_WIDTH} alignItems="center">
              <Text dimColor size="caption">Неделя</Text>
            </Box>
          </Box>
          <Box flexDirection="row" alignItems="flex-start">
            <Box width={PLAN_WIDTH}>
              <Box borderStyle="round" paddingX={1}>
                <Text>Подписка</Text>
              </Box>
            </Box>
            {LimitCell(els, byKind('five_hour'), data.now)}
            {LimitCell(els, byKind('seven_day'), data.now)}
          </Box>
          {others.map(limit => (
            <Text key={limit.kind} color={percentColor(limit.percentUsed)}>
              {limit.kind.replaceAll('_', ' ')}: {limit.percentUsed}% {formatReset(limit.resetsAt, data.now)}
            </Text>
          ))}
        </Box>
      )}
    </Box>
  )
}

function ContextSection(els: Els, data: DashboardData) {
  const { Box, Text } = els
  const shot = data.snapshot
  if (shot === null || shot.contextTokens === null) {
    return (
      <Box flexDirection="column" gap={1}>
        {SectionTitle(els, 'Контекстное окно', 'claude')}
        <Text dimColor>Данные появятся после первого ответа модели.</Text>
      </Box>
    )
  }
  const percent = shot.contextPercent ?? 0
  const parts = data.breakdown
    .slice(0, MAX_BREAKDOWN)
    .map(row => `${row.name} ${formatTokens(row.tokens)}`)
    .join(' · ')

  return (
    <Box flexDirection="column" gap={1}>
      {SectionTitle(els, 'Контекстное окно', 'claude')}
      {Meter(
        els,
        'Заполнено',
        percent,
        `${percent}% · ${formatTokens(shot.contextTokens)} из ${formatTokens(shot.contextWindow)}`,
        percentColor(percent),
      )}
      {parts.length > 0 && <Text dimColor size="footnote">{parts}</Text>}
    </Box>
  )
}

function ChatSection(els: Els, data: DashboardData) {
  const { Box } = els
  const stats = chatStats(data)
  const cost = data.snapshot?.costUsd ?? null
  const tiles = [
    { key: 'model', label: 'Модель', value: stats.model === null ? '—' : shortModel(stats.model) },
    {
      key: 'speed',
      label: 'Средняя скорость',
      value: stats.speed === null ? '—' : `${Math.round(stats.speed)} tok/s`,
      color: 'suggestion' as const,
    },
    { key: 'cache', label: 'Попадание в кэш', value: formatPercent(stats.cacheHit) },
    {
      key: 'ttft',
      label: 'Первый ответ',
      value: formatMs(stats.ttftMs),
      ...(cost === null ? {} : { caption: `сессия ${formatUsd(cost)}` }),
    },
  ]

  return (
    <Box flexDirection="column" gap={1}>
      {SectionTitle(els, 'Текущий чат', 'suggestion')}
      {TileRow(els, tiles, data.columns)}
    </Box>
  )
}

function ProjectSection(els: Els, data: DashboardData, actions: DashboardActions) {
  const { Box, Text } = els
  const project = data.project
  if (project === null) {
    return <Text dimColor>Проект: нет данных.</Text>
  }
  const summary = summarizePeriod(project.days, localDate(data.now), data.period)
  const success = summary.successRate === null ? '' : `Доля успехов ${formatPercent(summary.successRate)}`
  const tiles = [
    { key: 'requests', label: 'Запросы', value: formatTokens(summary.requests), caption: success },
    { key: 'tokens', label: 'Всего токенов', value: formatTokens(summary.tokens) },
    { key: 'cost', label: 'Оценка стоимости', value: formatUsd(summary.costUsd), color: 'success' as const },
    { key: 'latency', label: 'Средняя задержка', value: formatMs(summary.avgTtftMs) },
  ]
  const range =
    summary.from === summary.to ? formatDate(summary.to) : `${formatDate(summary.from)} — ${formatDate(summary.to)}`

  return (
    <Box flexDirection="column" gap={1}>
      {SectionTitle(els, `Проект ${baseName(project.cwd)}`, 'success')}
      {Segmented(els, PERIODS, data.period, actions.setPeriod)}
      {TileRow(els, tiles, data.columns)}
      <Box flexDirection="row" justifyContent="center">
        <Text dimColor size="footnote">
          {range} · сессий {project.sessions}
        </Text>
      </Box>
    </Box>
  )
}

export function OverviewTab(els: Els, data: DashboardData, actions: DashboardActions) {
  const { Box } = els

  return (
    <Box flexDirection="column" gap={1}>
      {LimitsSection(els, data)}
      {Divider(els, data.columns)}
      {ContextSection(els, data)}
      {Divider(els, data.columns)}
      {ChatSection(els, data)}
      {Divider(els, data.columns)}
      {ProjectSection(els, data, actions)}
    </Box>
  )
}
