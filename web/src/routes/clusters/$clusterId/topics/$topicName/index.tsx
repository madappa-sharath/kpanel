import { useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from '@ui-sdk/react/meter'
import { AlertTriangle, ArrowUpRight, CheckCircle2, OctagonAlert, Users } from 'lucide-react'
import { MetricsSection } from '#/components/metrics/MetricsSection'
import type { TimeRange } from '#/components/metrics/TimeRangePicker'
import { Page } from '#/components/shared/PageHeader'
import { StatusBadge, groupStateVariant } from '#/components/shared/StatusBadge'
import { ErrorBanner } from '#/components/ui/error-banner'
import { SectionTitle } from '#/components/ui/section-title'
import { Skeleton } from '#/components/ui/skeleton'
import { focusRing } from '#/components/sdk/styles'
import { useClusters } from '#/hooks/useCluster'
import { useConsumerGroups } from '#/hooks/useConsumerGroups'
import { useTopicMetrics } from '#/hooks/useMetrics'
import { useTopic } from '#/hooks/useTopics'
import { cn, formatBytes, formatNumber, formatRetention, pluralize } from '#/lib/utils'
import type { ConsumerGroup } from '#/types/consumer'
import type { TopicDetail } from '#/types/topic'

const TOPIC_METRICS = [
  { id: 'bytes_in', title: 'Bytes In/sec' },
  { id: 'bytes_out', title: 'Bytes Out/sec' },
]

const bytesOrDash = (bytes: number | null) => (bytes === null ? '—' : formatBytes(bytes))

function ReplicaHealthBanner({ topic }: { topic: TopicDetail }) {
  const underReplicated = topic.partitions.filter((p) => p.isr.length < p.replicas.length).length
  const offline = topic.partitions.filter((p) => p.leader < 0).length

  if (underReplicated === 0 && offline === 0) {
    return (
      <div className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-50/70 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
        <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
        All {topic.partitions.length} partitions have full in-sync replica sets
      </div>
    )
  }

  return (
    <div
      role="alert"
      className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-amber-600/35 bg-amber-50/70 px-4 py-3 text-sm dark:bg-amber-950/40"
    >
      {underReplicated > 0 && (
        <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
          <AlertTriangle className="size-4" aria-hidden="true" />
          {underReplicated} under-replicated {pluralize(underReplicated, 'partition')}
        </span>
      )}
      {offline > 0 && (
        <span className="inline-flex items-center gap-1.5 font-medium text-destructive">
          <OctagonAlert className="size-4" aria-hidden="true" />
          {offline} offline {pluralize(offline, 'partition')}
        </span>
      )}
    </div>
  )
}

function StorageSection({ topic }: { topic: TopicDetail }) {
  const config = (key: string) => topic.config[key]?.value
  const diskUsage = bytesOrDash(topic.log_size_bytes)
  const primaryData = bytesOrDash(topic.leader_log_size_bytes)
  const endOffset = Math.max(0, ...topic.partitions.map((p) => p.high_watermark))
  const primaryShare =
    topic.log_size_bytes && topic.leader_log_size_bytes !== null
      ? Math.round((topic.leader_log_size_bytes / topic.log_size_bytes) * 100)
      : null

  const tiles: { label: string; value: string; sub?: string }[] = [
    {
      label: 'Total Disk Usage',
      value: diskUsage,
      sub: topic.log_size_available ? 'includes replicas' : 'unavailable',
    },
    {
      label: 'Primary Data',
      value: primaryData,
      sub: topic.log_size_available ? 'leader replicas' : undefined,
    },
    {
      label: 'Replica Overhead',
      value: bytesOrDash(topic.replica_overhead_bytes),
      sub: `RF ${topic.partitions[0]?.replicas.length ?? '—'}`,
    },
    { label: 'Min ISR', value: config('min.insync.replicas') ?? '—' },
    { label: 'Retention', value: formatRetention(config('retention.ms')) },
    {
      label: 'Cleanup · Codec',
      value: `${config('cleanup.policy') ?? 'delete'} · ${config('compression.type') ?? 'producer'}`,
    },
  ]

  return (
    <section
      aria-label="Storage and durability"
      className="rounded-xl border border-border bg-card p-5 lg:col-span-7"
    >
      <SectionTitle>Storage &amp; Durability</SectionTitle>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {tiles.map(({ label, value, sub }) => (
          <div key={label} className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
            <div className="text-[11px] text-muted-foreground">{label}</div>
            <div className="mt-1 truncate font-mono text-sm font-semibold tabular-nums text-foreground">
              {value}
            </div>
            {sub && <div className="mt-0.5 text-[11px] text-muted-foreground">{sub}</div>}
          </div>
        ))}
      </div>

      {primaryShare !== null && (
        <div className="mt-4 border-t border-border pt-4">
          <Meter
            value={primaryShare}
            min={0}
            max={100}
            getValueLabel={(_v, d) =>
              `${primaryData} primary data out of ${diskUsage} total (${d.formatted})`
            }
            className="flex flex-col gap-1.5"
          >
            <div className="flex items-center justify-between text-xs">
              <MeterLabel className="text-muted-foreground">Primary vs replicated footprint</MeterLabel>
              <MeterValue className="font-mono text-xs tabular-nums text-foreground">
                {`${primaryShare}% primary · max end offset ${formatNumber(endOffset)}`}
              </MeterValue>
            </div>
            <MeterTrack className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <MeterIndicator className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500" />
            </MeterTrack>
          </Meter>
        </div>
      )}
    </section>
  )
}

/** Leader partitions per broker. Skewed when one broker leads 1.5× the average. */
function LeaderDistribution({ clusterId, topic }: { clusterId: string; topic: TopicDetail }) {
  const leaderCount = new Map<number, number>()
  for (const { leader } of topic.partitions) {
    if (leader >= 0) leaderCount.set(leader, (leaderCount.get(leader) ?? 0) + 1)
  }
  const entries = [...leaderCount.entries()].sort(([a], [b]) => a - b)
  const counts = [...leaderCount.values()]
  const average = counts.length > 0 ? counts.reduce((a, b) => a + b, 0) / counts.length : 0
  const isBalanced = average === 0 || Math.max(...counts) <= average * 1.5
  const total = topic.partitions.length

  return (
    <section
      aria-label="Partition leader distribution"
      className="rounded-xl border border-border bg-card p-5 lg:col-span-5"
    >
      <div className="flex items-center justify-between gap-2">
        <SectionTitle>Leader Distribution</SectionTitle>
        <StatusBadge variant={isBalanced ? 'ok' : 'warn'} label={isBalanced ? 'Balanced' : 'Skewed'} />
      </div>

      <div className="mt-4 flex flex-col gap-3">
        {entries.map(([brokerId, count]) => (
          <div key={brokerId} className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-xs">
              <Link
                to="/clusters/$clusterId/brokers/$brokerId"
                params={{ clusterId, brokerId: String(brokerId) }}
                className={cn(
                  'inline-flex items-center gap-1 rounded font-mono font-medium text-foreground no-underline hover:underline',
                  focusRing,
                )}
              >
                broker-{brokerId}
                <ArrowUpRight className="size-3" aria-hidden="true" />
              </Link>
              <span className="font-mono text-muted-foreground tabular-nums">
                {count} {pluralize(count, 'leader')} ({total > 0 ? Math.round((count / total) * 100) : 0}%)
              </span>
            </div>
            <Meter
              value={count}
              min={0}
              max={Math.max(total, 1)}
              aria-label={`Leader partitions on broker ${brokerId}`}
            >
              <MeterTrack className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <MeterIndicator
                  className={cn(
                    'h-full rounded-full',
                    isBalanced ? 'bg-emerald-600 dark:bg-emerald-500' : 'bg-amber-500',
                  )}
                />
              </MeterTrack>
            </Meter>
          </div>
        ))}
      </div>
    </section>
  )
}

const groupColumns = 'grid grid-cols-[minmax(0,1fr)_120px_110px] items-center gap-3 px-4'

function SubscribedGroups({ clusterId, groups }: { clusterId: string; groups: ConsumerGroup[] }) {
  return (
    <section aria-label="Active consumer groups" className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <SectionTitle>Consumer Groups ({groups.length})</SectionTitle>
        <Link
          to="/clusters/$clusterId/consumer-groups"
          params={{ clusterId }}
          className={cn(
            'inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground no-underline hover:text-foreground',
            focusRing,
          )}
        >
          All consumer groups
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {groups.length === 0 ? (
        <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
          <Users className="size-4" aria-hidden="true" />
          No consumer groups subscribed to this topic
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div
            className={cn(
              groupColumns,
              'border-b border-border bg-muted/40 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground',
            )}
          >
            <span>Group ID</span>
            <span>State</span>
            <span className="text-right">Total Lag</span>
          </div>
          <div className="divide-y divide-border">
            {groups.map((group) => (
              <div key={group.id} className={cn(groupColumns, 'py-2.5 transition-colors hover:bg-muted/35')}>
                <Link
                  to="/clusters/$clusterId/consumer-groups/$groupId/offsets"
                  params={{ clusterId, groupId: group.id }}
                  className={cn(
                    'truncate rounded font-mono text-xs font-semibold text-foreground no-underline hover:underline',
                    focusRing,
                  )}
                >
                  {group.id}
                </Link>
                <div>
                  <StatusBadge variant={groupStateVariant(group.state)} label={group.state} />
                </div>
                <span
                  className={cn(
                    'text-right font-mono text-xs tabular-nums',
                    group.total_lag > 0 ? 'text-foreground' : 'text-muted-foreground',
                  )}
                >
                  {formatNumber(group.total_lag)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  )
}

function TopicMetrics({ clusterId, topicName }: { clusterId: string; topicName: string }) {
  const [range, setRange] = useState<TimeRange>('3h')
  const { data, isLoading, error } = useTopicMetrics(clusterId, topicName, true, range)

  return (
    <MetricsSection
      label="CloudWatch metrics"
      charts={TOPIC_METRICS}
      data={data}
      isLoading={isLoading}
      error={error as Error | null}
      range={range}
      onRangeChange={setRange}
    />
  )
}

export function TopicOverviewPage() {
  const { clusterId, topicName } = useParams({ strict: false }) as {
    clusterId: string
    topicName: string
  }
  const { data: topic, isLoading, error } = useTopic(clusterId, topicName)
  const { data: allGroups = [] } = useConsumerGroups(clusterId)
  const { data: clusters } = useClusters()
  const isAWS = clusters?.find((c) => c.id === clusterId)?.platform === 'aws'

  if (isLoading) {
    return (
      <Page spacing="tab">
        <Skeleton className="mb-5 h-11 w-full rounded-lg" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-56 rounded-xl lg:col-span-7" />
          <Skeleton className="h-56 rounded-xl lg:col-span-5" />
        </div>
      </Page>
    )
  }
  if (error) {
    return (
      <Page spacing="tab">
        <ErrorBanner>{(error as Error).message}</ErrorBanner>
      </Page>
    )
  }
  if (!topic) return null

  const subscribedGroups = allGroups
    .filter((g) => g.topics.includes(topicName))
    .sort((a, b) => b.total_lag - a.total_lag || a.id.localeCompare(b.id))

  return (
    <Page spacing="tab">
      <ReplicaHealthBanner topic={topic} />
      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <StorageSection topic={topic} />
        <LeaderDistribution clusterId={clusterId} topic={topic} />
      </div>
      <SubscribedGroups clusterId={clusterId} groups={subscribedGroups} />
      {isAWS && <TopicMetrics clusterId={clusterId} topicName={topicName} />}
    </Page>
  )
}
