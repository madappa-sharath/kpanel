import { useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import { ArrowUpRight, Search, X } from 'lucide-react'
import { useTopic } from '../../../../../hooks/useTopics'
import { StatusBadge } from '../../../../../components/shared/StatusBadge'
import { Skeleton } from '#/components/ui/skeleton'
import {
  focusRing,
  sdkInputClass,
  sdkInputGroupClass,
  sdkSegmentedClass,
  sdkSegmentedIndicatorClass,
  sdkSegmentedItemClass,
} from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'
import type { TopicDetail, TopicPartition } from '../../../../../types/topic'

type PartitionFilter = 'all' | 'issues' | 'skewed'

function messageCountOf(p: TopicPartition) {
  if (p.log_start_offset < 0 || p.high_watermark < 0) return null
  return Math.max(0, p.high_watermark - p.log_start_offset)
}

export interface TopicPartitionsViewProps {
  clusterId: string
  topicName: string
  topic?: TopicDetail
  isLoading?: boolean
  error?: Error | null
}

export function TopicPartitionsView({
  clusterId,
  topicName,
  topic,
  isLoading = false,
  error = null,
}: TopicPartitionsViewProps) {
  const [filter, setFilter] = useState<PartitionFilter>('all')
  const [query, setQuery] = useState('')

  const stats = useMemo(() => {
    const parts = topic?.partitions ?? []
    let totalMessages = 0
    let maxMessages = 0
    let issueCount = 0
    for (const p of parts) {
      const count = messageCountOf(p) ?? 0
      totalMessages += count
      if (count > maxMessages) maxMessages = count
      if (p.leader < 0 || p.isr.length < p.replicas.length) issueCount += 1
    }
    const avgMessages = parts.length > 0 ? totalMessages / parts.length : 0
    const skewedCount = parts.filter((p) => {
      const c = messageCountOf(p)
      if (c === null || avgMessages === 0) return false
      return c > avgMessages * 2 || c < avgMessages * 0.5
    }).length
    return {
      total: parts.length,
      totalMessages,
      avgMessages,
      maxMessages: Math.max(maxMessages, 1),
      issueCount,
      skewedCount,
    }
  }, [topic])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return (topic?.partitions ?? []).filter((p) => {
      const hasIssue = p.leader < 0 || p.isr.length < p.replicas.length
      const c = messageCountOf(p)
      const isSkewed =
        c !== null &&
        stats.avgMessages > 0 &&
        (c > stats.avgMessages * 2 || c < stats.avgMessages * 0.5)

      if (filter === 'issues' && !hasIssue) return false
      if (filter === 'skewed' && !isSkewed) return false
      if (q) {
        const matchesPartition = String(p.partition).includes(q)
        const matchesLeader = String(p.leader).includes(q)
        const matchesReplica = p.replicas.some((r) => String(r).includes(q))
        if (!matchesPartition && !matchesLeader && !matchesReplica) return false
      }
      return true
    })
  }, [topic, filter, query, stats.avgMessages])

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={cn(
                'flex items-center justify-between gap-4 px-4 py-3',
                i < 3 && 'border-b border-border',
              )}
            >
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div
          role="alert"
          className="rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error.message}
        </div>
      </div>
    )
  }

  if (!topic) return null

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          aria-label="Filter partitions"
          value={filter}
          onValueChange={(next) => {
            if (next) setFilter(next as PartitionFilter)
          }}
          className={sdkSegmentedClass}
        >
          <SegmentedControlIndicator className={sdkSegmentedIndicatorClass} />
          <SegmentedControlItem value="all" className={sdkSegmentedItemClass}>
            All ({stats.total})
          </SegmentedControlItem>
          <SegmentedControlItem value="issues" className={sdkSegmentedItemClass}>
            Issues ({stats.issueCount})
          </SegmentedControlItem>
          <SegmentedControlItem value="skewed" className={sdkSegmentedItemClass}>
            Skewed ({stats.skewedCount})
          </SegmentedControlItem>
        </SegmentedControl>

        <InputGroup className={cn(sdkInputGroupClass, 'w-56')}>
          <Search
            className="size-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Filter by partition or broker"
            placeholder="Partition or broker ID…"
            value={query}
            onValueChange={setQuery}
            className={sdkInputClass}
          />
          <InputClear
            aria-label="Clear partition filter"
            className={cn(
              'inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer',
              focusRing,
            )}
          >
            <X className="size-3" aria-hidden="true" />
          </InputClear>
        </InputGroup>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-2.5">Partition</th>
                <th className="px-4 py-2.5">Leader</th>
                <th className="px-4 py-2.5">Replicas</th>
                <th className="px-4 py-2.5">ISR</th>
                <th className="px-4 py-2.5 text-right">Start Offset</th>
                <th className="px-4 py-2.5 text-right">High Watermark</th>
                <th className="px-4 py-2.5 text-right">Messages</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Browse</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border font-mono tabular-nums">
              {filtered.map((p) => {
                const msgCount = messageCountOf(p)
                const skew =
                  msgCount === null || stats.avgMessages === 0
                    ? null
                    : msgCount > stats.avgMessages * 2
                      ? 'Hot'
                      : msgCount < stats.avgMessages * 0.5
                        ? 'Cold'
                        : null

                return (
                  <tr
                    key={p.partition}
                    className="transition-colors hover:bg-muted/30"
                  >
                    <td className="px-4 py-2.5 font-semibold text-foreground">
                      #{p.partition}
                    </td>
                    <td className="px-4 py-2.5">
                      {p.leader < 0 ? (
                        <StatusBadge variant="error" label="Offline" />
                      ) : (
                        <Link
                          to="/clusters/$clusterId/brokers/$brokerId"
                          params={{ clusterId, brokerId: String(p.leader) }}
                          className={cn(
                            'rounded text-foreground no-underline hover:underline',
                            focusRing,
                          )}
                        >
                          broker-{p.leader}
                        </Link>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      [{p.replicas.join(', ')}]
                    </td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      [{p.isr.join(', ')}]
                    </td>
                    <td className="px-4 py-2.5 text-right text-muted-foreground">
                      {p.log_start_offset >= 0
                        ? formatNumber(p.log_start_offset)
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right text-foreground">
                      {p.high_watermark >= 0
                        ? formatNumber(p.high_watermark)
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <span className="text-foreground">
                          {msgCount === null ? '—' : formatNumber(msgCount)}
                        </span>
                        {skew && (
                          <span className="font-sans">
                            <StatusBadge variant="warn" label={skew} />
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-sans">
                      {p.leader < 0 ? (
                        <StatusBadge variant="error" label="Offline" />
                      ) : p.isr.length < p.replicas.length ? (
                        <StatusBadge variant="warn" label="Under-replicated" />
                      ) : (
                        <StatusBadge variant="ok" label="In Sync" />
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right font-sans">
                      <Link
                        to="/clusters/$clusterId/topics/$topicName/messages"
                        params={{ clusterId, topicName }}
                        search={{ partition: p.partition }}
                        className={cn(
                          'inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground no-underline hover:text-foreground',
                          focusRing,
                        )}
                      >
                        Messages
                        <ArrowUpRight className="size-3" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                )
              })}
              {filtered.length === 0 && (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center font-sans text-sm text-muted-foreground"
                  >
                    No partitions match your filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export function TopicPartitionsPage() {
  const { clusterId, topicName } = useParams({ strict: false }) as {
    clusterId: string
    topicName: string
  }
  const { data: topic, isLoading, error } = useTopic(clusterId, topicName)

  return (
    <TopicPartitionsView
      clusterId={clusterId}
      topicName={topicName}
      topic={topic}
      isLoading={isLoading}
      error={error as Error | null}
    />
  )
}
