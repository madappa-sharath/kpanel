import type { ClusterOverview } from '#/types/broker'

/** Outcome of a best-practice check. `null` means the value is shown without a verdict. */
export type RuleStatus = 'good' | 'warning' | 'info' | null
export type ConfigCategory = 'Reliability' | 'Retention' | 'Governance' | 'Performance'
export type ConfigFilter = 'all' | 'warning' | 'custom' | 'good'

export const CONFIG_CATEGORIES: ConfigCategory[] = [
  'Reliability',
  'Retention',
  'Governance',
  'Performance',
]

interface BestPracticeRule {
  label: string
  kafkaKey: string
  category: ConfigCategory
  why: string
  check?: (value: string, brokerCount: number) => RuleStatus
  recommendation?: (value: string, brokerCount: number) => string
}

/**
 * A replication setting that should be at least `min`. Single-broker clusters
 * can't meet it, so they get a notice instead of a warning.
 */
function minimumReplicationRule(options: {
  label: string
  kafkaKey: string
  min: number
  singleBrokerNote: string
  advice: string
  why: string
}): BestPracticeRule {
  const { min, singleBrokerNote, advice, ...rest } = options
  return {
    ...rest,
    category: 'Reliability',
    check: (value, brokerCount) => {
      if (parseInt(value, 10) >= min) return 'good'
      return brokerCount === 1 ? 'info' : 'warning'
    },
    recommendation: (_value, brokerCount) =>
      brokerCount === 1 ? singleBrokerNote : advice,
  }
}

const BEST_PRACTICE_RULES: BestPracticeRule[] = [
  minimumReplicationRule({
    label: 'Replication Factor',
    kafkaKey: 'default.replication.factor',
    min: 3,
    singleBrokerNote: 'Single-broker cluster — not suitable for production',
    advice: 'Set to 3 or higher for production durability',
    why: 'Replication factor below 3 means a single broker outage leaves no margin if a second broker fails.',
  }),
  minimumReplicationRule({
    label: 'Min In-Sync Replicas',
    kafkaKey: 'min.insync.replicas',
    min: 2,
    singleBrokerNote: 'Single-broker cluster — only one replica is possible',
    advice: 'Set to 2 or higher to prevent silent data loss',
    why: 'min.insync.replicas=1 allows acks=all writes to succeed on only one broker.',
  }),
  {
    label: 'Unclean Leader Election',
    kafkaKey: 'unclean.leader.election.enable',
    category: 'Reliability',
    check: (value) => (value === 'true' ? 'warning' : 'good'),
    recommendation: () => 'Disable to prevent data loss on failover',
    why: 'Electing an out-of-sync replica as leader can drop already-acknowledged messages.',
  },
  minimumReplicationRule({
    label: 'Offsets Topic Replication',
    kafkaKey: 'offsets.topic.replication.factor',
    min: 3,
    singleBrokerNote: 'Single-broker cluster — offset durability is limited',
    advice: 'Set to 3 or higher to protect consumer group state',
    why: '__consumer_offsets stores committed group positions; low replication risks losing commit history.',
  }),
  minimumReplicationRule({
    label: 'Transaction Log Replication',
    kafkaKey: 'transaction.state.log.replication.factor',
    min: 3,
    singleBrokerNote: 'Single-broker cluster — transaction state durability is limited',
    advice: 'Set to 3 or higher to protect transaction state',
    why: '__transaction_state requires sufficient replication to avoid coordinator outages.',
  }),
  {
    label: 'Transaction Log Min ISR',
    kafkaKey: 'transaction.state.log.min.isr',
    category: 'Reliability',
    why: 'Minimum in-sync replicas required for transactional coordinator writes.',
  },
  {
    label: 'Log Retention Hours',
    kafkaKey: 'log.retention.hours',
    category: 'Retention',
    why: 'Default time window before log segments become eligible for deletion.',
  },
  {
    label: 'Log Retention Bytes',
    kafkaKey: 'log.retention.bytes',
    category: 'Retention',
    check: (value) => (value === '-1' ? 'info' : null),
    recommendation: () => 'Consider setting a byte cap to prevent disk exhaustion',
    why: 'Unlimited retention (-1) lets partitions grow until time-based retention deletes old segments.',
  },
  {
    label: 'Log Retention Ms',
    kafkaKey: 'log.retention.ms',
    category: 'Retention',
    why: 'Millisecond-precision override for log segment retention.',
  },
  {
    label: 'Auto-create Topics',
    kafkaKey: 'auto.create.topics.enable',
    category: 'Governance',
    check: (value) => (value === 'true' ? 'warning' : 'good'),
    recommendation: () => 'Disable to enforce explicit topic provisioning',
    why: 'Auto-creation lets any client create topics with cluster defaults instead of reviewed settings.',
  },
  {
    label: 'Delete Topic Enable',
    kafkaKey: 'delete.topic.enable',
    category: 'Governance',
    check: (value) => (value === 'false' ? 'warning' : 'good'),
    recommendation: () => 'Enable so topics can be deleted through the admin API',
    why: 'When disabled, brokers reject topic deletion requests with TopicDeletionDisabledException.',
  },
  {
    label: 'Default Partitions',
    kafkaKey: 'num.partitions',
    category: 'Performance',
    check: (value) => (parseInt(value, 10) === 1 ? 'info' : null),
    recommendation: () => 'Consider a higher default for better consumer parallelism',
    why: 'A single default partition limits throughput and parallelism for newly created topics.',
  },
  {
    label: 'Max Message Bytes',
    kafkaKey: 'message.max.bytes',
    category: 'Performance',
    why: 'Maximum largest record batch size accepted by brokers.',
  },
]

/** A rule checked against the cluster's current value for its config key. */
export interface EvaluatedRule {
  label: string
  kafkaKey: string
  category: ConfigCategory
  why: string
  value: string
  isDefault: boolean
  status: RuleStatus
  /** Empty when the rule has nothing to suggest. */
  recommendation: string
}

/** Checks every rule whose config key the cluster reports. */
export function evaluateRules(overview: ClusterOverview | undefined): EvaluatedRule[] {
  if (!overview) return []

  return BEST_PRACTICE_RULES.flatMap((rule) => {
    const entry = overview.configs[rule.kafkaKey]
    if (!entry) return []

    const { check, recommendation, ...details } = rule
    return {
      ...details,
      value: entry.value,
      isDefault: entry.source === 'default',
      status: check?.(entry.value, overview.brokerCount) ?? null,
      recommendation: recommendation?.(entry.value, overview.brokerCount) ?? '',
    }
  })
}

export interface AuditCounts {
  total: number
  warning: number
  info: number
  good: number
  /** Rules whose value is overridden from the broker default. */
  custom: number
}

export function countAudit(rules: EvaluatedRule[]): AuditCounts {
  return {
    total: rules.length,
    warning: rules.filter((r) => r.status === 'warning').length,
    info: rules.filter((r) => r.status === 'info').length,
    good: rules.filter((r) => r.status === 'good').length,
    custom: rules.filter((r) => !r.isDefault).length,
  }
}

export interface RuleSection {
  category: ConfigCategory
  rules: EvaluatedRule[]
  warnings: number
}

function matchesFilter(rule: EvaluatedRule, filter: ConfigFilter) {
  switch (filter) {
    case 'warning':
      return rule.status === 'warning'
    case 'custom':
      return !rule.isDefault
    case 'good':
      return rule.status === 'good'
    case 'all':
      return true
  }
}

function matchesQuery(rule: EvaluatedRule, query: string) {
  return [rule.label, rule.kafkaKey, rule.value].some((text) =>
    text.toLowerCase().includes(query),
  )
}

const STATUS_RANK: Record<string, number> = { warning: 0, info: 1, good: 2 }
const statusRank = (status: RuleStatus) => (status === null ? 3 : STATUS_RANK[status])

/**
 * Applies the filter and search query, then groups what's left by category.
 * Within a category, warnings come first. Empty categories are dropped.
 */
export function groupRules(
  rules: EvaluatedRule[],
  filter: ConfigFilter,
  query: string,
): RuleSection[] {
  const q = query.trim().toLowerCase()
  const visible = rules.filter(
    (rule) => matchesFilter(rule, filter) && (!q || matchesQuery(rule, q)),
  )

  return CONFIG_CATEGORIES.map((category) => {
    const sectionRules = visible
      .filter((rule) => rule.category === category)
      .sort(
        (a, b) =>
          statusRank(a.status) - statusRank(b.status) || a.label.localeCompare(b.label),
      )
    return {
      category,
      rules: sectionRules,
      warnings: sectionRules.filter((r) => r.status === 'warning').length,
    }
  }).filter((section) => section.rules.length > 0)
}
