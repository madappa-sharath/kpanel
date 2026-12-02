import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ArrowUpRight,
  Database,
  Layers,
  Server,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Skeleton } from '#/components/ui/skeleton'
import { focusRing } from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'
import type { ClusterOverview } from '#/types/broker'
import {
  HEALTH_TEXT_CLASS,
  type GroupStateCounts,
  type PartitionHealth,
} from './clusterHealth'

const cardClass =
  'flex min-h-[116px] flex-col justify-between rounded-xl border border-border bg-card p-4'

type CardDestination =
  | '/clusters/$clusterId/brokers'
  | '/clusters/$clusterId/topics'
  | '/clusters/$clusterId/consumer-groups'

interface StatCardProps {
  label: string
  icon: LucideIcon
  value: number | undefined
  /** Shown to the right of the value, e.g. "2 dead". */
  aside?: ReactNode
  detail: ReactNode
  /** When set, the whole card links to this cluster page. */
  link?: { to: CardDestination; clusterId: string }
}

function StatCard({ label, icon: Icon, value, aside, detail, link }: StatCardProps) {
  const content = (
    <>
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        <div className="flex items-center gap-1 text-muted-foreground">
          <Icon className="size-4" aria-hidden="true" />
          {link && (
            <ArrowUpRight
              className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          )}
        </div>
      </div>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <span className="font-mono text-3xl font-semibold tabular-nums text-foreground">
          {value === undefined ? '—' : formatNumber(value)}
        </span>
        {aside}
      </div>
      <div className="mt-2 text-xs text-muted-foreground">{detail}</div>
    </>
  )

  if (!link) return <div className={cardClass}>{content}</div>

  return (
    <Link
      to={link.to}
      params={{ clusterId: link.clusterId }}
      className={cn(
        cardClass,
        'group no-underline transition-colors hover:border-foreground/25 hover:bg-muted/30',
        focusRing,
      )}
    >
      {content}
    </Link>
  )
}

function StatCardSkeleton() {
  return (
    <div className={cardClass}>
      <Skeleton className="h-4 w-24" />
      <Skeleton className="h-8 w-16" />
      <Skeleton className="h-4 w-32" />
    </div>
  )
}

function GroupStateAlert({ states }: { states: GroupStateCounts | null }) {
  if (!states) return null
  if (states.dead > 0) {
    return <span className="text-xs font-medium text-destructive">{states.dead} dead</span>
  }
  if (states.rebalancing > 0) {
    return (
      <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
        {states.rebalancing} rebalancing
      </span>
    )
  }
  return null
}

function groupStateSummary(states: GroupStateCounts) {
  const parts = [
    `${formatNumber(states.stable)} stable`,
    `${formatNumber(states.empty)} empty`,
  ]
  if (states.other > 0) parts.push(`${formatNumber(states.other)} other`)
  return parts.join(' · ')
}

function partitionStatus(partitions: PartitionHealth) {
  switch (partitions.level) {
    case 'offline':
      return `${formatNumber(partitions.offline)} offline`
    case 'under-replicated':
      return `${formatNumber(partitions.underReplicated)} under-replicated`
    case 'healthy':
      return `${partitions.inSyncPercent}% in-sync`
  }
}

interface SummaryCardsProps {
  clusterId: string
  overview?: ClusterOverview
  groupStates: GroupStateCounts | null
  partitions: PartitionHealth
  isLoading: boolean
}

export function SummaryCards({
  clusterId,
  overview,
  groupStates,
  partitions,
  isLoading,
}: SummaryCardsProps) {
  const avgPartitionsPerTopic =
    overview && overview.topicCount > 0
      ? (overview.totalPartitions / overview.topicCount).toFixed(1)
      : null

  return (
    <section aria-label="Cluster summary" className="mb-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {isLoading ? (
          [0, 1, 2, 3].map((i) => <StatCardSkeleton key={i} />)
        ) : (
          <>
            <StatCard
              label="Brokers"
              icon={Server}
              value={overview?.brokerCount}
              link={{ to: '/clusters/$clusterId/brokers', clusterId }}
              detail={
                overview ? (
                  <>
                    Active controller:{' '}
                    <span className="font-mono text-foreground">#{overview.controllerId}</span>
                  </>
                ) : (
                  'Broker fleet'
                )
              }
            />

            <StatCard
              label="Topics"
              icon={Database}
              value={overview?.topicCount}
              link={{ to: '/clusters/$clusterId/topics', clusterId }}
              detail={
                avgPartitionsPerTopic
                  ? `~${avgPartitionsPerTopic} partitions / topic`
                  : 'Browse cluster topics'
              }
            />

            <StatCard
              label="Consumer Groups"
              icon={Users}
              value={overview?.consumerGroupCount}
              link={{ to: '/clusters/$clusterId/consumer-groups', clusterId }}
              aside={<GroupStateAlert states={groupStates} />}
              detail={
                groupStates
                  ? groupStateSummary(groupStates)
                  : 'Inspect members, offsets & lag'
              }
            />

            <StatCard
              label="Partitions"
              icon={Layers}
              value={overview ? partitions.total : undefined}
              detail={
                overview ? (
                  <span className={cn('font-medium', HEALTH_TEXT_CLASS[partitions.level])}>
                    {partitionStatus(partitions)}
                  </span>
                ) : (
                  'Replica coverage'
                )
              }
            />
          </>
        )}
      </div>
    </section>
  )
}
