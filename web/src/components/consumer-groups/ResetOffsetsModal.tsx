import { useMemo, useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Checkbox, CheckboxIndicator } from '@ui-sdk/react/checkbox'
import { Dialog, DialogBackdrop, DialogClose, DialogContent } from '@ui-sdk/react/dialog'
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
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
import { toast } from '@ui-sdk/react/toast'
import { AlertTriangle, Check, CheckCircle2, ChevronDown, LoaderCircle } from 'lucide-react'
import { DialogHeader } from '#/components/shared/DialogHeader'
import { NumberStepper } from '#/components/shared/NumberStepper'
import { useConsumerGroup, useResetOffsets } from '#/hooks/useConsumerGroups'
import type {
  GroupDetail,
  GroupOffset,
  ResetOffsetsDiff,
  ResetOffsetsRequest,
  ResetOffsetsResult,
} from '#/types/consumer'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '#/components/ui/table'
import {
  sdkButtonClass,
  sdkCheckboxClass,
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
import { cn, formatNumber, pluralize } from '#/lib/utils'

interface ResetOffsetsModalProps {
  open: boolean
  clusterId: string
  groupId: string
  onClose: () => void
}

type Strategy = 'earliest' | 'latest' | 'timestamp' | 'offset'
type Step = 'configure' | 'preview' | 'done'

const STRATEGIES: { value: Strategy; label: string }[] = [
  { value: 'earliest', label: 'Earliest' },
  { value: 'latest', label: 'Latest' },
  { value: 'timestamp', label: 'Timestamp' },
  { value: 'offset', label: 'Exact offset' },
]

const labelClass = 'text-xs font-medium text-foreground'

/** Formats epoch milliseconds for an `<input type="datetime-local">` in local time. */
function toDatetimeLocal(ms: number): string {
  const date = new Date(ms)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

function ErrorText({ message }: { message: string | null | undefined }) {
  if (!message) return null
  return (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  )
}

function ActiveMembersWarning({
  count,
  force,
  onForceChange,
}: {
  count: number
  force: boolean
  onForceChange: (force: boolean) => void
}) {
  return (
    <div className="mb-4 rounded-lg border border-destructive/35 bg-destructive/10 p-3 text-xs text-destructive">
      <div className="flex items-center gap-1.5 font-semibold">
        <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
        {count} active {pluralize(count, 'member')} — stop consumers first
      </div>
      <p className="mt-1 leading-relaxed text-destructive/85">
        Running consumers can re-commit their own offsets within seconds and overwrite this reset.
      </p>
      <Field className="mt-2.5 flex flex-row items-center gap-2 text-foreground">
        <Checkbox
          checked={force}
          onCheckedChange={(checked) => onForceChange(checked === true)}
          className={sdkCheckboxClass}
        >
          <CheckboxIndicator>
            <Check className="size-3" aria-hidden="true" />
          </CheckboxIndicator>
        </Checkbox>
        <FieldLabel className="cursor-pointer text-xs font-medium text-foreground select-none">
          Allow reset with active members
        </FieldLabel>
      </Field>
    </div>
  )
}

/** Paired date picker and epoch-ms input that keep each other in sync. */
function TimestampInputs({
  timestampMs,
  onTimestampChange,
}: {
  timestampMs: string
  onTimestampChange: (ms: string) => void
}) {
  const [datetimeLocal, setDatetimeLocal] = useState(() =>
    timestampMs && !Number.isNaN(Number(timestampMs)) ? toDatetimeLocal(Number(timestampMs)) : '',
  )

  return (
    <div className="flex flex-col gap-3">
      <Field className="flex flex-col gap-1.5">
        <FieldLabel className={labelClass}>Date and time</FieldLabel>
        <Input
          type="datetime-local"
          value={datetimeLocal}
          onValueChange={(value) => {
            setDatetimeLocal(value)
            onTimestampChange(value ? String(new Date(value).getTime()) : '')
          }}
          className={sdkStandaloneInputClass}
        />
      </Field>

      <Field className="flex flex-col gap-1.5">
        <FieldLabel className={labelClass}>Unix timestamp (ms)</FieldLabel>
        <Input
          type="number"
          value={timestampMs}
          onValueChange={(value) => {
            onTimestampChange(value)
            const valid = value && !Number.isNaN(Number(value))
            setDatetimeLocal(valid ? toDatetimeLocal(Number(value)) : '')
          }}
          placeholder="e.g. 1700000000000"
          className={cn(sdkStandaloneInputClass, 'font-mono')}
        />
        <FieldDescription className="text-xs text-muted-foreground">
          Auto-synced with the date and time field above.
        </FieldDescription>
      </Field>
    </div>
  )
}

function ExactOffsetInputs({
  offset,
  onOffsetChange,
  topic,
  offsets,
}: {
  offset: number | null
  onOffsetChange: (offset: number | null) => void
  topic: string | null
  offsets: GroupOffset[]
}) {
  return (
    <div className="flex flex-col gap-3">
      <Field className="flex flex-col gap-1.5">
        <FieldLabel className={labelClass}>Exact offset</FieldLabel>
        <NumberStepper
          noun="offset"
          min={0}
          value={offset}
          onValueChange={onOffsetChange}
          placeholder="e.g. 12345"
          variant="wide"
        />
        <FieldDescription className="text-xs text-muted-foreground">
          Applied to every partition of the selected topic. Use Timestamp to seek partitions to a
          shared point in time.
        </FieldDescription>
      </Field>

      <OffsetExceedsLogEndWarning offsets={offsets} topic={topic ?? ''} exactOffset={offset} />
      <OffsetReferenceTable offsets={offsets} topic={topic ?? ''} />
    </div>
  )
}

function PreviewSummary({ preview, topic }: { preview: ResetOffsetsResult; topic: string | null }) {
  return (
    <>
      {preview.active_members > 0 && (
        <div className="rounded-lg border border-amber-600/35 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          {preview.active_members} active {pluralize(preview.active_members, 'member')} — running
          consumers may overwrite this reset within seconds.
        </div>
      )}

      {preview.diff.length === 0 ? (
        <div className="rounded-lg border border-border bg-muted/50 px-3.5 py-3 text-xs text-muted-foreground">
          All partitions are already at the requested position — no change needed.
        </div>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {preview.diff.length} {pluralize(preview.diff.length, 'partition')} will change on{' '}
            <span className="font-mono text-foreground">{topic}</span>:
          </p>
          <DiffTable diff={preview.diff} />
        </>
      )}
    </>
  )
}

function DoneMessage() {
  return (
    <div className="flex flex-col items-center py-4 text-center">
      <CheckCircle2 className="mb-2 size-8 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
      <p className="text-sm font-semibold text-foreground">Offsets reset successfully</p>
      <p className="mt-1 mb-4 text-xs text-muted-foreground">
        Consumers will resume reading from the updated offsets.
      </p>
      <DialogClose className={sdkButtonClass('primary', 'sm')}>Done</DialogClose>
    </div>
  )
}

function PendingSpinner() {
  return <LoaderCircle data-show="pending" className="size-3.5 animate-spin" aria-hidden="true" />
}

export interface ResetOffsetsDialogViewProps {
  open: boolean
  groupId: string
  group?: GroupDetail
  isPending?: boolean
  error?: Error | null
  onSubmitReset: (body: ResetOffsetsRequest) => Promise<ResetOffsetsResult>
  onResetMutation?: () => void
  onClose: () => void
}

/**
 * Three steps: pick a topic and strategy, preview the per-partition diff (a dry run),
 * then apply. Closing the dialog clears everything.
 */
export function ResetOffsetsDialogView({
  open,
  groupId,
  group,
  isPending = false,
  error = null,
  onSubmitReset,
  onResetMutation,
  onClose,
}: ResetOffsetsDialogViewProps) {
  const [step, setStep] = useState<Step>('configure')
  const [topic, setTopic] = useState<string | null>(null)
  const [strategy, setStrategy] = useState<Strategy>('latest')
  const [timestampMs, setTimestampMs] = useState('')
  const [exactOffset, setExactOffset] = useState<number | null>(null)
  const [force, setForce] = useState(false)
  const [preview, setPreview] = useState<ResetOffsetsResult | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)

  const offsets = group?.offsets ?? []
  const topics = useMemo(
    () => Array.from(new Set((group?.offsets ?? []).map((o) => o.topic))).sort(),
    [group],
  )
  const activeMembers = group?.members.length ?? 0
  const errorMessage = localError ?? error?.message

  const missingStrategyInput =
    (strategy === 'timestamp' && (!timestampMs.trim() || Number.isNaN(Number(timestampMs)))) ||
    (strategy === 'offset' && (exactOffset === null || exactOffset < 0))
  const canPreview =
    !isPending && topic !== null && !missingStrategyInput && (activeMembers === 0 || force)

  function backToConfigure() {
    setStep('configure')
    setPreview(null)
    setLocalError(null)
    onResetMutation?.()
  }

  function close() {
    backToConfigure()
    setTopic(null)
    setStrategy('latest')
    setTimestampMs('')
    setExactOffset(null)
    setForce(false)
    onClose()
  }

  function requestBody(dryRun: boolean): ResetOffsetsRequest {
    return {
      scope: 'topic',
      strategy,
      dry_run: dryRun,
      force,
      ...(topic ? { topic } : {}),
      ...(strategy === 'timestamp' && timestampMs ? { timestamp_ms: Number(timestampMs) } : {}),
      ...(strategy === 'offset' && exactOffset !== null ? { offset: exactOffset } : {}),
    }
  }

  async function showPreview() {
    setLocalError(null)
    try {
      setPreview(await onSubmitReset(requestBody(true)))
      setStep('preview')
    } catch (err) {
      setLocalError((err as Error).message)
    }
  }

  async function applyReset() {
    setLocalError(null)
    try {
      await onSubmitReset(requestBody(false))
      setStep('done')
      toast.success('Offsets reset', { description: `${groupId} updated on ${topic}` })
    } catch (err) {
      setLocalError((err as Error).message)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) close()
      }}
    >
      <DialogBackdrop className={sdkDialogBackdropClass} />
      <DialogContent className={sdkDialogContentClass}>
        <DialogHeader
          title={
            <>
              Reset Offsets — <span className="font-mono">{groupId}</span>
            </>
          }
          description="Moves committed offsets so consumers resume from the new position."
          closeLabel="Close reset offsets dialog"
        />

        {step === 'configure' && (
          <>
            {activeMembers > 0 && (
              <ActiveMembersWarning count={activeMembers} force={force} onForceChange={setForce} />
            )}
            <div className="flex flex-col gap-4">
              <Field className="flex flex-col gap-1.5">
                <FieldLabel className={labelClass}>Target topic</FieldLabel>
                <Select items={topics} value={topic} onValueChange={setTopic} placeholder="Select topic…">
                  <SelectTrigger className={cn(sdkSelectTriggerClass, 'h-9 w-full font-mono text-xs')}>
                    <SelectValue />
                    <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  </SelectTrigger>
                  <SelectContent sideOffset={4} className={sdkSelectContentClass}>
                    {topics.map((t) => (
                      <SelectItem key={t} value={t} className={cn(sdkSelectItemClass, 'font-mono')}>
                        <span className="truncate">{t}</span>
                        <SelectItemIndicator>
                          <Check className="size-3.5" aria-hidden="true" />
                        </SelectItemIndicator>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <Field className="flex flex-col gap-1.5">
                <FieldLabel className={labelClass}>Reset strategy</FieldLabel>
                <SegmentedControl
                  value={strategy}
                  onValueChange={(next) => {
                    if (next) setStrategy(next as Strategy)
                  }}
                  className={cn(sdkSegmentedClass, 'w-full justify-between')}
                >
                  <SegmentedControlIndicator className={sdkSegmentedIndicatorClass} />
                  {STRATEGIES.map((s) => (
                    <SegmentedControlItem
                      key={s.value}
                      value={s.value}
                      className={cn(sdkSegmentedItemClass, 'flex-1 justify-center')}
                    >
                      {s.label}
                    </SegmentedControlItem>
                  ))}
                </SegmentedControl>
              </Field>

              {strategy === 'timestamp' && (
                <TimestampInputs timestampMs={timestampMs} onTimestampChange={setTimestampMs} />
              )}
              {strategy === 'offset' && (
                <ExactOffsetInputs
                  offset={exactOffset}
                  onOffsetChange={setExactOffset}
                  topic={topic}
                  offsets={offsets}
                />
              )}

              <ErrorText message={errorMessage} />

              <div className="flex justify-end gap-2 border-t border-border pt-3">
                <DialogClose className={sdkButtonClass('ghost', 'sm')}>Cancel reset</DialogClose>
                <Button
                  onClick={showPreview}
                  disabled={!canPreview}
                  className={sdkButtonClass('primary', 'sm')}
                >
                  <PendingSpinner />
                  Preview offset changes
                </Button>
              </div>
            </div>
          </>
        )}

        {step === 'preview' && preview && (
          <div className="flex flex-col gap-3">
            <PreviewSummary preview={preview} topic={topic} />
            <ErrorText message={errorMessage} />
            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button onClick={backToConfigure} className={sdkButtonClass('ghost', 'sm')}>
                Back to configuration
              </Button>
              {preview.diff.length > 0 && (
                <Button
                  onClick={applyReset}
                  disabled={isPending}
                  data-agent-confirm={`Resets committed offsets for consumer group ${groupId} on topic ${topic ?? 'selected topic'}`}
                  className={sdkButtonClass('destructive', 'sm')}
                >
                  <PendingSpinner />
                  Apply reset to {preview.diff.length} {pluralize(preview.diff.length, 'partition')}
                </Button>
              )}
            </div>
          </div>
        )}

        {step === 'done' && <DoneMessage />}
      </DialogContent>
    </Dialog>
  )
}

export function ResetOffsetsModal({
  open,
  clusterId,
  groupId,
  onClose,
}: ResetOffsetsModalProps) {
  const { data: group } = useConsumerGroup(clusterId, groupId)
  const resetMutation = useResetOffsets(clusterId, groupId)

  return (
    <ResetOffsetsDialogView
      open={open}
      groupId={groupId}
      group={group}
      isPending={resetMutation.isPending}
      error={resetMutation.error as Error | null}
      onSubmitReset={(body) => resetMutation.mutateAsync(body)}
      onResetMutation={() => resetMutation.reset()}
      onClose={onClose}
    />
  )
}

function OffsetExceedsLogEndWarning({
  offsets,
  topic,
  exactOffset,
}: {
  offsets: GroupOffset[]
  topic: string
  exactOffset: number | null
}) {
  if (exactOffset === null || Number.isNaN(exactOffset)) return null

  const relevant = topic ? offsets.filter((o) => o.topic === topic) : offsets
  const maxLogEnd =
    relevant.length > 0 ? Math.max(...relevant.map((o) => o.log_end_offset)) : -1
  if (maxLogEnd < 0 || exactOffset <= maxLogEnd) return null

  return (
    <p className="rounded-md border border-amber-600/35 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
      Offset {exactOffset.toLocaleString()} exceeds the current log end (
      {maxLogEnd.toLocaleString()}). Consumers will wait until new messages are
      produced.
    </p>
  )
}

function OffsetReferenceTable({
  offsets,
  topic,
}: {
  offsets: GroupOffset[]
  topic: string
}) {
  if (!topic || offsets.length === 0) return null

  const partitions = offsets
    .filter((o) => o.topic === topic)
    .sort((a, b) => a.partition - b.partition)
  if (partitions.length === 0) return null

  return (
    <div>
      <p className="mb-1.5 text-xs text-muted-foreground">
        Current offset ranges for <span className="font-mono">{topic}</span>
      </p>
      <div className="max-h-40 overflow-y-auto rounded-lg border border-border text-xs">
        <div className="grid grid-cols-[44px_1fr_1fr] bg-muted/40 px-3 py-1.5 text-[11px] font-medium text-muted-foreground">
          <span>P#</span>
          <span>Committed</span>
          <span>Log End</span>
        </div>
        {partitions.map((o) => (
          <div
            key={o.partition}
            className="grid grid-cols-[44px_1fr_1fr] border-t border-border px-3 py-1.5 font-mono tabular-nums"
          >
            <span className="text-muted-foreground">{o.partition}</span>
            <span>{formatNumber(o.committed_offset)}</span>
            <span>{formatNumber(o.log_end_offset)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function DiffTable({ diff }: { diff: ResetOffsetsDiff[] }) {
  return (
    <div className="max-h-64 overflow-y-auto rounded-lg border border-border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Topic</TableHead>
            <TableHead>P#</TableHead>
            <TableHead>Old</TableHead>
            <TableHead>New</TableHead>
            <TableHead>Delta</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {diff.map((row) => (
            <TableRow key={`${row.topic}-${row.partition}`}>
              <TableCell className="font-mono text-xs">{row.topic}</TableCell>
              <TableCell className="font-mono text-xs">
                {row.partition}
              </TableCell>
              <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                {formatNumber(row.old_offset)}
              </TableCell>
              <TableCell className="font-mono text-xs tabular-nums">
                {formatNumber(row.new_offset)}
              </TableCell>
              <TableCell
                className={cn(
                  'font-mono text-xs font-medium tabular-nums',
                  row.delta < 0
                    ? 'text-amber-800 dark:text-amber-300'
                    : 'text-emerald-800 dark:text-emerald-300',
                )}
              >
                {row.delta > 0 ? '+' : ''}
                {formatNumber(row.delta)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
