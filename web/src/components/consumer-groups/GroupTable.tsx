import { Link, useNavigate } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuItemIcon,
  MenuSeparator,
  MenuTrigger,
} from '@ui-sdk/react/menu'
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import { toast } from '@ui-sdk/react/toast'
import {
  Activity,
  Copy,
  Database,
  Layers,
  MoreHorizontal,
  PanelRightOpen,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { StatusBadge, groupStateVariant } from '../shared/StatusBadge'
import { useCopyToClipboard } from '../../hooks/useCopyToClipboard'
import {
  focusRing,
  sdkButtonClass,
  sdkMenuContentClass,
  sdkMenuItemClass,
  sdkPopoverContentClass,
} from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'
import type { ConsumerGroup } from '../../types/consumer'

interface GroupTableProps {
  clusterId: string
  groups: ConsumerGroup[]
  onQuickInspect?: (group: ConsumerGroup) => void
}

export function GroupTable({
  clusterId,
  groups,
  onQuickInspect,
}: GroupTableProps) {
  const navigate = useNavigate()
  const { copy } = useCopyToClipboard()

  function handleMenuAction(groupId: string, action: string) {
    if (action === 'offsets') {
      navigate({
        to: '/clusters/$clusterId/consumer-groups/$groupId/offsets',
        params: { clusterId, groupId },
      })
      return
    }
    if (action === 'members') {
      navigate({
        to: '/clusters/$clusterId/consumer-groups/$groupId/members',
        params: { clusterId, groupId },
      })
      return
    }
    if (action === 'lag') {
      navigate({
        to: '/clusters/$clusterId/consumer-groups/$groupId/lag',
        params: { clusterId, groupId },
      })
      return
    }
    if (action === 'acls') {
      navigate({
        to: '/clusters/$clusterId/acls',
        params: { clusterId },
        search: { resource: `group:${groupId}` },
      })
      return
    }
    if (action === 'copy-id') {
      void copy(groupId, groupId).then((ok) => {
        if (ok) toast.success('Group ID copied', { description: groupId })
        else toast.error('Could not copy group ID')
      })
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
            {groups.map((g) => (
              <tr
                key={g.id}
                className="transition-colors hover:bg-muted/35"
              >
                <td className="px-4 py-3">
                  <Link
                    to="/clusters/$clusterId/consumer-groups/$groupId/offsets"
                    params={{ clusterId, groupId: g.id }}
                    className={cn(
                      'block max-w-md truncate rounded font-mono text-xs font-semibold text-foreground no-underline hover:underline',
                      focusRing,
                    )}
                  >
                    {g.id}
                  </Link>
                  {g.protocol_type && (
                    <span className="mt-0.5 block text-[11px] text-muted-foreground">
                      {g.protocol_type}
                    </span>
                  )}
                </td>

                <td className="px-4 py-3">
                  <StatusBadge
                    variant={groupStateVariant(g.state)}
                    label={g.state}
                  />
                </td>

                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-foreground">
                  {formatNumber(g.members)}
                </td>

                <td className="px-4 py-3">
                  {g.topics.length === 0 ? (
                    <span className="text-xs text-muted-foreground">0</span>
                  ) : (
                    <Popover>
                      <PopoverTrigger
                        aria-label={`Subscribed topics for ${g.id}`}
                        className={cn(
                          'inline-flex h-6 items-center gap-1 rounded-full border border-border bg-background px-2 font-mono text-xs text-foreground transition-colors hover:bg-muted cursor-pointer',
                          focusRing,
                        )}
                      >
                        <Database
                          className="size-3 text-muted-foreground"
                          aria-hidden="true"
                        />
                        {g.topics.length}
                      </PopoverTrigger>
                      <PopoverContent
                        side="bottom"
                        align="start"
                        sideOffset={6}
                        className={cn(sdkPopoverContentClass, 'w-72')}
                      >
                        <PopoverTitle className="text-xs font-semibold text-foreground">
                          Subscribed topics ({g.topics.length})
                        </PopoverTitle>
                        <ul className="mt-2 flex max-h-52 flex-col gap-1 overflow-y-auto">
                          {g.topics.map((topic) => (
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
                  )}
                </td>

                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                  <span
                    className={cn(
                      g.total_lag > 0
                        ? 'text-foreground'
                        : 'text-muted-foreground',
                    )}
                  >
                    {formatNumber(g.total_lag)}
                  </span>
                </td>

                <td className="px-4 py-3">
                  <Link
                    to="/clusters/$clusterId/brokers/$brokerId"
                    params={{
                      clusterId,
                      brokerId: String(g.coordinator_id),
                    }}
                    className={cn(
                      'rounded font-mono text-xs text-muted-foreground no-underline hover:text-foreground hover:underline',
                      focusRing,
                    )}
                  >
                    broker-{g.coordinator_id}
                  </Link>
                </td>

                <td className="px-3 py-2.5 text-right">
                  <div className="inline-flex items-center justify-end gap-0.5">
                    {onQuickInspect && (
                      <Button
                        aria-label={`Quick inspect ${g.id}`}
                        onClick={() => onQuickInspect(g)}
                        className={sdkButtonClass(
                          'ghost',
                          'xs',
                          'size-7 p-0 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <PanelRightOpen
                          className="size-3.5"
                          aria-hidden="true"
                        />
                      </Button>
                    )}
                    <Menu onAction={(val) => handleMenuAction(g.id, val)}>
                      <MenuTrigger
                        aria-label={`Actions for ${g.id}`}
                        className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
                      >
                        <MoreHorizontal className="size-4" aria-hidden="true" />
                      </MenuTrigger>
                      <MenuContent
                        side="bottom"
                        align="end"
                        sideOffset={4}
                        className={sdkMenuContentClass}
                      >
                        <MenuItem value="offsets" className={sdkMenuItemClass}>
                          <MenuItemIcon>
                            <Layers className="size-3.5 text-muted-foreground" />
                          </MenuItemIcon>
                          Inspect offsets
                        </MenuItem>
                        <MenuItem value="members" className={sdkMenuItemClass}>
                          <MenuItemIcon>
                            <Users className="size-3.5 text-muted-foreground" />
                          </MenuItemIcon>
                          View members
                        </MenuItem>
                        <MenuItem value="lag" className={sdkMenuItemClass}>
                          <MenuItemIcon>
                            <Activity className="size-3.5 text-muted-foreground" />
                          </MenuItemIcon>
                          Live lag &amp; throughput
                        </MenuItem>
                        <MenuSeparator className="my-1 h-px bg-border" />
                        <MenuItem value="acls" className={sdkMenuItemClass}>
                          <MenuItemIcon>
                            <ShieldCheck className="size-3.5 text-muted-foreground" />
                          </MenuItemIcon>
                          View ACLs
                        </MenuItem>
                        <MenuItem value="copy-id" className={sdkMenuItemClass}>
                          <MenuItemIcon>
                            <Copy className="size-3.5 text-muted-foreground" />
                          </MenuItemIcon>
                          Copy group ID
                        </MenuItem>
                      </MenuContent>
                    </Menu>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
