import { Link } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
} from '@ui-sdk/react/drawer'
import {
  Meter,
  MeterIndicator,
  MeterTrack,
} from '@ui-sdk/react/meter'
import { toast } from '@ui-sdk/react/toast'
import {
  ArrowUpRight,
  Check,
  Copy,
  Layers,
  MessageSquare,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { useTopic } from '#/hooks/useTopics'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'
import { StatusBadge } from '#/components/shared/StatusBadge'
import { Skeleton } from '#/components/ui/skeleton'
import {
  focusRing,
  sdkButtonClass,
  sdkDrawerBackdropClass,
  sdkDrawerContentRightClass,
} from '#/components/sdk/styles'
import { cn, formatBytes, formatNumber, formatRetention } from '#/lib/utils'
import type { Topic } from '#/types/topic'

interface TopicQuickDrawerProps {
  clusterId: string
  topic: Topic | null
  onClose: () => void
}

export function TopicQuickDrawer({
  clusterId,
  topic,
  onClose,
}: TopicQuickDrawerProps) {
  const open = topic !== null
  const topicName = topic?.name ?? ''
  const { data: detail, isLoading } = useTopic(
    open ? clusterId : '',
    open ? topicName : '',
  )
  const { copy, isCopied } = useCopyToClipboard()

  const overrides = detail
    ? Object.entries(detail.config).filter(([, entry]) => entry.source !== 'default')
    : []

  const leaderCounts: [string, number][] = detail
    ? Object.entries(
        detail.partitions.reduce<Record<number, number>>((acc, p) => {
          if (p.leader >= 0) acc[p.leader] = (acc[p.leader] ?? 0) + 1
          return acc
        }, {}),
      ).sort(([a], [b]) => Number(a) - Number(b))
    : []

  async function handleCopy() {
    if (!topic) return
    const ok = await copy(topic.name, 'drawer-topic')
    if (ok) toast.success('Topic name copied', { description: topic.name })
    else toast.error('Could not copy topic name')
  }

  return (
    <Drawer
      side="right"
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
    >
      <DrawerBackdrop className={sdkDrawerBackdropClass} />
      <DrawerContent className={sdkDrawerContentRightClass}>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <DrawerTitle className="truncate font-mono text-base font-semibold text-foreground">
                {topic?.name ?? 'Topic details'}
              </DrawerTitle>
              {topic && (
                <StatusBadge
                  variant={topic.isr_health === 'degraded' ? 'warn' : 'ok'}
                  label={topic.isr_health === 'degraded' ? 'Degraded' : 'Healthy'}
                />
              )}
            </div>
            <DrawerDescription className="mt-1 text-xs text-muted-foreground">
              Quick inspection · press ESC to return to topics list
            </DrawerDescription>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {topic && (
              <Button
                aria-label="Copy topic name"
                onClick={handleCopy}
                className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
              >
                {isCopied('drawer-topic') ? (
                  <Check
                    className="size-3.5 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )}
              </Button>
            )}
            <DrawerClose
              aria-label="Close topic inspector"
              className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
            >
              <X className="size-4" aria-hidden="true" />
            </DrawerClose>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {topic && (
            <div className="mb-5 grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
                <div className="text-[11px] text-muted-foreground">
                  Partitions · RF
                </div>
                <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
                  {formatNumber(topic.partitions)}{' '}
                  <span className="text-xs font-normal text-muted-foreground">
                    · RF {topic.replication_factor}
                  </span>
                </div>
              </div>

              <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
                <div className="text-[11px] text-muted-foreground">
                  Retained Messages
                </div>
                <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
                  {topic.message_count === null
                    ? '—'
                    : formatNumber(topic.message_count)}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
                <div className="text-[11px] text-muted-foreground">
                  Disk Usage
                </div>
                <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
                  {topic.log_size_bytes === null
                    ? '—'
                    : formatBytes(topic.log_size_bytes)}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
                <div className="text-[11px] text-muted-foreground">
                  Retention · Cleanup
                </div>
                <div className="mt-0.5 truncate font-mono text-sm font-semibold text-foreground">
                  {detail
                    ? `${formatRetention(detail.config['retention.ms']?.value)} · ${detail.config['cleanup.policy']?.value ?? 'delete'}`
                    : isLoading
                      ? 'Loading…'
                      : '—'}
                </div>
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-16 w-full rounded-lg" />
              <Skeleton className="h-24 w-full rounded-lg" />
            </div>
          ) : detail ? (
            <div className="flex flex-col gap-5">
              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Layers className="size-3.5" aria-hidden="true" />
                  Leader Distribution
                </h3>
                <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-background/50 p-3">
                  {leaderCounts.map(([brokerId, count]) => {
                    const pct =
                      detail.partitions.length > 0
                        ? Math.round((count / detail.partitions.length) * 100)
                        : 0
                    return (
                      <div key={brokerId} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-medium text-foreground">
                            broker-{brokerId}
                          </span>
                          <span className="font-mono tabular-nums text-muted-foreground">
                            {count}p ({pct}%)
                          </span>
                        </div>
                        <Meter
                          value={count}
                          min={0}
                          max={Math.max(detail.partitions.length, 1)}
                          aria-label={`Broker ${brokerId} leaders`}
                        >
                          <MeterTrack className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                            <MeterIndicator className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500" />
                          </MeterTrack>
                        </Meter>
                      </div>
                    )
                  })}
                </div>
              </div>

              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                    Config Overrides
                  </h3>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {overrides.length} custom
                  </span>
                </div>
                {overrides.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                    Using all cluster default settings.
                  </p>
                ) : (
                  <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background/50">
                    {overrides.slice(0, 8).map(([key, entry]) => (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                      >
                        <span className="truncate font-mono text-muted-foreground">
                          {key}
                        </span>
                        <span className="shrink-0 font-mono font-semibold text-foreground">
                          {entry.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {topic && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-muted/25 px-5 py-3.5">
            <Link
              to="/clusters/$clusterId/topics/$topicName/messages"
              params={{ clusterId, topicName: topic.name }}
              search={{ partition: undefined }}
              onClick={onClose}
              className={cn(
                sdkButtonClass('primary', 'sm', 'flex-1 no-underline'),
                focusRing,
              )}
            >
              <MessageSquare className="size-3.5" aria-hidden="true" />
              Browse Messages
            </Link>
            <Link
              to="/clusters/$clusterId/topics/$topicName/search"
              params={{ clusterId, topicName: topic.name }}
              search={{ partition: undefined }}
              onClick={onClose}
              className={cn(
                sdkButtonClass('outline', 'sm', 'no-underline'),
                focusRing,
              )}
            >
              <Search className="size-3.5" aria-hidden="true" />
              Search
            </Link>
            <Link
              to="/clusters/$clusterId/topics/$topicName"
              params={{ clusterId, topicName: topic.name }}
              onClick={onClose}
              className={cn(
                sdkButtonClass('outline', 'sm', 'no-underline'),
                focusRing,
              )}
            >
              Full view
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </DrawerContent>
    </Drawer>
  )
}
