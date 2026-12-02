import type { ReactNode } from 'react'
import { cn } from '#/lib/utils'

/**
 * Centered, max-width content column.
 * `page` spacing is for top-level pages, `tab` for content under a section nav.
 */
export function Page({
  spacing = 'page',
  className,
  children,
}: {
  spacing?: 'page' | 'tab'
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        'mx-auto w-full max-w-7xl',
        spacing === 'page' ? 'shrink-0 px-6 py-5' : 'p-6',
        className,
      )}
    >
      {children}
    </div>
  )
}

interface PageHeaderProps {
  title: ReactNode
  description?: ReactNode
  /** Actions shown on the right. */
  children?: ReactNode
}

/** Page title with a one-line summary and actions, separated from the content by a rule. */
export function PageHeader({ title, description, children }: PageHeaderProps) {
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </header>
  )
}
