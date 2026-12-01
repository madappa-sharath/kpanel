import { useMemo, useState } from 'react'
import { useParams, Link } from '@tanstack/react-router'
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from '@ui-sdk/react/accordion'
import { Button } from '@ui-sdk/react/button'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from '@ui-sdk/react/meter'
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import { toast } from '@ui-sdk/react/toast'
import {
  Toolbar,
  ToolbarButton,
  ToolbarLink,
} from '@ui-sdk/react/toolbar'
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart2,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Database,
  HardDrive,
  Info,
  Layers,
  LoaderCircle,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react'
import {
  useClusterOverview,
  useClusters,
  useConnectionStatus,
} from '../../../hooks/useCluster'
import { useConsumerGroups } from '../../../hooks/useConsumerGroups'
import { useCopyToClipboard } from '../../../hooks/useCopyToClipboard'
import { Badge } from '#/components/ui/badge'
import { Skeleton } from '#/components/ui/skeleton'
import {
  focusRing,
  sdkButtonClass,
  sdkInputClass,
  sdkInputGroupClass,
  sdkPopoverContentClass,
  sdkSegmentedClass,
  sdkSegmentedIndicatorClass,
  sdkSegmentedItemClass,
} from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'
import type { Cluster } from '../../../types/cluster'
import type { ClusterOverview, ClusterStatus } from '../../../types/broker'
import type { ConsumerGroup } from '../../../types/consumer'

type RuleStatus = 'good' | 'warning' | 'info' | null
type ConfigCategory = 'Reliability' | 'Retention' | 'Governance' | 'Performance'
type ConfigFilter = 'all' | 'warning' | 'custom' | 'good'

interface BestPracticeRule {
  label: string
  kafkaKey: string
  category: ConfigCategory
  check: (value: string, brokerCount: number) => RuleStatus
  recommendation: (value: string, brokerCount: number) => string
  why: string
}

const BEST_PRACTICE_RULES: BestPracticeRule[] = [
  {
    label: 'Replication Factor',
    kafkaKey: 'default.replication.factor',
    category: 'Reliability',
    check: (v, n) => {
      if (parseInt(v, 10) >= 3) return 'good'
      return n === 1 ? 'info' : 'warning'
    },
    recommendation: (_v, n) =>
      n === 1
        ? 'Single-broker cluster — not suitable for production'
        : 'Set to 3 or higher for production durability',
    why: 'Replication factor below 3 means a single broker outage leaves no margin if a second broker fails.',
  },
  {
    label: 'Min In-Sync Replicas',
    kafkaKey: 'min.insync.replicas',
    category: 'Reliability',
    check: (v, n) => {
      if (parseInt(v, 10) >= 2) return 'good'
      return n === 1 ? 'info' : 'warning'
    },
    recommendation: (_v, n) =>
      n === 1
        ? 'Single-broker cluster — only one replica is possible'
        : 'Set to 2 or higher to prevent silent data loss',
    why: 'min.insync.replicas=1 allows acks=all writes to succeed on only one broker.',
  },
  {
    label: 'Unclean Leader Election',
    kafkaKey: 'unclean.leader.election.enable',
    category: 'Reliability',
    check: (v) => (v === 'true' ? 'warning' : 'good'),
    recommendation: () => 'Disable to prevent data loss on failover',
    why: 'Electing an out-of-sync replica as leader can drop already-acknowledged messages.',
  },
  {
    label: 'Offsets Topic Replication',
    kafkaKey: 'offsets.topic.replication.factor',
    category: 'Reliability',
    check: (v, n) => {
      if (parseInt(v, 10) >= 3) return 'good'
      return n === 1 ? 'info' : 'warning'
    },
    recommendation: (_v, n) =>
      n === 1
        ? 'Single-broker cluster — offset durability is limited'
        : 'Set to 3 or higher to protect consumer group state',
    why: '__consumer_offsets stores committed group positions; low replication risks losing commit history.',
  },
  {
    label: 'Transaction Log Replication',
    kafkaKey: 'transaction.state.log.replication.factor',
    category: 'Reliability',
    check: (v, n) => {
      if (parseInt(v, 10) >= 3) return 'good'
      return n === 1 ? 'info' : 'warning'
    },
    recommendation: (_v, n) =>
      n === 1
        ? 'Single-broker cluster — transaction state durability is limited'
        : 'Set to 3 or higher to protect transaction state',
    why: '__transaction_state requires sufficient replication to avoid coordinator outages.',
  },
  {
    label: 'Transaction Log Min ISR',
    kafkaKey: 'transaction.state.log.min.isr',
    category: 'Reliability',
    check: () => null,
    recommendation: () => '',
    why: 'Minimum in-sync replicas required for transactional coordinator writes.',
  },
  {
    label: 'Log Retention Hours',
    kafkaKey: 'log.retention.hours',
    category: 'Retention',
    check: () => null,
    recommendation: () => '',
    why: 'Default time window before log segments become eligible for deletion.',
  },
  {
    label: 'Log Retention Bytes',
    kafkaKey: 'log.retention.bytes',
    category: 'Retention',
    check: (v) => (v === '-1' ? 'info' : null),
    recommendation: () => 'Consider setting a byte cap to prevent disk exhaustion',
    why: 'Unlimited retention (-1) lets partitions grow until time-based retention deletes old segments.',
  },
  {
    label: 'Log Retention Ms',
    kafkaKey: 'log.retention.ms',
    category: 'Retention',
    check: () => null,
    recommendation: () => '',
    why: 'Millisecond-precision override for log segment retention.',
  },
  {
    label: 'Auto-create Topics',
    kafkaKey: 'auto.create.topics.enable',
    category: 'Governance',
    check: (v) => (v === 'true' ? 'warning' : 'good'),
    recommendation: () => 'Disable to enforce explicit topic provisioning',
    why: 'Auto-creation lets any client create topics with cluster defaults instead of reviewed settings.',
  },
  {
    label: 'Delete Topic Enable',
    kafkaKey: 'delete.topic.enable',
    category: 'Governance',
    check: (v) => (v === 'false' ? 'warning' : 'good'),
    recommendation: () => 'Enable so topics can be deleted through the admin API',
    why: 'When disabled, brokers reject topic deletion requests with TopicDeletionDisabledException.',
  },
  {
    label: 'Default Partitions',
    kafkaKey: 'num.partitions',
    category: 'Performance',
    check: (v) => (parseInt(v, 10) === 1 ? 'info' : null),
    recommendation: () => 'Consider a higher default for better consumer parallelism',
    why: 'A single default partition limits throughput and parallelism for newly created topics.',
  },
  {
    label: 'Max Message Bytes',
    kafkaKey: 'message.max.bytes',
    category: 'Performance',
    check: () => null,
    recommendation: () => '',
    why: 'Maximum largest record batch size accepted by brokers.',
  },
]

const CATEGORY_ORDER: ConfigCategory[] = [
  'Reliability',
  'Retention',
  'Governance',
  'Performance',
]

const STATUS_ORDER: Record<string, number> = { warning: 0, info: 1, good: 2 }

interface EvaluatedRule {
  rule: BestPracticeRule
  value: string
  isDefault: boolean
  source: string
  status: RuleStatus
}

function ConfigStatusPill({ status }: { status: RuleStatus }) {
  if (status === null) {
    return (
      <span className="inline-flex items-center rounded-full border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
        Configured
      </span>
    )
  }
  if (status === 'warning') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-600/35 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
        <AlertTriangle className="size-3" aria-hidden="true" />
        Warning
      </span>
    )
  }
  if (status === 'good') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/35 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
        <CheckCircle2 className="size-3" aria-hidden="true" />
        Passing
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-blue-600/30 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
      <Info className="size-3" aria-hidden="true" />
      Notice
    </span>
  )
}

export interface ClusterDashboardViewProps {
  clusterId: string
  cluster?: Cluster
  status?: ClusterStatus
  statusLoading?: boolean
  overview?: ClusterOverview
  groups?: ConsumerGroup[]
  isLoading?: boolean
  onRefresh?: () => Promise<unknown> | void
}

export function ClusterDashboardView({
  clusterId,
  cluster,
  status,
  statusLoading = false,
  overview,
  groups,
  isLoading = false,
  onRefresh,
}: ClusterDashboardViewProps) {
  const { copy, isCopied } = useCopyToClipboard()
  const [configFilter, setConfigFilter] = useState<ConfigFilter>('all')
  const [configQuery, setConfigQuery] = useState('')
  const [openCategories, setOpenCategories] = useState<string[]>([
    ...CATEGORY_ORDER,
  ])

  const platformLabel =
    cluster?.platform === 'aws'
      ? 'AWS MSK'
      : cluster?.platform === 'confluent'
        ? 'Confluent Cloud'
        : (cluster?.platform ?? 'Kafka')
  const isAWS = cluster?.platform === 'aws'

  const evaluatedRules = useMemo<EvaluatedRule[]>(() => {
    if (!overview) return []
    const items: EvaluatedRule[] = []
    for (const rule of BEST_PRACTICE_RULES) {
      const entry = overview.configs[rule.kafkaKey]
      if (!entry) continue
      items.push({
        rule,
        value: entry.value,
        isDefault: entry.source === 'default',
        source: entry.source,
        status: rule.check(entry.value, overview.brokerCount),
      })
    }
    return items
  }, [overview])

  const auditCounts = useMemo(() => {
    let warning = 0
    let info = 0
    let good = 0
    let custom = 0
    for (const item of evaluatedRules) {
      if (item.status === 'warning') warning += 1
      else if (item.status === 'info') info += 1
      else if (item.status === 'good') good += 1
      if (!item.isDefault) custom += 1
    }
    return {
      total: evaluatedRules.length,
      warning,
      info,
      good,
      custom,
    }
  }, [evaluatedRules])

  const filteredByCategory = useMemo(() => {
    const q = configQuery.trim().toLowerCase()
    const grouped = new Map<ConfigCategory, EvaluatedRule[]>()
    for (const cat of CATEGORY_ORDER) grouped.set(cat, [])

    for (const item of evaluatedRules) {
      if (configFilter === 'warning' && item.status !== 'warning') continue
      if (configFilter === 'custom' && item.isDefault) continue
      if (configFilter === 'good' && item.status !== 'good') continue
      if (
        q &&
        !item.rule.label.toLowerCase().includes(q) &&
        !item.rule.kafkaKey.toLowerCase().includes(q) &&
        !item.value.toLowerCase().includes(q)
      ) {
        continue
      }
      grouped.get(item.rule.category)!.push(item)
    }

    return CATEGORY_ORDER.map((category) => {
      const items = [...(grouped.get(category) ?? [])].sort((a, b) => {
        const oa = a.status !== null ? (STATUS_ORDER[a.status] ?? 3) : 3
        const ob = b.status !== null ? (STATUS_ORDER[b.status] ?? 3) : 3
        return oa - ob || a.rule.label.localeCompare(b.rule.label)
      })
      const warnings = items.filter((i) => i.status === 'warning').length
      return { category, items, warnings }
    }).filter((section) => section.items.length > 0)
  }, [evaluatedRules, configFilter, configQuery])

  const totalVisibleRules = filteredByCategory.reduce(
    (sum, section) => sum + section.items.length,
    0,
  )

  const totalPartitions = overview?.totalPartitions ?? 0
  const offlinePartitions = overview?.offlinePartitions ?? 0
  const underReplicated = overview?.underReplicated ?? 0
  // The server counts offline partitions (leader < 0, ISR shorter than replicas)
  // in both offlinePartitions and underReplicated, so avoid subtracting them twice.
  const unhealthyPartitions = Math.max(underReplicated, offlinePartitions)
  const healthyPartitions = Math.max(0, totalPartitions - unhealthyPartitions)
  const healthyPercent =
    totalPartitions > 0
      ? Math.round((healthyPartitions / totalPartitions) * 100)
      : 100
  const hasPartitionIssues = offlinePartitions > 0 || underReplicated > 0
  const avgPartitionsPerTopic =
    overview && overview.topicCount > 0
      ? (overview.totalPartitions / overview.topicCount).toFixed(1)
      : null

  const groupStates = useMemo(() => {
    if (!groups) return null
    let stable = 0
    let rebalancing = 0
    let dead = 0
    let empty = 0
    let other = 0
    for (const g of groups) {
      if (g.state === 'Stable') stable += 1
      else if (
        g.state === 'PreparingRebalance' ||
        g.state === 'CompletingRebalance' ||
        g.state === 'Assigning' ||
        g.state === 'Reconciling'
      ) {
        rebalancing += 1
      } else if (g.state === 'Dead') dead += 1
      else if (g.state === 'Empty') empty += 1
      else other += 1
    }
    return { stable, rebalancing, dead, empty, other }
  }, [groups])

  const visibleCategoryNames = filteredByCategory.map((s) => s.category)
  const allCategoriesOpen =
    visibleCategoryNames.length > 0 &&
    visibleCategoryNames.every((c) => openCategories.includes(c))

  async function handleCopyClusterId() {
    if (!overview?.clusterId) return
    const ok = await copy(overview.clusterId, 'cluster-id')
    if (ok) {
      toast.success('Cluster ID copied', { description: overview.clusterId })
    } else {
      toast.error('Could not copy cluster ID')
    }
  }

  async function handleCopyBrokerAddress(nodeId: number, address: string) {
    const ok = await copy(address, `broker-${nodeId}`)
    if (ok) {
      toast.success(`Broker ${nodeId} address copied`, { description: address })
    } else {
      toast.error(`Could not copy broker ${nodeId} address`)
    }
  }

  function jumpToAuditFilter(filter: ConfigFilter) {
    setConfigFilter(filter)
    setOpenCategories([...CATEGORY_ORDER])
  }

  return (
    <div className="mx-auto w-full max-w-7xl shrink-0 px-6 py-5">
      <header className="mb-5 flex min-h-10 flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0">
          <div className="flex min-h-7 flex-wrap items-center gap-2.5">
            <h1 className="truncate text-xl font-semibold tracking-tight text-foreground">
              {cluster?.name ?? clusterId}
            </h1>
            <span className="rounded-md border border-border bg-muted/50 px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {platformLabel}
            </span>
            {isLoading ? (
              <Skeleton className="h-4 w-36" />
            ) : (
              <>
                {overview?.kafkaVersion && (
                  <span className="font-mono text-xs text-muted-foreground">
                    {overview.kafkaVersion.startsWith('v')
                      ? overview.kafkaVersion
                      : `v${overview.kafkaVersion}`}
                  </span>
                )}
                {overview && (
                  <span className="text-xs text-muted-foreground">
                    · Controller{' '}
                    <Link
                      to="/clusters/$clusterId/brokers/$brokerId"
                      params={{
                        clusterId,
                        brokerId: String(overview.controllerId),
                      }}
                      className={cn(
                        'rounded font-mono font-medium text-foreground no-underline hover:underline',
                        focusRing,
                      )}
                    >
                      broker-{overview.controllerId}
                    </Link>
                  </span>
                )}
              </>
            )}
          </div>
        </div>

        <Toolbar
          aria-label="Cluster quick actions"
          className="flex flex-wrap items-center gap-1.5"
        >
          {onRefresh && (
            <ToolbarButton
              render={
                <Button
                  onClick={() => onRefresh()}
                  pendingAnnouncement="Refreshing cluster overview"
                />
              }
              className={sdkButtonClass('outline', 'sm')}
            >
              <RefreshCw
                data-show="idle"
                className="size-3.5"
                aria-hidden="true"
              />
              <LoaderCircle
                data-show="pending"
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
              Refresh
            </ToolbarButton>
          )}
          {overview?.clusterId && (
            <ToolbarButton
              render={<Button onClick={handleCopyClusterId} />}
              className={sdkButtonClass('outline', 'sm')}
            >
              {isCopied('cluster-id') ? (
                <Check
                  className="size-3.5 text-emerald-700 dark:text-emerald-400"
                  aria-hidden="true"
                />
              ) : (
                <Copy className="size-3.5" aria-hidden="true" />
              )}
              Copy cluster ID
            </ToolbarButton>
          )}
          {isAWS && (
            <ToolbarLink
              render={
                <Link
                  to="/clusters/$clusterId/metrics"
                  params={{ clusterId }}
                  className={sdkButtonClass('secondary', 'sm', 'no-underline')}
                />
              }
            >
              <BarChart2 className="size-3.5" aria-hidden="true" />
              Metrics
            </ToolbarLink>
          )}
        </Toolbar>
      </header>

      {status && !status.connected && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
            <span>
              Unable to connect to cluster
              {status.error ? `: ${status.error}` : '.'}
            </span>
          </div>
          {onRefresh && (
            <Button
              onClick={() => onRefresh()}
              className={sdkButtonClass('outline', 'xs')}
            >
              Retry connection
            </Button>
          )}
        </div>
      )}

      <section aria-label="Cluster summary" className="mb-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {isLoading ? (
            [0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex min-h-[116px] flex-col justify-between rounded-xl border border-border bg-card p-4"
              >
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-16" />
                <Skeleton className="h-4 w-32" />
              </div>
            ))
          ) : (
            <>
              <Link
                to="/clusters/$clusterId/brokers"
                params={{ clusterId }}
                className={cn(
                  'group flex min-h-[116px] flex-col justify-between rounded-xl border border-border bg-card p-4 no-underline transition-colors hover:border-foreground/25 hover:bg-muted/30',
                  focusRing,
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    Brokers
                  </span>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <Server className="size-4" aria-hidden="true" />
                    <ArrowUpRight
                      className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </div>
                </div>
                <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-foreground">
                  {overview ? formatNumber(overview.brokerCount) : '—'}
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                  {overview ? (
                    <>
                      Active controller:{' '}
                      <span className="font-mono text-foreground">
                        #{overview.controllerId}
                      </span>
                    </>
                  ) : (
                    'Broker fleet'
                  )}
                </div>
              </Link>

              <Link
                to="/clusters/$clusterId/topics"
                params={{ clusterId }}
                className={cn(
                  'group flex min-h-[116px] flex-col justify-between rounded-xl border border-border bg-card p-4 no-underline transition-colors hover:border-foreground/25 hover:bg-muted/30',
                  focusRing,
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    Topics
                  </span>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <Database className="size-4" aria-hidden="true" />
                    <ArrowUpRight
                      className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </div>
                </div>
                <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-foreground">
                  {overview ? formatNumber(overview.topicCount) : '—'}
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                  {avgPartitionsPerTopic
                    ? `~${avgPartitionsPerTopic} partitions / topic`
                    : 'Browse cluster topics'}
                </div>
              </Link>

              <Link
                to="/clusters/$clusterId/consumer-groups"
                params={{ clusterId }}
                className={cn(
                  'group flex min-h-[116px] flex-col justify-between rounded-xl border border-border bg-card p-4 no-underline transition-colors hover:border-foreground/25 hover:bg-muted/30',
                  focusRing,
                )}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    Consumer Groups
                  </span>
                  <div className="flex items-center gap-1 text-muted-foreground">
                    <Users className="size-4" aria-hidden="true" />
                    <ArrowUpRight
                      className="size-3.5 opacity-0 transition-opacity group-hover:opacity-100"
                      aria-hidden="true"
                    />
                  </div>
                </div>
                <div className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="font-mono text-3xl font-semibold tabular-nums text-foreground">
                    {overview ? formatNumber(overview.consumerGroupCount) : '—'}
                  </span>
                  {groupStates &&
                    (groupStates.dead > 0 || groupStates.rebalancing > 0) && (
                      <span
                        className={cn(
                          'text-xs font-medium',
                          groupStates.dead > 0
                            ? 'text-destructive'
                            : 'text-amber-700 dark:text-amber-400',
                        )}
                      >
                        {groupStates.dead > 0
                          ? `${groupStates.dead} dead`
                          : `${groupStates.rebalancing} rebalancing`}
                      </span>
                    )}
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                  {groupStates
                    ? `${formatNumber(groupStates.stable)} stable · ${formatNumber(groupStates.empty)} empty${groupStates.other > 0 ? ` · ${formatNumber(groupStates.other)} other` : ''}`
                    : 'Inspect members, offsets & lag'}
                </div>
              </Link>

              <div className="flex min-h-[116px] flex-col justify-between rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">
                    Partitions
                  </span>
                  <Layers
                    className="size-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                </div>
                <div className="mt-2 font-mono text-3xl font-semibold tabular-nums text-foreground">
                  {overview ? formatNumber(totalPartitions) : '—'}
                </div>
                <div className="mt-2 text-xs">
                  {overview ? (
                    <span
                      className={cn(
                        'font-medium',
                        offlinePartitions > 0
                          ? 'text-destructive'
                          : underReplicated > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400',
                      )}
                    >
                      {offlinePartitions > 0
                        ? `${formatNumber(offlinePartitions)} offline`
                        : underReplicated > 0
                          ? `${formatNumber(underReplicated)} under-replicated`
                          : `${healthyPercent}% in-sync`}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Replica coverage</span>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </section>

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section
          aria-label="Partition health and configuration audit"
          className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 lg:col-span-7"
        >
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Partition Health
              </h2>
              {overview && (
                <span
                  className={cn(
                    'text-xs font-medium',
                    hasPartitionIssues
                      ? offlinePartitions > 0
                        ? 'text-destructive'
                        : 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400',
                  )}
                >
                  {hasPartitionIssues ? 'Attention needed' : 'All replicas in-sync'}
                </span>
              )}
            </div>

            {isLoading ? (
              <div className="mt-4 flex flex-col gap-3">
                <Skeleton className="h-3 w-full" />
                <div className="grid grid-cols-3 gap-3">
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                  <Skeleton className="h-14 w-full" />
                </div>
              </div>
            ) : overview ? (
              <div className="mt-4">
                <Meter
                  value={healthyPartitions}
                  min={0}
                  max={Math.max(totalPartitions, 1)}
                  getValueLabel={(value, details) =>
                    `${value} of ${details.max} partitions in sync (${details.formatted})`
                  }
                  className="flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <MeterLabel className="text-muted-foreground">
                      In-sync replica coverage
                    </MeterLabel>
                    <MeterValue className="font-mono font-medium tabular-nums text-foreground">
                      {formatNumber(healthyPartitions)} /{' '}
                      {formatNumber(totalPartitions)} ({healthyPercent}%)
                    </MeterValue>
                  </div>
                  <MeterTrack className="h-2.5 w-full overflow-hidden rounded-full bg-muted">
                    <MeterIndicator
                      className={cn(
                        'h-full rounded-full transition-all',
                        offlinePartitions > 0
                          ? 'bg-destructive'
                          : underReplicated > 0
                            ? 'bg-amber-500'
                            : 'bg-emerald-600 dark:bg-emerald-500',
                      )}
                    />
                  </MeterTrack>
                </Meter>

                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <div className="rounded-lg border border-border bg-background/60 px-3 py-2.5">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="size-2 rounded-full bg-emerald-600 dark:bg-emerald-500" />
                      In-sync
                    </div>
                    <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-foreground">
                      {formatNumber(healthyPartitions)}
                    </div>
                  </div>
                  <div
                    className={cn(
                      'rounded-lg border px-3 py-2.5',
                      underReplicated > 0
                        ? 'border-amber-600/35 bg-amber-50/70 dark:bg-amber-950/40'
                        : 'border-border bg-background/60',
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        className={cn(
                          'size-2 rounded-full',
                          underReplicated > 0
                            ? 'bg-amber-500'
                            : 'bg-muted-foreground/30',
                        )}
                      />
                      Under-replicated
                    </div>
                    <div
                      className={cn(
                        'mt-1 font-mono text-lg font-semibold tabular-nums',
                        underReplicated > 0
                          ? 'text-amber-800 dark:text-amber-300'
                          : 'text-foreground',
                      )}
                    >
                      {formatNumber(underReplicated)}
                    </div>
                  </div>
                  <div
                    className={cn(
                      'rounded-lg border px-3 py-2.5',
                      offlinePartitions > 0
                        ? 'border-destructive/40 bg-destructive/10'
                        : 'border-border bg-background/60',
                    )}
                  >
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span
                        className={cn(
                          'size-2 rounded-full',
                          offlinePartitions > 0
                            ? 'bg-destructive'
                            : 'bg-muted-foreground/30',
                        )}
                      />
                      Offline
                    </div>
                    <div
                      className={cn(
                        'mt-1 font-mono text-lg font-semibold tabular-nums',
                        offlinePartitions > 0
                          ? 'text-destructive'
                          : 'text-foreground',
                      )}
                    >
                      {formatNumber(offlinePartitions)}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}
          </div>

          {overview && auditCounts.total > 0 && (
            <div className="mt-5 border-t border-border pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Configuration audit
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    onClick={() => jumpToAuditFilter('warning')}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors cursor-pointer',
                      auditCounts.warning > 0
                        ? 'border-amber-600/35 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:bg-amber-950/70 dark:text-amber-300'
                        : 'border-border bg-muted/50 text-muted-foreground hover:text-foreground',
                      focusRing,
                    )}
                  >
                    <AlertTriangle className="size-3" aria-hidden="true" />
                    Show {auditCounts.warning} warnings
                  </Button>
                  <Button
                    onClick={() => jumpToAuditFilter('custom')}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-full border border-border bg-background px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted/70 cursor-pointer',
                      focusRing,
                    )}
                  >
                    Show {auditCounts.custom} overrides
                  </Button>
                  <Button
                    onClick={() => jumpToAuditFilter('good')}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-full border border-emerald-600/35 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100 dark:bg-emerald-950/70 dark:text-emerald-300 cursor-pointer',
                      focusRing,
                    )}
                  >
                    <CheckCircle2 className="size-3" aria-hidden="true" />
                    Show {auditCounts.good} passing
                  </Button>
                </div>
              </div>
            </div>
          )}
        </section>

        <section
          aria-label="Cluster identity"
          className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 lg:col-span-5"
        >
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Cluster Identity
            </h2>
            {isLoading ? (
              <div className="mt-4 flex flex-col gap-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex flex-col gap-1.5">
                    <Skeleton className="h-2.5 w-24" />
                    <Skeleton className="h-4 w-48" />
                  </div>
                ))}
              </div>
            ) : overview ? (
              <dl className="mt-4 flex flex-col divide-y divide-border text-sm">
                {overview.clusterId && (
                  <div className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                    <dt className="shrink-0 text-xs text-muted-foreground">
                      Cluster ID
                    </dt>
                    <dd className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-mono text-xs text-foreground">
                        {overview.clusterId}
                      </span>
                      <Button
                        aria-label="Copy cluster ID value"
                        onClick={handleCopyClusterId}
                        className={sdkButtonClass('ghost', 'xs', 'size-6 p-0')}
                      >
                        {isCopied('cluster-id') ? (
                          <Check
                            className="size-3.5 text-emerald-700 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <Copy className="size-3.5" aria-hidden="true" />
                        )}
                      </Button>
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-xs text-muted-foreground">Kafka Version</dt>
                  <dd className="font-mono text-xs text-foreground">
                    {overview.kafkaVersion}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5">
                  <dt className="text-xs text-muted-foreground">
                    Active Controller
                  </dt>
                  <dd>
                    <Link
                      to="/clusters/$clusterId/brokers/$brokerId"
                      params={{
                        clusterId,
                        brokerId: String(overview.controllerId),
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 rounded font-mono text-xs font-medium text-foreground no-underline hover:underline',
                        focusRing,
                      )}
                    >
                      broker-{overview.controllerId}
                      <ArrowUpRight className="size-3" aria-hidden="true" />
                    </Link>
                  </dd>
                </div>
                {!statusLoading && status?.identity && (
                  <div className="flex flex-col gap-1 py-2.5">
                    <dt className="text-xs text-muted-foreground">
                      Auth Principal
                    </dt>
                    <dd className="break-all font-mono text-xs text-foreground/90">
                      {status.identity}
                    </dd>
                  </div>
                )}
              </dl>
            ) : null}
          </div>

          {isAWS && (
            <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-amber-600/25 bg-amber-50/60 px-3.5 py-2.5 dark:bg-amber-950/30">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <BarChart2 className="size-3.5 text-amber-700 dark:text-amber-400" aria-hidden="true" />
                  CloudWatch Metrics
                </div>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Broker CPU, disk, throughput &amp; lag
                </p>
              </div>
              <Button
                render={
                  <Link
                    to="/clusters/$clusterId/metrics"
                    params={{ clusterId }}
                    className={sdkButtonClass('outline', 'xs', 'no-underline')}
                  />
                }
              >
                Open metrics
              </Button>
            </div>
          )}
        </section>
      </div>

      <section aria-label="Broker fleet" className="mb-6">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Broker Fleet
            </h2>
            {overview?.brokerCount !== undefined && (
              <Badge variant="secondary" className="font-mono text-xs">
                {overview.brokerCount}
              </Badge>
            )}
          </div>
          <Link
            to="/clusters/$clusterId/brokers"
            params={{ clusterId }}
            className={cn(
              'inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground no-underline hover:text-foreground',
              focusRing,
            )}
          >
            Inspect all brokers
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>

        {isLoading ? (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className={cn(
                  'flex items-center gap-6 px-4 py-3',
                  i < 2 && 'border-b border-border',
                )}
              >
                <Skeleton className="h-4 w-10" />
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-4 w-20" />
              </div>
            ))}
          </div>
        ) : overview?.brokers && overview.brokers.length > 0 ? (
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="hidden grid-cols-[72px_1fr_130px_110px_44px] items-center gap-3 border-b border-border bg-muted/40 px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground sm:grid">
              <span>Node</span>
              <span>Endpoint</span>
              <span>Role</span>
              <span>Rack</span>
              <span className="sr-only">Copy</span>
            </div>
            <div className="divide-y divide-border">
              {overview.brokers.map((broker) => {
                const address = `${broker.host}:${broker.port}`
                return (
                  <div
                    key={broker.nodeId}
                    className="grid grid-cols-1 items-center gap-2 px-4 py-2.5 transition-colors hover:bg-muted/35 sm:grid-cols-[72px_1fr_130px_110px_44px] sm:gap-3"
                  >
                    <Link
                      to="/clusters/$clusterId/brokers/$brokerId"
                      params={{ clusterId, brokerId: String(broker.nodeId) }}
                      className={cn(
                        'inline-flex w-fit items-center gap-1.5 rounded font-mono text-xs font-semibold text-foreground no-underline hover:underline',
                        focusRing,
                      )}
                    >
                      <HardDrive
                        className="size-3.5 text-muted-foreground"
                        aria-hidden="true"
                      />
                      #{broker.nodeId}
                    </Link>
                    <Link
                      to="/clusters/$clusterId/brokers/$brokerId"
                      params={{ clusterId, brokerId: String(broker.nodeId) }}
                      className={cn(
                        'min-w-0 truncate rounded font-mono text-xs text-foreground no-underline hover:underline',
                        focusRing,
                      )}
                    >
                      {address}
                    </Link>
                    <div>
                      {broker.isController ? (
                        <span className="inline-flex items-center rounded-full border border-amber-600/35 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                          Controller
                        </span>
                      ) : (
                        <span className="text-xs text-muted-foreground">
                          Broker
                        </span>
                      )}
                    </div>
                    <span className="font-mono text-xs text-muted-foreground">
                      {broker.rack ?? '—'}
                    </span>
                    <div className="flex justify-end">
                      <Button
                        aria-label={`Copy address for broker ${broker.nodeId}`}
                        onClick={() =>
                          handleCopyBrokerAddress(broker.nodeId, address)
                        }
                        className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
                      >
                        {isCopied(`broker-${broker.nodeId}`) ? (
                          <Check
                            className="size-3.5 text-emerald-700 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <Copy className="size-3.5" aria-hidden="true" />
                        )}
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No broker data available
          </div>
        )}
      </section>

      {(isLoading || evaluatedRules.length > 0) && (
        <section aria-label="Cluster configuration">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Broker Configuration Audit
              </h2>
              {overview && (
                <span className="text-xs text-muted-foreground">
                  {totalVisibleRules} of {auditCounts.total} shown
                </span>
              )}
            </div>

            {overview && (
              <div className="flex flex-wrap items-center gap-2">
                <SegmentedControl
                  aria-label="Configuration filter"
                  value={configFilter}
                  onValueChange={(next) => {
                    if (next) setConfigFilter(next as ConfigFilter)
                  }}
                  className={sdkSegmentedClass}
                >
                  <SegmentedControlIndicator
                    className={sdkSegmentedIndicatorClass}
                  />
                  <SegmentedControlItem
                    value="all"
                    className={sdkSegmentedItemClass}
                  >
                    All ({auditCounts.total})
                  </SegmentedControlItem>
                  <SegmentedControlItem
                    value="warning"
                    className={sdkSegmentedItemClass}
                  >
                    Warnings ({auditCounts.warning})
                  </SegmentedControlItem>
                  <SegmentedControlItem
                    value="custom"
                    className={sdkSegmentedItemClass}
                  >
                    Overrides ({auditCounts.custom})
                  </SegmentedControlItem>
                  <SegmentedControlItem
                    value="good"
                    className={sdkSegmentedItemClass}
                  >
                    Passing ({auditCounts.good})
                  </SegmentedControlItem>
                </SegmentedControl>

                <InputGroup className={cn(sdkInputGroupClass, 'w-56')}>
                  <Search
                    className="size-3.5 shrink-0 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    aria-label="Search cluster configuration"
                    placeholder="Filter configs…"
                    value={configQuery}
                    onValueChange={setConfigQuery}
                    className={sdkInputClass}
                  />
                  <InputClear
                    aria-label="Clear configuration search"
                    className={cn(
                      'inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer',
                      focusRing,
                    )}
                  >
                    <X className="size-3" aria-hidden="true" />
                  </InputClear>
                </InputGroup>

                {visibleCategoryNames.length > 0 && (
                  <Button
                    onClick={() =>
                      setOpenCategories(
                        allCategoriesOpen ? [] : visibleCategoryNames,
                      )
                    }
                    className={sdkButtonClass('ghost', 'sm')}
                  >
                    {allCategoriesOpen ? 'Collapse sections' : 'Expand sections'}
                  </Button>
                )}
              </div>
            )}
          </div>

          {isLoading ? (
            <div className="overflow-hidden rounded-xl border border-border bg-card">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className={cn(
                    'flex items-center justify-between gap-4 px-4 py-3',
                    i < 3 && 'border-b border-border',
                  )}
                >
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-5 w-20" />
                </div>
              ))}
            </div>
          ) : filteredByCategory.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card/50 p-8 text-center">
              <p className="text-sm font-medium text-foreground">
                No configuration entries match your filters
              </p>
              <Button
                onClick={() => {
                  setConfigFilter('all')
                  setConfigQuery('')
                }}
                className={sdkButtonClass('outline', 'xs')}
              >
                Reset configuration filters
              </Button>
            </div>
          ) : (
            <Accordion
              multiple
              aria-label="Cluster configuration categories"
              value={openCategories}
              onValueChange={setOpenCategories}
              className="flex flex-col gap-2.5"
            >
              {filteredByCategory.map(({ category, items, warnings }) => (
                <AccordionItem
                  key={category}
                  value={category}
                  className="overflow-hidden rounded-xl border border-border bg-card"
                >
                  <AccordionHeader className="m-0">
                    <AccordionTrigger
                      className={cn(
                        'flex w-full items-center justify-between gap-3 bg-muted/35 px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-foreground transition-colors hover:bg-muted/60 cursor-pointer',
                        focusRing,
                      )}
                    >
                      {(state) => (
                        <>
                          <div className="flex items-center gap-2">
                            <ChevronDown
                              className={cn(
                                'size-4 text-muted-foreground transition-transform duration-150',
                                !state.open && '-rotate-90',
                              )}
                              aria-hidden="true"
                            />
                            <span>{category}</span>
                            <span className="rounded-full bg-background px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground ring-1 ring-border">
                              {items.length}
                            </span>
                            {warnings > 0 && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-amber-600/35 bg-amber-50 px-2 py-0.5 text-[11px] font-medium normal-case tracking-normal text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                                {warnings} warning{warnings > 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-normal normal-case tracking-normal text-muted-foreground">
                            {state.open ? 'Hide' : 'Show'}
                          </span>
                        </>
                      )}
                    </AccordionTrigger>
                  </AccordionHeader>
                  <AccordionPanel>
                    <div className="divide-y divide-border border-t border-border">
                      {items.map(({ rule, value, isDefault, status: ruleStatus }) => (
                        <div
                          key={rule.kafkaKey}
                          className="grid grid-cols-1 items-center gap-2 px-4 py-3 text-sm transition-colors hover:bg-muted/25 md:grid-cols-[minmax(0,1.2fr)_180px_minmax(0,1.4fr)_auto] md:gap-4"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-foreground">
                              {rule.label}
                            </div>
                            <div className="truncate font-mono text-xs text-muted-foreground">
                              {rule.kafkaKey}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                'font-mono text-xs tabular-nums',
                                isDefault
                                  ? 'text-muted-foreground'
                                  : 'font-semibold text-foreground',
                              )}
                            >
                              {value}
                            </span>
                            <span
                              className={cn(
                                'rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide',
                                isDefault
                                  ? 'bg-muted text-muted-foreground'
                                  : 'bg-primary/10 text-foreground',
                              )}
                            >
                              {isDefault ? 'default' : 'override'}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <ConfigStatusPill status={ruleStatus} />
                            {(ruleStatus === 'warning' || ruleStatus === 'info') && (
                              <span
                                className={cn(
                                  'text-xs',
                                  ruleStatus === 'warning'
                                    ? 'text-amber-800 dark:text-amber-300'
                                    : 'text-muted-foreground',
                                )}
                              >
                                {rule.recommendation(
                                  value,
                                  overview?.brokerCount ?? 1,
                                )}
                              </span>
                            )}
                          </div>

                          <div className="flex justify-end">
                            {rule.why && (
                              <Popover>
                                <PopoverTrigger
                                  aria-label={`Explain ${rule.label}`}
                                  className={sdkButtonClass(
                                    'ghost',
                                    'xs',
                                    'size-7 p-0',
                                  )}
                                >
                                  <Info className="size-3.5" aria-hidden="true" />
                                </PopoverTrigger>
                                <PopoverContent
                                  side="left"
                                  align="center"
                                  sideOffset={8}
                                  className={cn(sdkPopoverContentClass, 'w-72')}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <PopoverTitle className="text-xs font-semibold text-foreground">
                                      {rule.label}
                                    </PopoverTitle>
                                    <PopoverClose
                                      aria-label={`Close ${rule.label} details`}
                                      className={sdkButtonClass(
                                        'ghost',
                                        'xs',
                                        'size-6 p-0',
                                      )}
                                    >
                                      <X className="size-3" aria-hidden="true" />
                                    </PopoverClose>
                                  </div>
                                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                                    {rule.kafkaKey} = {value}
                                  </p>
                                  <PopoverDescription className="mt-2 text-xs leading-relaxed text-foreground/90">
                                    {rule.why}
                                  </PopoverDescription>
                                  {rule.recommendation(
                                    value,
                                    overview?.brokerCount ?? 1,
                                  ) && (
                                    <p className="mt-2 rounded-md bg-muted/60 px-2.5 py-1.5 text-xs text-foreground">
                                      {rule.recommendation(
                                        value,
                                        overview?.brokerCount ?? 1,
                                      )}
                                    </p>
                                  )}
                                </PopoverContent>
                              </Popover>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </AccordionPanel>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </section>
      )}
    </div>
  )
}

export function DashboardPage() {
  const { clusterId } = useParams({ strict: false }) as { clusterId: string }
  const { data: clusters } = useClusters()
  const {
    data: status,
    isLoading: statusLoading,
    refetch: refetchStatus,
  } = useConnectionStatus(clusterId)
  const {
    data: overview,
    isLoading,
    refetch: refetchOverview,
  } = useClusterOverview(clusterId)
  const { data: groups, refetch: refetchGroups } = useConsumerGroups(clusterId)
  const cluster = clusters?.find((c) => c.id === clusterId)

  return (
    <ClusterDashboardView
      clusterId={clusterId}
      cluster={cluster}
      status={status}
      statusLoading={statusLoading}
      overview={overview}
      groups={groups}
      isLoading={isLoading}
      onRefresh={() =>
        Promise.all([refetchOverview(), refetchStatus(), refetchGroups()])
      }
    />
  )
}
