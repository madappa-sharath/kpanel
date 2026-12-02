import type { ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'
import { LoaderCircle, RefreshCw } from 'lucide-react'
import { sdkButtonClass } from '#/components/sdk/styles'

/** Refresh icon that swaps to a spinner while the surrounding button is pending. */
export function RefreshIcon() {
  return (
    <>
      <RefreshCw data-show="idle" className="size-3.5" aria-hidden="true" />
      <LoaderCircle data-show="pending" className="size-3.5 animate-spin" aria-hidden="true" />
    </>
  )
}

interface RefreshButtonProps {
  /** Returning a promise keeps the button pending until it settles. */
  onRefresh: () => Promise<unknown> | void
  /** Announced to screen readers while pending. */
  pendingAnnouncement: string
  children: ReactNode
}

export function RefreshButton({ onRefresh, pendingAnnouncement, children }: RefreshButtonProps) {
  return (
    <Button
      onClick={() => onRefresh()}
      pendingAnnouncement={pendingAnnouncement}
      className={sdkButtonClass('outline', 'sm')}
    >
      <RefreshIcon />
      {children}
    </Button>
  )
}
