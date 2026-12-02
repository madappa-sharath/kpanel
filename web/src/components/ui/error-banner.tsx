import * as React from 'react'
import { cn } from '#/lib/utils'

/** Red inline message for a failed request. */
export function ErrorBanner({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive',
        className,
      )}
      {...props}
    />
  )
}
