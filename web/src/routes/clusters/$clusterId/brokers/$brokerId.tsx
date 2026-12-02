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
import { ArrowLeft, BarChart2, HardDrive } from 'lucide-react'
import { useClusters } from '#/hooks/useCluster'
import { useBrokers } from '#/hooks/useBrokers'
import { useBrokerMetrics } from '#/hooks/useMetrics'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'
import { MetricsSection } from '#/components/metrics/MetricsSection'
import type { TimeRange } from '#/components/metrics/TimeRangePicker'
import { CopyStateIcon } from '#/components/shared/CopyStateIcon'
import { Fact, FactsBar, FactsBarSkeleton, factValueClass } from '#/components/shared/DetailHeader'
import { Page } from '#/components/shared/PageHeader'
import { Pill } from '#/components/ui/pill'
import { SectionTitle } from '#/components/ui/section-title'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { cn, formatBytes, formatNumber, pluralize } from '#/lib/utils'
import type { Broker } from '#/types/broker'

const BROKER_METRICS = [
  { id: 'cpu_user', title: 'CPU User %' },
  { id: 'disk_used', title: 'Disk Used %' },
  { id: 'bytes_in', title: 'Bytes In/sec' },
  { id: 'bytes_out', title: 'Bytes Out/sec' },
  { id: 'memory_used', title: 'Memory Used' },
]

const percentOf = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 100) : 0

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

function CopyEndpointButton({ endpoint }: { endpoint: string }) {
  const { copy, isCopied } = useCopyToClipboard()

  async function copyEndpoint() {
    const ok = await copy(endpoint, 'broker-endpoint')
    if (ok) {
      toast.success('Broker endpoint copied', { description: endpoint })
    } else {
      toast.error('Could not copy broker endpoint')
    }
  }

  return (
    <Button
      aria-label="Copy broker endpoint"
      onClick={copyEndpoint}
      className={sdkButtonClass('ghost', 'xs', 'gap-1.5 font-mono text-xs')}
    >
      <span>{endpoint}</span>
      <CopyStateIcon copied={isCopied('broker-endpoint')} />
    </Button>
  )
}

/** Inline "Label value" pairs separated by thin dividers. */
function BrokerFacts({ broker }: { broker: Broker }) {
  return (
    <FactsBar>
      <Fact label="Role">
        <span className="font-medium text-foreground">
          {broker.isController ? 'Controller' : 'Broker'}
        </span>
      </Fact>
      <Fact label="Leaders">
        <span className={factValueClass}>{formatNumber(broker.leaderPartitions)}</span>
      </Fact>
      <Fact label="Replicas">
        <span className={factValueClass}>{formatNumber(broker.replicas)}</span>
      </Fact>
      <Fact label="Disk">
        <span className={factValueClass}>
          {broker.logSizeBytes > 0 ? formatBytes(broker.logSizeBytes) : '—'}
        </span>
      </Fact>
      <Fact label="Rack">
        <span className="font-mono text-foreground">{broker.rack ?? '—'}</span>
      </Fact>
    </FactsBar>
  )
}

interface ShareMeterProps {
  label: string
  /** What is being counted, for the screen reader label. */
  noun: string
  part: number
  whole: number
}

function ShareMeter({ label, noun, part, whole }: ShareMeterProps) {
  const percent = percentOf(part, whole)
  return (
    <Meter
      value={percent}
      min={0}
      max={100}
      getValueLabel={() =>
        `${formatNumber(part)} of ${formatNumber(whole)} ${noun} (${percent}%)`
      }
      className="flex flex-col gap-2"
    >
      <div className="flex items-center justify-between text-xs">
        <MeterLabel className="text-muted-foreground">{label}</MeterLabel>
        <MeterValue className="font-mono tabular-nums text-foreground">
          {`${formatNumber(part)} / ${formatNumber(whole)} (${percent}%)`}
        </MeterValue>
      </div>
      <MeterTrack className="h-2 w-full overflow-hidden rounded-full bg-muted">
        <MeterIndicator className="h-full rounded-full bg-foreground/70" />
      </MeterTrack>
    </Meter>
  )
}

function PartitionShare({ broker, brokers }: { broker: Broker; brokers: Broker[] }) {
  return (
    <section
      aria-label="Cluster partition share"
      className="mb-6 rounded-xl border border-border bg-card p-5"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <SectionTitle className="flex items-center gap-1.5">
          <HardDrive className="size-3.5" aria-hidden="true" />
          Cluster Partition Share
        </SectionTitle>
        <span className="text-xs text-muted-foreground">
          1 of {brokers.length} {pluralize(brokers.length, 'broker')}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <ShareMeter
          label="Leader partitions"
          noun="leader partitions"
          part={broker.leaderPartitions}
          whole={sum(brokers.map((b) => b.leaderPartitions))}
        />
        <ShareMeter
          label="Total replicas"
          noun="replicas"
          part={broker.replicas}
          whole={sum(brokers.map((b) => b.replicas))}
        />
      </div>
    </section>
  )
}

function BrokerMetrics({ clusterId, brokerId }: { clusterId: string; brokerId: string }) {
  const [range, setRange] = useState<TimeRange>('3h')
  const { data, isLoading, error } = useBrokerMetrics(clusterId, brokerId, true, range)

  return (
    <MetricsSection
      label="CloudWatch broker metrics"
      icon={BarChart2}
      charts={BROKER_METRICS}
      data={data}
      isLoading={isLoading}
      error={error as Error | null}
      range={range}
      onRangeChange={setRange}
    />
  )
}

function MetricsUnavailable() {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card/30 px-6 py-10 text-center">
      <p className="text-sm font-medium text-foreground">Broker CloudWatch metrics unavailable</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Per-broker CPU, disk, memory, and throughput charts are available for AWS MSK clusters.
      </p>
    </div>
  )
}

export function BrokerDetailPage() {
  const { clusterId, brokerId } = useParams({ strict: false }) as {
    clusterId: string
    brokerId: string
  }
  const { data: clusters } = useClusters()
  const { data: brokers = [], isLoading } = useBrokers(clusterId)
  const isAWS = clusters?.find((c) => c.id === clusterId)?.platform === 'aws'
  const broker = brokers.find((b) => String(b.nodeId) === brokerId)

  return (
    <Page>
      <header className="mb-5 border-b border-border pb-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h1 className="font-mono text-lg font-semibold tracking-tight text-foreground">
              broker-{brokerId}
            </h1>
            {broker?.isController && <Pill tone="warning">Controller</Pill>}
            {broker && <CopyEndpointButton endpoint={`${broker.host}:${broker.port}`} />}
          </div>

          <Link
            to="/clusters/$clusterId/brokers"
            params={{ clusterId }}
            className={cn(sdkButtonClass('outline', 'xs', 'no-underline'), focusRing)}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
            All brokers
          </Link>
        </div>

        {isLoading ? (
          <FactsBarSkeleton widths={['w-24', 'w-24', 'w-20', 'w-20']} />
        ) : broker ? (
          <BrokerFacts broker={broker} />
        ) : (
          <FactsBar>
            <span className="text-muted-foreground">
              Broker {brokerId} not found in cluster metadata
            </span>
          </FactsBar>
        )}
      </header>

      {broker && <PartitionShare broker={broker} brokers={brokers} />}

      {isAWS ? <BrokerMetrics clusterId={clusterId} brokerId={brokerId} /> : <MetricsUnavailable />}
    </Page>
  )
}
