import { Link } from '@tanstack/react-router'
import { Meter, MeterIndicator, MeterTrack } from '@ui-sdk/react/meter'
import { ArrowUpRight, Layers, MessageSquare, Search, SlidersHorizontal } from 'lucide-react'
import {
  DrawerBodySkeleton,
  DrawerList,
  DrawerListRow,
  DrawerSection,
  DrawerStat,
  QuickDrawer,
} from '#/components/shared/QuickDrawer'
import { StatusBadge } from '#/components/shared/StatusBadge'
import { sdkButtonClass } from '#/components/sdk/styles'
import { useTopic } from '#/hooks/useTopics'
import { formatBytes, formatNumber, formatRetention } from '#/lib/utils'
import type { Topic, TopicDetail } from '#/types/topic'

/** Overrides beyond this many are left for the full config tab. */
const MAX_OVERRIDES = 8

function leaderCounts(detail: TopicDetail): [number, number][] {
  const counts = new Map<number, number>()
  for (const { leader } of detail.partitions) {
    if (leader >= 0) counts.set(leader, (counts.get(leader) ?? 0) + 1)
  }
  return [...counts.entries()].sort(([a], [b]) => a - b)
}

function TopicDetails({ detail }: { detail: TopicDetail }) {
  const total = detail.partitions.length
  const overrides = Object.entries(detail.config).filter(([, entry]) => entry.source !== 'default')

  return (
    <div className="flex flex-col gap-5">
      <DrawerSection icon={Layers} title="Leader Distribution">
        <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-background/50 p-3">
          {leaderCounts(detail).map(([brokerId, count]) => (
            <div key={brokerId} className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono font-medium text-foreground">broker-{brokerId}</span>
                <span className="font-mono tabular-nums text-muted-foreground">
                  {count}p ({total > 0 ? Math.round((count / total) * 100) : 0}%)
                </span>
              </div>
              <Meter value={count} min={0} max={Math.max(total, 1)} aria-label={`Broker ${brokerId} leaders`}>
                <MeterTrack className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <MeterIndicator className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500" />
                </MeterTrack>
              </Meter>
            </div>
          ))}
        </div>
      </DrawerSection>

      <DrawerSection
        icon={SlidersHorizontal}
        title="Config Overrides"
        aside={<span className="font-mono text-[11px] text-muted-foreground">{overrides.length} custom</span>}
      >
        <DrawerList empty="Using all cluster default settings.">
          {overrides.slice(0, MAX_OVERRIDES).map(([key, entry]) => (
            <DrawerListRow key={key}>
              <span className="truncate font-mono text-muted-foreground">{key}</span>
              <span className="shrink-0 font-mono font-semibold text-foreground">{entry.value}</span>
            </DrawerListRow>
          ))}
        </DrawerList>
      </DrawerSection>
    </div>
  )
}

interface TopicQuickDrawerProps {
  clusterId: string
  /** Topic to preview; null closes the drawer. */
  topic: Topic | null
  onClose: () => void
}

export function TopicQuickDrawer({ clusterId, topic, onClose }: TopicQuickDrawerProps) {
  const open = topic !== null
  const { data: detail, isLoading } = useTopic(open ? clusterId : '', topic?.name ?? '')
  const degraded = topic?.isr_health === 'degraded'

  const retention = detail
    ? `${formatRetention(detail.config['retention.ms']?.value)} · ${detail.config['cleanup.policy']?.value ?? 'delete'}`
    : isLoading
      ? 'Loading…'
      : '—'

  return (
    <QuickDrawer
      open={open}
      onClose={onClose}
      title={topic?.name ?? 'Topic details'}
      badge={
        topic && (
          <StatusBadge variant={degraded ? 'warn' : 'ok'} label={degraded ? 'Degraded' : 'Healthy'} />
        )
      }
      description="Quick inspection · press ESC to return to topics list"
      copy={topic ? { value: topic.name, name: 'Topic name' } : undefined}
      closeLabel="Close topic inspector"
      stats={
        topic && (
          <>
            <DrawerStat label="Partitions · RF">
              {formatNumber(topic.partitions)}{' '}
              <span className="text-xs font-normal text-muted-foreground">
                · RF {topic.replication_factor}
              </span>
            </DrawerStat>
            <DrawerStat label="Retained Messages">
              {topic.message_count === null ? '—' : formatNumber(topic.message_count)}
            </DrawerStat>
            <DrawerStat label="Disk Usage">
              {topic.log_size_bytes === null ? '—' : formatBytes(topic.log_size_bytes)}
            </DrawerStat>
            <DrawerStat
              label="Retention · Cleanup"
              valueClassName="truncate font-mono text-sm font-semibold text-foreground"
            >
              {retention}
            </DrawerStat>
          </>
        )
      }
      footer={
        topic && (
          <>
            <Link
              to="/clusters/$clusterId/topics/$topicName/messages"
              params={{ clusterId, topicName: topic.name }}
              search={{ partition: undefined }}
              onClick={onClose}
              className={sdkButtonClass('primary', 'sm', 'flex-1 no-underline')}
            >
              <MessageSquare className="size-3.5" aria-hidden="true" />
              Browse Messages
            </Link>
            <Link
              to="/clusters/$clusterId/topics/$topicName/search"
              params={{ clusterId, topicName: topic.name }}
              search={{ partition: undefined }}
              onClick={onClose}
              className={sdkButtonClass('outline', 'sm', 'no-underline')}
            >
              <Search className="size-3.5" aria-hidden="true" />
              Search
            </Link>
            <Link
              to="/clusters/$clusterId/topics/$topicName"
              params={{ clusterId, topicName: topic.name }}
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
        <DrawerBodySkeleton titleWidth="w-36" />
      ) : (
        detail && <TopicDetails detail={detail} />
      )}
    </QuickDrawer>
  )
}
