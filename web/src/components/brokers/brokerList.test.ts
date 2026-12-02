import { describe, expect, test } from 'bun:test'
import type { Broker } from '#/types/broker'
import { filterBrokers, summarizeBrokers } from './brokerList'

function broker(overrides: Partial<Broker> & { nodeId: number }): Broker {
  return {
    host: `b-${overrides.nodeId}.internal`,
    port: 9092,
    isController: false,
    leaderPartitions: 0,
    replicas: 0,
    logSizeBytes: 0,
    ...overrides,
  }
}

const fleet = [
  broker({ nodeId: 1, isController: true, leaderPartitions: 4, replicas: 8, rack: 'az1', logSizeBytes: 100 }),
  broker({ nodeId: 2, leaderPartitions: 6, replicas: 8, rack: 'az2' }),
  broker({ nodeId: 3, leaderPartitions: 6, replicas: 9, rack: 'az1', logSizeBytes: 50 }),
]

test('summarizeBrokers totals the fleet and ignores missing log sizes', () => {
  expect(summarizeBrokers(fleet)).toMatchObject({
    total: 3,
    controllerCount: 1,
    followerCount: 2,
    controllerId: 1,
    totalLeaders: 16,
    totalReplicas: 25,
    totalBytes: 150,
    hasBytes: true,
    rackCount: 2,
    avgLeaders: '5.3',
  })
})

describe('filterBrokers', () => {
  const ids = (brokers: Broker[]) => brokers.map((b) => b.nodeId)

  test('matches broker-N, host:port and rack', () => {
    expect(ids(filterBrokers(fleet, { role: 'all', search: 'broker-2', sort: 'node-asc' }))).toEqual([2])
    expect(ids(filterBrokers(fleet, { role: 'all', search: 'B-3.INTERNAL:9092', sort: 'node-asc' }))).toEqual([3])
    expect(ids(filterBrokers(fleet, { role: 'broker', search: 'az1', sort: 'node-asc' }))).toEqual([3])
  })

  test('sorts by leaders with node id as the tiebreak', () => {
    expect(ids(filterBrokers(fleet, { role: 'all', search: '', sort: 'leaders-desc' }))).toEqual([2, 3, 1])
  })
})
