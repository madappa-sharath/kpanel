import { useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from '@ui-sdk/react/meter'
import { toast } from '@ui-sdk/react/toast'
import {
  ArrowLeft,
  BarChart2,
  Check,
  Copy,
  HardDrive,
} from 'lucide-react'
import { useClusters } from '../../../../hooks/useCluster'
import { useBrokers } from '../../../../hooks/useBrokers'
import { useBrokerMetrics } from '../../../../hooks/useMetrics'
import { useCopyToClipboard } from '../../../../hooks/useCopyToClipboard'
import { MetricsChart } from '../../../../components/metrics/MetricsChart'
import { MetricsErrorBanner } from '../../../../components/metrics/MetricsErrorBanner'
import {
  TimeRangePicker,
  type TimeRange,
} from '../../../../components/metrics/TimeRangePicker'
import { Skeleton } from '#/components/ui/skeleton'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { cn, formatBytes, formatNumber } from '#/lib/utils'

export function BrokerDetailPage() {
  const { clusterId, brokerId } = useParams({ strict: false }) as {
    clusterId: string
    brokerId: string
  }
  const { data: clusters } = useClusters()
  const { data: brokers, isLoading: brokersLoading } = useBrokers(clusterId)
  const { copy, isCopied } = useCopyToClipboard()
  const cluster = clusters?.find((c) => c.id === clusterId)
  const isAWS = cluster?.platform === 'aws'
  const [range, setRange] = useState<TimeRange>('3h')
  const {
    data: metricsData,
    isLoading: metricsLoading,
    error: metricsError,
  } = useBrokerMetrics(clusterId, brokerId, isAWS, range)

  const broker = brokers?.find((b) => String(b.nodeId) === brokerId)
  const totalLeaders = (brokers ?? []).reduce(
    (sum, b) => sum + b.leaderPartitions,
    0,
  )
  const totalReplicas = (brokers ?? []).reduce((sum, b) => sum + b.replicas, 0)
  const leaderPct =
    broker && totalLeaders > 0
      ? Math.round((broker.leaderPartitions / totalLeaders) * 100)
      : 0
  const replicaPct =
    broker && totalReplicas > 0
      ? Math.round((broker.replicas / totalReplicas) * 100)
      : 0
  const endpoint = broker ? `${broker.host}:${broker.port}` : null

  async function handleCopyEndpoint() {
    if (!endpoint) return
    const ok = await copy(endpoint, 'broker-endpoint')
    if (ok) {
      toast.success('Broker endpoint copied', { description: endpoint })
    } else {
      toast.error('Could not copy broker endpoint')
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl shrink-0 px-6 py-5">
      <header className="mb-5 border-b border-border pb-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="font-mono text-lg font-semibold tracking-tight text-foreground">
              broker-{brokerId}
            </h1>
            {broker?.isController && (
              <span className="inline-flex items-center rounded-full border border-amber-600/35 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                Controller
              </span>
            )}
            {endpoint && (
              <Button
                aria-label="Copy broker endpoint"
                onClick={handleCopyEndpoint}
                className={sdkButtonClass('ghost', 'xs', 'gap-1.5 font-mono text-xs')}
              >
                <span>{endpoint}</span>
                {isCopied('broker-endpoint') ? (
                  <Check
                    className="size-3.5 text-emerald-700 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="size-3" aria-hidden="true" />
                )}
              </Button>
            )}
          </div>

          <Link
            to="/clusters/$clusterId/brokers"
            params={{ clusterId }}
            className={cn(
              sdkButtonClass('outline', 'xs', 'no-underline'),
              focusRing,
            )}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            All brokers
          </Link>
        </div>

        <div className="flex min-h-9 flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg border border-border/80 bg-background/60 px-3.5 py-2 text-xs">
          {brokersLoading ? (
            <>
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3.5 w-20" />
              <Skeleton className="h-3.5 w-20" />
            </>
          ) : broker ? (
            <>
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Role</span>
                <span className="font-medium text-foreground">
                  {broker.isController ? 'Controller' : 'Broker'}
                </span>
              </div>
              <span className="h-3.5 w-px bg-border" aria-hidden="true" />
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Leaders</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {formatNumber(broker.leaderPartitions)}
                </span>
              </div>
              <span className="h-3.5 w-px bg-border" aria-hidden="true" />
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Replicas</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {formatNumber(broker.replicas)}
                </span>
              </div>
              <span className="h-3.5 w-px bg-border" aria-hidden="true" />
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Disk</span>
                <span className="font-mono font-semibold tabular-nums text-foreground">
                  {broker.logSizeBytes > 0
                    ? formatBytes(broker.logSizeBytes)
                    : '—'}
                </span>
              </div>
              <span className="h-3.5 w-px bg-border" aria-hidden="true" />
              <div className="flex items-center gap-1.5">
                <span className="text-muted-foreground">Rack</span>
                <span className="font-mono text-foreground">
                  {broker.rack ?? '—'}
                </span>
              </div>
            </>
          ) : (
            <span className="text-muted-foreground">
              Broker {brokerId} not found in cluster metadata
            </span>
          )}
        </div>
      </header>

      {broker && (
        <section
          aria-label="Cluster partition share"
          className="mb-6 rounded-xl border border-border bg-card p-5"
        >
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <HardDrive className="size-3.5" aria-hidden="true" />
              Cluster Partition Share
            </h2>
            <span className="text-xs text-muted-foreground">
              1 of {brokers?.length ?? 1} broker
              {(brokers?.length ?? 1) === 1 ? '' : 's'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <Meter
              value={leaderPct}
              min={0}
              max={100}
              getValueLabel={() =>
                `${formatNumber(broker.leaderPartitions)} of ${formatNumber(totalLeaders)} leader partitions (${leaderPct}%)`
              }
              className="flex flex-col gap-2"
            >
              <div className="flex items-center justify-between text-xs">
                <MeterLabel className="text-muted-foreground">
                  Leader partitions
                </MeterLabel>
                <MeterValue className="font-mono tabular-nums text-foreground">
                  {formatNumber(broker.leaderPartitions)} /{' '}
                  {formatNumber(totalLeaders)} ({leaderPct}%)
                </MeterValue>
              </div>
              <MeterTrack className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <MeterIndicator className="h-full rounded-full bg-foreground/70" />
              </MeterTrack>
            </Meter>

            <Meter
              value={replicaPct}
              min={0}
              max={100}
              getValueLabel={() =>
                `${formatNumber(broker.replicas)} of ${formatNumber(totalReplicas)} replicas (${replicaPct}%)`
              }
              className="flex flex-col gap-2"
            >
              <div className="flex items-center justify-between text-xs">
                <MeterLabel className="text-muted-foreground">
                  Total replicas
                </MeterLabel>
                <MeterValue className="font-mono tabular-nums text-foreground">
                  {formatNumber(broker.replicas)} /{' '}
                  {formatNumber(totalReplicas)} ({replicaPct}%)
                </MeterValue>
              </div>
              <MeterTrack className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <MeterIndicator className="h-full rounded-full bg-foreground/70" />
              </MeterTrack>
            </Meter>
          </div>
        </section>
      )}

      {isAWS ? (
        <section aria-label="CloudWatch broker metrics">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <BarChart2 className="size-3.5" aria-hidden="true" />
              CloudWatch Metrics
            </h2>
            <TimeRangePicker value={range} onChange={setRange} />
          </div>
          <MetricsErrorBanner error={metricsError as Error | null} />
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {[
              { id: 'cpu_user', title: 'CPU User %' },
              { id: 'disk_used', title: 'Disk Used %' },
              { id: 'bytes_in', title: 'Bytes In/sec' },
              { id: 'bytes_out', title: 'Bytes Out/sec' },
              { id: 'memory_used', title: 'Memory Used' },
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
      ) : (
        <div className="rounded-xl border border-dashed border-border bg-card/30 px-6 py-10 text-center">
          <p className="text-sm font-medium text-foreground">
            Broker CloudWatch metrics unavailable
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Per-broker CPU, disk, memory, and throughput charts are available
            for AWS MSK clusters.
          </p>
        </div>
      )}
    </div>
  )
}
