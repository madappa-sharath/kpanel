import type { ReactNode } from 'react'
import { Skeleton } from '#/components/ui/skeleton'
import { cn } from '#/lib/utils'

const cardClass = 'flex min-h-[104px] flex-col justify-between rounded-xl border p-4'

interface StatCardProps {
  label: string
  /** Icon or short status shown opposite the label. */
  corner?: ReactNode
  value: ReactNode
  detail: ReactNode
  /** Border and background classes; defaults to the plain card surface. */
  toneClassName?: string
  valueClassName?: string
}

/** Headline number with a label and one line of context. */
export function StatCard({
  label,
  corner,
  value,
  detail,
  toneClassName = 'border-border bg-card',
  valueClassName = 'text-foreground',
}: StatCardProps) {
  return (
    <div className={cn(cardClass, toneClassName)}>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{label}</span>
        {corner}
      </div>
      <div className={cn('mt-2 font-mono text-2xl font-semibold tabular-nums', valueClassName)}>
        {value}
      </div>
      <div className="mt-1.5 text-xs text-muted-foreground">{detail}</div>
    </div>
  )
}

export function StatCardSkeleton() {
  return (
    <div className={cn(cardClass, 'border-border bg-card')}>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-7 w-20" />
      <Skeleton className="h-4 w-28" />
    </div>
  )
}

/** Four-up responsive grid of stat cards, with skeletons while loading. */
export function StatGrid({
  label,
  isLoading,
  children,
  className = 'mb-5',
}: {
  label: string
  isLoading: boolean
  children: ReactNode
  className?: string
}) {
  return (
    <section aria-label={label} className={className}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading ? [0, 1, 2, 3].map((i) => <StatCardSkeleton key={i} />) : children}
      </div>
    </section>
  )
}
