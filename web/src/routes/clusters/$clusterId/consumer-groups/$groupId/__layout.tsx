import { useMemo, useState } from 'react'
import {
  Link,
  Outlet,
  useParams,
  useRouterState,
} from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { toast } from '@ui-sdk/react/toast'
import {
  Activity,
  ArrowUpRight,
  Check,
  Copy,
  Layers,
  RotateCcw,
  Shield,
  Users,
} from 'lucide-react'
import { ResetOffsetsModal } from '../../../../../components/consumer-groups/ResetOffsetsModal'
import { WriteModeGate } from '../../../../../components/shared/WriteModeControl'
import { useAppStore } from '../../../../../stores/appStore'
import { AclsLink } from '../../../../../components/acls/AclsLink'
import {
  useConsumerGroup,
  useLagHistory,
} from '../../../../../hooks/useConsumerGroups'
import { useCopyToClipboard } from '../../../../../hooks/useCopyToClipboard'
import {
  StatusBadge,
  groupStateVariant,
} from '../../../../../components/shared/StatusBadge'
import { Skeleton } from '#/components/ui/skeleton'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'

type GroupTab = 'members' | 'offsets' | 'lag'

const TABS = [
  {
    label: 'Members',
    value: 'members' as const,
    icon: Users,
    to: '/clusters/$clusterId/consumer-groups/$groupId/members' as const,
  },
  {
    label: 'Offsets',
    value: 'offsets' as const,
    icon: Layers,
    to: '/clusters/$clusterId/consumer-groups/$groupId/offsets' as const,
  },
  {
    label: 'Lag',
    value: 'lag' as const,
    icon: Activity,
    to: '/clusters/$clusterId/consumer-groups/$groupId/lag' as const,
  },
]

export function GroupLayout() {
  const { clusterId, groupId } = useParams({ strict: false }) as {
    clusterId: string
    groupId: string
  }
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [showReset, setShowReset] = useState(false)
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)
  const setWriteModeEnabled = useAppStore((s) => s.setWriteModeEnabled)
  const { copy, isCopied } = useCopyToClipboard()
  const { data: group } = useConsumerGroup(clusterId, groupId)
  // Keep lag polling alive across tabs so history has no gaps.
  useLagHistory(clusterId, groupId)

  const totalLag = useMemo(
    () => group?.offsets.reduce((sum, o) => sum + o.lag, 0) ?? 0,
    [group],
  )
  const topicCount = useMemo(
    () => new Set((group?.offsets ?? []).map((o) => o.topic)).size,
    [group],
  )

  const routeTab: GroupTab = pathname.endsWith('/offsets')
    ? 'offsets'
    : pathname.endsWith('/lag')
      ? 'lag'
      : 'members'

  async function handleCopyGroupId() {
    const ok = await copy(groupId, 'group-id')
    if (ok) {
      toast.success('Group ID copied', { description: groupId })
    } else {
      toast.error('Could not copy group ID')
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 min-w-0 border-b border-border bg-card/50 px-6 pt-4">
        <div className="mx-auto w-full max-w-7xl">
          <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="min-w-0 truncate font-mono text-lg font-semibold tracking-tight text-foreground">
                {groupId}
              </h1>
              {group && (
                <StatusBadge
                  variant={groupStateVariant(group.state)}
                  label={group.state}
                />
              )}
              <Button
                aria-label="Copy group ID"
                onClick={handleCopyGroupId}
                className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
              >
                {isCopied('group-id') ? (
                  <Check
                    className="size-3.5 text-emerald-700 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )}
              </Button>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <AclsLink clusterId={clusterId} resource={`group:${groupId}`} />
              {!writeModeEnabled && (
                <Button
                  title="Enable write mode to reset offsets for this consumer group."
                  data-agent-confirm="Enables write mode and unlocks mutating Kafka operations for this browser tab"
                  onClick={() => setWriteModeEnabled(true)}
                  className={sdkButtonClass(
                    'outline',
                    'xs',
                    'gap-1.5 text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Shield className="size-3" aria-hidden="true" />
                  Enable writes
                </Button>
              )}
              <WriteModeGate>
                <Button
                  onClick={() => setShowReset(true)}
                  className={sdkButtonClass('outline', 'sm')}
                >
                  <RotateCcw className="size-3.5" aria-hidden="true" />
                  Reset offsets
                </Button>
              </WriteModeGate>
            </div>
          </div>

          <div className="mb-3 flex min-h-9 flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg border border-border/80 bg-background/60 px-3.5 py-2 text-xs">
            {group ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Total Lag</span>
                  <span
                    className={cn(
                      'font-mono font-semibold tabular-nums',
                      totalLag > 0 ? 'text-foreground' : 'text-muted-foreground',
                    )}
                  >
                    {formatNumber(totalLag)}
                  </span>
                </div>
                <span className="h-3.5 w-px bg-border" aria-hidden="true" />
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Members</span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {formatNumber(group.members.length)}
                  </span>
                </div>
                <span className="h-3.5 w-px bg-border" aria-hidden="true" />
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Topics / Partitions</span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {formatNumber(topicCount)}
                  </span>
                  <span className="font-mono text-muted-foreground">
                    / {formatNumber(group.offsets.length)}
                  </span>
                </div>
                <span className="h-3.5 w-px bg-border" aria-hidden="true" />
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Coordinator</span>
                  <Link
                    to="/clusters/$clusterId/brokers/$brokerId"
                    params={{
                      clusterId,
                      brokerId: String(group.coordinator_id),
                    }}
                    className={cn(
                      'inline-flex items-center gap-0.5 rounded font-mono font-semibold text-foreground no-underline hover:underline',
                      focusRing,
                    )}
                  >
                    broker-{group.coordinator_id}
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </Link>
                  {group.protocol && (
                    <span className="font-mono text-muted-foreground">
                      · {group.protocol}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3.5 w-24" />
              </>
            )}
          </div>

          <nav
            aria-label="Consumer group sections"
            className="flex items-center gap-1 overflow-x-auto"
          >
            {TABS.map(({ label, value, icon: Icon, to }) => {
              const isActive = routeTab === value
              const count =
                value === 'members'
                  ? group?.members.length
                  : value === 'offsets'
                    ? group?.offsets.length
                    : undefined
              return (
                <Link
                  key={value}
                  to={to}
                  params={{ clusterId, groupId }}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-2 text-xs font-medium no-underline transition-colors select-none',
                    isActive
                      ? 'border-foreground text-foreground'
                      : 'border-transparent text-muted-foreground hover:text-foreground',
                    focusRing,
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                  {label}
                  {count !== undefined && (
                    <span className="ml-0.5 rounded-full bg-muted px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-muted-foreground">
                      {count}
                    </span>
                  )}
                </Link>
              )
            })}
          </nav>
        </div>
      </div>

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
