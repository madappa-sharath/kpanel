import { useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { Page } from '#/components/shared/PageHeader'
import { SearchField } from '#/components/shared/SearchField'
import { StatusBadge } from '#/components/shared/StatusBadge'
import { TableSkeleton } from '#/components/shared/TableSkeleton'
import { ErrorBanner } from '#/components/ui/error-banner'
import { focusRing } from '#/components/sdk/styles'
import { useTopic } from '#/hooks/useTopics'
import { cn, formatNumber } from '#/lib/utils'
import type { TopicDetail, TopicPartition } from '#/types/topic'

type PartitionFilter = 'all' | 'issues' | 'skewed'
type Skew = 'Hot' | 'Cold' | null

/** Messages currently retained, or null when the offsets are unknown. */
function messageCountOf(p: TopicPartition) {
  if (p.log_start_offset < 0 || p.high_watermark < 0) return null
  return Math.max(0, p.high_watermark - p.log_start_offset)
}

const hasReplicaIssue = (p: TopicPartition) => p.leader < 0 || p.isr.length < p.replicas.length

/** Hot holds over twice the average message count, Cold under half. */
function skewOf(p: TopicPartition, average: number): Skew {
  const count = messageCountOf(p)
  if (count === null || average === 0) return null
  if (count > average * 2) return 'Hot'
  if (count < average * 0.5) return 'Cold'
  return null
}

/** Matches partition number, leader, or any replica broker id. */
function matchesQuery(p: TopicPartition, query: string) {
  return [p.partition, p.leader, ...p.replicas].some((n) => String(n).includes(query))
}

function ReplicaStatus({ partition }: { partition: TopicPartition }) {
  if (partition.leader < 0) return <StatusBadge variant="error" label="Offline" />
  if (partition.isr.length < partition.replicas.length) {
    return <StatusBadge variant="warn" label="Under-replicated" />
  }
  return <StatusBadge variant="ok" label="In Sync" />
}

const offsetOrDash = (offset: number) => (offset >= 0 ? formatNumber(offset) : '—')

function PartitionRow({
  clusterId,
  topicName,
  partition: p,
  skew,
}: {
  clusterId: string
  topicName: string
  partition: TopicPartition
  skew: Skew
}) {
  const messageCount = messageCountOf(p)
  const cell = 'px-4 py-2.5'

  return (
    <tr className="transition-colors hover:bg-muted/30">
      <td className={cn(cell, 'font-semibold text-foreground')}>#{p.partition}</td>
      <td className={cell}>
        {p.leader < 0 ? (
          <StatusBadge variant="error" label="Offline" />
        ) : (
          <Link
            to="/clusters/$clusterId/brokers/$brokerId"
            params={{ clusterId, brokerId: String(p.leader) }}
            className={cn('rounded text-foreground no-underline hover:underline', focusRing)}
          >
            broker-{p.leader}
          </Link>
        )}
      </td>
      <td className={cn(cell, 'text-muted-foreground')}>[{p.replicas.join(', ')}]</td>
      <td className={cn(cell, 'text-muted-foreground')}>[{p.isr.join(', ')}]</td>
      <td className={cn(cell, 'text-right text-muted-foreground')}>
        {offsetOrDash(p.log_start_offset)}
      </td>
      <td className={cn(cell, 'text-right text-foreground')}>{offsetOrDash(p.high_watermark)}</td>
      <td className={cn(cell, 'text-right')}>
        <div className="inline-flex items-center justify-end gap-2">
          <span className="text-foreground">
            {messageCount === null ? '—' : formatNumber(messageCount)}
          </span>
          {skew && (
            <span className="font-sans">
              <StatusBadge variant="warn" label={skew} />
            </span>
          )}
        </div>
      </td>
      <td className={cn(cell, 'font-sans')}>
        <ReplicaStatus partition={p} />
      </td>
      <td className={cn(cell, 'text-right font-sans')}>
        <Link
          to="/clusters/$clusterId/topics/$topicName/messages"
          params={{ clusterId, topicName }}
          search={{ partition: p.partition }}
          className={cn(
            'inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground no-underline hover:text-foreground',
            focusRing,
          )}
        >
          Messages
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </Link>
      </td>
    </tr>
  )
}

const COLUMNS: { label: string; numeric?: boolean }[] = [
  { label: 'Partition' },
  { label: 'Leader' },
  { label: 'Replicas' },
  { label: 'ISR' },
  { label: 'Start Offset', numeric: true },
  { label: 'High Watermark', numeric: true },
  { label: 'Messages', numeric: true },
  { label: 'Status' },
  { label: 'Browse', numeric: true },
]

export interface TopicPartitionsViewProps {
  clusterId: string
  topicName: string
  topic?: TopicDetail
  isLoading?: boolean
  error?: Error | null
}

export function TopicPartitionsView({
  clusterId,
  topicName,
  topic,
  isLoading = false,
  error = null,
}: TopicPartitionsViewProps) {
  const [filter, setFilter] = useState<PartitionFilter>('all')
  const [query, setQuery] = useState('')

  const partitions = useMemo(() => topic?.partitions ?? [], [topic])
  const averageMessages = useMemo(() => {
    const total = partitions.reduce((sum, p) => sum + (messageCountOf(p) ?? 0), 0)
    return partitions.length > 0 ? total / partitions.length : 0
  }, [partitions])

  if (isLoading) {
    return (
      <Page spacing="tab">
        <TableSkeleton
          rows={4}
          cells={['h-4 w-12', 'h-4 w-32', 'h-4 w-24']}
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

  const issueCount = partitions.filter(hasReplicaIssue).length
  const skewedCount = partitions.filter((p) => skewOf(p, averageMessages) !== null).length
  const q = query.trim().toLowerCase()
  const visible = partitions.filter(
    (p) =>
      (filter !== 'issues' || hasReplicaIssue(p)) &&
      (filter !== 'skewed' || skewOf(p, averageMessages) !== null) &&
      (!q || matchesQuery(p, q)),
  )

  return (
    <Page spacing="tab">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          label="Filter partitions"
          value={filter}
          onValueChange={setFilter}
          options={[
            { value: 'all', label: `All (${partitions.length})` },
            { value: 'issues', label: `Issues (${issueCount})` },
            { value: 'skewed', label: `Skewed (${skewedCount})` },
          ]}
        />
        <SearchField
          label="Filter by partition or broker"
          clearLabel="Clear partition filter"
          placeholder="Partition or broker ID…"
          value={query}
          onValueChange={setQuery}
          className="w-56"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {COLUMNS.map(({ label, numeric }) => (
                  <th key={label} className={cn('px-4 py-2.5', numeric && 'text-right')}>
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono tabular-nums">
              {visible.map((p) => (
                <PartitionRow
                  key={p.partition}
                  clusterId={clusterId}
                  topicName={topicName}
                  partition={p}
                  skew={skewOf(p, averageMessages)}
                />
              ))}
              {visible.length === 0 && (
                <tr>
                  <td
                    colSpan={COLUMNS.length}
                    className="px-4 py-8 text-center font-sans text-sm text-muted-foreground"
                  >
                    No partitions match your filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Page>
  )
}

export function TopicPartitionsPage() {
  const { clusterId, topicName } = useParams({ strict: false }) as {
    clusterId: string
    topicName: string
  }
  const { data: topic, isLoading, error } = useTopic(clusterId, topicName)

  return (
    <TopicPartitionsView
      clusterId={clusterId}
      topicName={topicName}
      topic={topic}
      isLoading={isLoading}
      error={error as Error | null}
    />
  )
}
