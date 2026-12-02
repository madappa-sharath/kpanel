import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
} from '@ui-sdk/react/pagination'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import { Check, ChevronDown, ChevronLeft, ChevronRight, Ellipsis } from 'lucide-react'
import {
  focusRing,
  sdkButtonClass,
  sdkSelectContentClass,
  sdkSelectItemClass,
  sdkSelectTriggerClass,
} from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'

export const PAGE_SIZE = 15

/**
 * Clamps `requestedPage` into range and returns that page's slice.
 * Pages are 1-based.
 */
export function paginate<T>(items: T[], requestedPage: number, pageSize = PAGE_SIZE) {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize))
  const page = Math.min(Math.max(1, requestedPage), pageCount)
  return {
    page,
    pageCount,
    pageItems: items.slice((page - 1) * pageSize, page * pageSize),
  }
}

const pageLinkClass = cn(
  'inline-flex h-7 min-w-7 items-center justify-center rounded-md px-2 font-mono text-xs transition-colors cursor-pointer',
  'text-muted-foreground hover:bg-muted hover:text-foreground',
  'data-current:bg-primary data-current:text-primary-foreground data-current:font-semibold',
  focusRing,
)

function JumpToPage({
  label,
  page,
  pageCount,
  onPageChange,
}: {
  label: string
  page: number
  pageCount: number
  onPageChange: (page: number) => void
}) {
  const pages = Array.from({ length: pageCount }, (_, i) => {
    const value = String(i + 1)
    return { value, label: value }
  })

  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span>Go to page</span>
      <Select
        items={pages}
        value={String(page)}
        onValueChange={(next) => {
          if (next) onPageChange(Number(next))
        }}
      >
        <SelectTrigger aria-label={label} className={cn(sdkSelectTriggerClass, 'h-7 w-20 font-mono')}>
          <SelectValue />
          <ChevronDown className="size-3" aria-hidden="true" />
        </SelectTrigger>
        <SelectContent sideOffset={4} className={sdkSelectContentClass}>
          {pages.map((p) => (
            <SelectItem key={p.value} value={p.value} className={cn(sdkSelectItemClass, 'font-mono')}>
              {p.label}
              <SelectItemIndicator>
                <Check className="size-3" aria-hidden="true" />
              </SelectItemIndicator>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

interface ListPaginationProps {
  /** Accessible name of the page links, e.g. "Topics pagination". */
  label: string
  /** Accessible name of the page jump select. */
  jumpLabel: string
  /** Plural noun for the range summary, e.g. "topics". */
  noun: string
  totalItems: number
  page: number
  pageCount: number
  pageSize?: number
  onPageChange: (page: number) => void
}

/** "Showing 1–15 of 40", page links, and a page jump. Renders nothing for a single page. */
export function ListPagination({
  label,
  jumpLabel,
  noun,
  totalItems,
  page,
  pageCount,
  pageSize = PAGE_SIZE,
  onPageChange,
}: ListPaginationProps) {
  if (totalItems <= pageSize) return null

  const first = (page - 1) * pageSize + 1
  const last = Math.min(page * pageSize, totalItems)

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground tabular-nums">
        {`Showing ${first}–${last} of ${formatNumber(totalItems)} ${noun}`}
      </p>

      <Pagination aria-label={label} pageCount={pageCount} page={page} onPageChange={onPageChange}>
        <PaginationList className="flex items-center gap-1">
          {({ items }) => (
            <>
              <PaginationItem>
                <PaginationPrevious className={sdkButtonClass('outline', 'xs', 'gap-1 px-2')}>
                  <ChevronLeft className="size-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </PaginationPrevious>
              </PaginationItem>

              {items.map((item) => (
                <PaginationItem key={item}>
                  {typeof item === 'number' ? (
                    <PaginationLink page={item} className={pageLinkClass} />
                  ) : (
                    <PaginationEllipsis className="inline-flex h-7 w-7 items-center justify-center text-muted-foreground">
                      <Ellipsis className="size-3.5" aria-hidden="true" />
                    </PaginationEllipsis>
                  )}
                </PaginationItem>
              ))}

              <PaginationItem>
                <PaginationNext className={sdkButtonClass('outline', 'xs', 'gap-1 px-2')}>
                  <span>Next</span>
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </PaginationNext>
              </PaginationItem>
            </>
          )}
        </PaginationList>
      </Pagination>

      <JumpToPage label={jumpLabel} page={page} pageCount={pageCount} onPageChange={onPageChange} />
    </div>
  )
}
