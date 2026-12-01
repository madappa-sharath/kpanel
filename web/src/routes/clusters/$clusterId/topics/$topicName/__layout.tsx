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
import { toast } from '@ui-sdk/react/toast'
import {
  Check,
  Copy,
  Layers,
  LayoutGrid,
  MessageSquare,
  Plus,
  Search,
  Send,
  Shield,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react'
import { useTopic } from '../../../../../hooks/useTopics'
import { useCopyToClipboard } from '../../../../../hooks/useCopyToClipboard'
import { IncreasePartitionsModal } from '../../../../../components/topics/IncreasePartitionsModal'
import { DeleteTopicModal } from '../../../../../components/topics/DeleteTopicModal'
import { MessageBrowser } from '../../../../../components/topics/MessageBrowser'
import { MessageSearch } from '../../../../../components/topics/MessageSearch'
import { ProduceMessageModal } from '../../../../../components/topics/ProduceMessageModal'
import { WriteModeGate } from '../../../../../components/shared/WriteModeControl'
import { useAppStore } from '../../../../../stores/appStore'
import { AclsLink } from '../../../../../components/acls/AclsLink'
import { StatusBadge } from '../../../../../components/shared/StatusBadge'
import { Skeleton } from '#/components/ui/skeleton'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { cn, formatBytes, formatNumber, formatRetention } from '#/lib/utils'
import type {
  Message,
  PeekRequest,
  SearchRequest,
  SearchResponse,
} from '../../../../../types/topic'
import { api } from '../../../../../lib/api'

type TopicTab = 'overview' | 'partitions' | 'config' | 'messages' | 'search'

const TABS = [
  {
    label: 'Overview',
    value: 'overview' as const,
    icon: LayoutGrid,
    to: '/clusters/$clusterId/topics/$topicName' as const,
  },
  {
    label: 'Partitions',
    value: 'partitions' as const,
    icon: Layers,
    to: '/clusters/$clusterId/topics/$topicName/partitions' as const,
  },
  {
    label: 'Configuration',
    value: 'config' as const,
    icon: SlidersHorizontal,
    to: '/clusters/$clusterId/topics/$topicName/config' as const,
  },
  {
    label: 'Messages',
    value: 'messages' as const,
    icon: MessageSquare,
    to: '/clusters/$clusterId/topics/$topicName/messages' as const,
  },
  {
    label: 'Search',
    value: 'search' as const,
    icon: Search,
    to: '/clusters/$clusterId/topics/$topicName/search' as const,
  },
]

export function TopicLayout() {
  const { clusterId, topicName } = useParams({ strict: false }) as {
    clusterId: string
    topicName: string
  }
  return (
    <TopicLayoutInner
      key={`${clusterId}/${topicName}`}
      clusterId={clusterId}
      topicName={topicName}
    />
  )
}

function TopicLayoutInner({
  clusterId,
  topicName,
}: {
  clusterId: string
  topicName: string
}) {
  const navigate = useNavigate()
  const { data: topic } = useTopic(clusterId, topicName)
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [showProduce, setShowProduce] = useState(false)
  const [showIncrease, setShowIncrease] = useState(false)
  const [showDelete, setShowDelete] = useState(false)
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)
  const setWriteModeEnabled = useAppStore((s) => s.setWriteModeEnabled)
  const { copy, isCopied } = useCopyToClipboard()

  const [messages, setMessages] = useState<Message[]>([])
  const [isLoading, setLoading] = useState(false)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const peekSeqRef = useRef(0)
  const { partition: initialPartition } = useSearch({ strict: false }) as {
    partition?: number
  }

  // Match the segment after the topic name so a topic literally named
  // "messages" or "search" doesn't hijack its own Overview tab.
  const afterTopics = pathname.split('/topics/')[1] ?? ''
  const slash = afterTopics.indexOf('/')
  const subPath = slash === -1 ? '' : afterTopics.slice(slash + 1)
  const activeTab: TopicTab =
    subPath === 'partitions'
      ? 'partitions'
      : subPath === 'config'
        ? 'config'
        : subPath === 'messages'
          ? 'messages'
          : subPath === 'search'
            ? 'search'
            : 'overview'

  const writeModeDescription =
    activeTab === 'config'
      ? 'Enable write mode to edit topic configuration values.'
      : activeTab === 'messages' || activeTab === 'search'
        ? 'Enable write mode to produce messages to this topic.'
        : activeTab === 'partitions'
          ? 'Enable write mode to increase partitions for this topic.'
          : 'Enable write mode to produce messages, increase partitions, or delete this topic.'

  const partitions = useMemo(
    () => (topic?.partitions ?? []).map((p) => p.partition),
    [topic],
  )

  const stats = useMemo(() => {
    if (!topic) return null
    const underReplicated = topic.partitions.filter(
      (p) => p.isr.length < p.replicas.length,
    ).length
    const offline = topic.partitions.filter((p) => p.leader < 0).length
    const totalMessages = topic.partitions.reduce(
      (sum, p) => sum + Math.max(0, p.high_watermark - p.log_start_offset),
      0,
    )
    const rf = topic.partitions[0]?.replicas.length ?? 0
    const overrideCount = Object.values(topic.config).filter(
      (c) => c.source !== 'default',
    ).length
    return {
      underReplicated,
      offline,
      totalMessages,
      rf,
      overrideCount,
      retention: formatRetention(topic.config['retention.ms']?.value),
      cleanup: topic.config['cleanup.policy']?.value ?? 'delete',
    }
  }, [topic])

  async function handleCopyTopicName() {
    const ok = await copy(topicName, 'topic-name')
    if (ok) {
      toast.success('Topic name copied', { description: topicName })
    } else {
      toast.error('Could not copy topic name')
    }
  }

  async function handleFetch(opts: PeekRequest) {
    const seq = ++peekSeqRef.current
    setLoading(true)
    setFetchError(null)
    try {
      const data = await api.topics.peek(clusterId, topicName, opts)
      if (peekSeqRef.current !== seq) return
      setMessages(data)
    } catch (err) {
      if (peekSeqRef.current !== seq) return
      setFetchError((err as Error).message)
    } finally {
      if (peekSeqRef.current === seq) {
        setLoading(false)
      }
    }
  }

  async function handleSearch(opts: SearchRequest): Promise<SearchResponse> {
    return api.topics.search(clusterId, topicName, opts)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="shrink-0 min-w-0 border-b border-border bg-card/50 px-6 pt-4">
        <div className="mx-auto w-full max-w-7xl">
          <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h1 className="min-w-0 truncate font-mono text-lg font-semibold tracking-tight text-foreground">
                {topicName}
              </h1>
              {stats &&
                (stats.offline > 0 ? (
                  <StatusBadge
                    variant="error"
                    label={`${stats.offline} offline`}
                  />
                ) : stats.underReplicated > 0 ? (
                  <StatusBadge
                    variant="warn"
                    label={`${stats.underReplicated} under-replicated`}
                  />
                ) : (
                  <StatusBadge variant="ok" label="Healthy" />
                ))}
              <Button
                aria-label="Copy topic name"
                onClick={handleCopyTopicName}
                className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
              >
                {isCopied('topic-name') ? (
                  <Check
                    className="size-3.5 text-emerald-700 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                ) : (
                  <Copy className="size-3.5" aria-hidden="true" />
                )}
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <AclsLink clusterId={clusterId} resource={`topic:${topicName}`} />
              {!writeModeEnabled && (
                <Button
                  title={writeModeDescription}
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
                  onClick={() => setShowProduce(true)}
                  disabled={!topic}
                  className={sdkButtonClass('outline', 'sm')}
                >
                  <Send className="size-3.5" aria-hidden="true" />
                  Produce message
                </Button>
                <Button
                  onClick={() => setShowIncrease(true)}
                  disabled={!topic}
                  className={sdkButtonClass('outline', 'sm')}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  Increase partitions
                </Button>
                <Button
                  onClick={() => setShowDelete(true)}
                  className={sdkButtonClass('destructive', 'sm')}
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  Delete topic
                </Button>
              </WriteModeGate>
            </div>
          </div>

          <div className="mb-3 flex min-h-9 flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg border border-border/80 bg-background/60 px-3.5 py-2 text-xs">
            {topic && stats ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Partitions</span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {formatNumber(topic.partitions.length)}
                  </span>
                  <span className="font-mono text-muted-foreground">
                    · RF {stats.rf}
                  </span>
                </div>
                <span className="h-3.5 w-px bg-border" aria-hidden="true" />
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Messages</span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {formatNumber(stats.totalMessages)}
                  </span>
                </div>
                <span className="h-3.5 w-px bg-border" aria-hidden="true" />
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Disk</span>
                  <span className="font-mono font-semibold tabular-nums text-foreground">
                    {topic.log_size_bytes === null
                      ? '—'
                      : formatBytes(topic.log_size_bytes)}
                  </span>
                </div>
                <span className="h-3.5 w-px bg-border" aria-hidden="true" />
                <div className="flex items-center gap-1.5">
                  <span className="text-muted-foreground">Retention</span>
                  <span className="font-mono font-semibold text-foreground">
                    {stats.retention}
                  </span>
                  <span className="font-mono text-muted-foreground">
                    · {stats.cleanup}
                  </span>
                </div>
              </>
            ) : (
              <>
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-3.5 w-28" />
              </>
            )}
          </div>

          <nav
            aria-label="Topic sections"
            className="flex flex-wrap items-center gap-1"
          >
            {TABS.map(({ label, value, icon: Icon, to }) => {
              const isActive = activeTab === value
              const count =
                value === 'partitions'
                  ? topic?.partitions.length
                  : value === 'config'
                    ? stats?.overrideCount
                    : undefined
              return (
                <Link
                  key={value}
                  to={to}
                  params={{ clusterId, topicName }}
                  activeOptions={value === 'overview' ? { exact: true } : undefined}
                  search={
                    value === 'messages' || value === 'search'
                      ? { partition: undefined }
                      : undefined
                  }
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

      <div
        className={cn(
          'min-h-0 min-w-0 flex-1',
          activeTab === 'messages' || activeTab === 'search'
            ? 'overflow-hidden'
            : 'overflow-y-auto',
        )}
      >
        <div
          className={cn(
            (activeTab === 'messages' || activeTab === 'search') && 'hidden',
          )}
        >
          <Outlet />
        </div>

        {/* Keep Messages and Search mounted when hidden so fetched pages and live tail survive tab switches within the same topic. */}
        <div
          className={cn(
            'mx-auto flex h-full w-full max-w-7xl flex-col px-6 py-4',
            activeTab !== 'messages' && 'hidden',
          )}
        >
          {fetchError && (
            <p role="alert" className="mb-3 text-sm text-destructive">
              {fetchError}
            </p>
          )}
          <div className="min-h-0 flex-1">
            <MessageBrowser
              messages={messages}
              isLoading={isLoading}
              partitions={partitions}
              initialPartition={initialPartition}
              isVisible={activeTab === 'messages'}
              onFetch={handleFetch}
            />
          </div>
        </div>

        <div
          className={cn(
            'mx-auto flex h-full w-full max-w-7xl flex-col px-6 py-4',
            activeTab !== 'search' && 'hidden',
          )}
        >
          <div className="min-h-0 flex-1">
            <MessageSearch partitions={partitions} onSearch={handleSearch} />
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
            navigate({
              to: '/clusters/$clusterId/topics',
              params: { clusterId },
            })
          }}
          onClose={() => setShowDelete(false)}
        />
      </WriteModeGate>
    </div>
  )
}
