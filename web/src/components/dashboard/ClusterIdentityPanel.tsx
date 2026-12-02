import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { ArrowUpRight, BarChart2 } from 'lucide-react'
import { CopyStateIcon } from '#/components/shared/CopyStateIcon'
import { SectionTitle } from '#/components/ui/section-title'
import { Skeleton } from '#/components/ui/skeleton'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { cn } from '#/lib/utils'
import type { ClusterOverview, ClusterStatus } from '#/types/broker'

function IdentityRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
      <dt className="shrink-0 text-xs text-muted-foreground">{label}</dt>
      {children}
    </div>
  )
}

function IdentitySkeleton() {
  return (
    <div className="mt-4 flex flex-col gap-3">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-1.5">
          <Skeleton className="h-2.5 w-24" />
          <Skeleton className="h-4 w-48" />
        </div>
      ))}
    </div>
  )
}

function MetricsCallout({ clusterId }: { clusterId: string }) {
  return (
    <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-amber-600/25 bg-amber-50/60 px-3.5 py-2.5 dark:bg-amber-950/30">
      <div className="min-w-0">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <BarChart2
            className="size-3.5 text-amber-700 dark:text-amber-400"
            aria-hidden="true"
          />
          CloudWatch Metrics
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Broker CPU, disk, throughput &amp; lag
        </p>
      </div>
      <Button
        render={
          <Link
            to="/clusters/$clusterId/metrics"
            params={{ clusterId }}
            className={sdkButtonClass('outline', 'xs', 'no-underline')}
          />
        }
      >
        Open metrics
      </Button>
    </div>
  )
}

interface ClusterIdentityPanelProps {
  clusterId: string
  overview?: ClusterOverview
  status?: ClusterStatus
  statusLoading: boolean
  isLoading: boolean
  isAWS: boolean
  clusterIdCopied: boolean
  onCopyClusterId: () => void
}

export function ClusterIdentityPanel({
  clusterId,
  overview,
  status,
  statusLoading,
  isLoading,
  isAWS,
  clusterIdCopied,
  onCopyClusterId,
}: ClusterIdentityPanelProps) {
  const principal = statusLoading ? undefined : status?.identity

  return (
    <section
      aria-label="Cluster identity"
      className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 lg:col-span-5"
    >
      <div>
        <SectionTitle>Cluster Identity</SectionTitle>
        {isLoading ? (
          <IdentitySkeleton />
        ) : (
          overview && (
            <dl className="mt-4 flex flex-col divide-y divide-border text-sm">
              {overview.clusterId && (
                <IdentityRow label="Cluster ID">
                  <dd className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-mono text-xs text-foreground">
                      {overview.clusterId}
                    </span>
                    <Button
                      aria-label="Copy cluster ID value"
                      onClick={onCopyClusterId}
                      className={sdkButtonClass('ghost', 'xs', 'size-6 p-0')}
                    >
                      <CopyStateIcon copied={clusterIdCopied} />
                    </Button>
                  </dd>
                </IdentityRow>
              )}
              <IdentityRow label="Kafka Version">
                <dd className="font-mono text-xs text-foreground">{overview.kafkaVersion}</dd>
              </IdentityRow>
              <IdentityRow label="Active Controller">
                <dd>
                  <Link
                    to="/clusters/$clusterId/brokers/$brokerId"
                    params={{ clusterId, brokerId: String(overview.controllerId) }}
                    className={cn(
                      'inline-flex items-center gap-1 rounded font-mono text-xs font-medium text-foreground no-underline hover:underline',
                      focusRing,
                    )}
                  >
                    broker-{overview.controllerId}
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </Link>
                </dd>
              </IdentityRow>
              {principal && (
                <div className="flex flex-col gap-1 py-2.5">
                  <dt className="text-xs text-muted-foreground">Auth Principal</dt>
                  <dd className="break-all font-mono text-xs text-foreground/90">{principal}</dd>
                </div>
              )}
            </dl>
          )
        )}
      </div>

      {isAWS && <MetricsCallout clusterId={clusterId} />}
    </section>
  )
}
