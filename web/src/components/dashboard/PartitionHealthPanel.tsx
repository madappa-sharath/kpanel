import type { ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from '@ui-sdk/react/meter'
import { AlertTriangle, CheckCircle2 } from 'lucide-react'
import { SectionTitle } from '#/components/ui/section-title'
import { Skeleton } from '#/components/ui/skeleton'
import { focusRing } from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'
import {
  HEALTH_TEXT_CLASS,
  type PartitionHealth,
  type PartitionHealthLevel,
} from './clusterHealth'
import type { AuditCounts, ConfigFilter } from './configRules'

const METER_FILL_CLASS: Record<PartitionHealthLevel, string> = {
  healthy: 'bg-emerald-600 dark:bg-emerald-500',
  'under-replicated': 'bg-amber-500',
  offline: 'bg-destructive',
}

const TILE_ALERT_CLASSES = {
  warning: {
    box: 'border-amber-600/35 bg-amber-50/70 dark:bg-amber-950/40',
    dot: 'bg-amber-500',
    value: 'text-amber-800 dark:text-amber-300',
  },
  danger: {
    box: 'border-destructive/40 bg-destructive/10',
    dot: 'bg-destructive',
    value: 'text-destructive',
  },
}

interface CountTileProps {
  label: string
  count: number
  /** Dot color when the tile isn't alerting. */
  dotClassName?: string
  /** Highlights the tile when set. */
  alert?: keyof typeof TILE_ALERT_CLASSES
}

function CountTile({
  label,
  count,
  dotClassName = 'bg-muted-foreground/30',
  alert,
}: CountTileProps) {
  const alertClasses = alert ? TILE_ALERT_CLASSES[alert] : undefined
  return (
    <div
      className={cn(
        'rounded-lg border px-3 py-2.5',
        alertClasses?.box ?? 'border-border bg-background/60',
      )}
    >
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span className={cn('size-2 rounded-full', alertClasses?.dot ?? dotClassName)} />
        {label}
      </div>
      <div
        className={cn(
          'mt-1 font-mono text-lg font-semibold tabular-nums',
          alertClasses?.value ?? 'text-foreground',
        )}
      >
        {formatNumber(count)}
      </div>
    </div>
  )
}

function PartitionMeter({ partitions }: { partitions: PartitionHealth }) {
  return (
    <Meter
      value={partitions.inSync}
      min={0}
      max={Math.max(partitions.total, 1)}
      getValueLabel={(value, details) =>
        `${value} of ${details.max} partitions in sync (${details.formatted})`
      }
      className="flex flex-col gap-2"
    >
      <div className="flex items-center justify-between text-xs">
        <MeterLabel className="text-muted-foreground">In-sync replica coverage</MeterLabel>
        <MeterValue className="font-mono font-medium tabular-nums text-foreground">
          {`${formatNumber(partitions.inSync)} / ${formatNumber(partitions.total)} (${partitions.inSyncPercent}%)`}
        </MeterValue>
      </div>
      <MeterTrack className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
        <MeterIndicator
          className={cn(
            'h-full rounded-full transition-all',
            METER_FILL_CLASS[partitions.level],
          )}
        />
      </MeterTrack>
    </Meter>
  )
}

function PartitionHealthSkeleton() {
  return (
    <div className="mt-4 flex flex-col gap-3">
      <Skeleton className="h-3 w-full" />
      <div className="grid grid-cols-3 gap-3">
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
        <Skeleton className="h-14 w-full" />
      </div>
    </div>
  )
}

const shortcutClass =
  'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors cursor-pointer'

function AuditShortcut({
  className,
  onClick,
  children,
}: {
  className: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button onClick={onClick} className={cn(shortcutClass, className, focusRing)}>
      {children}
    </Button>
  )
}

interface PartitionHealthPanelProps {
  partitions: PartitionHealth
  hasOverview: boolean
  isLoading: boolean
  auditCounts: AuditCounts
  onShowAudit: (filter: ConfigFilter) => void
}

export function PartitionHealthPanel({
  partitions,
  hasOverview,
  isLoading,
  auditCounts,
  onShowAudit,
}: PartitionHealthPanelProps) {
  const healthy = partitions.level === 'healthy'

  return (
    <section
      aria-label="Partition health and configuration audit"
      className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 lg:col-span-7"
    >
      <div>
        <div className="flex items-center justify-between gap-2">
          <SectionTitle>Partition Health</SectionTitle>
          {hasOverview && (
            <span className={cn('text-xs font-medium', HEALTH_TEXT_CLASS[partitions.level])}>
              {healthy ? 'All replicas in-sync' : 'Attention needed'}
            </span>
          )}
        </div>

        {isLoading ? (
          <PartitionHealthSkeleton />
        ) : (
          hasOverview && (
            <div className="mt-4">
              <PartitionMeter partitions={partitions} />
              <div className="mt-4 grid grid-cols-3 gap-2.5">
                <CountTile
                  label="In-sync"
                  count={partitions.inSync}
                  dotClassName="bg-emerald-600 dark:bg-emerald-500"
                />
                <CountTile
                  label="Under-replicated"
                  count={partitions.underReplicated}
                  alert={partitions.underReplicated > 0 ? 'warning' : undefined}
                />
                <CountTile
                  label="Offline"
                  count={partitions.offline}
                  alert={partitions.offline > 0 ? 'danger' : undefined}
                />
              </div>
            </div>
          )
        )}
      </div>

      {hasOverview && auditCounts.total > 0 && (
        <div className="mt-5 border-t border-border pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Configuration audit
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <AuditShortcut
                onClick={() => onShowAudit('warning')}
                className={
                  auditCounts.warning > 0
                    ? 'border-amber-600/35 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/70 dark:text-amber-300'
                    : 'border-border bg-muted/50 text-muted-foreground hover:text-foreground'
                }
              >
                <AlertTriangle className="size-3" aria-hidden="true" />
                Show {auditCounts.warning} warnings
              </AuditShortcut>
              <AuditShortcut
                onClick={() => onShowAudit('custom')}
                className="border-border bg-background text-foreground hover:bg-muted/70"
              >
                Show {auditCounts.custom} overrides
              </AuditShortcut>
              <AuditShortcut
                onClick={() => onShowAudit('good')}
                className="border-emerald-600/35 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300"
              >
                <CheckCircle2 className="size-3" aria-hidden="true" />
                Show {auditCounts.good} passing
              </AuditShortcut>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
