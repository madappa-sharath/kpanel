import { useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Activity, ArrowRight, BarChart3, Cpu, HardDrive, RefreshCw } from 'lucide-react'
import { useClusters } from '../../../../hooks/useCluster'
import { useClusterMetrics } from '../../../../hooks/useMetrics'
import { MetricsChart } from '../../../../components/metrics/MetricsChart'
import { MetricsErrorBanner } from '../../../../components/metrics/MetricsErrorBanner'
import { TimeRangePicker, type TimeRange } from '../../../../components/metrics/TimeRangePicker'
import { StatusBadge } from '../../../../components/shared/StatusBadge'
import { Skeleton } from '#/components/ui/skeleton'
import { sdkButtonClass } from '#/components/sdk/styles'
import { cn } from '#/lib/utils'
import type { MetricSeries, MetricsResponse } from '../../../../types/metrics'

const METRIC_CARDS = [
  { id: 'cpu_user', title: 'CPU User', subtitle: 'Broker user-space CPU utilization', icon: Cpu },
  { id: 'disk_used', title: 'Disk Used', subtitle: 'Kafka data log volume usage', icon: HardDrive },
  { id: 'bytes_in', title: 'Bytes In / sec', subtitle: 'Incoming producer throughput', icon: Activity },
  { id: 'bytes_out', title: 'Bytes Out / sec', subtitle: 'Outgoing consumer & replication throughput', icon: BarChart3 },
] as const

function formatLatest(series: MetricSeries | undefined): string {
  if (!series || series.datapoints.length === 0) return '—'
  const v = series.datapoints[series.datapoints.length - 1].v
  const unit = series.unit
  if (unit === 'Bytes/Second') {
    if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)} MB/s`
    if (v >= 1_000) return `${(v / 1_000).toFixed(1)} KB/s`
    return `${v.toFixed(0)} B/s`
  }
  if (unit === 'Bytes') {
    if (v >= 1_073_741_824) return `${(v / 1_073_741_824).toFixed(1)} GB`
    if (v >= 1_048_576) return `${(v / 1_048_576).toFixed(1)} MB`
    if (v >= 1_024) return `${(v / 1_024).toFixed(1)} KB`
    return `${v.toFixed(0)} B`
  }
  if (unit === 'Percent') return `${v.toFixed(1)}%`
  if (unit === 'Seconds') return `${v.toFixed(1)}s`
  return v.toLocaleString(undefined, { maximumFractionDigits: 1 })
}

export interface MetricsViewProps {
  clusterId: string
  isAWS: boolean
  region?: string
  range: TimeRange
  onRangeChange: (range: TimeRange) => void
  metricsData?: MetricsResponse
  isLoading: boolean
  isFetching?: boolean
  error?: Error | null
  onRefresh?: () => Promise<unknown> | void
}

export function MetricsView({
  clusterId,
  isAWS,
  region,
  range,
  onRangeChange,
  metricsData,
  isLoading,
  isFetching = false,
  error = null,
  onRefresh,
}: MetricsViewProps) {
  return (
    <div className="mx-auto w-full max-w-7xl shrink-0 px-6 py-5">
      {/* Header */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">Metrics</h1>
            {isAWS && <StatusBadge variant="msk" label={region ? `MSK · ${region}` : 'AWS MSK'} />}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            CloudWatch telemetry from the <span className="font-mono">AWS/Kafka</span> namespace
          </p>
        </div>

        {isAWS && (
          <div className="flex flex-wrap items-center gap-2">
            <TimeRangePicker value={range} onChange={onRangeChange} />
            {onRefresh && (
              <Button
                pendingAnnouncement="Refreshing CloudWatch metrics"
                onClick={onRefresh}
                className={sdkButtonClass('outline', 'sm')}
              >
                <RefreshCw
                  className={cn('size-3.5', isFetching && !isLoading && 'animate-spin')}
                  aria-hidden="true"
                />
                Refresh metrics
              </Button>
            )}
          </div>
        )}
      </div>

      {!isAWS ? (
        <div className="rounded-xl border border-border bg-card p-6">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <BarChart3 className="size-4" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  CloudWatch metrics require an AWS MSK cluster
                </h2>
                <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">
                  This cluster is configured as a self-hosted or generic Kafka connection. Import
                  an AWS MSK cluster to inspect CloudWatch CPU, disk, and network throughput charts.
                </p>
              </div>
            </div>
            <Link
              to="/clusters/$clusterId/brokers"
              params={{ clusterId }}
              className={sdkButtonClass('outline', 'sm')}
            >
              Inspect brokers
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : (
        <>
          <MetricsErrorBanner error={error} />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {METRIC_CARDS.map(({ id, title, subtitle, icon: Icon }) => {
              const series = metricsData?.series.find((s) => s.id === id)
              return (
                <section
                  key={id}
                  className="flex flex-col rounded-xl border border-border bg-card p-4"
                >
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Icon className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        <h2 className="text-xs font-semibold uppercase tracking-wider text-foreground">
                          {title}
                        </h2>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{subtitle}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      {isLoading ? (
                        <Skeleton className="h-5 w-16" />
                      ) : (
                        <p className="font-mono text-sm font-semibold tabular-nums text-foreground">
                          {formatLatest(series)}
                        </p>
                      )}
                      <p className="text-[10px] text-muted-foreground">Latest</p>
                    </div>
                  </div>
                  <MetricsChart series={series} isLoading={isLoading} height={190} />
                </section>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

export function MetricsPage() {
  const { clusterId } = useParams({ strict: false }) as { clusterId: string }
  const { data: clusters } = useClusters()
  const cluster = clusters?.find((c) => c.id === clusterId)
  const isAWS = cluster?.platform === 'aws'
  const [range, setRange] = useState<TimeRange>('3h')
  const {
    data: metricsData,
    isLoading,
    isFetching,
    error,
    refetch,
  } = useClusterMetrics(clusterId, isAWS, range)

  return (
    <MetricsView
      clusterId={clusterId}
      isAWS={isAWS}
      region={cluster?.platformConfig?.aws?.region}
      range={range}
      onRangeChange={setRange}
      metricsData={metricsData}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error as Error | null}
      onRefresh={() => refetch()}
    />
  )
}
