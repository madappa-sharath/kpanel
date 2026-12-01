import { useRef, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@ui-sdk/react/button'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import { toast } from '@ui-sdk/react/toast'
import {
  Check,
  Copy,
  Info,
  LoaderCircle,
  Pencil,
  Search,
  X,
} from 'lucide-react'
import { useTopic } from '../../../../../hooks/useTopics'
import { useCopyToClipboard } from '../../../../../hooks/useCopyToClipboard'
import { useAppStore } from '../../../../../stores/appStore'
import { api } from '../../../../../lib/api'
import { queryKeys } from '../../../../../lib/queryKeys'
import { Skeleton } from '#/components/ui/skeleton'
import {
  focusRing,
  sdkButtonClass,
  sdkInputClass,
  sdkInputGroupClass,
  sdkPopoverContentClass,
  sdkStandaloneInputClass,
  sdkSwitchClass,
  sdkSwitchThumbClass,
} from '#/components/sdk/styles'
import { cn } from '#/lib/utils'
import type { TopicDetail } from '../../../../../types/topic'

const HIGHLIGHTED_KEYS = new Set([
  'cleanup.policy',
  'retention.ms',
  'retention.bytes',
  'min.insync.replicas',
  'compression.type',
  'max.message.bytes',
])

const CONFIG_DESCRIPTIONS: Record<string, string> = {
  'retention.ms': 'How long messages are retained. -1 = unlimited.',
  'retention.bytes':
    'Max size of a partition before oldest segments are deleted. -1 = unlimited.',
  'cleanup.policy':
    'delete: remove old segments. compact: keep latest value per key.',
  'min.insync.replicas':
    'Minimum ISR count required for a produce with acks=all to succeed.',
  'max.message.bytes': 'Maximum size of a single message batch in bytes.',
  'compression.type':
    'Compression codec: none, gzip, snappy, lz4, zstd, producer.',
  'segment.bytes': 'Size of a single log segment file.',
  'segment.ms':
    'Time before a new log segment is rolled even if not full.',
  'message.timestamp.type': 'CreateTime or LogAppendTime.',
  'unclean.leader.election.enable':
    'Allow out-of-sync replicas to become leader.',
  'delete.retention.ms':
    'For compacted topics: how long delete tombstones are retained.',
  'min.compaction.lag.ms':
    'Minimum time a message remains uncompacted.',
  'max.compaction.lag.ms':
    'Maximum time a message can remain uncompacted.',
  preallocate: 'Whether to preallocate log segment files.',
  'flush.messages': 'Force fsync after N messages.',
}

export interface TopicConfigViewProps {
  topicName: string
  topic?: TopicDetail
  isLoading?: boolean
  error?: Error | null
  writeModeEnabled: boolean
  onSaveConfig: (key: string, value: string) => Promise<void>
}

export function TopicConfigView({
  topicName,
  topic,
  isLoading = false,
  error = null,
  writeModeEnabled,
  onSaveConfig,
}: TopicConfigViewProps) {
  const [hideDefaults, setHideDefaults] = useState(true)
  const [searchText, setSearchText] = useState('')
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)
  const saveButtonRef = useRef<HTMLButtonElement>(null)
  const { copy, isCopied } = useCopyToClipboard()

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={cn(
                'flex items-center justify-between gap-4 px-4 py-3',
                i < 3 && 'border-b border-border',
              )}
            >
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div
          role="alert"
          className="rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error.message}
        </div>
      </div>
    )
  }

  if (!topic) return null

  const allEntries = Object.entries(topic.config).sort(([a], [b]) =>
    a.localeCompare(b),
  )
  const afterDefaults = hideDefaults
    ? allEntries.filter(([, v]) => v.source !== 'default')
    : allEntries
  const entries = searchText.trim()
    ? afterDefaults.filter(
        ([k, v]) =>
          k.toLowerCase().includes(searchText.trim().toLowerCase()) ||
          v.value.toLowerCase().includes(searchText.trim().toLowerCase()),
      )
    : afterDefaults

  const defaultCount = allEntries.filter(
    ([, v]) => v.source === 'default',
  ).length
  const nonDefaultEntries = allEntries.filter(([, v]) => v.source !== 'default')

  function startEdit(key: string, currentValue: string) {
    setEditingKey(key)
    setEditValue(currentValue)
    setSaveError(null)
  }

  function cancelEdit() {
    setEditingKey(null)
    setEditValue('')
    setSaveError(null)
  }

  async function handleSave(key: string) {
    if (!writeModeEnabled) return
    setSaveError(null)
    try {
      await onSaveConfig(key, editValue)
      setEditingKey(null)
      toast.success('Topic config updated', {
        description: `${key} = ${editValue}`,
      })
    } catch (err) {
      setSaveError((err as Error).message)
    }
  }

  async function exportNonDefaults() {
    const obj = Object.fromEntries(
      nonDefaultEntries.map(([k, v]) => [k, v.value]),
    )
    const ok = await copy(JSON.stringify(obj, null, 2), 'config-export')
    if (ok) {
      toast.success('Config overrides copied as JSON', {
        description: `${nonDefaultEntries.length} key${nonDefaultEntries.length === 1 ? '' : 's'} from ${topicName}`,
      })
    } else {
      toast.error('Could not copy config overrides')
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <InputGroup className={cn(sdkInputGroupClass, 'w-60')}>
            <Search
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search topic configuration keys"
              placeholder="Search config keys…"
              value={searchText}
              onValueChange={setSearchText}
              className={sdkInputClass}
            />
            <InputClear
              aria-label="Clear config key search"
              className={cn(
                'inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer',
                focusRing,
              )}
            >
              <X className="size-3" aria-hidden="true" />
            </InputClear>
          </InputGroup>

          <span className="text-xs text-muted-foreground">
            {entries.length} of {allEntries.length} key
            {allEntries.length === 1 ? '' : 's'}
            {hideDefaults &&
              defaultCount > 0 &&
              ` · ${defaultCount} default${defaultCount === 1 ? '' : 's'} hidden`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Field className="flex flex-row items-center gap-2">
            <Switch
              checked={hideDefaults}
              onCheckedChange={setHideDefaults}
              className={sdkSwitchClass}
            >
              <SwitchThumb className={sdkSwitchThumbClass} />
            </Switch>
            <FieldLabel className="cursor-pointer text-xs font-medium text-foreground select-none">
              Hide defaults
            </FieldLabel>
          </Field>

          <Button
            onClick={exportNonDefaults}
            disabled={nonDefaultEntries.length === 0}
            className={sdkButtonClass('outline', 'xs')}
          >
            {isCopied('config-export') ? (
              <Check
                className="size-3.5 text-emerald-700 dark:text-emerald-400"
                aria-hidden="true"
              />
            ) : (
              <Copy className="size-3.5" aria-hidden="true" />
            )}
            Export overrides
          </Button>
        </div>
      </div>

      {saveError && (
        <div
          role="alert"
          className="mb-3 rounded-lg border border-destructive/35 bg-destructive/10 px-3.5 py-2 text-xs text-destructive"
        >
          {saveError}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {entries.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-8 text-center">
            <p className="text-sm text-muted-foreground">
              {searchText
                ? `No keys matching "${searchText}"`
                : hideDefaults
                  ? 'No overridden keys — all values match broker defaults'
                  : 'No configuration returned'}
            </p>
            {hideDefaults && !searchText && defaultCount > 0 && (
              <Button
                onClick={() => setHideDefaults(false)}
                className={sdkButtonClass('outline', 'xs')}
              >
                Show all {allEntries.length} keys
              </Button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {entries.map(([key, entry]) => {
              const highlighted = HIGHLIGHTED_KEYS.has(key)
              const description = CONFIG_DESCRIPTIONS[key]
              const isEditing = writeModeEnabled && editingKey === key

              return (
                <div
                  key={key}
                  className={cn(
                    'flex flex-wrap items-center gap-4 px-4 py-2.5 transition-colors hover:bg-muted/30',
                    highlighted && 'bg-amber-50/35 dark:bg-amber-950/15',
                  )}
                >
                  <div className="flex w-72 shrink-0 items-center gap-1.5">
                    <code
                      className={cn(
                        'truncate font-mono text-xs',
                        highlighted
                          ? 'font-semibold text-foreground'
                          : 'text-muted-foreground',
                      )}
                    >
                      {key}
                    </code>
                    {description && (
                      <Popover>
                        <PopoverTrigger
                          aria-label={`Explain ${key}`}
                          className={sdkButtonClass(
                            'ghost',
                            'xs',
                            'size-6 p-0',
                          )}
                        >
                          <Info className="size-3" aria-hidden="true" />
                        </PopoverTrigger>
                        <PopoverContent
                          side="right"
                          sideOffset={6}
                          className={cn(sdkPopoverContentClass, 'w-72')}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <PopoverTitle className="font-mono text-xs font-semibold text-foreground">
                              {key}
                            </PopoverTitle>
                            <PopoverClose
                              aria-label={`Close ${key} details`}
                              className={sdkButtonClass(
                                'ghost',
                                'xs',
                                'size-5 p-0',
                              )}
                            >
                              <X className="size-3" aria-hidden="true" />
                            </PopoverClose>
                          </div>
                          <PopoverDescription className="mt-1.5 text-xs leading-relaxed text-foreground/90">
                            {description}
                          </PopoverDescription>
                        </PopoverContent>
                      </Popover>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Input
                        aria-label={`New value for ${key}`}
                        value={editValue}
                        onValueChange={setEditValue}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveButtonRef.current?.click()
                          if (e.key === 'Escape') cancelEdit()
                        }}
                        className={cn(
                          sdkStandaloneInputClass,
                          'h-8 flex-1 font-mono text-xs',
                        )}
                        autoFocus
                      />
                      <Button
                        ref={saveButtonRef}
                        onClick={() => handleSave(key)}
                        data-agent-confirm={`Updates Kafka config ${key} on topic ${topicName} to ${editValue}`}
                        className={sdkButtonClass('primary', 'xs')}
                      >
                        <LoaderCircle
                          data-show="pending"
                          className="size-3 animate-spin"
                          aria-hidden="true"
                        />
                        Save config
                      </Button>
                      <Button
                        onClick={cancelEdit}
                        className={sdkButtonClass('ghost', 'xs')}
                      >
                        Cancel edit
                      </Button>
                    </div>
                  ) : (
                    <>
                      <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">
                        {entry.value}
                      </code>
                      {entry.source !== 'default' && (
                        <span className="shrink-0 rounded-full border border-amber-600/35 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                          {entry.source}
                        </span>
                      )}
                      {writeModeEnabled && (
                        <Button
                          aria-label={`Edit ${key}`}
                          onClick={() => startEdit(key, entry.value)}
                          className={sdkButtonClass(
                            'ghost',
                            'xs',
                            'size-7 p-0',
                          )}
                        >
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </Button>
                      )}
                    </>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export function TopicConfigPage() {
  const { clusterId, topicName } = useParams({ strict: false }) as {
    clusterId: string
    topicName: string
  }
  const queryClient = useQueryClient()
  const { data: topic, isLoading, error } = useTopic(clusterId, topicName)
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)

  async function handleSaveConfig(key: string, value: string) {
    await api.topics.updateConfig(clusterId, topicName, { [key]: value })
    await queryClient.invalidateQueries({
      queryKey: queryKeys.topics.detail(clusterId, topicName),
    })
  }

  return (
    <TopicConfigView
      topicName={topicName}
      topic={topic}
      isLoading={isLoading}
      error={error as Error | null}
      writeModeEnabled={writeModeEnabled}
      onSaveConfig={handleSaveConfig}
    />
  )
}
