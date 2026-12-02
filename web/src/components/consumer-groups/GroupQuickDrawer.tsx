import { Link } from '@tanstack/react-router'
import { Activity, ArrowUpRight, Layers, Users } from 'lucide-react'
import {
  DrawerBodySkeleton,
  DrawerList,
  DrawerListRow,
  DrawerSection,
  DrawerStat,
  QuickDrawer,
} from '#/components/shared/QuickDrawer'
import { StatusBadge, groupStateVariant } from '#/components/shared/StatusBadge'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { useConsumerGroup } from '#/hooks/useConsumerGroups'
import { cn, formatNumber } from '#/lib/utils'
import type { ConsumerGroup, GroupDetail } from '#/types/consumer'

/** Members beyond this many are left for the full members tab. */
const MAX_MEMBERS = 8

/** Lag and partition count per topic, most lagged first. */
function lagByTopic(detail: GroupDetail) {
  const byTopic = new Map<string, { lag: number; partitions: number }>()
  for (const offset of detail.offsets) {
    const current = byTopic.get(offset.topic) ?? { lag: 0, partitions: 0 }
    byTopic.set(offset.topic, { lag: current.lag + offset.lag, partitions: current.partitions + 1 })
  }
  return [...byTopic.entries()]
    .map(([topic, stats]) => ({ topic, ...stats }))
    .sort((a, b) => b.lag - a.lag || a.topic.localeCompare(b.topic))
}

function GroupDetails({
  clusterId,
  detail,
  onNavigate,
}: {
  clusterId: string
  detail: GroupDetail
  onNavigate: () => void
}) {
  const topicLag = lagByTopic(detail)

  return (
    <div className="flex flex-col gap-5">
      <DrawerSection icon={Layers} title={`Lag by Topic (${topicLag.length})`}>
        <DrawerList empty="No committed offsets for this group.">
          {topicLag.map((item) => (
            <DrawerListRow key={item.topic}>
              <Link
                to="/clusters/$clusterId/topics/$topicName"
                params={{ clusterId, topicName: item.topic }}
                onClick={onNavigate}
                className={cn(
                  'truncate rounded font-mono font-medium text-foreground no-underline hover:underline',
                  focusRing,
                )}
              >
                {item.topic}
              </Link>
              <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                <span className={item.lag > 0 ? 'text-foreground' : 'text-muted-foreground'}>
                  {formatNumber(item.lag)}
                </span>{' '}
                · {item.partitions}p
              </span>
            </DrawerListRow>
          ))}
        </DrawerList>
      </DrawerSection>

      <DrawerSection icon={Users} title={`Members (${detail.members.length})`}>
        <DrawerList empty="No active consumer instances connected.">
          {detail.members.slice(0, MAX_MEMBERS).map((member) => (
            <DrawerListRow key={member.id}>
              <div className="min-w-0">
                <div className="truncate font-mono font-medium text-foreground">{member.client_id}</div>
                <div className="truncate font-mono text-[11px] text-muted-foreground">{member.host}</div>
              </div>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                {member.assignments.reduce((sum, a) => sum + a.partitions.length, 0)}p
              </span>
            </DrawerListRow>
          ))}
        </DrawerList>
      </DrawerSection>
    </div>
  )
}

interface GroupQuickDrawerProps {
  clusterId: string
  /** Group to preview; null closes the drawer. */
  group: ConsumerGroup | null
  onClose: () => void
}

export function GroupQuickDrawer({ clusterId, group, onClose }: GroupQuickDrawerProps) {
  const open = group !== null
  const { data: detail, isLoading } = useConsumerGroup(open ? clusterId : '', group?.id ?? '')

  return (
    <QuickDrawer
      open={open}
      onClose={onClose}
      title={group?.id ?? 'Consumer group'}
      badge={group && <StatusBadge variant={groupStateVariant(group.state)} label={group.state} />}
      description="Quick inspection · press ESC to return to groups list"
      copy={group ? { value: group.id, name: 'Group ID' } : undefined}
      closeLabel="Close group inspector"
      stats={
        group && (
          <>
            <DrawerStat
              label="Total Lag"
              valueClassName={cn(
                'font-mono text-base font-semibold tabular-nums',
                group.total_lag > 0 ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {formatNumber(group.total_lag)}
            </DrawerStat>
            <DrawerStat label="Active Members">{formatNumber(group.members)}</DrawerStat>
            <DrawerStat label="Topics Subscribed">{formatNumber(group.topics.length)}</DrawerStat>
            <DrawerStat label="Coordinator" valueClassName="font-mono text-sm font-semibold text-foreground">
              broker-{group.coordinator_id}
            </DrawerStat>
          </>
        )
      }
      footer={
        group && (
          <>
            <Link
              to="/clusters/$clusterId/consumer-groups/$groupId/lag"
              params={{ clusterId, groupId: group.id }}
              onClick={onClose}
              className={sdkButtonClass('primary', 'sm', 'flex-1 no-underline')}
            >
              <Activity className="size-3.5" aria-hidden="true" />
              Live Lag
            </Link>
            <Link
              to="/clusters/$clusterId/consumer-groups/$groupId/offsets"
              params={{ clusterId, groupId: group.id }}
              onClick={onClose}
              className={sdkButtonClass('outline', 'sm', 'no-underline')}
            >
              <Layers className="size-3.5" aria-hidden="true" />
              Offsets
            </Link>
            <Link
              to="/clusters/$clusterId/consumer-groups/$groupId/members"
              params={{ clusterId, groupId: group.id }}
              onClick={onClose}
              className={sdkButtonClass('outline', 'sm', 'no-underline')}
            >
              Full view
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </>
        )
      }
    >
      {isLoading ? (
        <DrawerBodySkeleton titleWidth="w-32" />
      ) : (
        detail && <GroupDetails clusterId={clusterId} detail={detail} onNavigate={onClose} />
      )}
    </QuickDrawer>
  )
}
