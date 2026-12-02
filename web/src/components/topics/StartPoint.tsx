import { Input } from '@ui-sdk/react/input'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { sdkStandaloneInputClass } from '#/components/sdk/styles'
import { cn } from '#/lib/utils'

/** Where reading starts: the newest records, an offset, or a point in time. */
export type StartStrategy = 'tail' | 'offset' | 'timestamp'

export interface StartPoint {
  strategy: StartStrategy
  offset: string
  /** `datetime-local` input value. */
  timestamp: string
}

export const NEWEST: StartPoint = { strategy: 'tail', offset: '', timestamp: '' }

/** The request fields for a start point; empty inputs add nothing. */
export function startPointRequest({ strategy, offset, timestamp }: StartPoint) {
  return {
    ...(strategy === 'offset' && offset !== '' ? { start_offset: Number(offset) } : {}),
    ...(strategy === 'timestamp' && timestamp !== ''
      ? { start_timestamp: new Date(timestamp).toISOString() }
      : {}),
  }
}

export function partitionOptions(partitions: number[]) {
  return [
    { value: 'all', label: 'All partitions' },
    ...partitions.map((p) => ({ value: String(p), label: `Partition ${p}` })),
  ]
}

interface StartPointControlsProps {
  /** Accessible name of the strategy tabs. */
  label: string
  /** Label of the "newest records" tab. */
  tailLabel: string
  offsetPlaceholder: string
  value: StartPoint
  onChange: (value: StartPoint) => void
}

/** Strategy tabs plus the offset or timestamp input the chosen strategy needs. */
export function StartPointControls({
  label,
  tailLabel,
  offsetPlaceholder,
  value,
  onChange,
}: StartPointControlsProps) {
  const inputClass = cn(sdkStandaloneInputClass, 'h-8 font-mono text-xs')

  return (
    <>
      <FilterTabs
        label={label}
        value={value.strategy}
        onValueChange={(strategy) => onChange({ ...value, strategy })}
        options={[
          { value: 'tail', label: tailLabel },
          { value: 'offset', label: 'Offset' },
          { value: 'timestamp', label: 'Timestamp' },
        ]}
      />
      {value.strategy === 'offset' && (
        <Input
          type="number"
          min={0}
          aria-label="Starting offset"
          placeholder={offsetPlaceholder}
          value={value.offset}
          onValueChange={(offset) => onChange({ ...value, offset })}
          className={cn(inputClass, 'w-28')}
        />
      )}
      {value.strategy === 'timestamp' && (
        <Input
          type="datetime-local"
          aria-label="Starting timestamp"
          value={value.timestamp}
          onValueChange={(timestamp) => onChange({ ...value, timestamp })}
          className={cn(inputClass, 'w-48')}
        />
      )}
    </>
  )
}
