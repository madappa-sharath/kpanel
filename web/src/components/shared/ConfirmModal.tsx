import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@ui-sdk/react/alert-dialog'
import { Button } from '@ui-sdk/react/button'
import { AlertTriangle } from 'lucide-react'
import {
  sdkButtonClass,
  sdkDialogBackdropClass,
  sdkDialogContentClass,
} from '#/components/sdk/styles'
import { cn } from '#/lib/utils'

interface ConfirmModalProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  agentConfirmText?: string
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  agentConfirmText,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onCancel()
      }}
    >
      <AlertDialogBackdrop className={sdkDialogBackdropClass} />
      <AlertDialogContent className={cn(sdkDialogContentClass, 'max-w-md')}>
        <div className="mb-4 flex items-start gap-2.5">
          {destructive && (
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
              <AlertTriangle className="size-4" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <AlertDialogTitle className="text-base font-semibold text-foreground">
              {title}
            </AlertDialogTitle>
            <AlertDialogDescription className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {description}
            </AlertDialogDescription>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <AlertDialogClose className={sdkButtonClass('outline', 'sm')}>
            {cancelLabel}
          </AlertDialogClose>
          <Button
            onClick={onConfirm}
            data-agent-confirm={
              destructive ? (agentConfirmText ?? `${title}: ${description}`) : undefined
            }
            className={sdkButtonClass(destructive ? 'destructive' : 'primary', 'sm')}
          >
            {confirmLabel}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}
