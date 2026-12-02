import type { KeyboardEvent } from 'react'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'
import { Search, X, type LucideIcon } from 'lucide-react'
import { focusRing, sdkInputClass, sdkInputGroupClass } from '#/components/sdk/styles'
import { cn } from '#/lib/utils'

interface SearchFieldProps {
  /** Accessible name of the input. */
  label: string
  /** Accessible name of the clear button. */
  clearLabel: string
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void
  icon?: LucideIcon
  /** Classes for the outer group, typically a width. */
  className?: string
  inputClassName?: string
}

/** Search input with a leading icon and a clear button that shows while it has text. */
export function SearchField({
  label,
  clearLabel,
  value,
  onValueChange,
  placeholder,
  onKeyDown,
  icon: Icon = Search,
  className,
  inputClassName,
}: SearchFieldProps) {
  return (
    <InputGroup className={cn(sdkInputGroupClass, className)}>
      <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onValueChange={onValueChange}
        onKeyDown={onKeyDown}
        className={cn(sdkInputClass, inputClassName)}
      />
      <InputClear
        aria-label={clearLabel}
        className={cn(
          'inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer',
          focusRing,
        )}
      >
        <X className="size-3" aria-hidden="true" />
      </InputClear>
    </InputGroup>
  )
}
