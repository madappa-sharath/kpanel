import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from '@ui-sdk/react/number-input'
import { Minus, Plus } from 'lucide-react'
import { cn } from '#/lib/utils'

interface NumberStepperProps {
  value: number | null
  onValueChange: (value: number | null) => void
  /** Names the stepper buttons, e.g. "partitions" → "Increase partitions". */
  noun: string
  min?: number
  max?: number
  step?: number
  placeholder?: string
  autoFocus?: boolean
  /** `wide` for free-form values like offsets: wider buttons, left-aligned text. */
  variant?: 'compact' | 'wide'
}

/** Number input with − and + buttons on either side. */
export function NumberStepper({
  value,
  onValueChange,
  noun,
  min,
  max,
  step = 1,
  placeholder,
  autoFocus,
  variant = 'compact',
}: NumberStepperProps) {
  const button = cn(
    'inline-flex h-full items-center justify-center border-border text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer',
    variant === 'wide' ? 'w-9' : 'w-8',
  )

  return (
    <NumberInput min={min} max={max} step={step} value={value} onValueChange={onValueChange}>
      <NumberInputGroup className="flex h-9 items-center overflow-hidden rounded-md border border-border bg-background focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
        <NumberInputDecrement aria-label={`Decrease ${noun}`} className={cn(button, 'border-r')}>
          <Minus className="size-3.5" aria-hidden="true" />
        </NumberInputDecrement>
        <NumberInputControl
          placeholder={placeholder}
          autoFocus={autoFocus}
          className={cn(
            'h-full min-w-0 flex-1 bg-transparent font-mono text-sm text-foreground outline-none',
            variant === 'wide' ? 'px-3' : 'px-2 text-center',
          )}
        />
        <NumberInputIncrement aria-label={`Increase ${noun}`} className={cn(button, 'border-l')}>
          <Plus className="size-3.5" aria-hidden="true" />
        </NumberInputIncrement>
      </NumberInputGroup>
    </NumberInput>
  )
}
