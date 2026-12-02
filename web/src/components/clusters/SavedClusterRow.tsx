import { Button } from '@ui-sdk/react/button'
import { toast } from '@ui-sdk/react/toast'
import { ArrowRight, Pencil, Trash2 } from 'lucide-react'
import { StatusBadge } from '#/components/shared/StatusBadge'
import { sdkButtonClass } from '#/components/sdk/styles'
import { useDeleteCluster } from '#/hooks/useClusterConnection'
import { clusterColorStyles, normalizeClusterColor } from '#/lib/clusterColors'
import { cn } from '#/lib/utils'
import type { Cluster } from '#/types/cluster'

/** Deletes a saved cluster and reports the outcome with a toast. */
export function useDeleteClusterWithToast() {
  const { mutate } = useDeleteCluster()
  return (cluster: Cluster) =>
    mutate(cluster.id, {
      onSuccess: () => toast.success('Cluster removed', { description: cluster.name }),
      onError: (err) =>
        toast.error('Failed to remove cluster', { description: (err as Error).message }),
    })
}

interface SavedClusterRowProps {
  cluster: Cluster
  onConnect: (id: string) => void
  onEdit: (id: string) => void
  onDelete: (cluster: Cluster) => void
  /** Horizontal padding, to line up with the surrounding card. */
  className?: string
}

/** Saved cluster with its brokers and Connect / Edit / Delete actions. */
export function SavedClusterRow({
  cluster,
  onConnect,
  onEdit,
  onDelete,
  className = 'px-4',
}: SavedClusterRowProps) {
  const color = normalizeClusterColor(cluster.color)

  return (
    <div className={cn('flex items-center gap-3 py-3 transition-colors hover:bg-muted/35', className)}>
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
          onClick={() => onConnect(cluster.id)}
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
          onClick={() => onEdit(cluster.id)}
          className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
        >
          <Pencil className="size-3.5" aria-hidden="true" />
        </Button>
        <Button
          aria-label={`Delete ${cluster.name}`}
          onClick={() => onDelete(cluster)}
          className={sdkButtonClass('ghost', 'xs', 'size-7 p-0 text-muted-foreground hover:text-destructive')}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
