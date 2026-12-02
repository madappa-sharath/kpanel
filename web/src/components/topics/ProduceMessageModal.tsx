import { useMemo, useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Dialog, DialogBackdrop, DialogClose, DialogContent } from '@ui-sdk/react/dialog'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import { Textarea } from '@ui-sdk/react/textarea'
import { toast } from '@ui-sdk/react/toast'
import {
  AlignLeft,
  CheckCircle2,
  Code2,
  LoaderCircle,
  Plus,
  Send,
  Trash2,
  Wand2,
} from 'lucide-react'
import { DialogHeader } from '#/components/shared/DialogHeader'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { OptionSelect } from '#/components/shared/OptionSelect'
import {
  sdkButtonClass,
  sdkDialogBackdropClass,
  sdkDialogContentClass,
  sdkStandaloneInputClass,
} from '#/components/sdk/styles'
import { useProduceMessage } from '#/hooks/useTopics'
import { cn } from '#/lib/utils'
import type { ProduceMessageHeader, ProduceMessageResponse } from '#/types/topic'

type ValueFormat = 'text' | 'json'

interface HeaderRow {
  id: number
  key: string
  value: string
}

function HeadersEditor({
  rows,
  onChange,
}: {
  rows: HeaderRow[]
  onChange: (rows: HeaderRow[]) => void
}) {
  const inputClass = cn(sdkStandaloneInputClass, 'h-8 font-mono text-xs')

  function update(id: number, patch: Partial<HeaderRow>) {
    onChange(rows.map((row) => (row.id === id ? { ...row, ...patch } : row)))
  }

  function add() {
    const id = Math.max(0, ...rows.map((row) => row.id)) + 1
    onChange([...rows, { id, key: '', value: '' }])
  }

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-foreground">Headers</span>
        <Button onClick={add} className={sdkButtonClass('outline', 'xs')}>
          <Plus className="size-3.5" aria-hidden="true" />
          Add header
        </Button>
      </div>

      {rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
          No headers attached
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {rows.map((row, i) => (
            <div key={row.id} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2rem] gap-2">
              <Input
                aria-label={`Header ${i + 1} key`}
                value={row.key}
                onValueChange={(key) => update(row.id, { key })}
                placeholder="Header key"
                className={inputClass}
              />
              <Input
                aria-label={`Header ${i + 1} value`}
                value={row.value}
                onValueChange={(value) => update(row.id, { value })}
                placeholder="Header value"
                className={inputClass}
              />
              <Button
                aria-label={`Remove header ${i + 1}`}
                onClick={() => onChange(rows.filter((r) => r.id !== row.id))}
                className={sdkButtonClass('ghost', 'xs', 'size-8 p-0 hover:text-destructive')}
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function ProducedNotice({ result }: { result: ProduceMessageResponse }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-emerald-600/35 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
      <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div>
        Produced to partition <span className="font-mono font-semibold">{result.partition}</span>{' '}
        at offset <span className="font-mono font-semibold">{result.offset}</span>
        <div className="mt-0.5 opacity-80">{new Date(result.timestamp).toLocaleString()}</div>
      </div>
    </div>
  )
}

/** Header rows with a key; rows left completely blank are ignored. */
function toRequestHeaders(rows: HeaderRow[]): ProduceMessageHeader[] | { error: string } {
  const headers = rows
    .map((row) => ({ key: row.key.trim(), value: row.value }))
    .filter((header) => header.key !== '' || header.value !== '')
  if (headers.some((header) => header.key === '')) return { error: 'Header key is required' }
  return headers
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
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ProduceMessageResponse | null>(null)

  const partitionOptions = useMemo(
    () => [
      { value: 'auto', label: 'Auto' },
      ...[...partitions].sort((a, b) => a - b).map((p) => ({ value: String(p), label: `Partition ${p}` })),
    ],
    [partitions],
  )

  function reset() {
    setKey('')
    setValue('')
    setFormat('text')
    setPartition('auto')
    setHeaders([])
    setError(null)
    setResult(null)
    produceMessage.reset()
  }

  function handleClose() {
    reset()
    onClose()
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

    const requestHeaders = toRequestHeaders(headers)
    if ('error' in requestHeaders) {
      setError(requestHeaders.error)
      return
    }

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
        <DialogHeader
          title="Produce Message"
          description={
            <>
              Send a single Kafka record to{' '}
              <span className="font-mono text-foreground">{topicName}</span>.
            </>
          }
          closeLabel="Close produce message dialog"
        />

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
              <OptionSelect
                label="Target partition"
                options={partitionOptions}
                value={partition}
                onValueChange={setPartition}
                disabled={partitions.length === 0}
                className="h-9 w-full"
              />
            </Field>
          </div>

          <Field className="flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FieldLabel className="text-xs font-medium text-foreground">
                Message payload
              </FieldLabel>
              <div className="flex items-center gap-1.5">
                <FilterTabs
                  label="Payload format"
                  value={format}
                  onValueChange={setFormat}
                  options={[
                    {
                      value: 'text',
                      label: (
                        <>
                          <AlignLeft className="size-3" aria-hidden="true" />
                          Text
                        </>
                      ),
                    },
                    {
                      value: 'json',
                      label: (
                        <>
                          <Code2 className="size-3" aria-hidden="true" />
                          JSON
                        </>
                      ),
                    },
                  ]}
                />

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

          <HeadersEditor rows={headers} onChange={setHeaders} />

          {(error || produceMessage.error) && (
            <p role="alert" className="text-xs text-destructive">
              {error ?? (produceMessage.error as Error).message}
            </p>
          )}

          {result && <ProducedNotice result={result} />}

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
