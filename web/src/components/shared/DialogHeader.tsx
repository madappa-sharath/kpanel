import type { ReactNode } from 'react'
import { DialogClose, DialogDescription, DialogTitle } from '@ui-sdk/react/dialog'
import { X } from 'lucide-react'
import { sdkButtonClass } from '#/components/sdk/styles'

/** Dialog title and description with a close button on the right. */
export function DialogHeader({
  title,
  description,
  closeLabel,
}: {
  title: ReactNode
  description: ReactNode
  closeLabel: string
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div>
        <DialogTitle className="text-base font-semibold text-foreground">{title}</DialogTitle>
        <DialogDescription className="mt-1 text-xs text-muted-foreground">
          {description}
        </DialogDescription>
      </div>
      <DialogClose aria-label={closeLabel} className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}>
        <X className="size-4" aria-hidden="true" />
      </DialogClose>
    </div>
  )
}
