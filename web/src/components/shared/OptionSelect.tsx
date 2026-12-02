import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import { Check, ChevronDown, type LucideIcon } from 'lucide-react'
import {
  sdkSelectContentClass,
  sdkSelectItemClass,
  sdkSelectTriggerClass,
} from '#/components/sdk/styles'
import { cn } from '#/lib/utils'

export interface SelectOption<T extends string> {
  value: T
  label: string
}

interface OptionSelectProps<T extends string> {
  /** Accessible name of the trigger. */
  label: string
  options: SelectOption<T>[]
  value: T
  onValueChange: (value: T) => void
  /** Icon shown before the selected value. */
  icon?: LucideIcon
  /** Classes for the trigger, typically a width. */
  className?: string
  itemClassName?: string
  disabled?: boolean
}

/** Dropdown for choosing one value from a short, fixed list. */
export function OptionSelect<T extends string>({
  label,
  options,
  value,
  onValueChange,
  icon: Icon,
  className,
  itemClassName,
  disabled,
}: OptionSelectProps<T>) {
  return (
    <Select
      items={options}
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (next) onValueChange(next as T)
      }}
    >
      <SelectTrigger aria-label={label} className={cn(sdkSelectTriggerClass, className)}>
        {Icon ? (
          <span className="flex items-center gap-1.5 truncate">
            <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <SelectValue />
          </span>
        ) : (
          <SelectValue />
        )}
        <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent sideOffset={4} className={sdkSelectContentClass}>
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className={cn(sdkSelectItemClass, itemClassName)}
          >
            {option.label}
            <SelectItemIndicator>
              <Check className="size-3.5" aria-hidden="true" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
