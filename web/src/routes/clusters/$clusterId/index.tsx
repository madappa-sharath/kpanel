import { useMemo } from 'react'
import { useParams } from '@tanstack/react-router'
import { toast } from '@ui-sdk/react/toast'
import { Button } from '@ui-sdk/react/button'
import { ShieldAlert } from 'lucide-react'
import { useClusterOverview, useClusters, useConnectionStatus } from '#/hooks/useCluster'
import { useConsumerGroups } from '#/hooks/useConsumerGroups'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'
import { BrokerFleet } from '#/components/dashboard/BrokerFleet'
import { ClusterIdentityPanel } from '#/components/dashboard/ClusterIdentityPanel'
import { ConfigAudit, useConfigAuditControls } from '#/components/dashboard/ConfigAudit'
import { DashboardHeader } from '#/components/dashboard/DashboardHeader'
import { PartitionHealthPanel } from '#/components/dashboard/PartitionHealthPanel'
import { SummaryCards } from '#/components/dashboard/SummaryCards'
import { countGroupStates, summarizePartitions } from '#/components/dashboard/clusterHealth'
import { countAudit, evaluateRules } from '#/components/dashboard/configRules'
import { sdkButtonClass } from '#/components/sdk/styles'
import type { Cluster } from '#/types/cluster'
import type { ClusterOverview, ClusterStatus } from '#/types/broker'
import type { ConsumerGroup } from '#/types/consumer'

function ConnectionErrorAlert({
  error,
  onRetry,
}: {
  error?: string
  onRetry?: () => Promise<unknown> | void
}) {
  return (
    <div
      role="alert"
      className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
    >
      <div className="flex items-center gap-2.5">
        <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
        <span>Unable to connect to cluster{error ? `: ${error}` : '.'}</span>
      </div>
      {onRetry && (
        <Button onClick={() => onRetry()} className={sdkButtonClass('outline', 'xs')}>
          Retry connection
        </Button>
      )}
    </div>
  )
}

export interface ClusterDashboardViewProps {
  clusterId: string
  cluster?: Cluster
  status?: ClusterStatus
  statusLoading?: boolean
  overview?: ClusterOverview
  groups?: ConsumerGroup[]
  isLoading?: boolean
  onRefresh?: () => Promise<unknown> | void
}

export function ClusterDashboardView({
  clusterId,
  cluster,
  status,
  statusLoading = false,
  overview,
  groups,
  isLoading = false,
  onRefresh,
}: ClusterDashboardViewProps) {
  const { copy, isCopied } = useCopyToClipboard()
  const auditControls = useConfigAuditControls()

  const rules = useMemo(() => evaluateRules(overview), [overview])
  const auditCounts = countAudit(rules)
  const partitions = summarizePartitions(overview)
  const groupStates = useMemo(() => (groups ? countGroupStates(groups) : null), [groups])
  const isAWS = cluster?.platform === 'aws'

  async function copyClusterId() {
    if (!overview?.clusterId) return
    const ok = await copy(overview.clusterId, 'cluster-id')
    if (ok) {
      toast.success('Cluster ID copied', { description: overview.clusterId })
    } else {
      toast.error('Could not copy cluster ID')
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl shrink-0 px-6 py-5">
      <DashboardHeader
        clusterId={clusterId}
        cluster={cluster}
        overview={overview}
        isLoading={isLoading}
        onRefresh={onRefresh}
        clusterIdCopied={isCopied('cluster-id')}
        onCopyClusterId={copyClusterId}
      />

      {status && !status.connected && (
        <ConnectionErrorAlert error={status.error} onRetry={onRefresh} />
      )}

      <SummaryCards
        clusterId={clusterId}
        overview={overview}
        groupStates={groupStates}
        partitions={partitions}
        isLoading={isLoading}
      />

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <PartitionHealthPanel
          partitions={partitions}
          hasOverview={!!overview}
          isLoading={isLoading}
          auditCounts={auditCounts}
          onShowAudit={auditControls.showFilter}
        />
        <ClusterIdentityPanel
          clusterId={clusterId}
          overview={overview}
          status={status}
          statusLoading={statusLoading}
          isLoading={isLoading}
          isAWS={isAWS}
          clusterIdCopied={isCopied('cluster-id')}
          onCopyClusterId={copyClusterId}
        />
      </div>

      <BrokerFleet clusterId={clusterId} overview={overview} isLoading={isLoading} />

      {(isLoading || rules.length > 0) && (
        <ConfigAudit
          rules={rules}
          counts={auditCounts}
          controls={auditControls}
          hasOverview={!!overview}
          isLoading={isLoading}
        />
      )}
    </div>
  )
}

export function DashboardPage() {
  const { clusterId } = useParams({ strict: false }) as { clusterId: string }
  const { data: clusters } = useClusters()
  const {
    data: status,
    isLoading: statusLoading,
    refetch: refetchStatus,
  } = useConnectionStatus(clusterId)
  const {
    data: overview,
    isLoading,
    refetch: refetchOverview,
  } = useClusterOverview(clusterId)
  const { data: groups, refetch: refetchGroups } = useConsumerGroups(clusterId)
  const cluster = clusters?.find((c) => c.id === clusterId)

  return (
    <ClusterDashboardView
      clusterId={clusterId}
      cluster={cluster}
      status={status}
      statusLoading={statusLoading}
      overview={overview}
      groups={groups}
      isLoading={isLoading}
      onRefresh={() => Promise.all([refetchOverview(), refetchStatus(), refetchGroups()])}
    />
  )
}
