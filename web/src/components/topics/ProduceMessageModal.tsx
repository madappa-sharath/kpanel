import { useMemo, useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import { Textarea } from '@ui-sdk/react/textarea'
import { toast } from '@ui-sdk/react/toast'
import {
  AlignLeft,
  Check,
  CheckCircle2,
  ChevronDown,
  Code2,
  LoaderCircle,
  Plus,
  Send,
  Trash2,
  Wand2,
  X,
} from 'lucide-react'
import { useProduceMessage } from '../../hooks/useTopics'
import {
  sdkButtonClass,
  sdkDialogBackdropClass,
  sdkDialogContentClass,
  sdkSegmentedClass,
  sdkSegmentedIndicatorClass,
  sdkSegmentedItemClass,
  sdkSelectContentClass,
  sdkSelectItemClass,
  sdkSelectTriggerClass,
  sdkStandaloneInputClass,
} from '#/components/sdk/styles'
import { cn } from '#/lib/utils'
import type {
  ProduceMessageHeader,
  ProduceMessageResponse,
} from '../../types/topic'

type ValueFormat = 'text' | 'json'

interface HeaderRow {
  id: number
  key: string
  value: string
}

interface ProduceMessageModalProps {
  open: boolean
  clusterId: string
  topicName: string
  partitions: number[]
  onClose: () => void
}

export function ProduceMessageModal({
  open,
  clusterId,
  topicName,
  partitions,
  onClose,
}: ProduceMessageModalProps) {
  const produceMessage = useProduceMessage(clusterId, topicName)
  const [key, setKey] = useState('')
  const [value, setValue] = useState('')
  const [format, setFormat] = useState<ValueFormat>('text')
  const [partition, setPartition] = useState('auto')
  const [headers, setHeaders] = useState<HeaderRow[]>([])
  const [nextHeaderId, setNextHeaderId] = useState(1)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProduceMessageResponse | null>(null)

  const partitionItems = useMemo(() => {
    const sorted = [...partitions].sort((a, b) => a - b)
    return [
      { value: 'auto', label: 'Auto' },
      ...sorted.map((p) => ({ value: String(p), label: `Partition ${p}` })),
    ]
  }, [partitions])

  function reset() {
    setKey('')
    setValue('')
    setFormat('text')
    setPartition('auto')
    setHeaders([])
    setNextHeaderId(1)
    setError(null)
    setResult(null)
    produceMessage.reset()
  }

  function handleClose() {
    reset()
    onClose()
  }

  function updateHeader(id: number, field: 'key' | 'value', next: string) {
    setHeaders((rows) =>
      rows.map((row) => (row.id === id ? { ...row, [field]: next } : row)),
    )
  }

  function addHeader() {
    setHeaders((rows) => [...rows, { id: nextHeaderId, key: '', value: '' }])
    setNextHeaderId((id) => id + 1)
  }

  function removeHeader(id: number) {
    setHeaders((rows) => rows.filter((row) => row.id !== id))
  }

  function parseValueJSON(): { ok: true; value: unknown } | { ok: false } {
    if (!value.trim()) {
      setError('JSON value is empty')
      return { ok: false }
    }
    try {
      setError(null)
      return { ok: true, value: JSON.parse(value) as unknown }
    } catch (err) {
      setError(`Invalid JSON: ${(err as Error).message}`)
      return { ok: false }
    }
  }

  function formatJSON() {
    const parsed = parseValueJSON()
    if (parsed.ok) setValue(JSON.stringify(parsed.value, null, 2))
  }

  function minifyJSON() {
    const parsed = parseValueJSON()
    if (parsed.ok) setValue(JSON.stringify(parsed.value))
  }

  function buildHeaders(): ProduceMessageHeader[] | null {
    const rows = headers
      .map((header) => ({ key: header.key.trim(), value: header.value }))
      .filter((header) => header.key !== '' || header.value !== '')

    if (rows.some((header) => header.key === '')) {
      setError('Header key is required')
      return null
    }
    return rows
  }

  async function handleSubmit() {
    setError(null)
    setResult(null)

    if (format === 'json' && value.trim() !== '') {
      try {
        JSON.parse(value)
      } catch (err) {
        setError(`Invalid JSON: ${(err as Error).message}`)
        return
      }
    }

    const requestHeaders = buildHeaders()
    if (requestHeaders === null) return

    try {
      const produced = await produceMessage.mutateAsync({
        ...(key.trim() ? { key } : {}),
        value,
        ...(requestHeaders.length > 0 ? { headers: requestHeaders } : {}),
        ...(partition === 'auto' ? {} : { partition: Number(partition) }),
      })
      setResult(produced)
      toast.success('Message produced', {
        description: `${topicName} partition ${produced.partition} @ offset ${produced.offset}`,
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
      <DialogContent
        className={cn(sdkDialogContentClass, 'w-[min(46rem,calc(100vw-2rem))]')}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <DialogTitle className="text-base font-semibold text-foreground">
              Produce Message
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              Send a single Kafka record to{' '}
              <span className="font-mono text-foreground">{topicName}</span>.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Close produce message dialog"
            className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
          >
            <X className="size-4" aria-hidden="true" />
          </DialogClose>
        </div>

        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_11rem]">
            <Field className="flex flex-col gap-1.5">
              <FieldLabel className="text-xs font-medium text-foreground">
                Message key
              </FieldLabel>
              <Input
                value={key}
                onValueChange={setKey}
                placeholder="Optional message key"
                className={cn(sdkStandaloneInputClass, 'font-mono')}
                autoFocus
              />
            </Field>

            <Field className="flex flex-col gap-1.5">
              <FieldLabel className="text-xs font-medium text-foreground">
                Target partition
              </FieldLabel>
              <Select
                items={partitionItems}
                value={partition}
                onValueChange={(next) => setPartition(next ?? 'auto')}
                disabled={partitions.length === 0}
              >
                <SelectTrigger className={cn(sdkSelectTriggerClass, 'h-9 w-full')}>
                  <SelectValue />
                  <ChevronDown
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </SelectTrigger>
                <SelectContent sideOffset={4} className={sdkSelectContentClass}>
                  {partitionItems.map((item) => (
                    <SelectItem
                      key={item.value}
                      value={item.value}
                      className={sdkSelectItemClass}
                    >
                      {item.label}
                      <SelectItemIndicator>
                        <Check className="size-3.5" aria-hidden="true" />
                      </SelectItemIndicator>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FieldLabel className="text-xs font-medium text-foreground">
                Message payload
              </FieldLabel>
              <div className="flex items-center gap-1.5">
                <SegmentedControl
                  aria-label="Payload format"
                  value={format}
                  onValueChange={(next) => {
                    if (next) setFormat(next as ValueFormat)
                  }}
                  className={sdkSegmentedClass}
                >
                  <SegmentedControlIndicator
                    className={sdkSegmentedIndicatorClass}
                  />
                  <SegmentedControlItem
                    value="text"
                    className={sdkSegmentedItemClass}
                  >
                    <AlignLeft className="size-3" aria-hidden="true" />
                    Text
                  </SegmentedControlItem>
                  <SegmentedControlItem
                    value="json"
                    className={sdkSegmentedItemClass}
                  >
                    <Code2 className="size-3" aria-hidden="true" />
                    JSON
                  </SegmentedControlItem>
                </SegmentedControl>

                {format === 'json' && (
                  <>
                    <Button
                      onClick={formatJSON}
                      className={sdkButtonClass('outline', 'xs')}
                    >
                      <Wand2 className="size-3" aria-hidden="true" />
                      Format JSON
                    </Button>
                    <Button
                      onClick={minifyJSON}
                      className={sdkButtonClass('outline', 'xs')}
                    >
                      Minify JSON
                    </Button>
                  </>
                )}
              </div>
            </div>
            <Textarea
              value={value}
              onValueChange={setValue}
              placeholder={
                format === 'json'
                  ? '{\n  "event": "created"\n}'
                  : 'Message payload'
              }
              className="min-h-48 w-full rounded-md border border-border bg-background px-3 py-2 font-mono text-xs text-foreground shadow-2xs placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
            />
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-foreground">
                Headers
              </span>
              <Button
                onClick={addHeader}
                className={sdkButtonClass('outline', 'xs')}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Add header
              </Button>
            </div>

            {headers.length > 0 ? (
              <div className="flex flex-col gap-2">
                {headers.map((header, idx) => (
                  <div
                    key={header.id}
                    className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem] gap-2"
                  >
                    <Input
                      aria-label={`Header ${idx + 1} key`}
                      value={header.key}
                      onValueChange={(next) =>
                        updateHeader(header.id, 'key', next)
                      }
                      placeholder="Header key"
                      className={cn(sdkStandaloneInputClass, 'h-8 font-mono text-xs')}
                    />
                    <Input
                      aria-label={`Header ${idx + 1} value`}
                      value={header.value}
                      onValueChange={(next) =>
                        updateHeader(header.id, 'value', next)
                      }
                      placeholder="Header value"
                      className={cn(sdkStandaloneInputClass, 'h-8 font-mono text-xs')}
                    />
                    <Button
                      aria-label={`Remove header ${idx + 1}`}
                      onClick={() => removeHeader(header.id)}
                      className={sdkButtonClass(
                        'ghost',
                        'xs',
                        'size-8 p-0 hover:text-destructive',
                      )}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                No headers attached
              </div>
            )}
          </div>

          {(error || produceMessage.error) && (
            <p role="alert" className="text-xs text-destructive">
              {error ?? (produceMessage.error as Error).message}
            </p>
          )}

          {result && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-600/35 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              <div>
                Produced to partition{' '}
                <span className="font-mono font-semibold">
                  {result.partition}
                </span>{' '}
                at offset{' '}
                <span className="font-mono font-semibold">{result.offset}</span>
                <div className="mt-0.5 opacity-80">
                  {new Date(result.timestamp).toLocaleString()}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <DialogClose className={sdkButtonClass('ghost', 'sm')}>
              Close composer
            </DialogClose>
            <Button
              onClick={handleSubmit}
              disabled={produceMessage.isPending}
              data-agent-confirm={`Produces a message to Kafka topic ${topicName}`}
              className={sdkButtonClass('primary', 'sm')}
            >
              <Send data-show="idle" className="size-3.5" aria-hidden="true" />
              <LoaderCircle
                data-show="pending"
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
              Send message
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
