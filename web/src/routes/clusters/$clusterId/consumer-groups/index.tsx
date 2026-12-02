import { useMemo, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Activity, AlertTriangle, ArrowDownWideNarrow, Users } from 'lucide-react'
import { GroupTable } from '#/components/consumer-groups/GroupTable'
import { GroupQuickDrawer } from '#/components/consumer-groups/GroupQuickDrawer'
import {
  DEFAULT_GROUP_LIST_STATE,
  REBALANCING,
  SORT_OPTIONS,
  filterGroups,
  summarizeGroups,
  type GroupSummary,
} from '#/components/consumer-groups/groupList'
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
import { ErrorBanner } from '#/components/ui/error-banner'
import { sdkButtonClass } from '#/components/sdk/styles'
import { useConsumerGroups } from '#/hooks/useConsumerGroups'
import { useAppStore, type GroupListState } from '#/stores/appStore'
import { cn, formatNumber, pluralize } from '#/lib/utils'
import type { ConsumerGroup } from '#/types/consumer'

function GroupStats({ summary }: { summary: GroupSummary }) {
  const unhealthy = summary.rebalancing + summary.dead

  return (
    <>
      <StatCard
        label="Total Groups"
        corner={<Users className="size-4" aria-hidden="true" />}
        value={formatNumber(summary.total)}
        detail={`${formatNumber(summary.totalMembers)} active ${pluralize(summary.totalMembers, 'consumer')}`}
      />
      <StatCard
        label="Total Lag"
        corner={<Activity className="size-4" aria-hidden="true" />}
        value={formatNumber(summary.totalLag)}
        detail={
          summary.lagging > 0
            ? `${formatNumber(summary.lagging)} ${pluralize(summary.lagging, 'group')} with non-zero lag`
            : 'All groups at log end'
        }
      />
      <StatCard
        label="Stable Groups"
        corner={
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {summary.stablePct}%
          </span>
        }
        value={formatNumber(summary.stable)}
        detail={`${formatNumber(summary.empty)} empty · ${formatNumber(summary.total)} total`}
      />
      <StatCard
        label="Rebalancing / Dead"
        toneClassName={
          unhealthy > 0 ? 'border-amber-600/35 bg-amber-50/50 dark:bg-amber-950/30' : undefined
        }
        corner={
          <AlertTriangle
            className={cn(
              'size-4',
              unhealthy > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground',
            )}
            aria-hidden="true"
          />
        }
        value={formatNumber(unhealthy)}
        detail={`${summary.rebalancing} rebalancing · ${summary.dead} dead`}
      />
    </>
  )
}

const CLEARED_FILTERS: Partial<GroupListState> = {
  search: '',
  stateFilter: '',
  laggingOnly: false,
  page: 1,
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

const NO_GROUPS: ConsumerGroup[] = []

export function ConsumerGroupsView({
  clusterId,
  groups = NO_GROUPS,
  isLoading = false,
  error = null,
  listState,
  onPatchState,
  onRefresh,
  onQuickInspect,
}: ConsumerGroupsViewProps) {
  const { search, stateFilter, sortBy, laggingOnly = false } = listState

  const summary = useMemo(() => summarizeGroups(groups), [groups])
  const visibleGroups = useMemo(
    () => filterGroups(groups, { search, stateFilter, laggingOnly, sortBy }),
    [groups, search, stateFilter, laggingOnly, sortBy],
  )
  const { page, pageCount, pageItems } = paginate(visibleGroups, listState.page)
  const hasFilters = Boolean(search || stateFilter || laggingOnly)

  return (
    <Page>
      <PageHeader
        title="Consumer Groups"
        description={
          isLoading
            ? 'Loading consumer groups…'
            : `${formatNumber(summary.total)} groups · ${formatNumber(summary.totalMembers)} active members`
        }
      >
        {onRefresh && (
          <RefreshButton onRefresh={onRefresh} pendingAnnouncement="Refreshing consumer groups">
            Refresh groups
          </RefreshButton>
        )}
      </PageHeader>

      {!error && (
        <StatGrid label="Consumer groups summary" isLoading={isLoading} className="mb-6">
          <GroupStats summary={summary} />
        </StatGrid>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          label="Filter by group state"
          value={stateFilter || 'all'}
          onValueChange={(next) =>
            onPatchState({ stateFilter: next === 'all' ? '' : next, page: 1 })
          }
          options={[
            { value: 'all', label: `All (${summary.total})` },
            { value: 'Stable', label: `Stable (${summary.stable})` },
            { value: 'Empty', label: `Empty (${summary.empty})` },
            { value: REBALANCING, label: `Rebalancing (${summary.rebalancing})` },
            { value: 'Dead', label: `Dead (${summary.dead})` },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <SwitchField
            label="Lagging only"
            checked={laggingOnly}
            onCheckedChange={(checked) => onPatchState({ laggingOnly: checked, page: 1 })}
          />
          <OptionSelect
            label="Sort consumer groups"
            icon={ArrowDownWideNarrow}
            options={SORT_OPTIONS}
            value={sortBy}
            onValueChange={(next) => onPatchState({ sortBy: next, page: 1 })}
            className="w-40"
          />
          <SearchField
            label="Search consumer groups"
            clearLabel="Clear group search"
            placeholder="Search group or topic…"
            value={search}
            onValueChange={(value) => onPatchState({ search: value, page: 1 })}
            className="w-56"
          />
          {hasFilters && (
            <Button
              onClick={() => onPatchState(CLEARED_FILTERS)}
              className={sdkButtonClass('ghost', 'sm')}
            >
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} cells={['h-4 w-52', 'h-5 w-16', 'h-4 w-24']} />
      ) : error ? (
        <ErrorBanner>{error.message}</ErrorBanner>
      ) : visibleGroups.length === 0 ? (
        <EmptyState
          icon={<Users size={32} />}
          title="No consumer groups found"
          description={
            hasFilters
              ? 'No consumer groups match the active filters.'
              : 'No consumer groups exist in this cluster yet.'
          }
          action={
            hasFilters && (
              <Button
                onClick={() => onPatchState(CLEARED_FILTERS)}
                className={sdkButtonClass('outline', 'sm')}
              >
                Reset group filters
              </Button>
            )
          }
        />
      ) : (
        <GroupTable clusterId={clusterId} groups={pageItems} onQuickInspect={onQuickInspect} />
      )}

      <ListPagination
        label="Consumer groups pagination"
        jumpLabel="Jump to page"
        noun="groups"
        totalItems={visibleGroups.length}
        page={page}
        pageCount={pageCount}
        onPageChange={(next) => onPatchState({ page: next })}
      />
    </Page>
  )
}

export function GroupsPage() {
  const { clusterId } = useParams({ strict: false }) as { clusterId: string }
  const { data: groups, isLoading, error, refetch } = useConsumerGroups(clusterId)
  const [inspectGroup, setInspectGroup] = useState<ConsumerGroup | null>(null)
  const listState = useAppStore(
    (state) => state.groupListStateByCluster[clusterId] ?? DEFAULT_GROUP_LIST_STATE,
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
