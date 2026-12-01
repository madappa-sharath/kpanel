import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import {
  sdkSegmentedClass,
  sdkSegmentedIndicatorClass,
  sdkSegmentedItemClass,
} from '#/components/sdk/styles'

export type TimeRange = '1h' | '3h' | '6h' | '12h' | '1d' | '3d' | '7d'

const RANGES: TimeRange[] = ['1h', '3h', '6h', '12h', '1d', '3d', '7d']

interface TimeRangePickerProps {
  value: TimeRange
  onChange: (range: TimeRange) => void
}

export function TimeRangePicker({ value, onChange }: TimeRangePickerProps) {
  return (
    <SegmentedControl
      aria-label="Metrics time range"
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as TimeRange)
      }}
      className={sdkSegmentedClass}
    >
      <SegmentedControlIndicator className={sdkSegmentedIndicatorClass} />
      {RANGES.map((r) => (
        <SegmentedControlItem
          key={r}
          value={r}
          className={sdkSegmentedItemClass}
        >
          {r}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
