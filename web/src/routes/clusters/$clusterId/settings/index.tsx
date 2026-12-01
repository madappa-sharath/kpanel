import { useParams, useRouter } from '@tanstack/react-router'
import { toast } from '@ui-sdk/react/toast'
import { useClusters } from '../../../../hooks/useCluster'
import { ClusterForm } from '../../../../components/clusters/ClusterForm'
import { StatusBadge } from '../../../../components/shared/StatusBadge'
import { Skeleton } from '#/components/ui/skeleton'

export function ClusterSettingsPage() {
  const { clusterId } = useParams({ strict: false }) as { clusterId: string }
  const router = useRouter()
  const { data: clusters, isLoading } = useClusters()

  const cluster = clusters?.find((c) => c.id === clusterId)

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-5xl shrink-0 px-6 py-5">
        <div className="mb-5 space-y-2">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-3.5 w-72" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      </div>
    )
  }

  if (!cluster) {
    return (
      <div className="mx-auto w-full max-w-5xl shrink-0 px-6 py-5">
        <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
          Cluster not found.
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-5xl shrink-0 px-6 py-5">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              Connection Settings
            </h1>
            {cluster.platform === 'aws' && <StatusBadge variant="msk" label="AWS MSK" />}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Edit brokers, TLS certificates, and authentication for{' '}
            <span className="font-medium text-foreground">{cluster.name}</span>.
          </p>
        </div>
        <code className="rounded-md border border-border bg-muted/40 px-2 py-1 font-mono text-xs text-muted-foreground">
          {cluster.id}
        </code>
      </div>

      <ClusterForm
        cluster={cluster}
        onSuccess={() => toast.success('Connection settings saved', { description: cluster.name })}
        onCancel={() => router.history.back()}
      />
    </div>
  )
}
