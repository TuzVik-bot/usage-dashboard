import type { PaneTab } from '../../types'
import type { BandSegment, DashboardActions, DashboardData, Els } from './data'
import { bandSegments } from './data'
import { OverviewTab } from './overview'
import { RequestsTab } from './requests'

const TABS: readonly { value: PaneTab; label: string }[] = [
  { value: 'overview', label: 'Обзор' },
  { value: 'requests', label: 'Запросы' },
]

function Tabs(els: Els, active: PaneTab, onSelect: (tab: PaneTab) => Promise<void>) {
  const { Box, Button, Text } = els

  return (
    <Box flexDirection="row" gap={2}>
      {TABS.map(tab => (
        <Button key={`tab-${tab.value}`} plain onPress={() => onSelect(tab.value)}>
          {tab.value === active ? (
            <Text color="suggestion" weight="semibold" underline>
              {tab.label}
            </Text>
          ) : (
            <Text dimColor>{tab.label}</Text>
          )}
        </Button>
      ))}
    </Box>
  )
}

export function PaneView(els: Els, data: DashboardData, actions: DashboardActions) {
  const { Box, Button } = els

  return (
    <Box flexDirection="column" gap={1}>
      {Tabs(els, data.tab, actions.setTab)}
      {data.tab === 'requests' ? RequestsTab(els, data) : OverviewTab(els, data, actions)}
      <Box flexDirection="row" justifyContent="flex-end">
        <Button key="refresh" label="Обновить" onPress={actions.refresh} />
      </Box>
    </Box>
  )
}

function Segment(els: Els, segment: BandSegment, isFirst: boolean) {
  const { Text } = els

  return (
    <Text key={`band-${segment.label}`}>
      <Text dimColor>{isFirst ? '● ' : ' · '}</Text>
      <Text dimColor>{segment.label} </Text>
      <Text color={segment.color ?? 'text'}>{segment.value}</Text>
    </Text>
  )
}

export function BandView(els: Els, data: DashboardData, onOpen: () => Promise<void>, onHide: () => Promise<void>) {
  const { Box, Button } = els
  const segments = bandSegments(data)

  return (
    <Box flexDirection="row" gap={1}>
      <Box flexDirection="row">{segments.map((segment, index) => Segment(els, segment, index === 0))}</Box>
      <Button key="open" plain label="Панель" onPress={onOpen} />
      <Button key="hide" plain label="Скрыть" onPress={onHide} />
    </Box>
  )
}
