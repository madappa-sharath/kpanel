import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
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
import { Input } from '@ui-sdk/react/input'
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from '@ui-sdk/react/number-input'
import { toast } from '@ui-sdk/react/toast'
import { LoaderCircle, Minus, Plus, X } from 'lucide-react'
import { useCreateTopic } from '../../hooks/useTopics'
import { useBrokers } from '../../hooks/useBrokers'
import {
  sdkButtonClass,
  sdkDialogBackdropClass,
  sdkDialogContentClass,
  sdkStandaloneInputClass,
} from '#/components/sdk/styles'
import { cn } from '#/lib/utils'

interface CreateTopicModalProps {
  clusterId: string
  open: boolean
  onClose: () => void
}

export function CreateTopicModal({
  clusterId,
  open,
  onClose,
}: CreateTopicModalProps) {
  const navigate = useNavigate()
  const createTopic = useCreateTopic(clusterId)
  const { data: brokers = [] } = useBrokers(clusterId)
  const [name, setName] = useState('')
  const [partitions, setPartitions] = useState<number | null>(3)
  const [replicationFactor, setReplicationFactor] = useState<number | null>(1)
  const [error, setError] = useState<string | null>(null)
  const brokerCount = brokers.length

  function resetForm() {
    setName('')
    setPartitions(3)
    setReplicationFactor(1)
    setError(null)
    createTopic.reset()
  }

  function handleClose() {
    resetForm()
    onClose()
  }

  async function handleSubmit() {
    const trimmedName = name.trim()
    const partitionsValue = partitions ?? 0
    const replicationValue = replicationFactor ?? 0

    if (!trimmedName) {
      setError('Topic name is required')
      return
    }
    if (!Number.isInteger(partitionsValue) || partitionsValue < 1) {
      setError('Partitions must be an integer >= 1')
      return
    }
    if (!Number.isInteger(replicationValue) || replicationValue < 1) {
      setError('Replication factor must be an integer >= 1')
      return
    }
    if (brokerCount > 0 && replicationValue > brokerCount) {
      setError(`Replication factor cannot exceed broker count (${brokerCount})`)
      return
    }

    setError(null)
    try {
      await createTopic.mutateAsync({
        name: trimmedName,
        partitions: partitionsValue,
        replication_factor: replicationValue,
      })
      toast.success('Topic created', {
        description: `${trimmedName} (${partitionsValue}p, RF ${replicationValue})`,
      })
      handleClose()
      navigate({
        to: '/clusters/$clusterId/topics/$topicName',
        params: { clusterId, topicName: trimmedName },
      })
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
              Create Topic
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              Create a new Kafka topic with explicit partition and replication
              settings.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Close create topic dialog"
            className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
          >
            <X className="size-4" aria-hidden="true" />
          </DialogClose>
        </div>

        <div className="flex flex-col gap-4">
          <Field className="flex flex-col gap-1.5">
            <FieldLabel className="text-xs font-medium text-foreground">
              Topic name
            </FieldLabel>
            <Input
              value={name}
              onValueChange={setName}
              placeholder="e.g. orders-events"
              className={cn(sdkStandaloneInputClass, 'font-mono')}
              autoFocus
            />
          </Field>

          <div className="grid grid-cols-2 gap-3">
            <Field className="flex flex-col gap-1.5">
              <FieldLabel className="text-xs font-medium text-foreground">
                Partitions
              </FieldLabel>
              <NumberInput
                min={1}
                step={1}
                value={partitions}
                onValueChange={setPartitions}
              >
                <NumberInputGroup className="flex h-9 items-center overflow-hidden rounded-md border border-border bg-background focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
                  <NumberInputDecrement
                    aria-label="Decrease partitions"
                    className="inline-flex h-full w-8 items-center justify-center border-r border-border text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    <Minus className="size-3.5" aria-hidden="true" />
                  </NumberInputDecrement>
                  <NumberInputControl className="h-full min-w-0 flex-1 bg-transparent px-2 text-center font-mono text-sm text-foreground outline-none" />
                  <NumberInputIncrement
                    aria-label="Increase partitions"
                    className="inline-flex h-full w-8 items-center justify-center border-l border-border text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                  </NumberInputIncrement>
                </NumberInputGroup>
              </NumberInput>
            </Field>

            <Field className="flex flex-col gap-1.5">
              <FieldLabel className="text-xs font-medium text-foreground">
                Replication factor
              </FieldLabel>
              <NumberInput
                min={1}
                max={brokerCount > 0 ? brokerCount : undefined}
                step={1}
                value={replicationFactor}
                onValueChange={setReplicationFactor}
              >
                <NumberInputGroup className="flex h-9 items-center overflow-hidden rounded-md border border-border bg-background focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
                  <NumberInputDecrement
                    aria-label="Decrease replication factor"
                    className="inline-flex h-full w-8 items-center justify-center border-r border-border text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    <Minus className="size-3.5" aria-hidden="true" />
                  </NumberInputDecrement>
                  <NumberInputControl className="h-full min-w-0 flex-1 bg-transparent px-2 text-center font-mono text-sm text-foreground outline-none" />
                  <NumberInputIncrement
                    aria-label="Increase replication factor"
                    className="inline-flex h-full w-8 items-center justify-center border-l border-border text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                  </NumberInputIncrement>
                </NumberInputGroup>
              </NumberInput>
              {brokerCount > 0 && (
                <FieldDescription className="text-[11px] text-muted-foreground">
                  Available brokers: {brokerCount}
                </FieldDescription>
              )}
            </Field>
          </div>

          {(error || createTopic.error) && (
            <p role="alert" className="text-xs text-destructive">
              {error ?? (createTopic.error as Error).message}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <DialogClose className={sdkButtonClass('ghost', 'sm')}>
              Cancel creation
            </DialogClose>
            <Button
              onClick={handleSubmit}
              disabled={createTopic.isPending}
              data-agent-confirm={`Creates Kafka topic ${name.trim() || '(unnamed)'} on this cluster`}
              className={sdkButtonClass('primary', 'sm')}
            >
              <LoaderCircle
                data-show="pending"
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
              Create new topic
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
