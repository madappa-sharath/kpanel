import { useMemo, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { ArrowDownWideNarrow, Database, HardDrive, Layers, MessageSquare, Plus, Shield } from 'lucide-react'
import { TopicTable, type TopicSortColumn } from '#/components/topics/TopicTable'
import { TopicQuickDrawer } from '#/components/topics/TopicQuickDrawer'
import { CreateTopicModal } from '#/components/topics/CreateTopicModal'
import {
  DEFAULT_TOPIC_LIST_STATE,
  SORT_PRESETS,
  defaultSortDir,
  filterTopics,
  sortTopics,
  sortValue,
  summarizeTopics,
  type HealthFilter,
  type TopicSortKey,
  type TopicSummary,
} from '#/components/topics/topicList'
import { EmptyState } from '#/components/shared/EmptyState'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { ListPagination, paginate } from '#/components/shared/ListPagination'
import { OptionSelect } from '#/components/shared/OptionSelect'
import { Page, PageHeader } from '#/components/shared/PageHeader'
import { RefreshButton } from '#/components/shared/RefreshButton'
import { SearchField } from '#/components/shared/SearchField'
import { StatCard, StatGrid } from '#/components/shared/StatCard'
import { SwitchField } from '#/components/shared/SwitchField'
import { TableSkeleton } from '#/components/shared/TableSkeleton'
import { WriteModeGate } from '#/components/shared/WriteModeControl'
import { ErrorBanner } from '#/components/ui/error-banner'
import { sdkButtonClass } from '#/components/sdk/styles'
import { useTopics } from '#/hooks/useTopics'
import { useAppStore, type TopicListState } from '#/stores/appStore'
import { cn, formatBytes, formatNumber } from '#/lib/utils'
import type { Topic } from '#/types/topic'

function TopicStats({ summary }: { summary: TopicSummary }) {
  const degraded = summary.degradedCount > 0

  return (
    <>
      <StatCard
        label="Total Topics"
        corner={<Database className="size-4" aria-hidden="true" />}
        value={formatNumber(summary.total)}
        detail={`${formatNumber(summary.userCount)} user · ${formatNumber(summary.internalCount)} internal`}
      />
      <StatCard
        label="Total Partitions"
        corner={<Layers className="size-4" aria-hidden="true" />}
        value={formatNumber(summary.totalPartitions)}
        detail={
          summary.largest ? (
            <span className="flex min-w-0 gap-1">
              <span className="shrink-0">Largest:</span>
              <span title={summary.largest.name} className="truncate font-mono text-foreground">
                {summary.largest.name}
              </span>
              <span className="shrink-0">({formatNumber(summary.largest.partitions)})</span>
            </span>
          ) : (
            'No user topics'
          )
        }
      />
      <StatCard
        label="Storage"
        corner={<HardDrive className="size-4" aria-hidden="true" />}
        value={summary.hasBytes ? formatBytes(summary.totalBytes) : '—'}
        detail={
          summary.hasMessageCount
            ? `${formatNumber(summary.totalMessages)} total messages`
            : 'Message counts unavailable'
        }
      />
      <StatCard
        label="ISR Health"
        toneClassName={
          degraded
            ? 'border-amber-600/35 bg-amber-50/50 dark:bg-amber-950/30'
            : undefined
        }
        corner={
          <span
            className={cn(
              'text-xs font-medium',
              degraded
                ? 'text-amber-800 dark:text-amber-300'
                : 'text-emerald-700 dark:text-emerald-400',
            )}
          >
            {degraded ? `${formatNumber(summary.degradedCount)} degraded` : 'All in-sync'}
          </span>
        }
        value={`${summary.healthyPct}%`}
        detail={`${formatNumber(summary.healthyCount)} of ${formatNumber(summary.total)} topics healthy`}
      />
    </>
  )
}

/** The toolbar presets, plus a "Custom" entry when a column header picked another order. */
function sortOptions(key: TopicSortKey, dir: TopicListState['sortDir']) {
  const options = SORT_PRESETS.map((preset) => ({
    value: sortValue(preset.key, preset.dir),
    label: preset.label,
  }))
  const current = sortValue(key, dir)
  if (!options.some((option) => option.value === current)) {
    options.push({ value: current, label: `Custom (${key})` })
  }
  return options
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

const NO_TOPICS: Topic[] = []

export function TopicsView({
  clusterId,
  topics = NO_TOPICS,
  isLoading = false,
  error = null,
  listState,
  onPatchState,
  onRefresh,
  onOpenCreate,
  onQuickInspect,
}: TopicsViewProps) {
  const [health, setHealth] = useState<HealthFilter>('all')
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)
  const setWriteModeEnabled = useAppStore((s) => s.setWriteModeEnabled)
  const {
    search,
    showInternal,
    sortKey = DEFAULT_TOPIC_LIST_STATE.sortKey,
    sortDir = DEFAULT_TOPIC_LIST_STATE.sortDir,
  } = listState

  const summary = useMemo(() => summarizeTopics(topics, showInternal), [topics, showInternal])
  const sortedTopics = useMemo(
    () => sortTopics(filterTopics(topics, { search, showInternal, health }), sortKey, sortDir),
    [topics, search, showInternal, health, sortKey, sortDir],
  )
  const { page, pageCount, pageItems } = paginate(sortedTopics, listState.page)

  const hasFilters = search !== '' || health !== 'all'
  const clearFilters = () => {
    setHealth('all')
    onPatchState({ search: '', page: 1 })
  }

  function sortByColumn(column: TopicSortColumn) {
    const key = column as TopicSortKey
    if (key === sortKey) {
      onPatchState({ sortDir: sortDir === 'asc' ? 'desc' : 'asc', page: 1 })
    } else {
      onPatchState({ sortKey: key, sortDir: defaultSortDir(key), page: 1 })
    }
  }

  function sortByPreset(value: string) {
    const preset = SORT_PRESETS.find((p) => sortValue(p.key, p.dir) === value)
    if (preset) onPatchState({ sortKey: preset.key, sortDir: preset.dir, page: 1 })
  }

  return (
    <Page>
      <PageHeader
        title="Topics"
        description={
          isLoading
            ? 'Loading topics…'
            : `${formatNumber(summary.total)} topics · ${formatNumber(summary.totalPartitions)} partitions`
        }
      >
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
            <RefreshButton onRefresh={onRefresh} pendingAnnouncement="Refreshing topics">
              Refresh topics
            </RefreshButton>
          )}
          {onOpenCreate && (
            <WriteModeGate>
              <Button onClick={onOpenCreate} className={sdkButtonClass('primary', 'sm')}>
                <Plus className="size-3.5" aria-hidden="true" />
                Create topic
              </Button>
            </WriteModeGate>
          )}
        </div>
      </PageHeader>

      {!error && (
        <StatGrid label="Topics summary" isLoading={isLoading}>
          <TopicStats summary={summary} />
        </StatGrid>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          label="Filter topics by health"
          value={health}
          onValueChange={(next) => {
            setHealth(next)
            onPatchState({ page: 1 })
          }}
          options={[
            { value: 'all', label: `All (${summary.scope.total})` },
            { value: 'healthy', label: `Healthy (${summary.scope.healthy})` },
            { value: 'degraded', label: `Degraded (${summary.scope.degraded})` },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          {summary.internalCount > 0 && (
            <SwitchField
              label={`Show internal (${summary.internalCount})`}
              checked={showInternal}
              onCheckedChange={(checked) => onPatchState({ showInternal: checked, page: 1 })}
            />
          )}
          <OptionSelect
            label="Sort topics"
            icon={ArrowDownWideNarrow}
            options={sortOptions(sortKey, sortDir)}
            value={sortValue(sortKey, sortDir)}
            onValueChange={sortByPreset}
            className="w-44"
          />
          <SearchField
            label="Search topics"
            clearLabel="Clear topic search"
            placeholder="Filter topics…"
            value={search}
            onValueChange={(value) => onPatchState({ search: value, page: 1 })}
            className="w-56"
          />
          {hasFilters && (
            <Button onClick={clearFilters} className={sdkButtonClass('ghost', 'sm')}>
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} cells={['h-4 w-56', 'h-4 w-20', 'h-5 w-16']} />
      ) : error ? (
        <ErrorBanner>{error.message}</ErrorBanner>
      ) : sortedTopics.length === 0 ? (
        <EmptyState
          icon={<MessageSquare size={32} />}
          title="No topics found"
          description={
            hasFilters ? 'No topics match the active filters.' : 'This cluster has no topics yet.'
          }
          action={
            hasFilters && (
              <Button onClick={clearFilters} className={sdkButtonClass('outline', 'sm')}>
                Reset topic filters
              </Button>
            )
          }
        />
      ) : (
        <TopicTable
          clusterId={clusterId}
          topics={pageItems}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={sortByColumn}
          onQuickInspect={onQuickInspect}
        />
      )}

      <ListPagination
        label="Topics pagination"
        jumpLabel="Jump to topic page"
        noun="topics"
        totalItems={sortedTopics.length}
        page={page}
        pageCount={pageCount}
        onPageChange={(next) => onPatchState({ page: next })}
      />
    </Page>
  )
}

export function TopicsPage() {
  const { clusterId } = useParams({ strict: false }) as { clusterId: string }
  const { data: topics, isLoading, error, refetch } = useTopics(clusterId)
  const [createOpen, setCreateOpen] = useState(false)
  const [inspectTopic, setInspectTopic] = useState<Topic | null>(null)
  const listState = useAppStore(
    (state) => state.topicListStateByCluster[clusterId] ?? DEFAULT_TOPIC_LIST_STATE,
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
        <CreateTopicModal clusterId={clusterId} open={createOpen} onClose={() => setCreateOpen(false)} />
      </WriteModeGate>
    </>
  )
}
