import { Link } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { ArrowUpRight, HardDrive } from 'lucide-react'
import { useCopyBrokerAddress } from '#/components/brokers/useCopyBrokerAddress'
import { CopyStateIcon } from '#/components/shared/CopyStateIcon'
import { Badge } from '#/components/ui/badge'
import { Pill } from '#/components/ui/pill'
import { SectionTitle } from '#/components/ui/section-title'
import { TableSkeleton } from '#/components/shared/TableSkeleton'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { cn } from '#/lib/utils'
import type { BrokerSummary, ClusterOverview } from '#/types/broker'

/** Node · Endpoint · Role · Rack · Copy */
const columnsClass = 'sm:grid-cols-[72px_1fr_130px_110px_44px]'

function BrokerRow({
  clusterId,
  broker,
  copied,
  onCopyAddress,
}: {
  clusterId: string
  broker: BrokerSummary
  copied: boolean
  onCopyAddress: (address: string) => Promise<void>
}) {
  const address = `${broker.host}:${broker.port}`
  const brokerLink = {
    to: '/clusters/$clusterId/brokers/$brokerId',
    params: { clusterId, brokerId: String(broker.nodeId) },
  } as const

  return (
    <div
      className={cn(
        'grid grid-cols-1 items-center gap-2 px-4 py-2.5 transition-colors hover:bg-muted/35 sm:gap-3',
        columnsClass,
      )}
    >
      <Link
        {...brokerLink}
        className={cn(
          'inline-flex w-fit items-center gap-1.5 rounded font-mono text-xs font-semibold text-foreground no-underline hover:underline',
          focusRing,
        )}
      >
        <HardDrive className="size-3.5 text-muted-foreground" aria-hidden="true" />
        #{broker.nodeId}
      </Link>
      <Link
        {...brokerLink}
        className={cn(
          'min-w-0 truncate rounded font-mono text-xs text-foreground no-underline hover:underline',
          focusRing,
        )}
      >
        {address}
      </Link>
      <div>
        {broker.isController ? (
          <Pill tone="warning">Controller</Pill>
        ) : (
          <span className="text-xs text-muted-foreground">Broker</span>
        )}
      </div>
      <span className="font-mono text-xs text-muted-foreground">{broker.rack ?? '—'}</span>
      <div className="flex justify-end">
        <Button
          aria-label={`Copy address for broker ${broker.nodeId}`}
          onClick={() => onCopyAddress(address)}
          className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
        >
          <CopyStateIcon copied={copied} />
        </Button>
      </div>
    </div>
  )
}

function BrokerFleetSkeleton() {
  return (
    <TableSkeleton
      rows={3}
      cells={['h-4 w-10', 'h-4 w-44', 'h-4 w-20']}
      rowClassName="gap-6 px-4 py-3"
    />
  )
}

interface BrokerFleetProps {
  clusterId: string
  overview?: ClusterOverview
  isLoading: boolean
}

export function BrokerFleet({ clusterId, overview, isLoading }: BrokerFleetProps) {
  const { copyAddress, isAddressCopied } = useCopyBrokerAddress()
  const brokers = overview?.brokers ?? []

  return (
    <section aria-label="Broker fleet" className="mb-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SectionTitle>Broker Fleet</SectionTitle>
          {overview?.brokerCount !== undefined && (
            <Badge variant="secondary" className="font-mono text-xs">
              {overview.brokerCount}
            </Badge>
          )}
        </div>
        <Link
          to="/clusters/$clusterId/brokers"
          params={{ clusterId }}
          className={cn(
            'inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground no-underline hover:text-foreground',
            focusRing,
          )}
        >
          Inspect all brokers
          <ArrowUpRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>

      {isLoading ? (
        <BrokerFleetSkeleton />
      ) : brokers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No broker data available
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div
            className={cn(
              'hidden items-center gap-3 border-b border-border bg-muted/40 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:grid',
              columnsClass,
            )}
          >
            <span>Node</span>
            <span>Endpoint</span>
            <span>Role</span>
            <span>Rack</span>
            <span className="sr-only">Copy</span>
          </div>
          <div className="divide-y divide-border">
            {brokers.map((broker) => (
              <BrokerRow
                key={broker.nodeId}
                clusterId={clusterId}
                broker={broker}
                copied={isAddressCopied(broker.nodeId)}
                onCopyAddress={(address) => copyAddress(broker.nodeId, address)}
              />
            ))}
          </div>
        </div>
      )}
    </section>
  )
}
