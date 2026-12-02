import { Link, useNavigate } from '@tanstack/react-router'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover'
import { toast } from '@ui-sdk/react/toast'
import { Activity, Copy, Database, Layers, ShieldCheck, Users } from 'lucide-react'
import { RowActions, type RowAction } from '#/components/shared/RowActions'
import { StatusBadge, groupStateVariant } from '#/components/shared/StatusBadge'
import { focusRing, sdkPopoverContentClass } from '#/components/sdk/styles'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'
import { cn, formatNumber } from '#/lib/utils'
import type { ConsumerGroup } from '#/types/consumer'

type GroupAction = 'offsets' | 'members' | 'lag' | 'acls' | 'copy-id'

const ROW_ACTIONS: RowAction<GroupAction>[] = [
  { value: 'offsets', label: 'Inspect offsets', icon: Layers },
  { value: 'members', label: 'View members', icon: Users },
  { value: 'lag', label: 'Live lag & throughput', icon: Activity },
  { value: 'acls', label: 'View ACLs', icon: ShieldCheck, separated: true },
  { value: 'copy-id', label: 'Copy group ID', icon: Copy },
]

/** Topic count that opens a list of the group's topics. */
function SubscribedTopics({ clusterId, group }: { clusterId: string; group: ConsumerGroup }) {
  if (group.topics.length === 0) return <span className="text-xs text-muted-foreground">0</span>

  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Subscribed topics for ${group.id}`}
        className={cn(
          'inline-flex h-6 items-center gap-1 rounded-full border border-border bg-background px-2 font-mono text-xs text-foreground transition-colors hover:bg-muted cursor-pointer',
          focusRing,
        )}
      >
        <Database className="size-3 text-muted-foreground" aria-hidden="true" />
        {group.topics.length}
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="start"
        sideOffset={6}
        className={cn(sdkPopoverContentClass, 'w-72')}
      >
        <PopoverTitle className="text-xs font-semibold text-foreground">
          Subscribed topics ({group.topics.length})
        </PopoverTitle>
        <ul className="mt-2 flex max-h-52 flex-col gap-1 overflow-y-auto">
          {group.topics.map((topic) => (
            <li key={topic}>
              <Link
                to="/clusters/$clusterId/topics/$topicName"
                params={{ clusterId, topicName: topic }}
                className={cn(
                  'block truncate rounded px-2 py-1 font-mono text-xs text-foreground no-underline hover:bg-muted',
                  focusRing,
                )}
              >
                {topic}
              </Link>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

interface GroupTableProps {
  clusterId: string
  groups: ConsumerGroup[]
  onQuickInspect?: (group: ConsumerGroup) => void
}

export function GroupTable({ clusterId, groups, onQuickInspect }: GroupTableProps) {
  const navigate = useNavigate()
  const { copy } = useCopyToClipboard()

  async function runAction(groupId: string, action: GroupAction) {
    const params = { clusterId, groupId }
    switch (action) {
      case 'offsets':
        return navigate({ to: '/clusters/$clusterId/consumer-groups/$groupId/offsets', params })
      case 'members':
        return navigate({ to: '/clusters/$clusterId/consumer-groups/$groupId/members', params })
      case 'lag':
        return navigate({ to: '/clusters/$clusterId/consumer-groups/$groupId/lag', params })
      case 'acls':
        return navigate({
          to: '/clusters/$clusterId/acls',
          params: { clusterId },
          search: { resource: `group:${groupId}` },
        })
      case 'copy-id':
        if (await copy(groupId, groupId)) {
          toast.success('Group ID copied', { description: groupId })
        } else {
          toast.error('Could not copy group ID')
        }
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              <th className="px-4 py-2.5">Group ID</th>
              <th className="px-4 py-2.5">State</th>
              <th className="px-4 py-2.5 text-right">Members</th>
              <th className="px-4 py-2.5">Topics</th>
              <th className="px-4 py-2.5 text-right">Total Lag</th>
              <th className="px-4 py-2.5">Coordinator</th>
              <th className="w-20 px-3 py-2.5 text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {groups.map((group) => (
              <tr key={group.id} className="transition-colors hover:bg-muted/35">
                <td className="px-4 py-3">
                  <Link
                    to="/clusters/$clusterId/consumer-groups/$groupId/offsets"
                    params={{ clusterId, groupId: group.id }}
                    className={cn(
                      'block max-w-md truncate rounded font-mono text-xs font-semibold text-foreground no-underline hover:underline',
                      focusRing,
                    )}
                  >
                    {group.id}
                  </Link>
                  {group.protocol_type && (
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">
                      {group.protocol_type}
                    </span>
                  )}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge variant={groupStateVariant(group.state)} label={group.state} />
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-foreground">
                  {formatNumber(group.members)}
                </td>
                <td className="px-4 py-3">
                  <SubscribedTopics clusterId={clusterId} group={group} />
                </td>
                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                  <span className={group.total_lag > 0 ? 'text-foreground' : 'text-muted-foreground'}>
                    {formatNumber(group.total_lag)}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Link
                    to="/clusters/$clusterId/brokers/$brokerId"
                    params={{ clusterId, brokerId: String(group.coordinator_id) }}
                    className={cn(
                      'rounded font-mono text-xs text-muted-foreground no-underline hover:text-foreground hover:underline',
                      focusRing,
                    )}
                  >
                    broker-{group.coordinator_id}
                  </Link>
                </td>
                <td className="px-3 py-2.5 text-right">
                  <RowActions
                    name={group.id}
                    actions={ROW_ACTIONS}
                    onAction={(action) => runAction(group.id, action)}
                    onQuickInspect={onQuickInspect && (() => onQuickInspect(group))}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
