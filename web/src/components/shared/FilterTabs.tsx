import type { ReactNode } from 'react'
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

export interface FilterTabOption<T extends string> {
  value: T
  label: ReactNode
}

interface FilterTabsProps<T extends string> {
  /** Accessible name of the control. */
  label: string
  options: FilterTabOption<T>[]
  value: T
  onValueChange: (value: T) => void
  className?: string
  indicatorClassName?: string
  itemClassName?: string
}

/** Single-choice segmented control, e.g. "All · Warnings · Passing". */
export function FilterTabs<T extends string>({
  label,
  options,
  value,
  onValueChange,
  className = sdkSegmentedClass,
  indicatorClassName = sdkSegmentedIndicatorClass,
  itemClassName = sdkSegmentedItemClass,
}: FilterTabsProps<T>) {
  return (
    <SegmentedControl
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        if (next) onValueChange(next as T)
      }}
      className={className}
    >
      <SegmentedControlIndicator className={indicatorClassName} />
      {options.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          className={itemClassName}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  )
}
