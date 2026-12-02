import * as React from 'react'
import { cn } from '#/lib/utils'

export type PillTone = 'neutral' | 'warning' | 'success' | 'info'

const TONE_CLASSES: Record<PillTone, string> = {
  neutral: 'border-border bg-muted/60 text-muted-foreground',
  warning:
    'border-amber-600/35 bg-amber-50 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  success:
    'border-emerald-600/35 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
  info: 'border-blue-600/30 bg-blue-50 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300',
}

export interface PillProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: PillTone
}

/** Small rounded status label, e.g. "Controller" or "2 warnings". */
export function Pill({ tone = 'neutral', className, ...props }: PillProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium',
        TONE_CLASSES[tone],
        className,
      )}
      {...props}
    />
  )
}
