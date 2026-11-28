import type { Color } from 'claude-code'

import { textBar } from '../format'
import type { Els } from './data'

const WIDE_COLUMNS = 80

export type TileSpec = { key: string; label: string; value: string; color?: Color; caption?: string }

/** Four tiles to a row where the pane is wide, two where it is docked narrow. */
export function tileWidth(columns: number): string {
  return columns >= WIDE_COLUMNS ? '25%' : '50%'
}

export function Divider(els: Els, columns: number) {
  const { Text } = els

  return <Text dimColor>{'─'.repeat(Math.max(8, columns))}</Text>
}

export function SectionTitle(els: Els, title: string, dot: Color) {
  const { Box, Text } = els

  return (
    <Box flexDirection="row">
      <Text color={dot}>● </Text>
      <Text weight="semibold">
        {title}
      </Text>
    </Box>
  )
}

export function Tile(els: Els, tile: TileSpec, width: string) {
  const { Box, Text } = els

  return (
    <Box key={tile.key} flexDirection="column" alignItems="center" width={width} paddingY={0}>
      <Text dimColor size="caption">
        {tile.label}
      </Text>
      <Text size="title" weight="semibold" tabular color={tile.color ?? 'text'}>
        {tile.value}
      </Text>
      {tile.caption !== undefined && (
        <Text dimColor size="footnote">
          {tile.caption}
        </Text>
      )}
    </Box>
  )
}

export function TileRow(els: Els, tiles: readonly TileSpec[], columns: number) {
  const { Box } = els
  const width = tileWidth(columns)

  return (
    <Box flexDirection="row" flexWrap="wrap" rowGap={1}>
      {tiles.map(tile => Tile(els, tile, width))}
    </Box>
  )
}

/** A row of mutually exclusive choices; the active one is drawn as the primary button. */
export function Segmented<T extends string>(
  els: Els,
  options: readonly { value: T; label: string }[],
  active: T,
  onSelect: (value: T) => Promise<void>,
) {
  const { Box, Button } = els

  return (
    <Box flexDirection="row" gap={1}>
      {options.map(option => (
        <Button
          key={`choice-${option.value}`}
          label={option.label}
          variant={option.value === active ? 'primary' : 'secondary'}
          onPress={() => onSelect(option.value)}
        />
      ))}
    </Box>
  )
}

/**
 * A labelled meter: the surface's Progress where the engine has one, and a
 * text bar on older engines whose element table lacks it.
 */
export function Meter(els: Els, label: string, percent: number, valueText: string, color: Color) {
  const { Progress, Text } = els
  if (Progress === undefined) {
    return (
      <Text>
        {label}: <Text color={color}>{textBar(percent)}</Text> {valueText}
      </Text>
    )
  }

  return <Progress label={label} value={percent} max={100} valueText={valueText} color={color} />
}
