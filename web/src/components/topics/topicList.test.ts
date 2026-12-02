import { describe, expect, test } from 'bun:test'
import type { Topic } from '#/types/topic'
import { filterTopics, sortTopics, summarizeTopics } from './topicList'

function topic(overrides: Partial<Topic> & { name: string }): Topic {
  return {
    partitions: 1,
    message_count: 0,
    replication_factor: 1,
    internal: false,
    isr_health: 'healthy',
    under_replicated_partitions: 0,
    log_size_bytes: 0,
    leader_log_size_bytes: 0,
    replica_overhead_bytes: 0,
    ...overrides,
  }
}

const names = (topics: Topic[]) => topics.map((t) => t.name)

describe('sortTopics', () => {
  test('keeps unknown message counts last in both directions', () => {
    const topics = [
      topic({ name: 'a', message_count: null }),
      topic({ name: 'b', message_count: 5 }),
      topic({ name: 'c', message_count: 10 }),
    ]
    expect(names(sortTopics(topics, 'message_count', 'desc'))).toEqual(['c', 'b', 'a'])
    expect(names(sortTopics(topics, 'message_count', 'asc'))).toEqual(['b', 'c', 'a'])
  })

  test('puts degraded first when sorting health ascending, then by name', () => {
    const topics = [
      topic({ name: 'z', isr_health: 'degraded' }),
      topic({ name: 'b' }),
      topic({ name: 'a', isr_health: 'degraded' }),
    ]
    expect(names(sortTopics(topics, 'isr_health', 'asc'))).toEqual(['a', 'z', 'b'])
  })

  test('reverses name order when descending', () => {
    const topics = [topic({ name: 'a' }), topic({ name: 'c' }), topic({ name: 'b' })]
    expect(names(sortTopics(topics, 'name', 'desc'))).toEqual(['c', 'b', 'a'])
  })
})

describe('filterTopics', () => {
  const topics = [
    topic({ name: 'orders' }),
    topic({ name: '__consumer_offsets', internal: true }),
    topic({ name: 'payments', isr_health: 'degraded' }),
  ]

  test('hides internal topics unless asked', () => {
    expect(names(filterTopics(topics, { search: '', showInternal: false, health: 'all' }))).toEqual([
      'orders',
      'payments',
    ])
  })

  test('combines health and search filters', () => {
    expect(names(filterTopics(topics, { search: 'PAY', showInternal: true, health: 'degraded' }))).toEqual(
      ['payments'],
    )
  })
})

test('summarizeTopics scopes tab counts to the internal-topics toggle', () => {
  const topics = [
    topic({ name: 'a', partitions: 3, message_count: null, log_size_bytes: null }),
    topic({ name: 'b', partitions: 1, internal: true, isr_health: 'degraded', message_count: 4 }),
  ]
  const summary = summarizeTopics(topics, false)
  expect(summary.totalPartitions).toBe(4)
  expect(summary.totalMessages).toBe(4)
  expect(summary.degradedCount).toBe(1)
  expect(summary.scope).toEqual({ total: 1, healthy: 1, degraded: 0 })
})
