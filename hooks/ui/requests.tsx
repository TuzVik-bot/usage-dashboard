import type { RequestRecord } from '../../types'
import { formatClock, formatMs, formatTokens, shortModel, tokensPerSecond } from '../format'
import { allInput } from '../state'
import type { DashboardData, Els } from './data'

const ROWS_SHOWN = 30
const COLUMN_WIDTHS = [9, 15, 8, 7, 8, 9] as const
const HEADERS = ['время', 'модель', 'вход', 'выход', 'tok/s', '1-й ответ'] as const

function row(cells: readonly string[]): string {
  return cells.map((cell, index) => cell.padEnd(COLUMN_WIDTHS[index] ?? cell.length)).join(' ')
}

export function requestRow(record: RequestRecord): string {
  const speed = tokensPerSecond(record)
  const model = `${record.isSubagent ? '↳ ' : ''}${shortModel(record.model)}`

  return row([
    formatClock(record.at),
    model.slice(0, COLUMN_WIDTHS[1]),
    record.isOk ? formatTokens(allInput(record)) : 'ошибка',
    record.isOk ? formatTokens(record.output) : '',
    speed === null ? '—' : String(Math.round(speed)),
    formatMs(record.ttftMs),
  ])
}

export function RequestsTab(els: Els, data: DashboardData) {
  const { Box, Text } = els
  if (data.requests.length === 0) {
    return <Text dimColor>Запросов к модели в этой сессии ещё не было.</Text>
  }
  const newestFirst = [...data.requests].reverse().slice(0, ROWS_SHOWN)

  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="column" overflowX="scroll">
        <Text mono dimColor>
          {row(HEADERS)}
        </Text>
        {newestFirst.map(record => (
          <Text key={`req-${record.at}`} mono color={record.isOk ? 'text' : 'error'}>
            {requestRow(record)}
          </Text>
        ))}
      </Box>
      <Text dimColor size="footnote">
        Последние {newestFirst.length} запросов. ↳ — запрос субагента. Скорость считается от первого токена.
      </Text>
    </Box>
  )
}
