import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { toast } from '@ui-sdk/react/toast'
import { ArrowRight, Pencil, Plus, Server, Trash2 } from 'lucide-react'
import { useClusters } from '../hooks/useCluster'
import { useDeleteCluster } from '../hooks/useClusterConnection'
import { useAppStore } from '../stores/appStore'
import { ConfirmModal } from '../components/shared/ConfirmModal'
import { StatusBadge } from '../components/shared/StatusBadge'
import { ClusterForm } from '../components/clusters/ClusterForm'
import { AWSContextCard } from '../components/clusters/AWSContextCard'
import { Skeleton } from '#/components/ui/skeleton'
import { sdkButtonClass } from '#/components/sdk/styles'
import { clusterColorStyles, normalizeClusterColor } from '../lib/clusterColors'
import { cn } from '../lib/utils'
import type { Cluster } from '../types/cluster'

export function WelcomePage() {
  const navigate = useNavigate()
  const { data: clusters, isLoading, error } = useClusters()
  const { mutate: deleteCluster } = useDeleteCluster()
  const setActive = useAppStore((s) => s.setActiveCluster)
  const [showForm, setShowForm] = useState(false)
  const [confirmDelete, setConfirm] = useState<Cluster | null>(null)

  function connectTo(id: string) {
    setActive(id)
    navigate({ to: '/clusters/$clusterId', params: { clusterId: id } })
  }

  return (
    <div className="flex min-h-screen items-start justify-center bg-background px-5 pt-16 pb-12">
      <div className="w-full max-w-lg">
        {/* Wordmark */}
        <div className="mb-10 text-center">
          <div className="mb-3.5 inline-flex size-12 items-center justify-center rounded-xl bg-amber-500 font-mono text-2xl font-semibold text-black shadow-xs">
            k
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">kpanel</h1>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Local Kafka cluster manager · zero cloud dependencies
          </p>
        </div>

        {/* Main Card */}
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {!showForm && (
            <>
              {isLoading && <WelcomeClusterListSkeleton />}

              {!isLoading && error && (
                <div role="alert" className="px-5 py-5 text-xs">
                  <p className="font-semibold text-destructive">Could not load clusters</p>
                  <p className="mt-1 text-muted-foreground">{error.message}</p>
                </div>
              )}

              {!isLoading && !error && clusters && clusters.length > 0 && (
                <div>
                  <div className="flex items-center justify-between border-b border-border bg-muted/35 px-4 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    <span>Saved clusters</span>
                    <span className="font-mono tabular-nums">{clusters.length}</span>
                  </div>
                  <div className="divide-y divide-border">
                    {clusters.map((c) => (
                      <WelcomeClusterRow
                        key={c.id}
                        cluster={c}
                        connectTo={connectTo}
                        editCluster={(id) => {
                          setActive(id)
                          navigate({
                            to: '/clusters/$clusterId/settings',
                            params: { clusterId: id },
                          })
                        }}
                        deleteCluster={setConfirm}
                      />
                    ))}
                  </div>
                </div>
              )}

              {!isLoading && !error && (!clusters || clusters.length === 0) && (
                <div className="px-5 py-9 text-center">
                  <div className="mx-auto mb-3 flex size-10 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                    <Server className="size-4" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">No clusters configured</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Point kpanel at any Kafka broker or discover AWS MSK clusters below.
                  </p>
                </div>
              )}

              <div className="border-t border-border bg-muted/20 px-4 py-3">
                <Button
                  onClick={() => setShowForm(true)}
                  className={sdkButtonClass('primary', 'sm', 'w-full')}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Add Kafka cluster
                </Button>
              </div>
            </>
          )}

          {showForm && (
            <div className="p-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-foreground">Add Kafka cluster</h2>
              </div>
              <ClusterForm
                onSuccess={() => {
                  setShowForm(false)
                  toast.success('Cluster saved')
                }}
                onCancel={() => setShowForm(false)}
              />
            </div>
          )}
        </div>

        {/* Optional AWS discovery helper */}
        <div className="mt-3">
          <AWSContextCard />
        </div>

        <p className="mt-5 text-center text-[11px] text-muted-foreground/70">
          Credentials stored in system keychain · no data leaves your machine
        </p>
      </div>

      <ConfirmModal
        open={!!confirmDelete}
        title={confirmDelete ? `Delete ${confirmDelete.name}?` : 'Delete cluster?'}
        description="Removes the saved cluster configuration and keychain credentials. You can re-add it later."
        confirmLabel="Delete cluster"
        destructive
        onConfirm={() => {
          if (confirmDelete) {
            const target = confirmDelete
            deleteCluster(target.id, {
              onSuccess: () => {
                toast.success('Cluster removed', { description: target.name })
              },
              onError: (err) => {
                toast.error('Failed to remove cluster', {
                  description: (err as Error).message,
                })
              },
            })
          }
          setConfirm(null)
        }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}

function WelcomeClusterRow({
  cluster,
  connectTo,
  editCluster,
  deleteCluster,
}: {
  cluster: Cluster
  connectTo: (id: string) => void
  editCluster: (id: string) => void
  deleteCluster: (cluster: Cluster) => void
}) {
  const color = normalizeClusterColor(cluster.color)

  return (
    <div className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/35">
      {color !== 'none' && (
        <div className={cn('size-2 shrink-0 rounded-full', clusterColorStyles[color].dot)} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-medium text-foreground">{cluster.name}</span>
          {cluster.platform === 'aws' && <StatusBadge variant="msk" label="MSK" />}
        </div>
        <div className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">
          {cluster.brokers.join(', ')}
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          aria-label={`Connect to ${cluster.name}`}
          onClick={() => connectTo(cluster.id)}
          className={sdkButtonClass(
            'outline',
            'xs',
            'border-amber-500/35 bg-amber-500/8 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300',
          )}
        >
          Connect
          <ArrowRight className="size-3" aria-hidden="true" />
        </Button>
        <Button
          aria-label={`Edit ${cluster.name}`}
          onClick={() => editCluster(cluster.id)}
          className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </Button>
        <Button
          aria-label={`Delete ${cluster.name}`}
          onClick={() => deleteCluster(cluster)}
          className={sdkButtonClass(
            'ghost',
            'xs',
            'size-7 p-0 text-muted-foreground hover:text-destructive',
          )}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}

function WelcomeClusterListSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="border-b border-border bg-muted/35 px-4 py-2.5">
        <Skeleton className="h-3.5 w-28" />
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <Skeleton className="size-2 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3 w-full max-w-64" />
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Skeleton className="h-7 w-20" />
              <Skeleton className="size-7" />
              <Skeleton className="size-7" />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
