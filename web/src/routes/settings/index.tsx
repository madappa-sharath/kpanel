import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import { toast } from '@ui-sdk/react/toast'
import { KeyRound, Monitor, Moon, Plus, Sun } from 'lucide-react'
import { ConfirmModal } from '#/components/shared/ConfirmModal'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { ClusterForm } from '#/components/clusters/ClusterForm'
import { AWSContextCard } from '#/components/clusters/AWSContextCard'
import { SavedClusterRow, useDeleteClusterWithToast } from '#/components/clusters/SavedClusterRow'
import { useClusters } from '#/hooks/useCluster'
import { useAppStore, type Theme } from '#/stores/appStore'
import { Skeleton } from '#/components/ui/skeleton'
import { sdkButtonClass, sdkSwitchClass, sdkSwitchThumbClass } from '#/components/sdk/styles'
import { cn } from '#/lib/utils'
import type { Cluster } from '#/types/cluster'

const cardHeaderClass =
  'border-b border-border bg-muted/35 px-5 py-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground'

const THEME_OPTIONS = (
  [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ] as const
).map(({ value, label, icon: Icon }) => ({
  value: value as Theme,
  label: (
    <>
      <Icon className="size-3.5" aria-hidden="true" />
      {label}
    </>
  ),
}))

function SettingRow({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div>
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  )
}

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
  renderAwsCard?: ReactNode
  renderAddForm?: (handlers: { onSuccess: () => void; onCancel: () => void }) => ReactNode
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
        <section className="rounded-xl border border-border bg-card">
          <div className={cardHeaderClass}>Preferences</div>
          <div className="divide-y divide-border px-5">
            <SettingRow
              title="Appearance"
              description="Choose light, dark, or match your system setting"
            >
              <FilterTabs
                label="Theme preference"
                value={theme}
                onValueChange={onThemeChange}
                options={THEME_OPTIONS}
              />
            </SettingRow>

            <SettingRow
              title="Write mode"
              description="Unlock mutating operations (create, delete, produce, reset offsets, edit configs) for this browser tab"
            >
              <Switch
                aria-label="Enable write mode"
                checked={writeModeEnabled}
                data-agent-confirm={
                  writeModeEnabled
                    ? undefined
                    : 'Enables write mode and unlocks mutating Kafka operations for this browser tab'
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
            </SettingRow>
          </div>
        </section>

        {renderAwsCard}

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
                <SavedClusterRow
                  key={c.id}
                  cluster={c}
                  onConnect={onConnect}
                  onEdit={onEdit}
                  onDelete={setConfirm}
                  className="px-5"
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
          if (confirmDelete) onDelete(confirmDelete)
          setConfirm(null)
        }}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}

export function SettingsPage() {
  const navigate = useNavigate()
  const { data: clusters, isLoading } = useClusters()
  const deleteCluster = useDeleteClusterWithToast()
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
      onDelete={deleteCluster}
      renderAwsCard={<AWSContextCard defaultExpanded={!clusters || clusters.length === 0} />}
      renderAddForm={({ onSuccess, onCancel }) => (
        <ClusterForm onSuccess={onSuccess} onCancel={onCancel} />
      )}
    />
  )
}
