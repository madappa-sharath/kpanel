import { useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from '@ui-sdk/react/meter'
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  OctagonAlert,
  Users,
} from 'lucide-react'
import { useTopic } from '../../../../../hooks/useTopics'
import { useConsumerGroups } from '../../../../../hooks/useConsumerGroups'
import { useClusters } from '../../../../../hooks/useCluster'
import { useTopicMetrics } from '../../../../../hooks/useMetrics'
import { MetricsChart } from '../../../../../components/metrics/MetricsChart'
import { MetricsErrorBanner } from '../../../../../components/metrics/MetricsErrorBanner'
import {
  TimeRangePicker,
  type TimeRange,
} from '../../../../../components/metrics/TimeRangePicker'
import {
  StatusBadge,
  groupStateVariant,
} from '../../../../../components/shared/StatusBadge'
import { Skeleton } from '#/components/ui/skeleton'
import { focusRing } from '#/components/sdk/styles'
import {
  cn,
  formatBytes,
  formatNumber,
  formatRetention,
} from '../../../../../lib/utils'

export function TopicOverviewPage() {
  const { clusterId, topicName } = useParams({ strict: false }) as {
    clusterId: string
    topicName: string
  }
  const { data: topic, isLoading, error } = useTopic(clusterId, topicName)
  const { data: allGroups } = useConsumerGroups(clusterId)
  const { data: clusters } = useClusters()
  const cluster = clusters?.find((c) => c.id === clusterId)
  const isAWS = cluster?.platform === 'aws'
  const [range, setRange] = useState<TimeRange>('3h')
  const {
    data: metricsData,
    isLoading: metricsLoading,
    error: metricsError,
  } = useTopicMetrics(clusterId, topicName, isAWS, range)

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <Skeleton className="mb-5 h-11 w-full rounded-lg" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-56 rounded-xl lg:col-span-7" />
          <Skeleton className="h-56 rounded-xl lg:col-span-5" />
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div
          role="alert"
          className="rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {(error as Error).message}
        </div>
      </div>
    )
  }

  if (!topic) return null

  const underReplicated = topic.partitions.filter(
    (p) => p.isr.length < p.replicas.length,
  ).length
  const offline = topic.partitions.filter((p) => p.leader < 0).length

  const leaderCount: Record<number, number> = {}
  for (const p of topic.partitions) {
    if (p.leader >= 0) {
      leaderCount[p.leader] = (leaderCount[p.leader] ?? 0) + 1
    }
  }

  const endOffset =
    topic.partitions.length > 0
      ? Math.max(...topic.partitions.map((p) => p.high_watermark))
      : 0

  const retentionMs = topic.config['retention.ms']?.value
  const minISR = topic.config['min.insync.replicas']?.value ?? '—'
  const cleanupPolicy = topic.config['cleanup.policy']?.value ?? 'delete'
  const compressionType = topic.config['compression.type']?.value ?? 'producer'
  const replicationFactor = topic.partitions[0]?.replicas.length ?? '—'
  const diskUsage =
    topic.log_size_bytes === null ? '—' : formatBytes(topic.log_size_bytes)
  const primaryData =
    topic.leader_log_size_bytes === null
      ? '—'
      : formatBytes(topic.leader_log_size_bytes)
  const replicaOverhead =
    topic.replica_overhead_bytes === null
      ? '—'
      : formatBytes(topic.replica_overhead_bytes)

  const primaryShare =
    topic.log_size_bytes &&
    topic.log_size_bytes > 0 &&
    topic.leader_log_size_bytes !== null
      ? Math.round((topic.leader_log_size_bytes / topic.log_size_bytes) * 100)
      : null

  const leaderEntries = Object.entries(leaderCount).sort(
    ([a], [b]) => Number(a) - Number(b),
  )
  const leaderCounts = Object.values(leaderCount)
  const avgLeaders =
    leaderCounts.length > 0
      ? leaderCounts.reduce((a, b) => a + b, 0) / leaderCounts.length
      : 0
  const maxLeaders = leaderCounts.length > 0 ? Math.max(...leaderCounts) : 0
  const isBalanced = avgLeaders === 0 || maxLeaders <= avgLeaders * 1.5

  const activeGroups = (allGroups ?? [])
    .filter((g) => g.topics.includes(topicName))
    .sort((a, b) => b.total_lag - a.total_lag || a.id.localeCompare(b.id))

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      {underReplicated > 0 || offline > 0 ? (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-amber-600/35 bg-amber-50/70 px-4 py-3 text-sm dark:bg-amber-950/40"
        >
          {underReplicated > 0 && (
            <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
              <AlertTriangle className="size-4" aria-hidden="true" />
              {underReplicated} under-replicated partition
              {underReplicated === 1 ? '' : 's'}
            </span>
          )}
          {offline > 0 && (
            <span className="inline-flex items-center gap-1.5 font-medium text-destructive">
              <OctagonAlert className="size-4" aria-hidden="true" />
              {offline} offline partition{offline === 1 ? '' : 's'}
            </span>
          )}
        </div>
      ) : (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-emerald-600/30 bg-emerald-50/70 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
          All {topic.partitions.length} partitions have full in-sync replica sets
        </div>
      )}

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section
          aria-label="Storage and durability"
          className="rounded-xl border border-border bg-card p-5 lg:col-span-7"
        >
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Storage &amp; Durability
          </h2>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              {
                label: 'Total Disk Usage',
                value: diskUsage,
                sub: topic.log_size_available
                  ? 'includes replicas'
                  : 'unavailable',
              },
              {
                label: 'Primary Data',
                value: primaryData,
                sub: topic.log_size_available ? 'leader replicas' : undefined,
              },
              {
                label: 'Replica Overhead',
                value: replicaOverhead,
                sub: `RF ${replicationFactor}`,
              },
              { label: 'Min ISR', value: minISR },
              { label: 'Retention', value: formatRetention(retentionMs) },
              {
                label: 'Cleanup · Codec',
                value: `${cleanupPolicy} · ${compressionType}`,
              },
            ].map(({ label, value, sub }) => (
              <div
                key={label}
                className="rounded-lg border border-border bg-background/60 px-3 py-2.5"
              >
                <div className="text-[11px] text-muted-foreground">{label}</div>
                <div className="mt-1 truncate font-mono text-sm font-semibold tabular-nums text-foreground">
                  {value}
                </div>
                {sub && (
                  <div className="mt-0.5 text-[11px] text-muted-foreground">
                    {sub}
                  </div>
                )}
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
                  <MeterLabel className="text-muted-foreground">
                    Primary vs replicated footprint
                  </MeterLabel>
                  <MeterValue className="font-mono text-xs tabular-nums text-foreground">
                    {primaryShare}% primary · max end offset{' '}
                    {formatNumber(endOffset)}
                  </MeterValue>
                </div>
                <MeterTrack className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <MeterIndicator className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500" />
                </MeterTrack>
              </Meter>
            </div>
          )}
        </section>

        <section
          aria-label="Partition leader distribution"
          className="rounded-xl border border-border bg-card p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Leader Distribution
            </h2>
            <StatusBadge
              variant={isBalanced ? 'ok' : 'warn'}
              label={isBalanced ? 'Balanced' : 'Skewed'}
            />
          </div>

          <div className="mt-4 flex flex-col gap-3">
            {leaderEntries.map(([brokerId, count]) => {
              const pct =
                topic.partitions.length > 0
                  ? Math.round((count / topic.partitions.length) * 100)
                  : 0
              return (
                <div key={brokerId} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs">
                    <Link
                      to="/clusters/$clusterId/brokers/$brokerId"
                      params={{ clusterId, brokerId }}
                      className={cn(
                        'inline-flex items-center gap-1 rounded font-mono font-medium text-foreground no-underline hover:underline',
                        focusRing,
                      )}
                    >
                      broker-{brokerId}
                      <ArrowUpRight className="size-3" aria-hidden="true" />
                    </Link>
                    <span className="font-mono text-muted-foreground tabular-nums">
                      {count} leader{count === 1 ? '' : 's'} ({pct}%)
                    </span>
                  </div>
                  <Meter
                    value={count}
                    min={0}
                    max={Math.max(topic.partitions.length, 1)}
                    aria-label={`Leader partitions on broker ${brokerId}`}
                  >
                    <MeterTrack className="h-2 w-full overflow-hidden rounded-full bg-muted">
                      <MeterIndicator
                        className={cn(
                          'h-full rounded-full',
                          isBalanced
                            ? 'bg-emerald-600 dark:bg-emerald-500'
                            : 'bg-amber-500',
                        )}
                      />
                    </MeterTrack>
                  </Meter>
                </div>
              )
            })}
          </div>
        </section>
      </div>

      <section aria-label="Active consumer groups" className="mb-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Consumer Groups ({activeGroups.length})
          </h2>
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

        {activeGroups.length === 0 ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-dashed border-border p-6 text-sm text-muted-foreground">
            <Users className="size-4" aria-hidden="true" />
            No consumer groups subscribed to this topic
          </div>
        ) : (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="grid grid-cols-[minmax(0,1fr)_120px_110px] items-center gap-3 border-b border-border bg-muted/40 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Group ID</span>
              <span>State</span>
              <span className="text-right">Total Lag</span>
            </div>
            <div className="divide-y divide-border">
              {activeGroups.map((g) => (
                <div
                  key={g.id}
                  className="grid grid-cols-[minmax(0,1fr)_120px_110px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/35"
                >
                  <Link
                    to="/clusters/$clusterId/consumer-groups/$groupId/offsets"
                    params={{ clusterId, groupId: g.id }}
                    className={cn(
                      'truncate rounded font-mono text-xs font-semibold text-foreground no-underline hover:underline',
                      focusRing,
                    )}
                  >
                    {g.id}
                  </Link>
                  <div>
                    <StatusBadge
                      variant={groupStateVariant(g.state)}
                      label={g.state}
                    />
                  </div>
                  <span
                    className={cn(
                      'text-right font-mono text-xs tabular-nums',
                      g.total_lag > 0
                        ? 'text-foreground'
                        : 'text-muted-foreground',
                    )}
                  >
                    {formatNumber(g.total_lag)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {isAWS && (
        <section aria-label="CloudWatch metrics">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              CloudWatch Metrics
            </h2>
            <TimeRangePicker value={range} onChange={setRange} />
          </div>
          <MetricsErrorBanner error={metricsError as Error | null} />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {[
              { id: 'bytes_in', title: 'Bytes In/sec' },
              { id: 'bytes_out', title: 'Bytes Out/sec' },
            ].map(({ id, title }) => (
              <div
                key={id}
                className="rounded-xl border border-border bg-card p-4"
              >
                <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  {title}
                </p>
                <MetricsChart
                  series={metricsData?.series.find((s) => s.id === id)}
                  isLoading={metricsLoading}
                />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
