import type { ReactNode } from 'react'
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@ui-sdk/react/drawer'
import { X, type LucideIcon } from 'lucide-react'
import { CopyNameButton } from '#/components/shared/DetailHeader'
import { Skeleton } from '#/components/ui/skeleton'
import {
  sdkButtonClass,
  sdkDrawerBackdropClass,
  sdkDrawerContentRightClass,
} from '#/components/sdk/styles'
import { cn } from '#/lib/utils'

/** Small labelled value tile in the drawer's summary grid. */
export function DrawerStat({
  label,
  children,
  valueClassName = 'font-mono text-base font-semibold tabular-nums text-foreground',
}: {
  label: string
  children: ReactNode
  valueClassName?: string
}) {
  return (
    <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={cn('mt-0.5', valueClassName)}>{children}</div>
    </div>
  )
}

export function DrawerSection({
  icon: Icon,
  title,
  aside,
  children,
}: {
  icon: LucideIcon
  title: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <div>
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          <Icon className="size-3.5" aria-hidden="true" />
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </div>
  )
}

/** Bordered list box; shows `empty` instead when there are no rows. */
export function DrawerList({ empty, children }: { empty?: string; children: ReactNode[] }) {
  if (children.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
        {empty}
      </p>
    )
  }
  return (
    <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background/50">
      {children}
    </div>
  )
}

export function DrawerListRow({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-between gap-3 px-3 py-2 text-xs">{children}</div>
}

export function DrawerBodySkeleton({ titleWidth }: { titleWidth: string }) {
  return (
    <div className="flex flex-col gap-3">
      <Skeleton className={cn('h-4', titleWidth)} />
      <Skeleton className="h-16 w-full rounded-lg" />
      <Skeleton className="h-24 w-full rounded-lg" />
    </div>
  )
}

interface QuickDrawerProps {
  open: boolean
  onClose: () => void
  title: string
  badge?: ReactNode
  description: string
  /** Value for the copy button, with what it is, e.g. "Topic name". */
  copy?: { value: string; name: string }
  closeLabel: string
  /** Summary tiles above the body. */
  stats?: ReactNode
  children: ReactNode
  footer?: ReactNode
}

/** Right-side drawer for previewing a row without leaving the list. */
export function QuickDrawer({
  open,
  onClose,
  title,
  badge,
  description,
  copy,
  closeLabel,
  stats,
  children,
  footer,
}: QuickDrawerProps) {
  return (
    <Drawer
      side="right"
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DrawerBackdrop className={sdkDrawerBackdropClass} />
      <DrawerContent className={sdkDrawerContentRightClass}>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <DrawerTitle className="truncate font-mono text-base font-semibold text-foreground">
                {title}
              </DrawerTitle>
              {badge}
            </div>
            <DrawerDescription className="mt-1 text-xs text-muted-foreground">
              {description}
            </DrawerDescription>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {copy && <CopyNameButton value={copy.value} name={copy.name} />}
            <DrawerClose aria-label={closeLabel} className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}>
              <X className="size-4" aria-hidden="true" />
            </DrawerClose>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {stats && <div className="mb-5 grid grid-cols-2 gap-2.5">{stats}</div>}
          {children}
        </div>

        {footer && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-muted/25 px-5 py-3.5">
            {footer}
          </div>
        )}
      </DrawerContent>
    </Drawer>
  )
}
