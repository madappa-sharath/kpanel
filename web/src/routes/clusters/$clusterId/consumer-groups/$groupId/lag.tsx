import { useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { SessionHistory } from '#/components/consumer-groups/SessionHistory'
import { MetricsChart } from '#/components/metrics/MetricsChart'
import { MetricsErrorBanner } from '#/components/metrics/MetricsErrorBanner'
import { TimeRangePicker, type TimeRange } from '#/components/metrics/TimeRangePicker'
import { OptionSelect } from '#/components/shared/OptionSelect'
import { useClusters } from '#/hooks/useCluster'
import { useConsumerMetrics, useTopicMetrics } from '#/hooks/useMetrics'
import type { MetricSeries } from '#/types/metrics'

/** Chart card titled "<title> — <topic>", with the series relabelled for its legend. */
function ChartCard({
  title,
  topic,
  series,
  seriesLabel,
  isLoading,
}: {
  title: string
  topic?: string
  series?: MetricSeries
  seriesLabel: string
  isLoading?: boolean
}) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-card p-4">
      <p className="mb-2 min-w-0 truncate text-xs text-muted-foreground">
        {title}
        {topic && (
          <>
            {' '}
            — <span className="font-mono">{topic}</span>
          </>
        )}
      </p>
      <MetricsChart
        series={series ? { ...series, label: seriesLabel } : null}
        isLoading={isLoading}
      />
    </div>
  )
}

/** CloudWatch offset and time lag for one topic at a time, with that topic's throughput. */
function CloudWatchLag({ clusterId, groupId }: { clusterId: string; groupId: string }) {
  const [range, setRange] = useState<TimeRange>('3h')
  const [topicOverride, setTopicOverride] = useState<string | null>(null)
  const { data, isLoading, error } = useConsumerMetrics(clusterId, groupId, true, range)

  const sumLagSeries = data?.series.filter((s) => s.id.startsWith('sum_lag')) ?? []
  const timeLagSeries = data?.series.filter((s) => s.id.startsWith('time_lag')) ?? []
  const topics = [
    ...new Set([...sumLagSeries, ...timeLagSeries].map((s) => s.label).filter(Boolean)),
  ].sort() as string[]
  const topic = topicOverride && topics.includes(topicOverride) ? topicOverride : topics[0]

  const topicMetrics = useTopicMetrics(clusterId, topic ?? '', !!topic, range)
  const bytes = (id: string) => topicMetrics.data?.series.find((s) => s.id === id)

  return (
    <div className="min-w-0">
      <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          CloudWatch Lag
        </p>
        <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          {topics.length > 1 && topic && (
            <OptionSelect
              label="CloudWatch topic"
              options={topics.map((t) => ({ value: t, label: t }))}
              value={topic}
              onValueChange={setTopicOverride}
              className="w-56 font-mono"
              itemClassName="font-mono"
            />
          )}
          <TimeRangePicker value={range} onChange={setRange} />
        </div>
      </div>
      <MetricsErrorBanner error={error as Error | null} />
      {!error && <MetricsErrorBanner error={topicMetrics.error as Error | null} />}

      {isLoading ? (
        <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
          <ChartCard title="Offset Lag" seriesLabel="" isLoading />
          <ChartCard title="Time Lag" seriesLabel="" isLoading />
        </div>
      ) : topic ? (
        <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
          <ChartCard
            title="Offset Lag"
            topic={topic}
            series={sumLagSeries.find((s) => s.label === topic)}
            seriesLabel="SumOffsetLag"
          />
          <ChartCard
            title="Time Lag"
            topic={topic}
            series={timeLagSeries.find((s) => s.label === topic)}
            seriesLabel="EstimatedMaxTimeLag"
          />
          <ChartCard
            title="Topic Bytes In"
            topic={topic}
            series={bytes('bytes_in')}
            seriesLabel="BytesInPerSec (producers)"
            isLoading={topicMetrics.isLoading}
          />
          <ChartCard
            title="Topic Bytes Out"
            topic={topic}
            series={bytes('bytes_out')}
            seriesLabel="BytesOutPerSec (all consumer groups)"
            isLoading={topicMetrics.isLoading}
          />
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No CloudWatch lag data in this window
        </div>
      )}
    </div>
  )
}

export function GroupLagPage() {
  const { clusterId, groupId } = useParams({ strict: false }) as {
    clusterId: string
    groupId: string
  }
  const { data: clusters } = useClusters()
  const isAWS = clusters?.find((c) => c.id === clusterId)?.platform === 'aws'

  return (
    <div className="mx-auto flex w-full max-w-7xl min-w-0 flex-col gap-6 p-6">
      <SessionHistory clusterId={clusterId} groupId={groupId} />
      {isAWS && <CloudWatchLag clusterId={clusterId} groupId={groupId} />}
    </div>
  )
}
