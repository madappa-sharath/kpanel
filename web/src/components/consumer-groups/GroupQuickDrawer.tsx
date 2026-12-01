import { useMemo } from 'react'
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
import { toast } from '@ui-sdk/react/toast'
import {
  Activity,
  ArrowUpRight,
  Check,
  Copy,
  Layers,
  Users,
  X,
} from 'lucide-react'
import { useConsumerGroup } from '#/hooks/useConsumerGroups'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'
import {
  StatusBadge,
  groupStateVariant,
} from '#/components/shared/StatusBadge'
import { Skeleton } from '#/components/ui/skeleton'
import {
  focusRing,
  sdkButtonClass,
  sdkDrawerBackdropClass,
  sdkDrawerContentRightClass,
} from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'
import type { ConsumerGroup } from '#/types/consumer'

interface GroupQuickDrawerProps {
  clusterId: string
  group: ConsumerGroup | null
  onClose: () => void
}

export function GroupQuickDrawer({
  clusterId,
  group,
  onClose,
}: GroupQuickDrawerProps) {
  const open = group !== null
  const groupId = group?.id ?? ''
  const { data: detail, isLoading } = useConsumerGroup(
    open ? clusterId : '',
    open ? groupId : '',
  )
  const { copy, isCopied } = useCopyToClipboard()

  const topicLag = useMemo(() => {
    if (!detail) return []
    const byTopic = new Map<string, { lag: number; partitions: number }>()
    for (const o of detail.offsets) {
      const cur = byTopic.get(o.topic) ?? { lag: 0, partitions: 0 }
      cur.lag += o.lag
      cur.partitions += 1
      byTopic.set(o.topic, cur)
    }
    return [...byTopic.entries()]
      .map(([topic, stats]) => ({ topic, ...stats }))
      .sort((a, b) => b.lag - a.lag || a.topic.localeCompare(b.topic))
  }, [detail])

  async function handleCopy() {
    if (!group) return
    const ok = await copy(group.id, 'drawer-group')
    if (ok) toast.success('Group ID copied', { description: group.id })
    else toast.error('Could not copy group ID')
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
                {group?.id ?? 'Consumer group'}
              </DrawerTitle>
              {group && (
                <StatusBadge
                  variant={groupStateVariant(group.state)}
                  label={group.state}
                />
              )}
            </div>
            <DrawerDescription className="mt-1 text-xs text-muted-foreground">
              Quick inspection · press ESC to return to groups list
            </DrawerDescription>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {group && (
              <Button
                aria-label="Copy group ID"
                onClick={handleCopy}
                className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
              >
                {isCopied('drawer-group') ? (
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
              aria-label="Close group inspector"
              className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
            >
              <X className="size-4" aria-hidden="true" />
            </DrawerClose>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {group && (
            <div className="mb-5 grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
                <div className="text-[11px] text-muted-foreground">
                  Total Lag
                </div>
                <div
                  className={cn(
                    'mt-0.5 font-mono text-base font-semibold tabular-nums',
                    group.total_lag > 0
                      ? 'text-foreground'
                      : 'text-muted-foreground',
                  )}
                >
                  {formatNumber(group.total_lag)}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
                <div className="text-[11px] text-muted-foreground">
                  Active Members
                </div>
                <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
                  {formatNumber(group.members)}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
                <div className="text-[11px] text-muted-foreground">
                  Topics Subscribed
                </div>
                <div className="mt-0.5 font-mono text-base font-semibold tabular-nums text-foreground">
                  {formatNumber(group.topics.length)}
                </div>
              </div>

              <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
                <div className="text-[11px] text-muted-foreground">
                  Coordinator
                </div>
                <div className="mt-0.5 font-mono text-sm font-semibold text-foreground">
                  broker-{group.coordinator_id}
                </div>
              </div>
            </div>
          )}

          {isLoading ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-20 w-full rounded-lg" />
              <Skeleton className="h-24 w-full rounded-lg" />
            </div>
          ) : detail ? (
            <div className="flex flex-col gap-5">
              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Layers className="size-3.5" aria-hidden="true" />
                  Lag by Topic ({topicLag.length})
                </h3>
                {topicLag.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                    No committed offsets for this group.
                  </p>
                ) : (
                  <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background/50">
                    {topicLag.map((item) => (
                      <div
                        key={item.topic}
                        className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                      >
                        <Link
                          to="/clusters/$clusterId/topics/$topicName"
                          params={{ clusterId, topicName: item.topic }}
                          onClick={onClose}
                          className={cn(
                            'truncate rounded font-mono font-medium text-foreground no-underline hover:underline',
                            focusRing,
                          )}
                        >
                          {item.topic}
                        </Link>
                        <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                          <span
                            className={cn(
                              item.lag > 0
                                ? 'text-foreground'
                                : 'text-muted-foreground',
                            )}
                          >
                            {formatNumber(item.lag)}
                          </span>{' '}
                          · {item.partitions}p
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Users className="size-3.5" aria-hidden="true" />
                  Members ({detail.members.length})
                </h3>
                {detail.members.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                    No active consumer instances connected.
                  </p>
                ) : (
                  <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background/50">
                    {detail.members.slice(0, 8).map((member) => {
                      const assignedCount = member.assignments.reduce(
                        (sum, a) => sum + a.partitions.length,
                        0,
                      )
                      return (
                        <div
                          key={member.id}
                          className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-mono font-medium text-foreground">
                              {member.client_id}
                            </div>
                            <div className="truncate font-mono text-[11px] text-muted-foreground">
                              {member.host}
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                            {assignedCount}p
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {group && (
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-border bg-muted/25 px-5 py-3.5">
            <Link
              to="/clusters/$clusterId/consumer-groups/$groupId/lag"
              params={{ clusterId, groupId: group.id }}
              onClick={onClose}
              className={cn(
                sdkButtonClass('primary', 'sm', 'flex-1 no-underline'),
                focusRing,
              )}
            >
              <Activity className="size-3.5" aria-hidden="true" />
              Live Lag
            </Link>
            <Link
              to="/clusters/$clusterId/consumer-groups/$groupId/offsets"
              params={{ clusterId, groupId: group.id }}
              onClick={onClose}
              className={cn(
                sdkButtonClass('outline', 'sm', 'no-underline'),
                focusRing,
              )}
            >
              <Layers className="size-3.5" aria-hidden="true" />
              Offsets
            </Link>
            <Link
              to="/clusters/$clusterId/consumer-groups/$groupId/members"
              params={{ clusterId, groupId: group.id }}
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
