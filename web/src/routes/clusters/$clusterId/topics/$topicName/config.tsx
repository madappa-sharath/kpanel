import { useRef, useState, type ReactNode } from 'react'
import { useParams } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@ui-sdk/react/button'
import { Input } from '@ui-sdk/react/input'
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import { toast } from '@ui-sdk/react/toast'
import { Info, LoaderCircle, Pencil, X } from 'lucide-react'
import { CopyStateIcon } from '#/components/shared/CopyStateIcon'
import { Page } from '#/components/shared/PageHeader'
import { SearchField } from '#/components/shared/SearchField'
import { SwitchField } from '#/components/shared/SwitchField'
import { TableSkeleton } from '#/components/shared/TableSkeleton'
import { CONFIG_DESCRIPTIONS, HIGHLIGHTED_KEYS } from '#/components/topics/topicConfigKeys'
import { ErrorBanner } from '#/components/ui/error-banner'
import { Pill } from '#/components/ui/pill'
import {
  sdkButtonClass,
  sdkPopoverContentClass,
  sdkStandaloneInputClass,
} from '#/components/sdk/styles'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'
import { useTopic } from '#/hooks/useTopics'
import { api } from '#/lib/api'
import { queryKeys } from '#/lib/queryKeys'
import { useAppStore } from '#/stores/appStore'
import { cn, pluralize } from '#/lib/utils'
import type { TopicDetail } from '#/types/topic'

type ConfigEntry = TopicDetail['config'][string]

function ConfigExplainer({ configKey, description }: { configKey: string; description: string }) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Explain ${configKey}`}
        className={sdkButtonClass('ghost', 'xs', 'size-6 p-0')}
      >
        <Info className="size-3" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent side="right" sideOffset={6} className={cn(sdkPopoverContentClass, 'w-72')}>
        <div className="flex items-start justify-between gap-2">
          <PopoverTitle className="font-mono text-xs font-semibold text-foreground">
            {configKey}
          </PopoverTitle>
          <PopoverClose
            aria-label={`Close ${configKey} details`}
            className={sdkButtonClass('ghost', 'xs', 'size-5 p-0')}
          >
            <X className="size-3" aria-hidden="true" />
          </PopoverClose>
        </div>
        <PopoverDescription className="mt-1.5 text-xs leading-relaxed text-foreground/90">
          {description}
        </PopoverDescription>
      </PopoverContent>
    </Popover>
  )
}

/** Inline value editor. Enter saves, Escape cancels. */
function ConfigEditor({
  configKey,
  topicName,
  initialValue,
  onSave,
  onCancel,
}: {
  configKey: string
  topicName: string
  initialValue: string
  onSave: (value: string) => Promise<void>
  onCancel: () => void
}) {
  const [value, setValue] = useState(initialValue)
  // Enter clicks the button so it shows the same pending state as a mouse click.
  const saveButtonRef = useRef<HTMLButtonElement>(null)

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      <Input
        aria-label={`New value for ${configKey}`}
        value={value}
        onValueChange={setValue}
        onKeyDown={(e) => {
          if (e.key === 'Enter') saveButtonRef.current?.click()
          if (e.key === 'Escape') onCancel()
        }}
        className={cn(sdkStandaloneInputClass, 'h-8 flex-1 font-mono text-xs')}
        autoFocus
      />
      <Button
        ref={saveButtonRef}
        onClick={() => onSave(value)}
        data-agent-confirm={`Updates Kafka config ${configKey} on topic ${topicName} to ${value}`}
        className={sdkButtonClass('primary', 'xs')}
      >
        <LoaderCircle data-show="pending" className="size-3 animate-spin" aria-hidden="true" />
        Save config
      </Button>
      <Button onClick={onCancel} className={sdkButtonClass('ghost', 'xs')}>
        Cancel edit
      </Button>
    </div>
  )
}

interface ConfigRowProps {
  configKey: string
  entry: ConfigEntry
  /** Shows the edit button; null while write mode is off. */
  onEdit: (() => void) | null
  editor: ReactNode
}

function ConfigRow({ configKey, entry, onEdit, editor }: ConfigRowProps) {
  const highlighted = HIGHLIGHTED_KEYS.has(configKey)
  const description = CONFIG_DESCRIPTIONS[configKey]

  return (
    <div
      className={cn(
        'flex flex-wrap items-center gap-4 px-4 py-2.5 transition-colors hover:bg-muted/30',
        highlighted && 'bg-amber-50/35 dark:bg-amber-950/15',
      )}
    >
      <div className="flex w-72 shrink-0 items-center gap-1.5">
        <code
          className={cn(
            'truncate font-mono text-xs',
            highlighted ? 'font-semibold text-foreground' : 'text-muted-foreground',
          )}
        >
          {configKey}
        </code>
        {description && <ConfigExplainer configKey={configKey} description={description} />}
      </div>

      {editor ?? (
        <>
          <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">
            {entry.value}
          </code>
          {entry.source !== 'default' && (
            <Pill tone="warning" className="shrink-0">
              {entry.source}
            </Pill>
          )}
          {onEdit && (
            <Button
              aria-label={`Edit ${configKey}`}
              onClick={onEdit}
              className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
            >
              <Pencil className="size-3.5" aria-hidden="true" />
            </Button>
          )}
        </>
      )}
    </div>
  )
}

function ExportOverridesButton({
  topicName,
  overrides,
}: {
  topicName: string
  overrides: [string, ConfigEntry][]
}) {
  const { copy, isCopied } = useCopyToClipboard()

  async function exportOverrides() {
    const json = JSON.stringify(Object.fromEntries(overrides.map(([k, v]) => [k, v.value])), null, 2)
    if (await copy(json)) {
      toast.success('Config overrides copied as JSON', {
        description: `${overrides.length} ${pluralize(overrides.length, 'key')} from ${topicName}`,
      })
    } else {
      toast.error('Could not copy config overrides')
    }
  }

  return (
    <Button
      onClick={exportOverrides}
      disabled={overrides.length === 0}
      className={sdkButtonClass('outline', 'xs')}
    >
      <CopyStateIcon copied={isCopied()} />
      Export overrides
    </Button>
  )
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
  const [search, setSearch] = useState('')
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)

  if (isLoading) {
    return (
      <Page spacing="tab">
        <TableSkeleton
          rows={4}
          cells={['h-4 w-56', 'h-4 w-24']}
          rowClassName="justify-between gap-4 px-4 py-3"
        />
      </Page>
    )
  }
  if (error) {
    return (
      <Page spacing="tab">
        <ErrorBanner>{error.message}</ErrorBanner>
      </Page>
    )
  }
  if (!topic) return null

  const allEntries = Object.entries(topic.config).sort(([a], [b]) => a.localeCompare(b))
  const overrides = allEntries.filter(([, v]) => v.source !== 'default')
  const defaultCount = allEntries.length - overrides.length
  const query = search.trim().toLowerCase()
  const entries = (hideDefaults ? overrides : allEntries).filter(
    ([key, entry]) =>
      !query || key.toLowerCase().includes(query) || entry.value.toLowerCase().includes(query),
  )

  function startEdit(key: string) {
    setEditingKey(key)
    setSaveError(null)
  }

  function cancelEdit() {
    setEditingKey(null)
    setSaveError(null)
  }

  async function save(key: string, value: string) {
    if (!writeModeEnabled) return
    setSaveError(null)
    try {
      await onSaveConfig(key, value)
      setEditingKey(null)
      toast.success('Topic config updated', { description: `${key} = ${value}` })
    } catch (err) {
      setSaveError((err as Error).message)
    }
  }

  return (
    <Page spacing="tab">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <SearchField
            label="Search topic configuration keys"
            clearLabel="Clear config key search"
            placeholder="Search config keys…"
            value={search}
            onValueChange={setSearch}
            className="w-60"
          />
          <span className="text-xs text-muted-foreground">
            {entries.length} of {allEntries.length} {pluralize(allEntries.length, 'key')}
            {hideDefaults &&
              defaultCount > 0 &&
              ` · ${defaultCount} ${pluralize(defaultCount, 'default')} hidden`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <SwitchField label="Hide defaults" checked={hideDefaults} onCheckedChange={setHideDefaults} />
          <ExportOverridesButton topicName={topicName} overrides={overrides} />
        </div>
      </div>

      {saveError && (
        <ErrorBanner className="mb-3 px-3.5 py-2 text-xs">{saveError}</ErrorBanner>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {entries.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-8 text-center">
            <p className="text-sm text-muted-foreground">
              {search
                ? `No keys matching "${search}"`
                : hideDefaults
                  ? 'No overridden keys — all values match broker defaults'
                  : 'No configuration returned'}
            </p>
            {hideDefaults && !search && defaultCount > 0 && (
              <Button onClick={() => setHideDefaults(false)} className={sdkButtonClass('outline', 'xs')}>
                Show all {allEntries.length} keys
              </Button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {entries.map(([key, entry]) => (
              <ConfigRow
                key={key}
                configKey={key}
                entry={entry}
                onEdit={writeModeEnabled ? () => startEdit(key) : null}
                editor={
                  writeModeEnabled && editingKey === key ? (
                    <ConfigEditor
                      configKey={key}
                      topicName={topicName}
                      initialValue={entry.value}
                      onSave={(value) => save(key, value)}
                      onCancel={cancelEdit}
                    />
                  ) : null
                }
              />
            ))}
          </div>
        )}
      </div>
    </Page>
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

  async function saveConfig(key: string, value: string) {
    await api.topics.updateConfig(clusterId, topicName, { [key]: value })
    await queryClient.invalidateQueries({ queryKey: queryKeys.topics.detail(clusterId, topicName) })
  }

  return (
    <TopicConfigView
      topicName={topicName}
      topic={topic}
      isLoading={isLoading}
      error={error as Error | null}
      writeModeEnabled={writeModeEnabled}
      onSaveConfig={saveConfig}
    />
  )
}
