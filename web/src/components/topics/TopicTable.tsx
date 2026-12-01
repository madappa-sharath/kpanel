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
import { toast } from '@ui-sdk/react/toast'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Copy,
  Layers,
  MessageSquare,
  MoreHorizontal,
  PanelRightOpen,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import { StatusBadge } from '../shared/StatusBadge'
import { useCopyToClipboard } from '../../hooks/useCopyToClipboard'
import {
  focusRing,
  sdkButtonClass,
  sdkMenuContentClass,
  sdkMenuItemClass,
} from '#/components/sdk/styles'
import { cn, formatBytes, formatNumber } from '#/lib/utils'
import type { Topic } from '../../types/topic'

export type TopicSortColumn = keyof Topic & string

interface TopicTableProps {
  clusterId: string
  topics: Topic[]
  sortKey: TopicSortColumn
  sortDir: 'asc' | 'desc'
  onSort: (key: TopicSortColumn) => void
  onQuickInspect?: (topic: Topic) => void
}

function SortHeaderButton({
  label,
  column,
  sortKey,
  sortDir,
  align = 'left',
  onSort,
}: {
  label: string
  column: TopicSortColumn
  sortKey: TopicSortColumn
  sortDir: 'asc' | 'desc'
  align?: 'left' | 'right'
  onSort: (key: TopicSortColumn) => void
}) {
  const active = sortKey === column
  return (
    <Button
      onClick={() => onSort(column)}
      className={cn(
        'inline-flex items-center gap-1 rounded py-0.5 text-[11px] font-semibold uppercase tracking-wider transition-colors cursor-pointer select-none',
        active
          ? 'text-foreground'
          : 'text-muted-foreground hover:text-foreground',
        align === 'right' && 'ml-auto flex-row-reverse',
        focusRing,
      )}
    >
      <span>{label}</span>
      {active ? (
        sortDir === 'asc' ? (
          <ArrowUp className="size-3" aria-hidden="true" />
        ) : (
          <ArrowDown className="size-3" aria-hidden="true" />
        )
      ) : (
        <ArrowUpDown className="size-3 opacity-45" aria-hidden="true" />
      )}
    </Button>
  )
}

export function TopicTable({
  clusterId,
  topics,
  sortKey,
  sortDir,
  onSort,
  onQuickInspect,
}: TopicTableProps) {
  const navigate = useNavigate()
  const { copy } = useCopyToClipboard()

  function handleMenuAction(topicName: string, action: string) {
    if (action === 'overview') {
      navigate({
        to: '/clusters/$clusterId/topics/$topicName',
        params: { clusterId, topicName },
      })
      return
    }
    if (action === 'messages') {
      navigate({
        to: '/clusters/$clusterId/topics/$topicName/messages',
        params: { clusterId, topicName },
        search: { partition: undefined },
      })
      return
    }
    if (action === 'search') {
      navigate({
        to: '/clusters/$clusterId/topics/$topicName/search',
        params: { clusterId, topicName },
        search: { partition: undefined },
      })
      return
    }
    if (action === 'partitions') {
      navigate({
        to: '/clusters/$clusterId/topics/$topicName/partitions',
        params: { clusterId, topicName },
      })
      return
    }
    if (action === 'config') {
      navigate({
        to: '/clusters/$clusterId/topics/$topicName/config',
        params: { clusterId, topicName },
      })
      return
    }
    if (action === 'acls') {
      navigate({
        to: '/clusters/$clusterId/acls',
        params: { clusterId },
        search: { resource: `topic:${topicName}` },
      })
      return
    }
    if (action === 'copy-name') {
      void copy(topicName, topicName).then((ok) => {
        if (ok) toast.success('Topic name copied', { description: topicName })
        else toast.error('Could not copy topic name')
      })
    }
  }

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left">
              <th className="px-4 py-2.5">
                <SortHeaderButton
                  label="Topic Name"
                  column="name"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-2.5 text-right">
                <SortHeaderButton
                  label="Partitions"
                  column="partitions"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  align="right"
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-2.5 text-right">
                <SortHeaderButton
                  label="Messages"
                  column="message_count"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  align="right"
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-2.5 text-right">
                <SortHeaderButton
                  label="Size"
                  column="log_size_bytes"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  align="right"
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-2.5 text-right">
                <SortHeaderButton
                  label="RF"
                  column="replication_factor"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  align="right"
                  onSort={onSort}
                />
              </th>
              <th className="px-4 py-2.5">
                <SortHeaderButton
                  label="ISR Health"
                  column="isr_health"
                  sortKey={sortKey}
                  sortDir={sortDir}
                  onSort={onSort}
                />
              </th>
              <th className="w-20 px-3 py-2.5 text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {topics.map((t) => (
              <tr
                key={t.name}
                className="transition-colors hover:bg-muted/35"
              >
                <td className="px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <Link
                      to="/clusters/$clusterId/topics/$topicName"
                      params={{ clusterId, topicName: t.name }}
                      className={cn(
                        'max-w-md truncate rounded font-mono text-xs font-semibold text-foreground no-underline hover:underline',
                        focusRing,
                      )}
                    >
                      {t.name}
                    </Link>
                    {t.internal && (
                      <StatusBadge variant="neutral" label="internal" />
                    )}
                  </div>
                </td>

                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-foreground">
                  {formatNumber(t.partitions)}
                </td>

                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                  {t.message_count === null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : t.message_count === 0 ? (
                    <span className="text-muted-foreground">0</span>
                  ) : (
                    <span className="text-foreground">
                      {formatNumber(t.message_count)}
                    </span>
                  )}
                </td>

                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {t.log_size_bytes === null
                    ? '—'
                    : formatBytes(t.log_size_bytes)}
                </td>

                <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-muted-foreground">
                  {formatNumber(t.replication_factor)}
                </td>

                <td className="px-4 py-3">
                  {t.isr_health === 'degraded' ? (
                    <span className="inline-flex items-center gap-1.5">
                      <StatusBadge variant="warn" label="Degraded" />
                      <span className="font-mono text-xs text-muted-foreground">
                        {t.under_replicated_partitions}p
                      </span>
                    </span>
                  ) : (
                    <StatusBadge variant="ok" label="Healthy" />
                  )}
                </td>

                <td className="px-3 py-2.5 text-right">
                  <div className="inline-flex items-center justify-end gap-0.5">
                    {onQuickInspect && (
                      <Button
                        aria-label={`Quick inspect ${t.name}`}
                        onClick={() => onQuickInspect(t)}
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
                    <Menu onAction={(val) => handleMenuAction(t.name, val)}>
                      <MenuTrigger
                        aria-label={`Actions for ${t.name}`}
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
                        <MenuItem value="messages" className={sdkMenuItemClass}>
                          <MenuItemIcon>
                            <MessageSquare className="size-3.5 text-muted-foreground" />
                          </MenuItemIcon>
                          Browse messages
                        </MenuItem>
                        <MenuItem value="search" className={sdkMenuItemClass}>
                          <MenuItemIcon>
                            <Search className="size-3.5 text-muted-foreground" />
                          </MenuItemIcon>
                          Search messages
                        </MenuItem>
                        <MenuItem
                          value="partitions"
                          className={sdkMenuItemClass}
                        >
                          <MenuItemIcon>
                            <Layers className="size-3.5 text-muted-foreground" />
                          </MenuItemIcon>
                          Inspect partitions
                        </MenuItem>
                        <MenuItem value="config" className={sdkMenuItemClass}>
                          <MenuItemIcon>
                            <SlidersHorizontal className="size-3.5 text-muted-foreground" />
                          </MenuItemIcon>
                          View configuration
                        </MenuItem>
                        <MenuSeparator className="my-1 h-px bg-border" />
                        <MenuItem value="acls" className={sdkMenuItemClass}>
                          <MenuItemIcon>
                            <ShieldCheck className="size-3.5 text-muted-foreground" />
                          </MenuItemIcon>
                          View ACLs
                        </MenuItem>
                        <MenuItem
                          value="copy-name"
                          className={sdkMenuItemClass}
                        >
                          <MenuItemIcon>
                            <Copy className="size-3.5 text-muted-foreground" />
                          </MenuItemIcon>
                          Copy topic name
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
