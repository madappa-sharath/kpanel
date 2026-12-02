import type { GroupListState } from '#/stores/appStore'
import type { ConsumerGroup } from '#/types/consumer'

export type GroupSort = GroupListState['sortBy']

export const DEFAULT_GROUP_LIST_STATE: GroupListState = {
  search: '',
  stateFilter: '',
  sortBy: 'lag-desc',
  laggingOnly: false,
  page: 1,
}

export const SORT_OPTIONS: { value: GroupSort; label: string }[] = [
  { value: 'lag-desc', label: 'Highest lag' },
  { value: 'lag-asc', label: 'Lowest lag' },
  { value: 'members-desc', label: 'Most members' },
  { value: 'group-id', label: 'Group ID A–Z' },
]

/** The "Rebalancing" filter covers both rebalance phases. */
export const REBALANCING = 'Rebalancing'

export function isRebalancing(state: string) {
  return state === 'PreparingRebalance' || state === 'CompletingRebalance'
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const count = (groups: ConsumerGroup[], test: (g: ConsumerGroup) => boolean) =>
  groups.filter(test).length

export function summarizeGroups(groups: ConsumerGroup[]) {
  const stable = count(groups, (g) => g.state === 'Stable')
  return {
    total: groups.length,
    totalLag: sum(groups.map((g) => g.total_lag)),
    totalMembers: sum(groups.map((g) => g.members)),
    lagging: count(groups, (g) => g.total_lag > 0),
    stable,
    empty: count(groups, (g) => g.state === 'Empty'),
    rebalancing: count(groups, (g) => isRebalancing(g.state)),
    dead: count(groups, (g) => g.state === 'Dead'),
    stablePct: groups.length > 0 ? Math.round((stable / groups.length) * 100) : 0,
  }
}

export type GroupSummary = ReturnType<typeof summarizeGroups>

function matchesState(group: ConsumerGroup, stateFilter: string) {
  if (!stateFilter) return true
  if (stateFilter === REBALANCING) return isRebalancing(group.state)
  return group.state === stateFilter
}

/** Matches the group id or any topic it consumes. */
function matchesSearch(group: ConsumerGroup, query: string) {
  return [group.id, ...group.topics].some((text) => text.toLowerCase().includes(query))
}

const SORTERS: Record<GroupSort, (a: ConsumerGroup, b: ConsumerGroup) => number> = {
  'lag-desc': (a, b) => b.total_lag - a.total_lag,
  'lag-asc': (a, b) => a.total_lag - b.total_lag,
  'members-desc': (a, b) => b.members - a.members,
  'group-id': () => 0,
}

/** Filters by search, state and lag, then sorts. Ties fall back to group id. */
export function filterGroups(
  groups: ConsumerGroup[],
  { search, stateFilter, laggingOnly, sortBy }: {
    search: string
    stateFilter: string
    laggingOnly: boolean
    sortBy: GroupSort
  },
): ConsumerGroup[] {
  const query = search.trim().toLowerCase()
  return groups
    .filter(
      (g) =>
        (!query || matchesSearch(g, query)) &&
        matchesState(g, stateFilter) &&
        (!laggingOnly || g.total_lag > 0),
    )
    .sort((a, b) => SORTERS[sortBy](a, b) || a.id.localeCompare(b.id))
}
