import { useMemo, useRef, useState } from 'react'
import {
  Link,
  Outlet,
  useNavigate,
  useParams,
  useRouterState,
  useSearch,
} from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import {
  Layers,
  LayoutGrid,
  MessageSquare,
  Plus,
  Search,
  Send,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { AclsLink } from '#/components/acls/AclsLink'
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
import { StatusBadge } from '#/components/shared/StatusBadge'
import { WriteModeGate } from '#/components/shared/WriteModeControl'
import { DeleteTopicModal } from '#/components/topics/DeleteTopicModal'
import { IncreasePartitionsModal } from '#/components/topics/IncreasePartitionsModal'
import { MessageBrowser } from '#/components/topics/MessageBrowser'
import { MessageSearch } from '#/components/topics/MessageSearch'
import { ProduceMessageModal } from '#/components/topics/ProduceMessageModal'
import { sdkButtonClass } from '#/components/sdk/styles'
import { useTopic } from '#/hooks/useTopics'
import { api } from '#/lib/api'
import { cn, formatBytes, formatNumber, formatRetention } from '#/lib/utils'
import type { Message, PeekRequest, TopicDetail } from '#/types/topic'

const TABS = [
  { label: 'Overview', value: 'overview', icon: LayoutGrid, to: '/clusters/$clusterId/topics/$topicName' },
  { label: 'Partitions', value: 'partitions', icon: Layers, to: '/clusters/$clusterId/topics/$topicName/partitions' },
  { label: 'Configuration', value: 'config', icon: SlidersHorizontal, to: '/clusters/$clusterId/topics/$topicName/config' },
  { label: 'Messages', value: 'messages', icon: MessageSquare, to: '/clusters/$clusterId/topics/$topicName/messages' },
  { label: 'Search', value: 'search', icon: Search, to: '/clusters/$clusterId/topics/$topicName/search' },
] as const

type TopicTab = (typeof TABS)[number]['value']

const WRITE_MODE_HINTS: Record<TopicTab, string> = {
  overview: 'Enable write mode to produce messages, increase partitions, or delete this topic.',
  partitions: 'Enable write mode to increase partitions for this topic.',
  config: 'Enable write mode to edit topic configuration values.',
  messages: 'Enable write mode to produce messages to this topic.',
  search: 'Enable write mode to produce messages to this topic.',
}

/**
 * Reads the tab from the segment after the topic name, so a topic literally
 * named "messages" or "search" doesn't hijack its own Overview tab.
 */
function activeTab(pathname: string): TopicTab {
  const afterTopics = pathname.split('/topics/')[1] ?? ''
  const slash = afterTopics.indexOf('/')
  const subPath = slash === -1 ? '' : afterTopics.slice(slash + 1)
  return TABS.find((tab) => tab.value === subPath)?.value ?? 'overview'
}

function topicStats(topic: TopicDetail) {
  return {
    underReplicated: topic.partitions.filter((p) => p.isr.length < p.replicas.length).length,
    offline: topic.partitions.filter((p) => p.leader < 0).length,
    totalMessages: topic.partitions.reduce(
      (sum, p) => sum + Math.max(0, p.high_watermark - p.log_start_offset),
      0,
    ),
    replicationFactor: topic.partitions[0]?.replicas.length ?? 0,
    overrideCount: Object.values(topic.config).filter((c) => c.source !== 'default').length,
    retention: formatRetention(topic.config['retention.ms']?.value),
    cleanup: topic.config['cleanup.policy']?.value ?? 'delete',
  }
}

type TopicStats = ReturnType<typeof topicStats>

function HealthBadge({ stats }: { stats: TopicStats }) {
  if (stats.offline > 0) return <StatusBadge variant="error" label={`${stats.offline} offline`} />
  if (stats.underReplicated > 0) {
    return <StatusBadge variant="warn" label={`${stats.underReplicated} under-replicated`} />
  }
  return <StatusBadge variant="ok" label="Healthy" />
}

function TopicFacts({ topic, stats }: { topic: TopicDetail; stats: TopicStats }) {
  return (
    <FactsBar className="mb-3">
      <Fact label="Partitions">
        <span className={factValueClass}>{formatNumber(topic.partitions.length)}</span>
        <span className="font-mono text-muted-foreground">· RF {stats.replicationFactor}</span>
      </Fact>
      <Fact label="Messages">
        <span className={factValueClass}>{formatNumber(stats.totalMessages)}</span>
      </Fact>
      <Fact label="Disk">
        <span className={factValueClass}>
          {topic.log_size_bytes === null ? '—' : formatBytes(topic.log_size_bytes)}
        </span>
      </Fact>
      <Fact label="Retention">
        <span className="font-mono font-semibold text-foreground">{stats.retention}</span>
        <span className="font-mono text-muted-foreground">· {stats.cleanup}</span>
      </Fact>
    </FactsBar>
  )
}

/** Peeks messages, ignoring responses that arrive after a newer request. */
function usePeek(clusterId: string, topicName: string) {
  const [messages, setMessages] = useState<Message[]>([])
  const [isLoading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const latestRequest = useRef(0)

  async function peek(opts: PeekRequest) {
    const request = ++latestRequest.current
    const isLatest = () => latestRequest.current === request
    setLoading(true)
    setError(null)
    try {
      const data = await api.topics.peek(clusterId, topicName, opts)
      if (isLatest()) setMessages(data)
    } catch (err) {
      if (isLatest()) setError((err as Error).message)
    } finally {
      if (isLatest()) setLoading(false)
    }
  }

  return { messages, isLoading, error, peek }
}

export function TopicLayout() {
  const { clusterId, topicName } = useParams({ strict: false }) as {
    clusterId: string
    topicName: string
  }
  // Remount per topic so dialogs, fetched messages and search results start fresh.
  return <TopicLayoutInner key={`${clusterId}/${topicName}`} clusterId={clusterId} topicName={topicName} />
}

function TopicLayoutInner({ clusterId, topicName }: { clusterId: string; topicName: string }) {
  const navigate = useNavigate()
  const { data: topic } = useTopic(clusterId, topicName)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const { partition: initialPartition } = useSearch({ strict: false }) as { partition?: number }
  const [showProduce, setShowProduce] = useState(false)
  const [showIncrease, setShowIncrease] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const peek = usePeek(clusterId, topicName)

  const current = activeTab(pathname)
  const onMessageTab = current === 'messages' || current === 'search'
  const stats = useMemo(() => (topic ? topicStats(topic) : null), [topic])
  const partitions = useMemo(() => (topic?.partitions ?? []).map((p) => p.partition), [topic])
  const tabCounts: Partial<Record<TopicTab, number | undefined>> = {
    partitions: topic?.partitions.length,
    config: stats?.overrideCount,
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <DetailHeader
        title={
          <>
            <DetailTitle>{topicName}</DetailTitle>
            {stats && <HealthBadge stats={stats} />}
            <CopyNameButton value={topicName} name="Topic name" />
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <AclsLink clusterId={clusterId} resource={`topic:${topicName}`} />
            <EnableWritesButton title={WRITE_MODE_HINTS[current]} />
            <WriteModeGate>
              <Button onClick={() => setShowProduce(true)} disabled={!topic} className={sdkButtonClass('outline', 'sm')}>
                <Send className="size-3.5" aria-hidden="true" />
                Produce message
              </Button>
              <Button onClick={() => setShowIncrease(true)} disabled={!topic} className={sdkButtonClass('outline', 'sm')}>
                <Plus className="size-3.5" aria-hidden="true" />
                Increase partitions
              </Button>
              <Button onClick={() => setShowDelete(true)} className={sdkButtonClass('destructive', 'sm')}>
                <Trash2 className="size-3.5" aria-hidden="true" />
                Delete topic
              </Button>
            </WriteModeGate>
          </div>
        }
        facts={
          topic && stats ? (
            <TopicFacts topic={topic} stats={stats} />
          ) : (
            <FactsBarSkeleton widths={['w-24', 'w-24', 'w-20', 'w-28']} className="mb-3" />
          )
        }
        nav={
          <nav aria-label="Topic sections" className="flex flex-wrap items-center gap-1">
            {TABS.map(({ label, value, icon: Icon, to }) => (
              <Link
                key={value}
                to={to}
                params={{ clusterId, topicName }}
                activeOptions={value === 'overview' ? { exact: true } : undefined}
                search={value === 'messages' || value === 'search' ? { partition: undefined } : undefined}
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

      <div className={cn('min-h-0 min-w-0 flex-1', onMessageTab ? 'overflow-hidden' : 'overflow-y-auto')}>
        <div className={cn(onMessageTab && 'hidden')}>
          <Outlet />
        </div>

        {/* Messages and Search stay mounted while hidden so fetched pages and live tail survive tab switches. */}
        <div className={cn('mx-auto flex h-full w-full max-w-7xl flex-col px-6 py-4', current !== 'messages' && 'hidden')}>
          {peek.error && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {peek.error}
            </p>
          )}
          <div className="min-h-0 flex-1">
            <MessageBrowser
              clusterId={clusterId}
              topicName={topicName}
              messages={peek.messages}
              isLoading={peek.isLoading}
              partitions={partitions}
              initialPartition={initialPartition}
              isVisible={current === 'messages'}
              onFetch={peek.peek}
            />
          </div>
        </div>

        <div className={cn('mx-auto flex h-full w-full max-w-7xl flex-col px-6 py-4', current !== 'search' && 'hidden')}>
          <div className="min-h-0 flex-1">
            <MessageSearch
              clusterId={clusterId}
              topicName={topicName}
              partitions={partitions}
              onSearch={(opts) => api.topics.search(clusterId, topicName, opts)}
            />
          </div>
        </div>
      </div>

      <WriteModeGate>
        <ProduceMessageModal
          open={showProduce}
          clusterId={clusterId}
          topicName={topicName}
          partitions={partitions}
          onClose={() => setShowProduce(false)}
        />
        {topic && (
          <IncreasePartitionsModal
            open={showIncrease}
            clusterId={clusterId}
            topicName={topicName}
            currentPartitions={topic.partitions.length}
            onClose={() => setShowIncrease(false)}
          />
        )}
        <DeleteTopicModal
          open={showDelete}
          clusterId={clusterId}
          topicName={topicName}
          onDeleted={() => {
            setShowDelete(false)
            navigate({ to: '/clusters/$clusterId/topics', params: { clusterId } })
          }}
          onClose={() => setShowDelete(false)}
        />
      </WriteModeGate>
    </div>
  )
}
