// Screen-2: Settings / Preferences

import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import { toast } from '@ui-sdk/react/toast'
import { ArrowRight, KeyRound, Monitor, Moon, Pencil, Plus, Sun, Trash2 } from 'lucide-react'
import { ConfirmModal } from '../../components/shared/ConfirmModal'
import { StatusBadge } from '../../components/shared/StatusBadge'
import { ClusterForm } from '../../components/clusters/ClusterForm'
import { AWSContextCard } from '../../components/clusters/AWSContextCard'
import { useClusters } from '../../hooks/useCluster'
import { useDeleteCluster } from '../../hooks/useClusterConnection'
import { useAppStore } from '../../stores/appStore'
import { Skeleton } from '#/components/ui/skeleton'
import {
  sdkButtonClass,
  sdkSegmentedClass,
  sdkSegmentedIndicatorClass,
  sdkSegmentedItemClass,
  sdkSwitchClass,
  sdkSwitchThumbClass,
} from '#/components/sdk/styles'
import { clusterColorStyles, normalizeClusterColor } from '../../lib/clusterColors'
import { cn } from '../../lib/utils'
import type { Cluster } from '../../types/cluster'

type Theme = 'light' | 'dark' | 'system'

export interface SettingsViewProps {
  clusters?: Cluster[]
  isLoading: boolean
  theme: Theme
  writeModeEnabled: boolean
  onThemeChange: (theme: Theme) => void
  onWriteModeChange: (enabled: boolean) => void
  onConnect: (id: string) => void
  onEdit: (id: string) => void
  onDelete: (cluster: Cluster) => void
  renderAwsCard?: React.ReactNode
  renderAddForm?: (handlers: { onSuccess: () => void; onCancel: () => void }) => React.ReactNode
}

export function SettingsView({
  clusters,
  isLoading,
  theme,
  writeModeEnabled,
  onThemeChange,
  onWriteModeChange,
  onConnect,
  onEdit,
  onDelete,
  renderAwsCard,
  renderAddForm,
}: SettingsViewProps) {
  const [showForm, setShowForm] = useState(false)
  const [confirmDelete, setConfirm] = useState<Cluster | null>(null)

  return (
    <div className="mx-auto w-full max-w-3xl shrink-0 px-6 py-5">
      <div className="mb-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Settings</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Appearance, write-safety defaults, and saved cluster connections
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {/* Preferences */}
        <section className="rounded-xl border border-border bg-card">
          <div className="border-b border-border bg-muted/35 px-5 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Preferences
          </div>
          <div className="divide-y divide-border px-5">
            <div className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <p className="text-sm font-medium text-foreground">Appearance</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Choose light, dark, or match your system setting
                </p>
              </div>
              <SegmentedControl
                aria-label="Theme preference"
                value={theme}
                onValueChange={(v) => {
                  if (v) onThemeChange(v as Theme)
                }}
                className={sdkSegmentedClass}
              >
                <SegmentedControlIndicator className={sdkSegmentedIndicatorClass} />
                <SegmentedControlItem value="light" className={sdkSegmentedItemClass}>
                  <Sun className="size-3.5" aria-hidden="true" />
                  Light
                </SegmentedControlItem>
                <SegmentedControlItem value="dark" className={sdkSegmentedItemClass}>
                  <Moon className="size-3.5" aria-hidden="true" />
                  Dark
                </SegmentedControlItem>
                <SegmentedControlItem value="system" className={sdkSegmentedItemClass}>
                  <Monitor className="size-3.5" aria-hidden="true" />
                  System
                </SegmentedControlItem>
              </SegmentedControl>
            </div>

            <div className="flex items-center justify-between gap-3 py-4">
              <div>
                <p className="text-sm font-medium text-foreground">Write mode</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Unlock mutating operations (create, delete, produce, reset offsets, edit configs)
                  for this browser tab
                </p>
              </div>
              <Switch
                aria-label="Enable write mode"
                checked={writeModeEnabled}
                data-agent-confirm={
                  !writeModeEnabled
                    ? 'Enables write mode and unlocks mutating Kafka operations for this browser tab'
                    : undefined
                }
                onCheckedChange={(next) => {
                  onWriteModeChange(next)
                  toast.info(next ? 'Write mode enabled' : 'Read-only mode active')
                }}
                className={cn(
                  sdkSwitchClass,
                  writeModeEnabled && 'data-checked:border-amber-500 data-checked:bg-amber-500',
                )}
              >
                <SwitchThumb className={sdkSwitchThumbClass} />
              </Switch>
            </div>
          </div>
        </section>

        {/* AWS MSK Discovery */}
        {renderAwsCard}

        {/* Saved Clusters */}
        <section className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex items-center justify-between border-b border-border bg-muted/35 px-5 py-2.5">
            <span className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              Saved Clusters
            </span>
            {!showForm && renderAddForm && (
              <Button
                onClick={() => setShowForm(true)}
                className={sdkButtonClass('outline', 'xs')}
              >
                <Plus className="size-3" aria-hidden="true" />
                Add cluster
              </Button>
            )}
          </div>

          {isLoading ? (
            <div className="divide-y divide-border px-5">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="flex items-center justify-between gap-4 py-3.5">
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-36" />
                    <Skeleton className="h-3 w-56" />
                  </div>
                  <Skeleton className="h-7 w-24" />
                </div>
              ))}
            </div>
          ) : clusters && clusters.length > 0 ? (
            <div className="divide-y divide-border">
              {clusters.map((c) => (
                <ClusterRow
                  key={c.id}
                  cluster={c}
                  connectTo={onConnect}
                  editCluster={onEdit}
                  deleteCluster={setConfirm}
                />
              ))}
            </div>
          ) : (
            !showForm && (
              <div className="px-5 py-6 text-xs text-muted-foreground">
                No clusters configured yet.
              </div>
            )
          )}

          {showForm && renderAddForm && (
            <div className="border-t border-border p-5">
              <p className="mb-4 text-sm font-semibold text-foreground">Add cluster</p>
              {renderAddForm({
                onSuccess: () => {
                  setShowForm(false)
                  toast.success('Cluster saved')
                },
                onCancel: () => setShowForm(false),
              })}
            </div>
          )}
        </section>

        {/* Credentials & About */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <section className="rounded-xl border border-border bg-card p-5">
            <div className="mb-2 flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              <KeyRound className="size-3.5" aria-hidden="true" />
              Credentials &amp; Storage
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Passwords and secrets are stored in your system keychain under{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                kpanel
              </code>
              . Connection definitions live locally in{' '}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                ~/.kpanel/connections.json
              </code>
              .
            </p>
          </section>

          <section className="rounded-xl border border-border bg-card p-5">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              About
            </p>
            <p className="text-sm font-medium text-foreground">kpanel</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Lightweight local Kafka GUI · single binary
            </p>
            <p className="mt-2 font-mono text-[11px] text-muted-foreground">v0.0.1</p>
          </section>
        </div>
      </div>

      <ConfirmModal
        open={!!confirmDelete}
        title={confirmDelete ? `Delete ${confirmDelete.name}?` : 'Delete cluster?'}
        description="Removes the cluster config and keychain credentials. You can re-add it later."
        confirmLabel="Delete cluster"
        destructive
        onConfirm={() => {
          if (confirmDelete) {
            onDelete(confirmDelete)
          }
          setConfirm(null)
        }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}

function ClusterRow({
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
    <div className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/35">
      {color !== 'none' && (
        <div className={cn('size-2 shrink-0 rounded-full', clusterColorStyles[color].dot)} />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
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

export function SettingsPage() {
  const navigate = useNavigate()
  const { data: clusters, isLoading } = useClusters()
  const { mutate: deleteCluster } = useDeleteCluster()
  const setActive = useAppStore((s) => s.setActiveCluster)
  const theme = useAppStore((s) => s.theme)
  const setTheme = useAppStore((s) => s.setTheme)
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)
  const setWriteModeEnabled = useAppStore((s) => s.setWriteModeEnabled)

  function connectTo(id: string) {
    setActive(id)
    navigate({ to: '/clusters/$clusterId', params: { clusterId: id } })
  }

  return (
    <SettingsView
      clusters={clusters}
      isLoading={isLoading}
      theme={theme}
      writeModeEnabled={writeModeEnabled}
      onThemeChange={setTheme}
      onWriteModeChange={setWriteModeEnabled}
      onConnect={connectTo}
      onEdit={(id) => {
        setActive(id)
        navigate({ to: '/clusters/$clusterId/settings', params: { clusterId: id } })
      }}
      onDelete={(cluster) =>
        deleteCluster(cluster.id, {
          onSuccess: () => {
            toast.success('Cluster removed', { description: cluster.name })
          },
          onError: (err) => {
            toast.error('Failed to remove cluster', {
              description: (err as Error).message,
            })
          },
        })
      }
      renderAwsCard={<AWSContextCard defaultExpanded={!clusters || clusters.length === 0} />}
      renderAddForm={({ onSuccess, onCancel }) => (
        <ClusterForm onSuccess={onSuccess} onCancel={onCancel} />
      )}
    />
  )
}
