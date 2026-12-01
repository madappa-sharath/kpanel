import { useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from '@ui-sdk/react/number-input'
import { toast } from '@ui-sdk/react/toast'
import { LoaderCircle, Minus, Plus, X } from 'lucide-react'
import { useUpdateTopicPartitions } from '../../hooks/useTopics'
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
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <DialogTitle className="text-base font-semibold text-foreground">
              Increase Partitions
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              Partition count increases are irreversible in Kafka. Current
              count: <span className="font-mono text-foreground">{currentPartitions}</span>.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Close increase partitions dialog"
            className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
          >
            <X className="size-4" aria-hidden="true" />
          </DialogClose>
        </div>

        <div className="flex flex-col gap-4">
          <Field className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-medium text-foreground">
              Target total partitions
            </FieldLabel>
            <NumberInput
              min={currentPartitions + 1}
              step={1}
              value={targetPartitions}
              onValueChange={setTargetPartitions}
            >
              <NumberInputGroup className="flex h-9 items-center overflow-hidden rounded-md border border-border bg-background focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
                <NumberInputDecrement
                  aria-label="Decrease target partitions"
                  className="inline-flex h-full w-9 items-center justify-center border-r border-border text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                >
                  <Minus className="size-3.5" aria-hidden="true" />
                </NumberInputDecrement>
                <NumberInputControl
                  autoFocus
                  className="h-full min-w-0 flex-1 bg-transparent px-3 text-center font-mono text-sm text-foreground outline-none"
                />
                <NumberInputIncrement
                  aria-label="Increase target partitions"
                  className="inline-flex h-full w-9 items-center justify-center border-l border-border text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                </NumberInputIncrement>
              </NumberInputGroup>
            </NumberInput>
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
