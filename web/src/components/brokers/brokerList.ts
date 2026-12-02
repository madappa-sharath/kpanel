import type { Broker } from '#/types/broker'

export type RoleFilter = 'all' | 'controller' | 'broker'
export type BrokerSort = 'node-asc' | 'leaders-desc' | 'replicas-desc' | 'disk-desc'

export const SORT_OPTIONS: { value: BrokerSort; label: string }[] = [
  { value: 'node-asc', label: 'Node ID' },
  { value: 'leaders-desc', label: 'Most leaders' },
  { value: 'replicas-desc', label: 'Most replicas' },
  { value: 'disk-desc', label: 'Largest disk' },
]

export interface BrokerSummary {
  total: number
  controllerCount: number
  followerCount: number
  controllerId: number | null
  totalLeaders: number
  totalReplicas: number
  /** Sum of the brokers that report a log dir size. */
  totalBytes: number
  hasBytes: boolean
  rackCount: number
  /** Average leaders per broker, formatted to one decimal, or null with no brokers. */
  avgLeaders: string | null
}

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)

export function summarizeBrokers(brokers: Broker[]): BrokerSummary {
  const controllers = brokers.filter((b) => b.isController)
  const sizes = brokers.map((b) => b.logSizeBytes).filter((bytes) => bytes > 0)
  const totalLeaders = sum(brokers.map((b) => b.leaderPartitions))

  return {
    total: brokers.length,
    controllerCount: controllers.length,
    followerCount: brokers.length - controllers.length,
    controllerId: controllers[controllers.length - 1]?.nodeId ?? null,
    totalLeaders,
    totalReplicas: sum(brokers.map((b) => b.replicas)),
    totalBytes: sum(sizes),
    hasBytes: sizes.length > 0,
    rackCount: new Set(brokers.map((b) => b.rack).filter(Boolean)).size,
    avgLeaders: brokers.length > 0 ? (totalLeaders / brokers.length).toFixed(1) : null,
  }
}

function matchesRole(broker: Broker, role: RoleFilter) {
  if (role === 'controller') return broker.isController
  if (role === 'broker') return !broker.isController
  return true
}

/** Matches node id (`1` or `broker-1`), `host:port`, or rack. */
function matchesSearch(broker: Broker, query: string) {
  return [
    String(broker.nodeId),
    `broker-${broker.nodeId}`,
    `${broker.host}:${broker.port}`.toLowerCase(),
    (broker.rack ?? '').toLowerCase(),
  ].some((text) => text.includes(query))
}

const SORTERS: Record<BrokerSort, (a: Broker, b: Broker) => number> = {
  'node-asc': () => 0,
  'leaders-desc': (a, b) => b.leaderPartitions - a.leaderPartitions,
  'replicas-desc': (a, b) => b.replicas - a.replicas,
  'disk-desc': (a, b) => b.logSizeBytes - a.logSizeBytes,
}

/** Filters by role and search text, then sorts. Ties fall back to node id. */
export function filterBrokers(
  brokers: Broker[],
  { role, search, sort }: { role: RoleFilter; search: string; sort: BrokerSort },
): Broker[] {
  const query = search.trim().toLowerCase()
  return brokers
    .filter((b) => matchesRole(b, role) && (!query || matchesSearch(b, query)))
    .sort((a, b) => SORTERS[sort](a, b) || a.nodeId - b.nodeId)
}
