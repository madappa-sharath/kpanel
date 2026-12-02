import type { ClusterOverview } from '#/types/broker'
import type { ConsumerGroup } from '#/types/consumer'

/** Worst partition condition in the cluster. */
export type PartitionHealthLevel = 'healthy' | 'under-replicated' | 'offline'

export interface PartitionHealth {
  total: number
  offline: number
  underReplicated: number
  inSync: number
  inSyncPercent: number
  level: PartitionHealthLevel
}

export function summarizePartitions(overview: ClusterOverview | undefined): PartitionHealth {
  const total = overview?.totalPartitions ?? 0
  const offline = overview?.offlinePartitions ?? 0
  const underReplicated = overview?.underReplicated ?? 0

  // The server counts offline partitions (leader < 0, ISR shorter than replicas)
  // in both offlinePartitions and underReplicated, so avoid subtracting them twice.
  const unhealthy = Math.max(underReplicated, offline)
  const inSync = Math.max(0, total - unhealthy)

  return {
    total,
    offline,
    underReplicated,
    inSync,
    inSyncPercent: total > 0 ? Math.round((inSync / total) * 100) : 100,
    level: offline > 0 ? 'offline' : underReplicated > 0 ? 'under-replicated' : 'healthy',
  }
}

/** Text color for each partition health level. */
export const HEALTH_TEXT_CLASS: Record<PartitionHealthLevel, string> = {
  healthy: 'text-emerald-700 dark:text-emerald-400',
  'under-replicated': 'text-amber-700 dark:text-amber-400',
  offline: 'text-destructive',
}

export interface GroupStateCounts {
  stable: number
  rebalancing: number
  dead: number
  empty: number
  other: number
}

const REBALANCING_STATES = new Set([
  'PreparingRebalance',
  'CompletingRebalance',
  'Assigning',
  'Reconciling',
])

export function countGroupStates(groups: ConsumerGroup[]): GroupStateCounts {
  const counts: GroupStateCounts = { stable: 0, rebalancing: 0, dead: 0, empty: 0, other: 0 }
  for (const { state } of groups) {
    if (state === 'Stable') counts.stable += 1
    else if (REBALANCING_STATES.has(state)) counts.rebalancing += 1
    else if (state === 'Dead') counts.dead += 1
    else if (state === 'Empty') counts.empty += 1
    else counts.other += 1
  }
  return counts
}
