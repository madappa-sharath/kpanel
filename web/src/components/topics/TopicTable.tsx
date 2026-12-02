import { Link, useNavigate } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { toast } from '@ui-sdk/react/toast'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Copy,
  Layers,
  MessageSquare,
  Search,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import { StatusBadge } from '#/components/shared/StatusBadge'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'
import { RowActions, type RowAction } from '#/components/shared/RowActions'
import { focusRing } from '#/components/sdk/styles'
import { cn, formatBytes, formatNumber } from '#/lib/utils'
import type { Topic } from '#/types/topic'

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

const ROW_ACTIONS: RowAction<TopicAction>[] = [
  { value: 'messages', label: 'Browse messages', icon: MessageSquare },
  { value: 'search', label: 'Search messages', icon: Search },
  { value: 'partitions', label: 'Inspect partitions', icon: Layers },
  { value: 'config', label: 'View configuration', icon: SlidersHorizontal },
  { value: 'acls', label: 'View ACLs', icon: ShieldCheck, separated: true },
  { value: 'copy-name', label: 'Copy topic name', icon: Copy },
]

type TopicAction = 'messages' | 'search' | 'partitions' | 'config' | 'acls' | 'copy-name'

const COLUMNS: { label: string; column: TopicSortColumn; align?: 'right' }[] = [
  { label: 'Topic Name', column: 'name' },
  { label: 'Partitions', column: 'partitions', align: 'right' },
  { label: 'Messages', column: 'message_count', align: 'right' },
  { label: 'Size', column: 'log_size_bytes', align: 'right' },
  { label: 'RF', column: 'replication_factor', align: 'right' },
  { label: 'ISR Health', column: 'isr_health' },
]

function MessageCount({ count }: { count: number | null }) {
  if (count === null) return <span className="text-muted-foreground">—</span>
  if (count === 0) return <span className="text-muted-foreground">0</span>
  return <span className="text-foreground">{formatNumber(count)}</span>
}

function IsrHealth({ topic }: { topic: Topic }) {
  if (topic.isr_health !== 'degraded') return <StatusBadge variant="ok" label="Healthy" />
  return (
    <span className="inline-flex items-center gap-1.5">
      <StatusBadge variant="warn" label="Degraded" />
      <span className="font-mono text-xs text-muted-foreground">
        {topic.under_replicated_partitions}p
      </span>
    </span>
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

  async function runAction(topicName: string, action: TopicAction) {
    const params = { clusterId, topicName }
    switch (action) {
      case 'messages':
        return navigate({
          to: '/clusters/$clusterId/topics/$topicName/messages',
          params,
          search: { partition: undefined },
        })
      case 'search':
        return navigate({
          to: '/clusters/$clusterId/topics/$topicName/search',
          params,
          search: { partition: undefined },
        })
      case 'partitions':
        return navigate({ to: '/clusters/$clusterId/topics/$topicName/partitions', params })
      case 'config':
        return navigate({ to: '/clusters/$clusterId/topics/$topicName/config', params })
      case 'acls':
        return navigate({
          to: '/clusters/$clusterId/acls',
          params: { clusterId },
          search: { resource: `topic:${topicName}` },
        })
      case 'copy-name':
        if (await copy(topicName, topicName)) {
          toast.success('Topic name copied', { description: topicName })
        } else {
          toast.error('Could not copy topic name')
        }
    }
  }

  const numberCell = 'px-4 py-3 text-right font-mono text-xs tabular-nums'

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-left">
              {COLUMNS.map(({ label, column, align }) => (
                <th key={column} className={cn('px-4 py-2.5', align === 'right' && 'text-right')}>
                  <SortHeaderButton
                    label={label}
                    column={column}
                    sortKey={sortKey}
                    sortDir={sortDir}
                    align={align}
                    onSort={onSort}
                  />
                </th>
              ))}
              <th className="w-20 px-3 py-2.5 text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {topics.map((topic) => (
              <tr key={topic.name} className="transition-colors hover:bg-muted/35">
                <td className="px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2">
                    <Link
                      to="/clusters/$clusterId/topics/$topicName"
                      params={{ clusterId, topicName: topic.name }}
                      className={cn(
                        'max-w-md truncate rounded font-mono text-xs font-semibold text-foreground no-underline hover:underline',
                        focusRing,
                      )}
                    >
                      {topic.name}
                    </Link>
                    {topic.internal && <StatusBadge variant="neutral" label="internal" />}
                  </div>
                </td>
                <td className={cn(numberCell, 'text-foreground')}>{formatNumber(topic.partitions)}</td>
                <td className={numberCell}>
                  <MessageCount count={topic.message_count} />
                </td>
                <td className={cn(numberCell, 'text-muted-foreground')}>
                  {topic.log_size_bytes === null ? '—' : formatBytes(topic.log_size_bytes)}
                </td>
                <td className={cn(numberCell, 'text-muted-foreground')}>
                  {formatNumber(topic.replication_factor)}
                </td>
                <td className="px-4 py-3">
                  <IsrHealth topic={topic} />
                </td>
                <td className="px-3 py-2.5 text-right">
                  <RowActions
                    name={topic.name}
                    actions={ROW_ACTIONS}
                    onAction={(action) => runAction(topic.name, action)}
                    onQuickInspect={onQuickInspect && (() => onQuickInspect(topic))}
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
