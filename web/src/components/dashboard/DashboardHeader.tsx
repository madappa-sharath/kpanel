import { Link } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Toolbar, ToolbarButton, ToolbarLink } from '@ui-sdk/react/toolbar'
import { BarChart2 } from 'lucide-react'
import { RefreshIcon } from '#/components/shared/RefreshButton'
import { CopyStateIcon } from '#/components/shared/CopyStateIcon'
import { Skeleton } from '#/components/ui/skeleton'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { cn } from '#/lib/utils'
import type { Cluster } from '#/types/cluster'
import type { ClusterOverview } from '#/types/broker'

const PLATFORM_LABELS: Record<string, string> = {
  aws: 'AWS MSK',
  confluent: 'Confluent Cloud',
}

function platformLabel(cluster: Cluster | undefined) {
  if (!cluster?.platform) return 'Kafka'
  return PLATFORM_LABELS[cluster.platform] ?? cluster.platform
}

function formatVersion(version: string) {
  return version.startsWith('v') ? version : `v${version}`
}

interface DashboardHeaderProps {
  clusterId: string
  cluster?: Cluster
  overview?: ClusterOverview
  isLoading: boolean
  onRefresh?: () => Promise<unknown> | void
  clusterIdCopied: boolean
  onCopyClusterId: () => void
}

export function DashboardHeader({
  clusterId,
  cluster,
  overview,
  isLoading,
  onRefresh,
  clusterIdCopied,
  onCopyClusterId,
}: DashboardHeaderProps) {
  return (
    <header className="mb-5 flex min-h-10 flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
      <div className="min-w-0">
        <div className="flex min-h-7 flex-wrap items-center gap-2.5">
          <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
            {cluster?.name ?? clusterId}
          </h1>
          <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
            {platformLabel(cluster)}
          </span>
          {isLoading ? (
            <Skeleton className="h-4 w-36" />
          ) : (
            <>
              {overview?.kafkaVersion && (
                <span className="font-mono text-xs text-muted-foreground">
                  {formatVersion(overview.kafkaVersion)}
                </span>
              )}
              {overview && (
                <span className="text-xs text-muted-foreground">
                  · Controller{' '}
                  <Link
                    to="/clusters/$clusterId/brokers/$brokerId"
                    params={{ clusterId, brokerId: String(overview.controllerId) }}
                    className={cn(
                      'rounded font-mono font-medium text-foreground no-underline hover:underline',
                      focusRing,
                    )}
                  >
                    broker-{overview.controllerId}
                  </Link>
                </span>
              )}
            </>
          )}
        </div>
      </div>

      <Toolbar aria-label="Cluster quick actions" className="flex flex-wrap items-center gap-1.5">
        {onRefresh && (
          <ToolbarButton
            render={
              <Button onClick={() => onRefresh()} pendingAnnouncement="Refreshing cluster overview" />
            }
            className={sdkButtonClass('outline', 'sm')}
          >
            <RefreshIcon />
            Refresh
          </ToolbarButton>
        )}
        {overview?.clusterId && (
          <ToolbarButton
            render={<Button onClick={onCopyClusterId} />}
            className={sdkButtonClass('outline', 'sm')}
          >
            <CopyStateIcon copied={clusterIdCopied} />
            Copy cluster ID
          </ToolbarButton>
        )}
        {cluster?.platform === 'aws' && (
          <ToolbarLink
            render={
              <Link
                to="/clusters/$clusterId/metrics"
                params={{ clusterId }}
                className={sdkButtonClass('secondary', 'sm', 'no-underline')}
              />
            }
          >
            <BarChart2 className="size-3.5" aria-hidden="true" />
            Metrics
          </ToolbarLink>
        )}
      </Toolbar>
    </header>
  )
}
