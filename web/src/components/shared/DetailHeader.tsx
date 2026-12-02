import { Children, Fragment, type ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'
import { toast } from '@ui-sdk/react/toast'
import { Shield } from 'lucide-react'
import { CopyStateIcon } from '#/components/shared/CopyStateIcon'
import { Skeleton } from '#/components/ui/skeleton'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'
import { useAppStore } from '#/stores/appStore'
import { cn } from '#/lib/utils'

/** "Label value" pair inside a FactsBar. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className="text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

export const factValueClass = 'font-mono font-semibold tabular-nums text-foreground'

const factsBarClass =
  'flex min-h-9 flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg border border-border/80 bg-background/60 px-3.5 py-2 text-xs'

/** Row of Facts separated by thin dividers. */
export function FactsBar({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn(factsBarClass, className)}>
      {Children.toArray(children).map((child, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="h-3.5 w-px bg-border" aria-hidden="true" />}
          {child}
        </Fragment>
      ))}
    </div>
  )
}

/** Placeholder FactsBar; `widths` are the width classes of each placeholder. */
export function FactsBarSkeleton({ widths, className }: { widths: string[]; className?: string }) {
  return (
    <div className={cn(factsBarClass, className)}>
      {widths.map((width, i) => (
        <Skeleton key={i} className={cn('h-3.5', width)} />
      ))}
    </div>
  )
}

/**
 * Icon button that copies `value` and confirms with a toast.
 * `name` describes the value, e.g. "Group ID" → "Copy group ID".
 */
export function CopyNameButton({ value, name }: { value: string; name: string }) {
  const { copy, isCopied } = useCopyToClipboard()
  const inSentence = name.charAt(0).toLowerCase() + name.slice(1)

  async function copyValue() {
    if (await copy(value)) {
      toast.success(`${name} copied`, { description: value })
    } else {
      toast.error(`Could not copy ${inSentence}`)
    }
  }

  return (
    <Button
      aria-label={`Copy ${inSentence}`}
      onClick={copyValue}
      className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
    >
      <CopyStateIcon copied={isCopied()} />
    </Button>
  )
}

/** Shown while write mode is off; `title` says what turning it on unlocks here. */
export function EnableWritesButton({ title }: { title: string }) {
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)
  const setWriteModeEnabled = useAppStore((s) => s.setWriteModeEnabled)
  if (writeModeEnabled) return null

  return (
    <Button
      title={title}
      data-agent-confirm="Enables write mode and unlocks mutating Kafka operations for this browser tab"
      onClick={() => setWriteModeEnabled(true)}
      className={sdkButtonClass('outline', 'xs', 'gap-1.5 text-muted-foreground hover:text-foreground')}
    >
      <Shield className="size-3" aria-hidden="true" />
      Enable writes
    </Button>
  )
}

export function sectionTabClass(isActive: boolean) {
  return cn(
    'inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2 text-xs font-medium no-underline transition-colors select-none',
    isActive
      ? 'border-foreground text-foreground'
      : 'border-transparent text-muted-foreground hover:text-foreground',
    focusRing,
  )
}

export function TabCount({ count }: { count: number | undefined }) {
  if (count === undefined) return null
  return (
    <span className="ml-0.5 rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
      {count}
    </span>
  )
}

interface DetailHeaderProps {
  /** Title, status badge and copy button. */
  title: ReactNode
  actions: ReactNode
  facts: ReactNode
  nav: ReactNode
}

/** Top band of a topic or consumer group page: title row, facts bar, then section tabs. */
export function DetailHeader({ title, actions, facts, nav }: DetailHeaderProps) {
  return (
    <div className="shrink-0 min-w-0 border-b border-border bg-card/50 px-6 pt-4">
      <div className="mx-auto w-full max-w-7xl">
        <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">{title}</div>
          {actions}
        </div>
        {facts}
        {nav}
      </div>
    </div>
  )
}

export function DetailTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="min-w-0 truncate font-mono text-lg font-semibold tracking-tight text-foreground">
      {children}
    </h1>
  )
}
