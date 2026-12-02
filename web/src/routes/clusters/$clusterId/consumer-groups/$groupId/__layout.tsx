import { useState } from 'react'
import { Link, Outlet, useParams, useRouterState } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Activity, ArrowUpRight, Layers, RotateCcw, Users } from 'lucide-react'
import { AclsLink } from '#/components/acls/AclsLink'
import { ResetOffsetsModal } from '#/components/consumer-groups/ResetOffsetsModal'
import {
  CopyNameButton,
  DetailHeader,
  DetailTitle,
  EnableWritesButton,
  Fact,
  FactsBar,
  FactsBarSkeleton,
  TabCount,
  factValueClass,
  sectionTabClass,
} from '#/components/shared/DetailHeader'
import { StatusBadge, groupStateVariant } from '#/components/shared/StatusBadge'
import { WriteModeGate } from '#/components/shared/WriteModeControl'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { useConsumerGroup, useLagHistory } from '#/hooks/useConsumerGroups'
import { cn, formatNumber } from '#/lib/utils'
import type { GroupDetail } from '#/types/consumer'

const TABS = [
  {
    label: 'Members',
    value: 'members',
    icon: Users,
    to: '/clusters/$clusterId/consumer-groups/$groupId/members',
  },
  {
    label: 'Offsets',
    value: 'offsets',
    icon: Layers,
    to: '/clusters/$clusterId/consumer-groups/$groupId/offsets',
  },
  {
    label: 'Lag',
    value: 'lag',
    icon: Activity,
    to: '/clusters/$clusterId/consumer-groups/$groupId/lag',
  },
] as const

type GroupTab = (typeof TABS)[number]['value']

function activeTab(pathname: string): GroupTab {
  if (pathname.endsWith('/offsets')) return 'offsets'
  if (pathname.endsWith('/lag')) return 'lag'
  return 'members'
}

function GroupFacts({ clusterId, group }: { clusterId: string; group: GroupDetail }) {
  const totalLag = group.offsets.reduce((sum, o) => sum + o.lag, 0)
  const topicCount = new Set(group.offsets.map((o) => o.topic)).size

  return (
    <FactsBar className="mb-3">
      <Fact label="Total Lag">
        <span className={cn(factValueClass, totalLag === 0 && 'text-muted-foreground')}>
          {formatNumber(totalLag)}
        </span>
      </Fact>
      <Fact label="Members">
        <span className={factValueClass}>{formatNumber(group.members.length)}</span>
      </Fact>
      <Fact label="Topics / Partitions">
        <span className={factValueClass}>{formatNumber(topicCount)}</span>
        <span className="font-mono text-muted-foreground">
          / {formatNumber(group.offsets.length)}
        </span>
      </Fact>
      <Fact label="Coordinator">
        <Link
          to="/clusters/$clusterId/brokers/$brokerId"
          params={{ clusterId, brokerId: String(group.coordinator_id) }}
          className={cn(
            'inline-flex items-center gap-0.5 rounded font-mono font-semibold text-foreground no-underline hover:underline',
            focusRing,
          )}
        >
          broker-{group.coordinator_id}
          <ArrowUpRight className="size-3" aria-hidden="true" />
        </Link>
        {group.protocol && (
          <span className="font-mono text-muted-foreground">· {group.protocol}</span>
        )}
      </Fact>
    </FactsBar>
  )
}

export function GroupLayout() {
  const { clusterId, groupId } = useParams({ strict: false }) as {
    clusterId: string
    groupId: string
  }
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [showReset, setShowReset] = useState(false)
  const { data: group } = useConsumerGroup(clusterId, groupId)
  // Keep lag polling alive across tabs so history has no gaps.
  useLagHistory(clusterId, groupId)

  const current = activeTab(pathname)
  const tabCounts: Partial<Record<GroupTab, number | undefined>> = {
    members: group?.members.length,
    offsets: group?.offsets.length,
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <DetailHeader
        title={
          <>
            <DetailTitle>{groupId}</DetailTitle>
            {group && <StatusBadge variant={groupStateVariant(group.state)} label={group.state} />}
            <CopyNameButton value={groupId} name="Group ID" />
          </>
        }
        actions={
          <div className="flex shrink-0 items-center gap-2">
            <AclsLink clusterId={clusterId} resource={`group:${groupId}`} />
            <EnableWritesButton title="Enable write mode to reset offsets for this consumer group." />
            <WriteModeGate>
              <Button onClick={() => setShowReset(true)} className={sdkButtonClass('outline', 'sm')}>
                <RotateCcw className="size-3.5" aria-hidden="true" />
                Reset offsets
              </Button>
            </WriteModeGate>
          </div>
        }
        facts={
          group ? (
            <GroupFacts clusterId={clusterId} group={group} />
          ) : (
            <FactsBarSkeleton widths={['w-24', 'w-20', 'w-28', 'w-24']} className="mb-3" />
          )
        }
        nav={
          <nav aria-label="Consumer group sections" className="flex items-center gap-1 overflow-x-auto">
            {TABS.map(({ label, value, icon: Icon, to }) => (
              <Link
                key={value}
                to={to}
                params={{ clusterId, groupId }}
                aria-current={current === value ? 'page' : undefined}
                className={sectionTabClass(current === value)}
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {label}
                <TabCount count={tabCounts[value]} />
              </Link>
            ))}
          </nav>
        }
      />

      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <Outlet />
      </div>

      <WriteModeGate>
        <ResetOffsetsModal
          open={showReset}
          clusterId={clusterId}
          groupId={groupId}
          onClose={() => setShowReset(false)}
        />
      </WriteModeGate>
    </div>
  )
}
