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
  Activity,
  AlertTriangle,
  ArrowDownWideNarrow,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Ellipsis,
  LoaderCircle,
  RefreshCw,
  Search,
  Users,
  X,
} from 'lucide-react'
import { GroupTable } from '../../../../components/consumer-groups/GroupTable'
import { GroupQuickDrawer } from '../../../../components/consumer-groups/GroupQuickDrawer'
import { EmptyState } from '../../../../components/shared/EmptyState'
import { useConsumerGroups } from '../../../../hooks/useConsumerGroups'
import {
  useAppStore,
  type GroupListState,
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
import { cn, formatNumber } from '#/lib/utils'
import type { ConsumerGroup } from '../../../../types/consumer'

const PAGE_SIZE = 15

const DEFAULT_LIST_STATE: GroupListState = {
  search: '',
  stateFilter: '',
  sortBy: 'lag-desc',
  laggingOnly: false,
  page: 1,
}

const SORT_OPTIONS: { value: GroupListState['sortBy']; label: string }[] = [
  { value: 'lag-desc', label: 'Highest lag' },
  { value: 'lag-asc', label: 'Lowest lag' },
  { value: 'members-desc', label: 'Most members' },
  { value: 'group-id', label: 'Group ID A–Z' },
]

function isRebalancing(state: string) {
  return state === 'PreparingRebalance' || state === 'CompletingRebalance'
}

export interface ConsumerGroupsViewProps {
  clusterId: string
  groups?: ConsumerGroup[]
  isLoading?: boolean
  error?: Error | null
  listState: GroupListState
  onPatchState: (patch: Partial<GroupListState>) => void
  onRefresh?: () => Promise<unknown> | void
  onQuickInspect?: (group: ConsumerGroup) => void
}

export function ConsumerGroupsView({
  clusterId,
  groups,
  isLoading = false,
  error = null,
  listState,
  onPatchState,
  onRefresh,
  onQuickInspect,
}: ConsumerGroupsViewProps) {
  const { search, stateFilter, sortBy, laggingOnly = false } = listState

  const summary = useMemo(() => {
    const all = groups ?? []
    let totalLag = 0
    let maxLag = 0
    let totalMembers = 0
    let stable = 0
    let empty = 0
    let rebalancing = 0
    let dead = 0
    let lagging = 0

    for (const g of all) {
      totalLag += g.total_lag
      if (g.total_lag > maxLag) maxLag = g.total_lag
      totalMembers += g.members
      if (g.total_lag > 0) lagging += 1
      if (g.state === 'Stable') stable += 1
      else if (g.state === 'Empty') empty += 1
      else if (isRebalancing(g.state)) rebalancing += 1
      else if (g.state === 'Dead') dead += 1
    }

    return {
      total: all.length,
      totalLag,
      maxLag,
      totalMembers,
      stable,
      empty,
      rebalancing,
      dead,
      lagging,
      stablePct: all.length > 0 ? Math.round((stable / all.length) * 100) : 0,
    }
  }, [groups])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (groups ?? []).filter((g) => {
      if (q) {
        const matchesId = g.id.toLowerCase().includes(q)
        const matchesTopic = g.topics.some((t) => t.toLowerCase().includes(q))
        if (!matchesId && !matchesTopic) return false
      }
      if (stateFilter === 'Rebalancing') {
        if (!isRebalancing(g.state)) return false
      } else if (stateFilter && g.state !== stateFilter) {
        return false
      }
      if (laggingOnly && g.total_lag <= 0) return false
      return true
    })
  }, [groups, search, stateFilter, laggingOnly])

  const sortedGroups = useMemo(() => {
    return [...filtered].sort((a, b) => {
      if (sortBy === 'lag-asc')
        return a.total_lag - b.total_lag || a.id.localeCompare(b.id)
      if (sortBy === 'members-desc')
        return b.members - a.members || a.id.localeCompare(b.id)
      if (sortBy === 'group-id') return a.id.localeCompare(b.id)
      return b.total_lag - a.total_lag || a.id.localeCompare(b.id)
    })
  }, [filtered, sortBy])

  const pageCount = Math.max(1, Math.ceil(sortedGroups.length / PAGE_SIZE))
  const page = Math.min(Math.max(1, listState.page), pageCount)
  const pagedGroups = sortedGroups.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE,
  )
  const showPagination = sortedGroups.length > PAGE_SIZE
  const hasFilters = Boolean(search || stateFilter || laggingOnly)

  const pageItems = useMemo(
    () =>
      Array.from({ length: pageCount }, (_, i) => ({
        value: String(i + 1),
        label: String(i + 1),
      })),
    [pageCount],
  )

  return (
    <div className="mx-auto w-full max-w-7xl shrink-0 px-6 py-5">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Consumer Groups
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isLoading
              ? 'Loading consumer groups…'
              : `${formatNumber(summary.total)} groups · ${formatNumber(summary.totalMembers)} active members`}
          </p>
        </div>

        {onRefresh && (
          <Button
            onClick={() => onRefresh()}
            pendingAnnouncement="Refreshing consumer groups"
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
            Refresh groups
          </Button>
        )}
      </header>

      {!error && (
        <section aria-label="Consumer groups summary" className="mb-6">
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
                    <span>Total Groups</span>
                    <Users className="size-4" aria-hidden="true" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {formatNumber(summary.total)}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {formatNumber(summary.totalMembers)} active consumer
                    {summary.totalMembers === 1 ? '' : 's'}
                  </div>
                </div>

                <div className="flex min-h-[104px] flex-col justify-between rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Total Lag</span>
                    <Activity className="size-4" aria-hidden="true" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {formatNumber(summary.totalLag)}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {summary.lagging > 0
                      ? `${formatNumber(summary.lagging)} group${summary.lagging === 1 ? '' : 's'} with non-zero lag`
                      : 'All groups at log end'}
                  </div>
                </div>

                <div className="flex min-h-[104px] flex-col justify-between rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Stable Groups</span>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {summary.stablePct}%
                    </span>
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {formatNumber(summary.stable)}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {formatNumber(summary.empty)} empty ·{' '}
                    {formatNumber(summary.total)} total
                  </div>
                </div>

                <div
                  className={cn(
                    'flex min-h-[104px] flex-col justify-between rounded-xl border p-4',
                    summary.rebalancing + summary.dead > 0
                      ? 'border-amber-600/35 bg-amber-50/50 dark:bg-amber-950/30'
                      : 'border-border bg-card',
                  )}
                >
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Rebalancing / Dead</span>
                    <AlertTriangle
                      className={cn(
                        'size-4',
                        summary.rebalancing + summary.dead > 0
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-muted-foreground',
                      )}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {formatNumber(summary.rebalancing + summary.dead)}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {summary.rebalancing} rebalancing · {summary.dead} dead
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          aria-label="Filter by group state"
          value={stateFilter || 'all'}
          onValueChange={(next) =>
            onPatchState({
              stateFilter: !next || next === 'all' ? '' : next,
              page: 1,
            })
          }
          className={sdkSegmentedClass}
        >
          <SegmentedControlIndicator className={sdkSegmentedIndicatorClass} />
          <SegmentedControlItem value="all" className={sdkSegmentedItemClass}>
            All ({summary.total})
          </SegmentedControlItem>
          <SegmentedControlItem value="Stable" className={sdkSegmentedItemClass}>
            Stable ({summary.stable})
          </SegmentedControlItem>
          <SegmentedControlItem value="Empty" className={sdkSegmentedItemClass}>
            Empty ({summary.empty})
          </SegmentedControlItem>
          <SegmentedControlItem
            value="Rebalancing"
            className={sdkSegmentedItemClass}
          >
            Rebalancing ({summary.rebalancing})
          </SegmentedControlItem>
          <SegmentedControlItem value="Dead" className={sdkSegmentedItemClass}>
            Dead ({summary.dead})
          </SegmentedControlItem>
        </SegmentedControl>

        <div className="flex flex-wrap items-center gap-2.5">
          <Field className="flex flex-row items-center gap-2">
            <Switch
              checked={laggingOnly}
              onCheckedChange={(checked) =>
                onPatchState({ laggingOnly: checked, page: 1 })
              }
              className={sdkSwitchClass}
            >
              <SwitchThumb className={sdkSwitchThumbClass} />
            </Switch>
            <FieldLabel className="cursor-pointer text-xs font-medium text-foreground select-none">
              Lagging only
            </FieldLabel>
          </Field>

          <Select
            items={SORT_OPTIONS}
            value={sortBy}
            onValueChange={(next) => {
              if (next)
                onPatchState({
                  sortBy: next as GroupListState['sortBy'],
                  page: 1,
                })
            }}
          >
            <SelectTrigger
              aria-label="Sort consumer groups"
              className={cn(sdkSelectTriggerClass, 'w-40')}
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
            <SelectContent
              sideOffset={4}
              className={sdkSelectContentClass}
            >
              {SORT_OPTIONS.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                  className={sdkSelectItemClass}
                >
                  {opt.label}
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
              aria-label="Search consumer groups"
              placeholder="Search group or topic…"
              value={search}
              onValueChange={(value) =>
                onPatchState({ search: value, page: 1 })
              }
              className={sdkInputClass}
            />
            <InputClear
              aria-label="Clear group search"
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
              onClick={() =>
                onPatchState({
                  search: '',
                  stateFilter: '',
                  laggingOnly: false,
                  page: 1,
                })
              }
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
              <Skeleton className="h-4 w-52" />
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-4 w-24" />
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

      {!isLoading && !error && filtered.length === 0 && (
        <EmptyState
          icon={<Users size={32} />}
          title="No consumer groups found"
          description={
            hasFilters
              ? 'No consumer groups match the active filters.'
              : 'No consumer groups exist in this cluster yet.'
          }
          action={
            hasFilters ? (
              <Button
                onClick={() =>
                  onPatchState({
                    search: '',
                    stateFilter: '',
                    laggingOnly: false,
                    page: 1,
                  })
                }
                className={sdkButtonClass('outline', 'sm')}
              >
                Reset group filters
              </Button>
            ) : undefined
          }
        />
      )}

      {!isLoading && !error && filtered.length > 0 && (
        <GroupTable
          clusterId={clusterId}
          groups={pagedGroups}
          onQuickInspect={onQuickInspect}
        />
      )}

      {showPagination && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted-foreground tabular-nums">
            Showing {(page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, sortedGroups.length)} of{' '}
            {formatNumber(sortedGroups.length)} groups
          </p>

          <Pagination
            aria-label="Consumer groups pagination"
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
                aria-label="Jump to page"
                className={cn(sdkSelectTriggerClass, 'h-7 w-20 font-mono')}
              >
                <SelectValue />
                <ChevronDown className="size-3" aria-hidden="true" />
              </SelectTrigger>
              <SelectContent
                sideOffset={4}
                className={sdkSelectContentClass}
              >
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

export function GroupsPage() {
  const { clusterId } = useParams({ strict: false }) as { clusterId: string }
  const { data: groups, isLoading, error, refetch } = useConsumerGroups(clusterId)
  const [inspectGroup, setInspectGroup] = useState<ConsumerGroup | null>(null)
  const listState = useAppStore(
    (state) => state.groupListStateByCluster[clusterId] ?? DEFAULT_LIST_STATE,
  )
  const setGroupListState = useAppStore((state) => state.setGroupListState)

  return (
    <>
      <ConsumerGroupsView
        clusterId={clusterId}
        groups={groups}
        isLoading={isLoading}
        error={error as Error | null}
        listState={listState}
        onPatchState={(patch) => setGroupListState(clusterId, patch)}
        onRefresh={() => refetch()}
        onQuickInspect={setInspectGroup}
      />
      <GroupQuickDrawer
        clusterId={clusterId}
        group={inspectGroup}
        onClose={() => setInspectGroup(null)}
      />
    </>
  )
}
