import { Skeleton } from '#/components/ui/skeleton'
import { cn } from '#/lib/utils'

interface TableSkeletonProps {
  rows: number
  /** Size classes for each placeholder in a row, e.g. `['h-4 w-56', 'h-4 w-20']`. */
  cells: string[]
  rowClassName?: string
}

/** Bordered card of placeholder rows shown while a table loads. */
export function TableSkeleton({
  rows,
  cells,
  rowClassName = 'justify-between gap-4 px-4 py-3.5',
}: TableSkeletonProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          className={cn('flex items-center', rowClassName, i < rows - 1 && 'border-b border-border')}
        >
          {cells.map((cell, j) => (
            <Skeleton key={j} className={cell} />
          ))}
        </div>
      ))}
    </div>
  )
}
