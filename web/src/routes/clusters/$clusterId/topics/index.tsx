import { useMemo, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'
import {
  Pagination,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationList,
  PaginationNext,
  PaginationPrevious,
} from '@ui-sdk/react/pagination'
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
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import {
  ArrowDownWideNarrow,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  Ellipsis,
  HardDrive,
  Layers,
  LoaderCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Search,
  Shield,
  X,
} from 'lucide-react'
import {
  TopicTable,
  type TopicSortColumn,
} from '../../../../components/topics/TopicTable'
import { TopicQuickDrawer } from '../../../../components/topics/TopicQuickDrawer'
import { CreateTopicModal } from '../../../../components/topics/CreateTopicModal'
import { EmptyState } from '../../../../components/shared/EmptyState'
import { WriteModeGate } from '../../../../components/shared/WriteModeControl'
import { useTopics } from '../../../../hooks/useTopics'
import {
  useAppStore,
  type TopicListState,
} from '../../../../stores/appStore'
import { Skeleton } from '#/components/ui/skeleton'
import {
  focusRing,
  sdkButtonClass,
  sdkInputClass,
  sdkInputGroupClass,
  sdkSegmentedClass,
  sdkSegmentedIndicatorClass,
  sdkSegmentedItemClass,
  sdkSelectContentClass,
  sdkSelectItemClass,
  sdkSelectTriggerClass,
  sdkSwitchClass,
  sdkSwitchThumbClass,
} from '#/components/sdk/styles'
import { cn, formatBytes, formatNumber } from '#/lib/utils'
import type { Topic } from '../../../../types/topic'

const PAGE_SIZE = 15
type TopicSortKey = TopicListState['sortKey']
type HealthFilter = 'all' | 'healthy' | 'degraded'

const DEFAULT_LIST_STATE: TopicListState = {
  search: '',
  showInternal: false,
  sortKey: 'name',
  sortDir: 'asc',
  page: 1,
}

const SORT_PRESETS: {
  value: string
  label: string
  key: TopicSortKey
  dir: 'asc' | 'desc'
}[] = [
  { value: 'name:asc', label: 'Name A–Z', key: 'name', dir: 'asc' },
  { value: 'name:desc', label: 'Name Z–A', key: 'name', dir: 'desc' },
  {
    value: 'partitions:desc',
    label: 'Most partitions',
    key: 'partitions',
    dir: 'desc',
  },
  {
    value: 'message_count:desc',
    label: 'Most messages',
    key: 'message_count',
    dir: 'desc',
  },
  {
    value: 'log_size_bytes:desc',
    label: 'Largest size',
    key: 'log_size_bytes',
    dir: 'desc',
  },
  {
    value: 'isr_health:asc',
    label: 'Degraded first',
    key: 'isr_health',
    dir: 'asc',
  },
]

function compareNullableNumber(
  a: number | null,
  b: number | null,
  dir: 'asc' | 'desc',
) {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  const result = a - b
  return dir === 'asc' ? result : -result
}

function compareTopics(
  a: Topic,
  b: Topic,
  key: TopicSortKey,
  dir: 'asc' | 'desc',
) {
  switch (key) {
    case 'name':
      return dir === 'asc'
        ? a.name.localeCompare(b.name)
        : b.name.localeCompare(a.name)
    case 'partitions':
      return dir === 'asc'
        ? a.partitions - b.partitions
        : b.partitions - a.partitions
    case 'message_count':
      return compareNullableNumber(a.message_count, b.message_count, dir)
    case 'log_size_bytes':
      return compareNullableNumber(a.log_size_bytes, b.log_size_bytes, dir)
    case 'replication_factor':
      return dir === 'asc'
        ? a.replication_factor - b.replication_factor
        : b.replication_factor - a.replication_factor
    case 'isr_health': {
      const healthRank = { degraded: 0, healthy: 1 }
      const result = healthRank[a.isr_health] - healthRank[b.isr_health]
      return dir === 'asc' ? result : -result
    }
  }
}

export interface TopicsViewProps {
  clusterId: string
  topics?: Topic[]
  isLoading?: boolean
  error?: Error | null
  listState: TopicListState
  onPatchState: (patch: Partial<TopicListState>) => void
  onRefresh?: () => Promise<unknown> | void
  onOpenCreate?: () => void
  onQuickInspect?: (topic: Topic) => void
}

export function TopicsView({
  clusterId,
  topics,
  isLoading = false,
  error = null,
  listState,
  onPatchState,
  onRefresh,
  onOpenCreate,
  onQuickInspect,
}: TopicsViewProps) {
  const [healthFilter, setHealthFilter] = useState<HealthFilter>('all')
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)
  const setWriteModeEnabled = useAppStore((s) => s.setWriteModeEnabled)
  const {
    search,
    showInternal,
    sortKey = DEFAULT_LIST_STATE.sortKey,
    sortDir = DEFAULT_LIST_STATE.sortDir,
  } = listState

  const summary = useMemo(() => {
    const all = topics ?? []
    let userCount = 0
    let internalCount = 0
    let totalPartitions = 0
    let totalMessages = 0
    let hasMessageCount = false
    let totalBytes = 0
    let hasBytes = false
    let maxMessages = 0
    let maxBytes = 0
    let degradedCount = 0
    let healthyCount = 0

    for (const t of all) {
      if (t.internal) internalCount += 1
      else userCount += 1
      totalPartitions += t.partitions
      if (t.message_count !== null) {
        hasMessageCount = true
        totalMessages += t.message_count
        if (t.message_count > maxMessages) maxMessages = t.message_count
      }
      if (t.log_size_bytes !== null) {
        hasBytes = true
        totalBytes += t.log_size_bytes
        if (t.log_size_bytes > maxBytes) maxBytes = t.log_size_bytes
      }
      if (t.isr_health === 'degraded') degradedCount += 1
      else healthyCount += 1
    }

    const scopeTopics = showInternal ? all : all.filter((t) => !t.internal)
    const scopeHealthy = scopeTopics.filter(
      (t) => t.isr_health === 'healthy',
    ).length
    const scopeDegraded = scopeTopics.filter(
      (t) => t.isr_health === 'degraded',
    ).length

    return {
      total: all.length,
      userCount,
      internalCount,
      totalPartitions,
      totalMessages,
      hasMessageCount,
      totalBytes,
      hasBytes,
      maxMessages,
      maxBytes,
      degradedCount,
      healthyCount,
      healthyPct:
        all.length > 0 ? Math.round((healthyCount / all.length) * 100) : 100,
      avgPartitions:
        all.length > 0 ? (totalPartitions / all.length).toFixed(1) : null,
      scopeTotal: scopeTopics.length,
      scopeHealthy,
      scopeDegraded,
    }
  }, [topics, showInternal])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (topics ?? []).filter((t) => {
      if (!showInternal && t.internal) return false
      if (healthFilter === 'healthy' && t.isr_health !== 'healthy') return false
      if (healthFilter === 'degraded' && t.isr_health !== 'degraded')
        return false
      if (q && !t.name.toLowerCase().includes(q)) return false
      return true
    })
  }, [topics, showInternal, healthFilter, search])

  const sortedTopics = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const result = compareTopics(a, b, sortKey, sortDir)
      if (result !== 0) return result
      return a.name.localeCompare(b.name)
    })
  }, [filtered, sortKey, sortDir])

  const pageCount = Math.max(1, Math.ceil(sortedTopics.length / PAGE_SIZE))
  const page = Math.min(Math.max(1, listState.page), pageCount)
  const pagedTopics = sortedTopics.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  )
  const showPagination = sortedTopics.length > PAGE_SIZE
  const hasFilters = Boolean(search || healthFilter !== 'all')

  const sortSelectValue = `${sortKey}:${sortDir}`
  const sortSelectItems = useMemo(() => {
    const base = SORT_PRESETS.map((p) => ({ value: p.value, label: p.label }))
    if (base.some((item) => item.value === sortSelectValue)) return base
    return [...base, { value: sortSelectValue, label: `Custom (${sortKey})` }]
  }, [sortSelectValue, sortKey])

  const pageItems = useMemo(
    () =>
      Array.from({ length: pageCount }, (_, i) => ({
        value: String(i + 1),
        label: String(i + 1),
      })),
    [pageCount],
  )

  function handleColumnSort(key: TopicSortColumn) {
    if (key === sortKey) {
      onPatchState({ sortDir: sortDir === 'asc' ? 'desc' : 'asc', page: 1 })
      return
    }
    onPatchState({
      sortKey: key as TopicSortKey,
      sortDir: key === 'name' || key === 'isr_health' ? 'asc' : 'desc',
      page: 1,
    })
  }

  function handlePresetSort(val: string | null) {
    if (!val) return
    const preset = SORT_PRESETS.find((p) => p.value === val)
    if (!preset) return
    onPatchState({ sortKey: preset.key, sortDir: preset.dir, page: 1 })
  }

  return (
    <div className="mx-auto w-full max-w-7xl shrink-0 px-6 py-5">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Topics
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isLoading
              ? 'Loading topics…'
              : `${formatNumber(summary.total)} topics · ${formatNumber(summary.totalPartitions)} partitions`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {onOpenCreate && !writeModeEnabled && (
            <Button
              title="Enable write mode to create topics from this cluster."
              onClick={() => setWriteModeEnabled(true)}
              className={sdkButtonClass('outline', 'sm', 'text-muted-foreground hover:text-foreground')}
            >
              <Shield className="size-3.5" aria-hidden="true" />
              Enable writes
            </Button>
          )}
          {onRefresh && (
            <Button
              onClick={() => onRefresh()}
              pendingAnnouncement="Refreshing topics"
              className={sdkButtonClass('outline', 'sm')}
            >
              <RefreshCw
                data-show="idle"
                className="size-3.5"
                aria-hidden="true"
              />
              <LoaderCircle
                data-show="pending"
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
              Refresh topics
            </Button>
          )}
          {onOpenCreate && (
            <WriteModeGate>
              <Button
                onClick={onOpenCreate}
                className={sdkButtonClass('primary', 'sm')}
              >
                <Plus className="size-3.5" aria-hidden="true" />
                Create topic
              </Button>
            </WriteModeGate>
          )}
        </div>
      </header>

      {!error && (
        <section aria-label="Topics summary" className="mb-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {isLoading ? (
              [0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex min-h-[104px] flex-col justify-between rounded-xl border border-border bg-card p-4"
                >
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-7 w-20" />
                  <Skeleton className="h-4 w-28" />
                </div>
              ))
            ) : (
              <>
                <div className="flex min-h-[104px] flex-col justify-between rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Total Topics</span>
                    <Database className="size-4" aria-hidden="true" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {formatNumber(summary.total)}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {formatNumber(summary.userCount)} user ·{' '}
                    {formatNumber(summary.internalCount)} internal
                  </div>
                </div>

                <div className="flex min-h-[104px] flex-col justify-between rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Total Partitions</span>
                    <Layers className="size-4" aria-hidden="true" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {formatNumber(summary.totalPartitions)}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {summary.avgPartitions
                      ? `~${summary.avgPartitions} partitions / topic`
                      : 'No partitions'}
                  </div>
                </div>

                <div className="flex min-h-[104px] flex-col justify-between rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Storage</span>
                    <HardDrive className="size-4" aria-hidden="true" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {summary.hasBytes ? formatBytes(summary.totalBytes) : '—'}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {summary.hasMessageCount
                      ? `${formatNumber(summary.totalMessages)} total messages`
                      : 'Message counts unavailable'}
                  </div>
                </div>

                <div
                  className={cn(
                    'flex min-h-[104px] flex-col justify-between rounded-xl border p-4',
                    summary.degradedCount > 0
                      ? 'border-amber-600/35 bg-amber-50/50 dark:bg-amber-950/30'
                      : 'border-border bg-card',
                  )}
                >
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>ISR Health</span>
                    <span
                      className={cn(
                        'text-xs font-medium',
                        summary.degradedCount > 0
                          ? 'text-amber-800 dark:text-amber-300'
                          : 'text-emerald-700 dark:text-emerald-400',
                      )}
                    >
                      {summary.degradedCount > 0
                        ? `${formatNumber(summary.degradedCount)} degraded`
                        : 'All in-sync'}
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {summary.healthyPct}%
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {formatNumber(summary.healthyCount)} of{' '}
                    {formatNumber(summary.total)} topics healthy
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          aria-label="Filter topics by health"
          value={healthFilter}
          onValueChange={(next) => {
            if (next) {
              setHealthFilter(next as HealthFilter)
              onPatchState({ page: 1 })
            }
          }}
          className={sdkSegmentedClass}
        >
          <SegmentedControlIndicator className={sdkSegmentedIndicatorClass} />
          <SegmentedControlItem value="all" className={sdkSegmentedItemClass}>
            All ({summary.scopeTotal})
          </SegmentedControlItem>
          <SegmentedControlItem
            value="healthy"
            className={sdkSegmentedItemClass}
          >
            Healthy ({summary.scopeHealthy})
          </SegmentedControlItem>
          <SegmentedControlItem
            value="degraded"
            className={sdkSegmentedItemClass}
          >
            Degraded ({summary.scopeDegraded})
          </SegmentedControlItem>
        </SegmentedControl>

        <div className="flex flex-wrap items-center gap-2.5">
          {summary.internalCount > 0 && (
            <Field className="flex flex-row items-center gap-2">
              <Switch
                checked={showInternal}
                onCheckedChange={(checked) =>
                  onPatchState({ showInternal: checked, page: 1 })
                }
                className={sdkSwitchClass}
              >
                <SwitchThumb className={sdkSwitchThumbClass} />
              </Switch>
              <FieldLabel className="cursor-pointer text-xs font-medium text-foreground select-none">
                Show internal ({summary.internalCount})
              </FieldLabel>
            </Field>
          )}

          <Select
            items={sortSelectItems}
            value={sortSelectValue}
            onValueChange={handlePresetSort}
          >
            <SelectTrigger
              aria-label="Sort topics"
              className={cn(sdkSelectTriggerClass, 'w-44')}
            >
              <span className="flex items-center gap-1.5 truncate">
                <ArrowDownWideNarrow
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <SelectValue />
              </span>
              <ChevronDown
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </SelectTrigger>
            <SelectContent sideOffset={4} className={sdkSelectContentClass}>
              {sortSelectItems.map((item) => (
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

          <InputGroup className={cn(sdkInputGroupClass, 'w-56')}>
            <Search
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search topics"
              placeholder="Filter topics…"
              value={search}
              onValueChange={(value) =>
                onPatchState({ search: value, page: 1 })
              }
              className={sdkInputClass}
            />
            <InputClear
              aria-label="Clear topic search"
              className={cn(
                'inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer',
                focusRing,
              )}
            >
              <X className="size-3" aria-hidden="true" />
            </InputClear>
          </InputGroup>

          {hasFilters && (
            <Button
              onClick={() => {
                setHealthFilter('all')
                onPatchState({ search: '', page: 1 })
              }}
              className={sdkButtonClass('ghost', 'sm')}
            >
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {isLoading && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {[0, 1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className={cn(
                'flex items-center justify-between gap-4 px-4 py-3.5',
                i < 4 && 'border-b border-border',
              )}
            >
              <Skeleton className="h-4 w-56" />
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-5 w-16" />
            </div>
          ))}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error.message}
        </div>
      )}

      {!isLoading && !error && sortedTopics.length === 0 && (
        <EmptyState
          icon={<MessageSquare size={32} />}
          title="No topics found"
          description={
            hasFilters
              ? 'No topics match the active filters.'
              : 'This cluster has no topics yet.'
          }
          action={
            hasFilters ? (
              <Button
                onClick={() => {
                  setHealthFilter('all')
                  onPatchState({ search: '', page: 1 })
                }}
                className={sdkButtonClass('outline', 'sm')}
              >
                Reset topic filters
              </Button>
            ) : undefined
          }
        />
      )}

      {!isLoading && !error && sortedTopics.length > 0 && (
        <TopicTable
          clusterId={clusterId}
          topics={pagedTopics}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleColumnSort}
          onQuickInspect={onQuickInspect}
        />
      )}

      {showPagination && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground tabular-nums">
            Showing {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, sortedTopics.length)} of{' '}
            {formatNumber(sortedTopics.length)} topics
          </p>

          <Pagination
            aria-label="Topics pagination"
            pageCount={pageCount}
            page={page}
            onPageChange={(next) => onPatchState({ page: next })}
          >
            <PaginationList className="flex items-center gap-1">
              {({ items }) => (
                <>
                  <PaginationItem>
                    <PaginationPrevious
                      className={sdkButtonClass('outline', 'xs', 'gap-1 px-2')}
                    >
                      <ChevronLeft className="size-3.5" aria-hidden="true" />
                      <span>Previous</span>
                    </PaginationPrevious>
                  </PaginationItem>

                  {items.map((item) => (
                    <PaginationItem key={item}>
                      {typeof item === 'number' ? (
                        <PaginationLink
                          page={item}
                          className={cn(
                            'inline-flex h-7 min-w-7 items-center justify-center rounded-md px-2 font-mono text-xs transition-colors cursor-pointer',
                            'text-muted-foreground hover:bg-muted hover:text-foreground',
                            'data-current:bg-primary data-current:text-primary-foreground data-current:font-semibold',
                            focusRing,
                          )}
                        />
                      ) : (
                        <PaginationEllipsis className="inline-flex h-7 w-7 items-center justify-center text-muted-foreground">
                          <Ellipsis className="size-3.5" aria-hidden="true" />
                        </PaginationEllipsis>
                      )}
                    </PaginationItem>
                  ))}

                  <PaginationItem>
                    <PaginationNext
                      className={sdkButtonClass('outline', 'xs', 'gap-1 px-2')}
                    >
                      <span>Next</span>
                      <ChevronRight className="size-3.5" aria-hidden="true" />
                    </PaginationNext>
                  </PaginationItem>
                </>
              )}
            </PaginationList>
          </Pagination>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>Go to page</span>
            <Select
              items={pageItems}
              value={String(page)}
              onValueChange={(next) => {
                if (next) onPatchState({ page: Number(next) })
              }}
            >
              <SelectTrigger
                aria-label="Jump to topic page"
                className={cn(sdkSelectTriggerClass, 'h-7 w-20 font-mono')}
              >
                <SelectValue />
                <ChevronDown className="size-3" aria-hidden="true" />
              </SelectTrigger>
              <SelectContent sideOffset={4} className={sdkSelectContentClass}>
                {pageItems.map((p) => (
                  <SelectItem
                    key={p.value}
                    value={p.value}
                    className={cn(sdkSelectItemClass, 'font-mono')}
                  >
                    {p.label}
                    <SelectItemIndicator>
                      <Check className="size-3" aria-hidden="true" />
                    </SelectItemIndicator>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      )}
    </div>
  )
}

export function TopicsPage() {
  const { clusterId } = useParams({ strict: false }) as { clusterId: string }
  const { data: topics, isLoading, error, refetch } = useTopics(clusterId)
  const [createOpen, setCreateOpen] = useState(false)
  const [inspectTopic, setInspectTopic] = useState<Topic | null>(null)
  const listState = useAppStore(
    (state) => state.topicListStateByCluster[clusterId] ?? DEFAULT_LIST_STATE,
  )
  const setTopicListState = useAppStore((state) => state.setTopicListState)

  return (
    <>
      <TopicsView
        clusterId={clusterId}
        topics={topics}
        isLoading={isLoading}
        error={error as Error | null}
        listState={listState}
        onPatchState={(patch) => setTopicListState(clusterId, patch)}
        onRefresh={() => refetch()}
        onOpenCreate={() => setCreateOpen(true)}
        onQuickInspect={setInspectTopic}
      />
      <TopicQuickDrawer
        clusterId={clusterId}
        topic={inspectTopic}
        onClose={() => setInspectTopic(null)}
      />

      <WriteModeGate>
        <CreateTopicModal
          clusterId={clusterId}
          open={createOpen}
          onClose={() => setCreateOpen(false)}
        />
      </WriteModeGate>
    </>
  )
}
