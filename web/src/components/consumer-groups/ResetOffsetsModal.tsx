import { useMemo, useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Checkbox, CheckboxIndicator } from '@ui-sdk/react/checkbox'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from '@ui-sdk/react/number-input'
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
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  LoaderCircle,
  Minus,
  Plus,
  X,
} from 'lucide-react'
import {
  useConsumerGroup,
  useResetOffsets,
} from '../../hooks/useConsumerGroups'
import { formatNumber } from '../../lib/utils'
import type {
  GroupDetail,
  GroupOffset,
  ResetOffsetsDiff,
  ResetOffsetsRequest,
  ResetOffsetsResult,
} from '../../types/consumer'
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
import { cn } from '#/lib/utils'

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
  const [datetimeLocal, setDatetimeLocal] = useState('')
  const [exactOffset, setExactOffset] = useState<number | null>(null)
  const [force, setForce] = useState(false)
  const [preview, setPreview] = useState<ResetOffsetsResult | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)

  const topics = useMemo(
    () =>
      Array.from(new Set((group?.offsets ?? []).map((o) => o.topic))).sort(),
    [group],
  )
  const activeMembers = group?.members.length ?? 0

  const missingStrategyInput =
    (strategy === 'timestamp' &&
      (!timestampMs.trim() || Number.isNaN(Number(timestampMs)))) ||
    (strategy === 'offset' && (exactOffset === null || exactOffset < 0))

  function backToConfigure() {
    setStep('configure')
    setPreview(null)
    setLocalError(null)
    onResetMutation?.()
  }

  function resetAll() {
    setStep('configure')
    setTopic(null)
    setStrategy('latest')
    setTimestampMs('')
    setDatetimeLocal('')
    setExactOffset(null)
    setForce(false)
    setPreview(null)
    setLocalError(null)
    onResetMutation?.()
  }

  function handleClose() {
    resetAll()
    onClose()
  }

  function buildBody(dryRun: boolean): ResetOffsetsRequest {
    return {
      scope: 'topic',
      strategy,
      dry_run: dryRun,
      force,
      ...(topic ? { topic } : {}),
      ...(strategy === 'timestamp' && timestampMs
        ? { timestamp_ms: Number(timestampMs) }
        : {}),
      ...(strategy === 'offset' && exactOffset !== null
        ? { offset: exactOffset }
        : {}),
    }
  }

  async function handlePreview() {
    setLocalError(null)
    try {
      const result = await onSubmitReset(buildBody(true))
      setPreview(result)
      setStep('preview')
    } catch (err) {
      setLocalError((err as Error).message)
    }
  }

  async function handleApply() {
    setLocalError(null)
    try {
      await onSubmitReset(buildBody(false))
      setStep('done')
      toast.success('Offsets reset', {
        description: `${groupId} updated on ${topic}`,
      })
    } catch (err) {
      setLocalError((err as Error).message)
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
      <DialogContent className={sdkDialogContentClass}>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <DialogTitle className="text-base font-semibold text-foreground">
              Reset Offsets — <span className="font-mono">{groupId}</span>
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              Moves committed offsets so consumers resume from the new position.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Close reset offsets dialog"
            className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
          >
            <X className="size-4" aria-hidden="true" />
          </DialogClose>
        </div>

        {activeMembers > 0 && step === 'configure' && (
          <div className="mb-4 rounded-lg border border-destructive/35 bg-destructive/10 p-3 text-xs text-destructive">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
              {activeMembers} active member{activeMembers === 1 ? '' : 's'} —
              stop consumers first
            </div>
            <p className="mt-1 leading-relaxed text-destructive/85">
              Running consumers can re-commit their own offsets within seconds
              and overwrite this reset.
            </p>
            <Field className="mt-2.5 flex flex-row items-center gap-2 text-foreground">
              <Checkbox
                checked={force}
                onCheckedChange={(checked) => setForce(checked === true)}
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
        )}

        {step === 'configure' && (
          <div className="flex flex-col gap-4">
            <Field className="flex flex-col gap-1.5">
              <FieldLabel className="text-xs font-medium text-foreground">
                Target topic
              </FieldLabel>
              <Select
                items={topics}
                value={topic}
                onValueChange={setTopic}
                placeholder="Select topic…"
              >
                <SelectTrigger
                  className={cn(
                    sdkSelectTriggerClass,
                    'h-9 w-full font-mono text-xs',
                  )}
                >
                  <SelectValue />
                  <ChevronDown
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                </SelectTrigger>
                <SelectContent sideOffset={4} className={sdkSelectContentClass}>
                  {topics.map((t) => (
                    <SelectItem
                      key={t}
                      value={t}
                      className={cn(sdkSelectItemClass, 'font-mono')}
                    >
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
              <FieldLabel className="text-xs font-medium text-foreground">
                Reset strategy
              </FieldLabel>
              <SegmentedControl
                value={strategy}
                onValueChange={(next) => {
                  if (next) setStrategy(next as Strategy)
                }}
                className={cn(sdkSegmentedClass, 'w-full justify-between')}
              >
                <SegmentedControlIndicator
                  className={sdkSegmentedIndicatorClass}
                />
                {STRATEGIES.map((s) => (
                  <SegmentedControlItem
                    key={s.value}
                    value={s.value}
                    className={cn(
                      sdkSegmentedItemClass,
                      'flex-1 justify-center',
                    )}
                  >
                    {s.label}
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>
            </Field>

            {strategy === 'timestamp' && (
              <div className="flex flex-col gap-3">
                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-medium text-foreground">
                    Date and time
                  </FieldLabel>
                  <Input
                    type="datetime-local"
                    value={datetimeLocal}
                    onValueChange={(val) => {
                      setDatetimeLocal(val)
                      setTimestampMs(
                        val ? String(new Date(val).getTime()) : '',
                      )
                    }}
                    className={sdkStandaloneInputClass}
                  />
                </Field>

                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-medium text-foreground">
                    Unix timestamp (ms)
                  </FieldLabel>
                  <Input
                    type="number"
                    value={timestampMs}
                    onValueChange={(val) => {
                      setTimestampMs(val)
                      if (val && !Number.isNaN(Number(val))) {
                        const d = new Date(Number(val))
                        const local = new Date(
                          d.getTime() - d.getTimezoneOffset() * 60_000,
                        )
                          .toISOString()
                          .slice(0, 16)
                        setDatetimeLocal(local)
                      } else {
                        setDatetimeLocal('')
                      }
                    }}
                    placeholder="e.g. 1700000000000"
                    className={cn(sdkStandaloneInputClass, 'font-mono')}
                  />
                  <FieldDescription className="text-xs text-muted-foreground">
                    Auto-synced with the date and time field above.
                  </FieldDescription>
                </Field>
              </div>
            )}

            {strategy === 'offset' && (
              <div className="flex flex-col gap-3">
                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-medium text-foreground">
                    Exact offset
                  </FieldLabel>
                  <NumberInput
                    min={0}
                    step={1}
                    value={exactOffset}
                    onValueChange={setExactOffset}
                  >
                    <NumberInputGroup className="flex h-9 items-center overflow-hidden rounded-md border border-border bg-background focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20">
                      <NumberInputDecrement
                        aria-label="Decrease offset"
                        className="inline-flex h-full w-9 items-center justify-center border-r border-border text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                      >
                        <Minus className="size-3.5" aria-hidden="true" />
                      </NumberInputDecrement>
                      <NumberInputControl
                        placeholder="e.g. 12345"
                        className="h-full min-w-0 flex-1 bg-transparent px-3 font-mono text-sm text-foreground outline-none"
                      />
                      <NumberInputIncrement
                        aria-label="Increase offset"
                        className="inline-flex h-full w-9 items-center justify-center border-l border-border text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                      </NumberInputIncrement>
                    </NumberInputGroup>
                  </NumberInput>
                  <FieldDescription className="text-xs text-muted-foreground">
                    Applied to every partition of the selected topic. Use
                    Timestamp to seek partitions to a shared point in time.
                  </FieldDescription>
                </Field>

                <OffsetExceedsLogEndWarning
                  offsets={group?.offsets ?? []}
                  topic={topic ?? ''}
                  exactOffset={exactOffset}
                />
                <OffsetReferenceTable
                  offsets={group?.offsets ?? []}
                  topic={topic ?? ''}
                />
              </div>
            )}

            {(localError || error) && (
              <p role="alert" className="text-xs text-destructive">
                {localError ?? error?.message}
              </p>
            )}

            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <DialogClose className={sdkButtonClass('ghost', 'sm')}>
                Cancel reset
              </DialogClose>
              <Button
                onClick={handlePreview}
                disabled={
                  isPending ||
                  !topic ||
                  missingStrategyInput ||
                  (activeMembers > 0 && !force)
                }
                className={sdkButtonClass('primary', 'sm')}
              >
                <LoaderCircle
                  data-show="pending"
                  className="size-3.5 animate-spin"
                  aria-hidden="true"
                />
                Preview offset changes
              </Button>
            </div>
          </div>
        )}

        {step === 'preview' && preview && (
          <div className="flex flex-col gap-3">
            {preview.active_members > 0 && (
              <div className="rounded-lg border border-amber-600/35 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                {preview.active_members} active member
                {preview.active_members === 1 ? '' : 's'} — running consumers
                may overwrite this reset within seconds.
              </div>
            )}

            {preview.diff.length === 0 ? (
              <div className="rounded-lg border border-border bg-muted/50 px-3.5 py-3 text-xs text-muted-foreground">
                All partitions are already at the requested position — no change
                needed.
              </div>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">
                  {preview.diff.length} partition
                  {preview.diff.length === 1 ? '' : 's'} will change on{' '}
                  <span className="font-mono text-foreground">{topic}</span>:
                </p>
                <DiffTable diff={preview.diff} />
              </>
            )}

            {(localError || error) && (
              <p role="alert" className="text-xs text-destructive">
                {localError ?? error?.message}
              </p>
            )}

            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button
                onClick={backToConfigure}
                className={sdkButtonClass('ghost', 'sm')}
              >
                Back to configuration
              </Button>
              {preview.diff.length > 0 && (
                <Button
                  onClick={handleApply}
                  disabled={isPending}
                  data-agent-confirm={`Resets committed offsets for consumer group ${groupId} on topic ${topic ?? 'selected topic'}`}
                  className={sdkButtonClass('destructive', 'sm')}
                >
                  <LoaderCircle
                    data-show="pending"
                    className="size-3.5 animate-spin"
                    aria-hidden="true"
                  />
                  Apply reset to {preview.diff.length} partition
                  {preview.diff.length === 1 ? '' : 's'}
                </Button>
              )}
            </div>
          </div>
        )}

        {step === 'done' && (
          <div className="flex flex-col items-center py-4 text-center">
            <CheckCircle2
              className="mb-2 size-8 text-emerald-700 dark:text-emerald-400"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-foreground">
              Offsets reset successfully
            </p>
            <p className="mt-1 mb-4 text-xs text-muted-foreground">
              Consumers will resume reading from the updated offsets.
            </p>
            <DialogClose className={sdkButtonClass('primary', 'sm')}>
              Done
            </DialogClose>
          </div>
        )}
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
