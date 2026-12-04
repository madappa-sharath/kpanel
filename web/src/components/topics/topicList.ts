import type { TopicListState } from '#/stores/appStore'
import type { Topic } from '#/types/topic'

export type TopicSortKey = TopicListState['sortKey']
export type SortDir = 'asc' | 'desc'
export type HealthFilter = 'all' | 'healthy' | 'degraded'

export const DEFAULT_TOPIC_LIST_STATE: TopicListState = {
  search: '',
  showInternal: false,
  sortKey: 'name',
  sortDir: 'asc',
  page: 1,
}

/** Sort choices offered in the toolbar; column headers can produce other combinations. */
export const SORT_PRESETS: { key: TopicSortKey; dir: SortDir; label: string }[] = [
  { key: 'name', dir: 'asc', label: 'Name A–Z' },
  { key: 'name', dir: 'desc', label: 'Name Z–A' },
  { key: 'partitions', dir: 'desc', label: 'Most partitions' },
  { key: 'message_count', dir: 'desc', label: 'Most messages' },
  { key: 'log_size_bytes', dir: 'desc', label: 'Largest size' },
  { key: 'isr_health', dir: 'asc', label: 'Degraded first' },
]

export const sortValue = (key: TopicSortKey, dir: SortDir) => `${key}:${dir}`

/** Direction a column sorts in when first clicked: text and health ascend, numbers descend. */
export function defaultSortDir(key: TopicSortKey): SortDir {
  return key === 'name' || key === 'isr_health' ? 'asc' : 'desc'
}

/** Ascending comparison where unknown (null) values always sort last. */
function compareNullable(a: number | null, b: number | null, dir: SortDir) {
  if (a === null && b === null) return 0
  if (a === null) return 1
  if (b === null) return -1
  return dir === 'asc' ? a - b : b - a
}

const HEALTH_RANK = { degraded: 0, healthy: 1 }

function compareTopics(a: Topic, b: Topic, key: TopicSortKey, dir: SortDir): number {
  if (key === 'message_count' || key === 'log_size_bytes') {
    return compareNullable(a[key], b[key], dir)
  }

  let ascending: number
  switch (key) {
    case 'name':
      ascending = a.name.localeCompare(b.name)
      break
    case 'isr_health':
      ascending = HEALTH_RANK[a.isr_health] - HEALTH_RANK[b.isr_health]
      break
    case 'partitions':
    case 'replication_factor':
      ascending = a[key] - b[key]
      break
  }
  return dir === 'asc' ? ascending : -ascending
}

/** Sorts by `key`, breaking ties by name. */
export function sortTopics(topics: Topic[], key: TopicSortKey, dir: SortDir): Topic[] {
  return [...topics].sort(
    (a, b) => compareTopics(a, b, key, dir) || a.name.localeCompare(b.name),
  )
}

export function filterTopics(
  topics: Topic[],
  { search, showInternal, health }: { search: string; showInternal: boolean; health: HealthFilter },
): Topic[] {
  const query = search.trim().toLowerCase()
  return topics.filter(
    (topic) =>
      (showInternal || !topic.internal) &&
      (health === 'all' || topic.isr_health === health) &&
      (!query || topic.name.toLowerCase().includes(query)),
  )
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
const known = (values: (number | null)[]) => values.filter((v): v is number => v !== null)

export function summarizeTopics(topics: Topic[], showInternal: boolean) {
  const internalCount = topics.filter((t) => t.internal).length
  const healthyCount = topics.filter((t) => t.isr_health === 'healthy').length
  const totalPartitions = sum(topics.map((t) => t.partitions))
  const messageCounts = known(topics.map((t) => t.message_count))
  const sizes = known(topics.map((t) => t.log_size_bytes))

  // Counts for the health filter tabs follow the "show internal" toggle.
  const inScope = showInternal ? topics : topics.filter((t) => !t.internal)
  const inScopeHealthy = inScope.filter((t) => t.isr_health === 'healthy').length

  return {
    total: topics.length,
    userCount: topics.length - internalCount,
    internalCount,
    totalPartitions,
    // Largest user topic by partition count; internal topics are sized by Kafka.
    largest: topics
      .filter((t) => !t.internal)
      .reduce<Topic | null>(
        (max, t) => (!max || t.partitions > max.partitions ? t : max),
        null,
      ),
    hasMessageCount: messageCounts.length > 0,
    totalMessages: sum(messageCounts),
    hasBytes: sizes.length > 0,
    totalBytes: sum(sizes),
    healthyCount,
    degradedCount: topics.length - healthyCount,
    healthyPct: topics.length > 0 ? Math.round((healthyCount / topics.length) * 100) : 100,
    scope: {
      total: inScope.length,
      healthy: inScopeHealthy,
      degraded: inScope.length - inScopeHealthy,
    },
  }
}

export type TopicSummary = ReturnType<typeof summarizeTopics>
