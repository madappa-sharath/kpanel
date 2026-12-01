import { useState } from 'react'
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@ui-sdk/react/alert-dialog'
import { Button } from '@ui-sdk/react/button'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import { toast } from '@ui-sdk/react/toast'
import { AlertTriangle, LoaderCircle } from 'lucide-react'
import { useDeleteTopic } from '../../hooks/useTopics'
import {
  sdkButtonClass,
  sdkDialogBackdropClass,
  sdkDialogContentClass,
  sdkStandaloneInputClass,
} from '#/components/sdk/styles'
import { cn } from '#/lib/utils'

interface DeleteTopicModalProps {
  open: boolean
  clusterId: string
  topicName: string
  onDeleted: () => void
  onClose: () => void
}

export interface DeleteTopicDialogViewProps {
  open: boolean
  topicName: string
  isPending?: boolean
  error?: Error | null
  onConfirmDelete: () => Promise<void>
  onResetError?: () => void
  onClose: () => void
}

export function DeleteTopicDialogView({
  open,
  topicName,
  isPending = false,
  error = null,
  onConfirmDelete,
  onResetError,
  onClose,
}: DeleteTopicDialogViewProps) {
  const [confirmText, setConfirmText] = useState('')
  const [localError, setLocalError] = useState<string | null>(null)

  function reset() {
    setConfirmText('')
    setLocalError(null)
    onResetError?.()
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function handleConfirm() {
    if (confirmText !== topicName) {
      setLocalError('Type the topic name exactly to confirm deletion')
      return
    }
    setLocalError(null)
    try {
      await onConfirmDelete()
      reset()
      toast.success('Topic deleted', { description: topicName })
    } catch (err) {
      setLocalError((err as Error).message)
    }
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleClose()
      }}
    >
      <AlertDialogBackdrop className={sdkDialogBackdropClass} />
      <AlertDialogContent className={cn(sdkDialogContentClass, 'max-w-md')}>
        <div className="mb-3 flex items-start gap-2.5">
          <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
            <AlertTriangle className="size-4" aria-hidden="true" />
          </div>
          <div>
            <AlertDialogTitle className="text-base font-semibold text-foreground">
              Delete topic {topicName}?
            </AlertDialogTitle>
            <AlertDialogDescription className="mt-1 text-xs leading-relaxed text-muted-foreground">
              This permanently deletes the topic and all retained messages. Type{' '}
              <span className="font-mono font-medium text-foreground">
                {topicName}
              </span>{' '}
              below to confirm.
            </AlertDialogDescription>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <Field className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-medium text-foreground">
              Confirm topic name
            </FieldLabel>
            <Input
              value={confirmText}
              onValueChange={setConfirmText}
              placeholder={topicName}
              className={cn(sdkStandaloneInputClass, 'font-mono')}
              autoFocus
            />
          </Field>

          {(localError || error) && (
            <p role="alert" className="text-xs text-destructive">
              {localError ?? error?.message}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <AlertDialogClose className={sdkButtonClass('outline', 'sm')}>
              Cancel deletion
            </AlertDialogClose>
            <Button
              onClick={handleConfirm}
              disabled={isPending || confirmText !== topicName}
              data-agent-confirm={`Permanently deletes Kafka topic ${topicName} and all of its messages`}
              className={sdkButtonClass('destructive', 'sm')}
            >
              <LoaderCircle
                data-show="pending"
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
              Delete forever
            </Button>
          </div>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function DeleteTopicModal({
  open,
  clusterId,
  topicName,
  onDeleted,
  onClose,
}: DeleteTopicModalProps) {
  const deleteTopic = useDeleteTopic(clusterId)

  async function handleConfirmDelete() {
    await deleteTopic.mutateAsync(topicName)
    onDeleted()
  }

  return (
    <DeleteTopicDialogView
      open={open}
      topicName={topicName}
      isPending={deleteTopic.isPending}
      error={deleteTopic.error as Error | null}
      onConfirmDelete={handleConfirmDelete}
      onResetError={() => deleteTopic.reset()}
      onClose={onClose}
    />
  )
}
