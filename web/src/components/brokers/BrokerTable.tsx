import { Link } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { HardDrive } from 'lucide-react'
import { useCopyBrokerAddress } from '#/components/brokers/useCopyBrokerAddress'
import { CopyStateIcon } from '#/components/shared/CopyStateIcon'
import { Pill } from '#/components/ui/pill'
import { TableSkeleton } from '#/components/shared/TableSkeleton'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { cn, formatBytes, formatNumber } from '#/lib/utils'
import type { Broker } from '#/types/broker'

export function BrokerTableSkeleton() {
  return <TableSkeleton rows={3} cells={['h-4 w-24', 'h-4 w-44', 'h-4 w-20']} />
}

interface BrokerRowProps {
  clusterId: string
  broker: Broker
  /** Percentage of all leader partitions this broker leads, or null to hide it. */
  leaderShare: number | null
  copied: boolean
  onCopyAddress: (address: string) => Promise<void>
}

function BrokerRow({ clusterId, broker, leaderShare, copied, onCopyAddress }: BrokerRowProps) {
  const address = `${broker.host}:${broker.port}`
  const brokerLink = {
    to: '/clusters/$clusterId/brokers/$brokerId',
    params: { clusterId, brokerId: String(broker.nodeId) },
  } as const
  const numberCell = 'px-4 py-3 text-right font-mono text-xs tabular-nums'

  return (
    <tr className="transition-colors hover:bg-muted/35">
      <td className="px-4 py-3">
        <Link
          {...brokerLink}
          className={cn(
            'inline-flex items-center gap-1.5 rounded font-mono text-xs font-semibold text-foreground no-underline hover:underline',
            focusRing,
          )}
        >
          <HardDrive className="size-3.5 text-muted-foreground" aria-hidden="true" />
          broker-{broker.nodeId}
        </Link>
      </td>
      <td className="px-4 py-3">
        <Link
          {...brokerLink}
          className={cn(
            'rounded font-mono text-xs text-foreground no-underline hover:underline',
            focusRing,
          )}
        >
          {address}
        </Link>
      </td>
      <td className="px-4 py-3">
        {broker.isController ? (
          <Pill tone="warning">Controller</Pill>
        ) : (
          <span className="text-xs text-muted-foreground">Broker</span>
        )}
      </td>
      <td className={cn(numberCell, 'text-foreground')}>
        {formatNumber(broker.leaderPartitions)}
        {leaderShare !== null && (
          <span className="ml-1.5 text-muted-foreground">({leaderShare}%)</span>
        )}
      </td>
      <td className={cn(numberCell, 'text-muted-foreground')}>
        {formatNumber(broker.replicas)}
      </td>
      <td className={cn(numberCell, 'text-muted-foreground')}>
        {broker.logSizeBytes > 0 ? formatBytes(broker.logSizeBytes) : '—'}
      </td>
      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{broker.rack ?? '—'}</td>
      <td className="px-3 py-2.5 text-right">
        <Button
          aria-label={`Copy address for broker ${broker.nodeId}`}
          onClick={() => onCopyAddress(address)}
          className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
        >
          <CopyStateIcon copied={copied} />
        </Button>
      </td>
    </tr>
  )
}

interface BrokerTableProps {
  clusterId: string
  brokers: Broker[]
  /** Leader partitions across the whole fleet, for each broker's share. */
  totalLeaders: number
  /** Shares are only shown when the fleet has more than one broker. */
  fleetSize: number
}

export function BrokerTable({ clusterId, brokers, totalLeaders, fleetSize }: BrokerTableProps) {
  const { copyAddress, isAddressCopied } = useCopyBrokerAddress()

  function leaderShare(broker: Broker) {
    if (totalLeaders === 0 || fleetSize <= 1) return null
    return Math.round((broker.leaderPartitions / totalLeaders) * 100)
  }

  return (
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
            {brokers.map((broker) => (
              <BrokerRow
                key={broker.nodeId}
                clusterId={clusterId}
                broker={broker}
                leaderShare={leaderShare(broker)}
                copied={isAddressCopied(broker.nodeId)}
                onCopyAddress={(address) => copyAddress(broker.nodeId, address)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
