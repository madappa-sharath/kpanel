import { useMemo, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import { Check, ChevronDown } from 'lucide-react'
import { SessionHistory } from '../../../../../components/consumer-groups/SessionHistory'
import { useClusters } from '../../../../../hooks/useCluster'
import {
  useConsumerMetrics,
  useTopicMetrics,
} from '../../../../../hooks/useMetrics'
import { MetricsChart } from '../../../../../components/metrics/MetricsChart'
import { MetricsErrorBanner } from '../../../../../components/metrics/MetricsErrorBanner'
import {
  TimeRangePicker,
  type TimeRange,
} from '../../../../../components/metrics/TimeRangePicker'
import {
  sdkSelectContentClass,
  sdkSelectItemClass,
  sdkSelectTriggerClass,
} from '#/components/sdk/styles'
import { cn } from '#/lib/utils'

export function GroupLagPage() {
  const { clusterId, groupId } = useParams({ strict: false }) as {
    clusterId: string
    groupId: string
  }
  const { data: clusters } = useClusters()
  const cluster = clusters?.find((c) => c.id === clusterId)
  const isAWS = cluster?.platform === 'aws'
  const [range, setRange] = useState<TimeRange>('3h')
  const [topicOverride, setTopicOverride] = useState<string | null>(null)
  const {
    data: metricsData,
    isLoading: metricsLoading,
    error: metricsError,
  } = useConsumerMetrics(clusterId, groupId, isAWS, range)

  const sumLagSeries =
    metricsData?.series.filter((s) => s.id.startsWith('sum_lag')) ?? []
  const timeLagSeries =
    metricsData?.series.filter((s) => s.id.startsWith('time_lag')) ?? []

  const topics = useMemo(() => {
    const set = new Set<string>()
    for (const s of sumLagSeries) if (s.label) set.add(s.label)
    for (const s of timeLagSeries) if (s.label) set.add(s.label)
    return Array.from(set).sort()
  }, [sumLagSeries, timeLagSeries])

  const effectiveTopic =
    topicOverride && topics.includes(topicOverride) ? topicOverride : topics[0]
  const selectedSumLag = sumLagSeries.find((s) => s.label === effectiveTopic)
  const selectedTimeLag = timeLagSeries.find((s) => s.label === effectiveTopic)

  const {
    data: topicMetrics,
    isLoading: topicMetricsLoading,
    error: topicMetricsError,
  } = useTopicMetrics(
    clusterId,
    effectiveTopic ?? '',
    isAWS && !!effectiveTopic,
    range,
  )
  const bytesIn = topicMetrics?.series.find((s) => s.id === 'bytes_in')
  const bytesOut = topicMetrics?.series.find((s) => s.id === 'bytes_out')

  return (
    <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-6 p-6">
      <SessionHistory clusterId={clusterId} groupId={groupId} />

      {isAWS && (
        <div className="min-w-0">
          <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              CloudWatch Lag
            </p>
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
              {topics.length > 1 && effectiveTopic && (
                <Select
                  items={topics}
                  value={effectiveTopic}
                  onValueChange={(v) => {
                    if (v) setTopicOverride(v)
                  }}
                >
                  <SelectTrigger
                    aria-label="CloudWatch topic"
                    className={cn(sdkSelectTriggerClass, 'w-56 font-mono')}
                  >
                    <SelectValue />
                    <ChevronDown
                      className="size-3.5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </SelectTrigger>
                  <SelectContent
                    sideOffset={4}
                    className={sdkSelectContentClass}
                  >
                    {topics.map((t) => (
                      <SelectItem
                        key={t}
                        value={t}
                        className={cn(sdkSelectItemClass, 'font-mono')}
                      >
                        <span className="truncate">{t}</span>
                        <SelectItemIndicator>
                          <Check className="size-3.5" aria-hidden="true" />
                        </SelectItemIndicator>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <TimeRangePicker value={range} onChange={setRange} />
            </div>
          </div>
          <MetricsErrorBanner error={metricsError as Error | null} />
          {!metricsError && (
            <MetricsErrorBanner error={topicMetricsError as Error | null} />
          )}

          {metricsLoading ? (
            <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
              <div className="min-w-0 rounded-xl border border-border bg-card p-4">
                <p className="mb-2 text-xs text-muted-foreground">Offset Lag</p>
                <MetricsChart series={null} isLoading />
              </div>
              <div className="min-w-0 rounded-xl border border-border bg-card p-4">
                <p className="mb-2 text-xs text-muted-foreground">Time Lag</p>
                <MetricsChart series={null} isLoading />
              </div>
            </div>
          ) : effectiveTopic ? (
            <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
              <div className="min-w-0 rounded-xl border border-border bg-card p-4">
                <p className="mb-2 min-w-0 truncate text-xs text-muted-foreground">
                  Offset Lag — <span className="font-mono">{effectiveTopic}</span>
                </p>
                <MetricsChart
                  series={
                    selectedSumLag
                      ? { ...selectedSumLag, label: 'SumOffsetLag' }
                      : null
                  }
                />
              </div>
              <div className="min-w-0 rounded-xl border border-border bg-card p-4">
                <p className="mb-2 min-w-0 truncate text-xs text-muted-foreground">
                  Time Lag — <span className="font-mono">{effectiveTopic}</span>
                </p>
                <MetricsChart
                  series={
                    selectedTimeLag
                      ? { ...selectedTimeLag, label: 'EstimatedMaxTimeLag' }
                      : null
                  }
                />
              </div>
              <div className="min-w-0 rounded-xl border border-border bg-card p-4">
                <p className="mb-2 min-w-0 truncate text-xs text-muted-foreground">
                  Topic Bytes In —{' '}
                  <span className="font-mono">{effectiveTopic}</span>
                </p>
                <MetricsChart
                  series={
                    bytesIn
                      ? { ...bytesIn, label: 'BytesInPerSec (producers)' }
                      : null
                  }
                  isLoading={topicMetricsLoading}
                />
              </div>
              <div className="min-w-0 rounded-xl border border-border bg-card p-4">
                <p className="mb-2 min-w-0 truncate text-xs text-muted-foreground">
                  Topic Bytes Out —{' '}
                  <span className="font-mono">{effectiveTopic}</span>
                </p>
                <MetricsChart
                  series={
                    bytesOut
                      ? {
                          ...bytesOut,
                          label: 'BytesOutPerSec (all consumer groups)',
                        }
                      : null
                  }
                  isLoading={topicMetricsLoading}
                />
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No CloudWatch lag data in this window
            </div>
          )}
        </div>
      )}
    </div>
  )
}
