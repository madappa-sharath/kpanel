import { useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Dialog, DialogBackdrop, DialogClose, DialogContent } from '@ui-sdk/react/dialog'
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
import { toast } from '@ui-sdk/react/toast'
import { LoaderCircle } from 'lucide-react'
import { DialogHeader } from '#/components/shared/DialogHeader'
import { NumberStepper } from '#/components/shared/NumberStepper'
import { useUpdateTopicPartitions } from '#/hooks/useTopics'
import {
  sdkButtonClass,
  sdkDialogBackdropClass,
  sdkDialogContentClass,
} from '#/components/sdk/styles'
import { cn } from '#/lib/utils'

interface IncreasePartitionsModalProps {
  open: boolean
  clusterId: string
  topicName: string
  currentPartitions: number
  onClose: () => void
}

export function IncreasePartitionsModal({
  open,
  clusterId,
  topicName,
  currentPartitions,
  onClose,
}: IncreasePartitionsModalProps) {
  const updatePartitions = useUpdateTopicPartitions(clusterId, topicName)
  const [targetPartitions, setTargetPartitions] = useState<number | null>(
    currentPartitions + 1,
  )
  const [error, setError] = useState<string | null>(null)

  function reset() {
    setTargetPartitions(currentPartitions + 1)
    setError(null)
    updatePartitions.reset()
  }

  function handleClose() {
    reset()
    onClose()
  }

  async function handleSubmit() {
    const next = targetPartitions ?? 0
    if (!Number.isInteger(next) || next < 1) {
      setError('Partitions must be an integer >= 1')
      return
    }
    if (next <= currentPartitions) {
      setError(
        `Target must be greater than current count (${currentPartitions})`,
      )
      return
    }

    setError(null)
    try {
      await updatePartitions.mutateAsync({ partitions: next })
      toast.success('Partition count increased', {
        description: `${topicName}: ${currentPartitions} → ${next} partitions`,
      })
      handleClose()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleClose()
      }}
    >
      <DialogBackdrop className={sdkDialogBackdropClass} />
      <DialogContent className={cn(sdkDialogContentClass, 'max-w-md')}>
        <DialogHeader
          title="Increase Partitions"
          description={
            <>
              Partition count increases are irreversible in Kafka. Current count:{' '}
              <span className="font-mono text-foreground">{currentPartitions}</span>.
            </>
          }
          closeLabel="Close increase partitions dialog"
        />

        <div className="flex flex-col gap-4">
          <Field className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-medium text-foreground">
              Target total partitions
            </FieldLabel>
            <NumberStepper
              noun="target partitions"
              min={currentPartitions + 1}
              value={targetPartitions}
              onValueChange={setTargetPartitions}
              autoFocus
            />
            <FieldDescription className="text-xs text-muted-foreground">
              Changing partition count alters key-to-partition hashing for new
              messages.
            </FieldDescription>
          </Field>

          {(error || updatePartitions.error) && (
            <p role="alert" className="text-xs text-destructive">
              {error ?? (updatePartitions.error as Error).message}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <DialogClose className={sdkButtonClass('ghost', 'sm')}>
              Cancel increase
            </DialogClose>
            <Button
              onClick={handleSubmit}
              disabled={updatePartitions.isPending}
              data-agent-confirm={`Irreversibly increases partition count of topic ${topicName} from ${currentPartitions} to ${targetPartitions ?? currentPartitions + 1}`}
              className={sdkButtonClass('primary', 'sm')}
            >
              <LoaderCircle
                data-show="pending"
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
              Apply partition increase
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
