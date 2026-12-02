import { useMemo, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { ArrowDownWideNarrow, HardDrive, Layers, Server } from 'lucide-react'
import { useBrokers } from '#/hooks/useBrokers'
import { BrokerTable, BrokerTableSkeleton } from '#/components/brokers/BrokerTable'
import {
  SORT_OPTIONS,
  filterBrokers,
  summarizeBrokers,
  type BrokerSort,
  type BrokerSummary,
  type RoleFilter,
} from '#/components/brokers/brokerList'
import { EmptyState } from '#/components/shared/EmptyState'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { OptionSelect } from '#/components/shared/OptionSelect'
import { Page, PageHeader } from '#/components/shared/PageHeader'
import { RefreshButton } from '#/components/shared/RefreshButton'
import { SearchField } from '#/components/shared/SearchField'
import { StatCard, StatGrid } from '#/components/shared/StatCard'
import { ErrorBanner } from '#/components/ui/error-banner'
import { sdkButtonClass } from '#/components/sdk/styles'
import { formatBytes, formatNumber, pluralize } from '#/lib/utils'
import type { Broker } from '#/types/broker'

function BrokerStats({ summary }: { summary: BrokerSummary }) {
  return (
    <>
      <StatCard
        label="Broker Nodes"
        corner={<Server className="size-4" aria-hidden="true" />}
        value={formatNumber(summary.total)}
        detail={
          summary.controllerId !== null ? (
            <>
              Controller: <span className="font-mono text-foreground">#{summary.controllerId}</span>
            </>
          ) : (
            'No controller reported'
          )
        }
      />
      <StatCard
        label="Leader Partitions"
        corner={<Layers className="size-4" aria-hidden="true" />}
        value={formatNumber(summary.totalLeaders)}
        detail={summary.avgLeaders ? `~${summary.avgLeaders} leaders / broker` : 'No partitions'}
      />
      <StatCard
        label="Total Replicas"
        corner={<HardDrive className="size-4" aria-hidden="true" />}
        value={formatNumber(summary.totalReplicas)}
        detail={
          summary.rackCount > 0
            ? `${formatNumber(summary.rackCount)} ${pluralize(summary.rackCount, 'rack')} configured`
            : 'No rack affinity configured'
        }
      />
      <StatCard
        label="Disk Used"
        corner={<HardDrive className="size-4" aria-hidden="true" />}
        value={summary.hasBytes ? formatBytes(summary.totalBytes) : '—'}
        detail={summary.hasBytes ? 'Across all broker log dirs' : 'Log dir sizes unavailable'}
      />
    </>
  )
}

const NO_BROKERS: Broker[] = []

export interface BrokersViewProps {
  clusterId: string
  brokers?: Broker[]
  isLoading?: boolean
  error?: Error | null
  onRefresh?: () => Promise<unknown> | void
}

export function BrokersView({
  clusterId,
  brokers = NO_BROKERS,
  isLoading = false,
  error = null,
  onRefresh,
}: BrokersViewProps) {
  const [role, setRole] = useState<RoleFilter>('all')
  const [sort, setSort] = useState<BrokerSort>('node-asc')
  const [search, setSearch] = useState('')

  const summary = useMemo(() => summarizeBrokers(brokers), [brokers])
  const visible = useMemo(
    () => filterBrokers(brokers, { role, search, sort }),
    [brokers, role, search, sort],
  )

  const hasFilters = search !== '' || role !== 'all'
  const clearFilters = () => {
    setRole('all')
    setSearch('')
  }

  return (
    <Page>
      <PageHeader
        title="Brokers"
        description={
          isLoading
            ? 'Loading broker fleet…'
            : `${formatNumber(summary.total)} ${pluralize(summary.total, 'broker')} · ${formatNumber(summary.totalLeaders)} leader partitions`
        }
      >
        {onRefresh && (
          <RefreshButton onRefresh={onRefresh} pendingAnnouncement="Refreshing brokers">
            Refresh brokers
          </RefreshButton>
        )}
      </PageHeader>

      {!error && (
        <StatGrid label="Brokers summary" isLoading={isLoading}>
          <BrokerStats summary={summary} />
        </StatGrid>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <FilterTabs
          label="Filter brokers by role"
          value={role}
          onValueChange={setRole}
          options={[
            { value: 'all', label: `All (${summary.total})` },
            { value: 'controller', label: `Controller (${summary.controllerCount})` },
            { value: 'broker', label: `Brokers (${summary.followerCount})` },
          ]}
        />

        <div className="flex flex-wrap items-center gap-2.5">
          <OptionSelect
            label="Sort brokers"
            icon={ArrowDownWideNarrow}
            options={SORT_OPTIONS}
            value={sort}
            onValueChange={setSort}
            className="w-40"
          />
          <SearchField
            label="Search brokers"
            clearLabel="Clear broker search"
            placeholder="Filter node, host, or rack…"
            value={search}
            onValueChange={setSearch}
            className="w-56"
          />
          {hasFilters && (
            <Button onClick={clearFilters} className={sdkButtonClass('ghost', 'sm')}>
              Clear filters
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <BrokerTableSkeleton />
      ) : error ? (
        <ErrorBanner>{error.message}</ErrorBanner>
      ) : visible.length === 0 ? (
        <EmptyState
          icon={<Server size={32} />}
          title="No brokers found"
          description={
            hasFilters
              ? 'No brokers match the active filters.'
              : 'No broker metadata was returned by this cluster.'
          }
          action={
            hasFilters && (
              <Button onClick={clearFilters} className={sdkButtonClass('outline', 'sm')}>
                Reset broker filters
              </Button>
            )
          }
        />
      ) : (
        <BrokerTable
          clusterId={clusterId}
          brokers={visible}
          totalLeaders={summary.totalLeaders}
          fleetSize={summary.total}
        />
      )}
    </Page>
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
