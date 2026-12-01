import { useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import { toast } from '@ui-sdk/react/toast'
import {
  ArrowDownWideNarrow,
  Check,
  ChevronDown,
  Copy,
  HardDrive,
  Layers,
  LoaderCircle,
  RefreshCw,
  Search,
  Server,
  X,
} from 'lucide-react'
import { useBrokers } from '../../../../hooks/useBrokers'
import { useCopyToClipboard } from '../../../../hooks/useCopyToClipboard'
import { EmptyState } from '../../../../components/shared/EmptyState'
import { Skeleton } from '#/components/ui/skeleton'
import {
  focusRing,
  sdkButtonClass,
  sdkInputClass,
  sdkInputGroupClass,
  sdkSegmentedClass,
  sdkSegmentedIndicatorClass,
  sdkSegmentedItemClass,
  sdkSelectContentClass,
  sdkSelectItemClass,
  sdkSelectTriggerClass,
} from '#/components/sdk/styles'
import { cn, formatBytes, formatNumber } from '#/lib/utils'
import type { Broker } from '../../../../types/broker'

type RoleFilter = 'all' | 'controller' | 'broker'
type BrokerSort = 'node-asc' | 'leaders-desc' | 'replicas-desc' | 'disk-desc'

const SORT_OPTIONS: { value: BrokerSort; label: string }[] = [
  { value: 'node-asc', label: 'Node ID' },
  { value: 'leaders-desc', label: 'Most leaders' },
  { value: 'replicas-desc', label: 'Most replicas' },
  { value: 'disk-desc', label: 'Largest disk' },
]

export interface BrokersViewProps {
  clusterId: string
  brokers?: Broker[]
  isLoading?: boolean
  error?: Error | null
  onRefresh?: () => Promise<unknown> | void
}

export function BrokersView({
  clusterId,
  brokers,
  isLoading = false,
  error = null,
  onRefresh,
}: BrokersViewProps) {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all')
  const [sortBy, setSortBy] = useState<BrokerSort>('node-asc')
  const [search, setSearch] = useState('')
  const { copy, isCopied } = useCopyToClipboard()

  const summary = useMemo(() => {
    const all = brokers ?? []
    let totalLeaders = 0
    let totalReplicas = 0
    let totalBytes = 0
    let hasBytes = false
    let controllerId: number | null = null
    const racks = new Set<string>()

    for (const b of all) {
      totalLeaders += b.leaderPartitions
      totalReplicas += b.replicas
      if (b.logSizeBytes > 0) {
        hasBytes = true
        totalBytes += b.logSizeBytes
      }
      if (b.isController) controllerId = b.nodeId
      if (b.rack) racks.add(b.rack)
    }

    const controllerCount = all.filter((b) => b.isController).length
    return {
      total: all.length,
      controllerCount,
      followerCount: all.length - controllerCount,
      controllerId,
      totalLeaders,
      totalReplicas,
      totalBytes,
      hasBytes,
      rackCount: racks.size,
      avgLeaders:
        all.length > 0 ? (totalLeaders / all.length).toFixed(1) : null,
    }
  }, [brokers])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = (brokers ?? []).filter((b) => {
      if (roleFilter === 'controller' && !b.isController) return false
      if (roleFilter === 'broker' && b.isController) return false
      if (q) {
        const endpoint = `${b.host}:${b.port}`.toLowerCase()
        const matchesId =
          String(b.nodeId).includes(q) || `broker-${b.nodeId}`.includes(q)
        const matchesHost = endpoint.includes(q)
        const matchesRack = (b.rack ?? '').toLowerCase().includes(q)
        if (!matchesId && !matchesHost && !matchesRack) return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      if (sortBy === 'leaders-desc') {
        return b.leaderPartitions - a.leaderPartitions || a.nodeId - b.nodeId
      }
      if (sortBy === 'replicas-desc') {
        return b.replicas - a.replicas || a.nodeId - b.nodeId
      }
      if (sortBy === 'disk-desc') {
        return b.logSizeBytes - a.logSizeBytes || a.nodeId - b.nodeId
      }
      return a.nodeId - b.nodeId
    })
  }, [brokers, roleFilter, search, sortBy])

  const hasFilters = Boolean(search || roleFilter !== 'all')

  async function handleCopyAddress(nodeId: number, address: string) {
    const ok = await copy(address, `broker-${nodeId}`)
    if (ok) {
      toast.success(`Broker ${nodeId} address copied`, { description: address })
    } else {
      toast.error(`Could not copy broker ${nodeId} address`)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl shrink-0 px-6 py-5">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            Brokers
          </h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {isLoading
              ? 'Loading broker fleet…'
              : `${formatNumber(summary.total)} broker${summary.total === 1 ? '' : 's'} · ${formatNumber(summary.totalLeaders)} leader partitions`}
          </p>
        </div>

        {onRefresh && (
          <Button
            onClick={() => onRefresh()}
            pendingAnnouncement="Refreshing brokers"
            className={sdkButtonClass('outline', 'sm')}
          >
            <RefreshCw
              data-show="idle"
              className="size-3.5"
              aria-hidden="true"
            />
            <LoaderCircle
              data-show="pending"
              className="size-3.5 animate-spin"
              aria-hidden="true"
            />
            Refresh brokers
          </Button>
        )}
      </header>

      {!error && (
        <section aria-label="Brokers summary" className="mb-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {isLoading ? (
              [0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex min-h-[104px] flex-col justify-between rounded-xl border border-border bg-card p-4"
                >
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-7 w-16" />
                  <Skeleton className="h-4 w-28" />
                </div>
              ))
            ) : (
              <>
                <div className="flex min-h-[104px] flex-col justify-between rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Broker Nodes</span>
                    <Server className="size-4" aria-hidden="true" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {formatNumber(summary.total)}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {summary.controllerId !== null ? (
                      <>
                        Controller:{' '}
                        <span className="font-mono text-foreground">
                          #{summary.controllerId}
                        </span>
                      </>
                    ) : (
                      'No controller reported'
                    )}
                  </div>
                </div>

                <div className="flex min-h-[104px] flex-col justify-between rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Leader Partitions</span>
                    <Layers className="size-4" aria-hidden="true" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {formatNumber(summary.totalLeaders)}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {summary.avgLeaders
                      ? `~${summary.avgLeaders} leaders / broker`
                      : 'No partitions'}
                  </div>
                </div>

                <div className="flex min-h-[104px] flex-col justify-between rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Total Replicas</span>
                    <HardDrive className="size-4" aria-hidden="true" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {formatNumber(summary.totalReplicas)}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {summary.rackCount > 0
                      ? `${formatNumber(summary.rackCount)} rack${summary.rackCount === 1 ? '' : 's'} configured`
                      : 'No rack affinity configured'}
                  </div>
                </div>

                <div className="flex min-h-[104px] flex-col justify-between rounded-xl border border-border bg-card p-4">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Disk Used</span>
                    <HardDrive className="size-4" aria-hidden="true" />
                  </div>
                  <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-foreground">
                    {summary.hasBytes ? formatBytes(summary.totalBytes) : '—'}
                  </div>
                  <div className="mt-1.5 text-xs text-muted-foreground">
                    {summary.hasBytes
                      ? 'Across all broker log dirs'
                      : 'Log dir sizes unavailable'}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          aria-label="Filter brokers by role"
          value={roleFilter}
          onValueChange={(next) => {
            if (next) setRoleFilter(next as RoleFilter)
          }}
          className={sdkSegmentedClass}
        >
          <SegmentedControlIndicator className={sdkSegmentedIndicatorClass} />
          <SegmentedControlItem value="all" className={sdkSegmentedItemClass}>
            All ({summary.total})
          </SegmentedControlItem>
          <SegmentedControlItem
            value="controller"
            className={sdkSegmentedItemClass}
          >
            Controller ({summary.controllerCount})
          </SegmentedControlItem>
          <SegmentedControlItem value="broker" className={sdkSegmentedItemClass}>
            Brokers ({summary.followerCount})
          </SegmentedControlItem>
        </SegmentedControl>

        <div className="flex flex-wrap items-center gap-2.5">
          <Select
            items={SORT_OPTIONS}
            value={sortBy}
            onValueChange={(next) => {
              if (next) setSortBy(next as BrokerSort)
            }}
          >
            <SelectTrigger
              aria-label="Sort brokers"
              className={cn(sdkSelectTriggerClass, 'w-40')}
            >
              <span className="flex items-center gap-1.5 truncate">
                <ArrowDownWideNarrow
                  className="size-3.5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                />
                <SelectValue />
              </span>
              <ChevronDown
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </SelectTrigger>
            <SelectContent sideOffset={4} className={sdkSelectContentClass}>
              {SORT_OPTIONS.map((opt) => (
                <SelectItem
                  key={opt.value}
                  value={opt.value}
                  className={sdkSelectItemClass}
                >
                  {opt.label}
                  <SelectItemIndicator>
                    <Check className="size-3.5" aria-hidden="true" />
                  </SelectItemIndicator>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <InputGroup className={cn(sdkInputGroupClass, 'w-56')}>
            <Search
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search brokers"
              placeholder="Filter node, host, or rack…"
              value={search}
              onValueChange={setSearch}
              className={sdkInputClass}
            />
            <InputClear
              aria-label="Clear broker search"
              className={cn(
                'inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer',
                focusRing,
              )}
            >
              <X className="size-3" aria-hidden="true" />
            </InputClear>
          </InputGroup>

          {hasFilters && (
            <Button
              onClick={() => {
                setRoleFilter('all')
                setSearch('')
              }}
              className={sdkButtonClass('ghost', 'sm')}
            >
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {isLoading && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={cn(
                'flex items-center justify-between gap-4 px-4 py-3.5',
                i < 2 && 'border-b border-border',
              )}
            >
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error.message}
        </div>
      )}

      {!isLoading && !error && filtered.length === 0 && (
        <EmptyState
          icon={<Server size={32} />}
          title="No brokers found"
          description={
            hasFilters
              ? 'No brokers match the active filters.'
              : 'No broker metadata was returned by this cluster.'
          }
          action={
            hasFilters ? (
              <Button
                onClick={() => {
                  setRoleFilter('all')
                  setSearch('')
                }}
                className={sdkButtonClass('outline', 'sm')}
              >
                Reset broker filters
              </Button>
            ) : undefined
          }
        />
      )}

      {!isLoading && !error && filtered.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2.5">Node</th>
                  <th className="px-4 py-2.5">Endpoint</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5 text-right">Leader Partitions</th>
                  <th className="px-4 py-2.5 text-right">Replicas</th>
                  <th className="px-4 py-2.5 text-right">Disk Used</th>
                  <th className="px-4 py-2.5">Rack</th>
                  <th className="w-12 px-3 py-2.5 text-right">
                    <span className="sr-only">Copy</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((b) => {
                  const address = `${b.host}:${b.port}`
                  const leaderShare =
                    summary.totalLeaders > 0
                      ? Math.round(
                          (b.leaderPartitions / summary.totalLeaders) * 100,
                        )
                      : null

                  return (
                    <tr
                      key={b.nodeId}
                      className="transition-colors hover:bg-muted/35"
                    >
                      <td className="px-4 py-3">
                        <Link
                          to="/clusters/$clusterId/brokers/$brokerId"
                          params={{ clusterId, brokerId: String(b.nodeId) }}
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded font-mono text-xs font-semibold text-foreground no-underline hover:underline',
                            focusRing,
                          )}
                        >
                          <HardDrive
                            className="size-3.5 text-muted-foreground"
                            aria-hidden="true"
                          />
                          broker-{b.nodeId}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <Link
                          to="/clusters/$clusterId/brokers/$brokerId"
                          params={{ clusterId, brokerId: String(b.nodeId) }}
                          className={cn(
                            'rounded font-mono text-xs text-foreground no-underline hover:underline',
                            focusRing,
                          )}
                        >
                          {address}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        {b.isController ? (
                          <span className="inline-flex items-center rounded-full border border-amber-600/35 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                            Controller
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">
                            Broker
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-foreground">
                        {formatNumber(b.leaderPartitions)}
                        {leaderShare !== null && summary.total > 1 && (
                          <span className="ml-1.5 text-muted-foreground">
                            ({leaderShare}%)
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted-foreground">
                        {formatNumber(b.replicas)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted-foreground">
                        {b.logSizeBytes > 0 ? formatBytes(b.logSizeBytes) : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                        {b.rack ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <Button
                          aria-label={`Copy address for broker ${b.nodeId}`}
                          onClick={() => handleCopyAddress(b.nodeId, address)}
                          className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
                        >
                          {isCopied(`broker-${b.nodeId}`) ? (
                            <Check
                              className="size-3.5 text-emerald-700 dark:text-emerald-400"
                              aria-hidden="true"
                            />
                          ) : (
                            <Copy className="size-3.5" aria-hidden="true" />
                          )}
                        </Button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

export function BrokersPage() {
  const { clusterId } = useParams({ strict: false }) as { clusterId: string }
  const { data: brokers, isLoading, error, refetch } = useBrokers(clusterId)

  return (
    <BrokersView
      clusterId={clusterId}
      brokers={brokers}
      isLoading={isLoading}
      error={error as Error | null}
      onRefresh={() => refetch()}
    />
  )
}
