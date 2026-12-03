import { describe, expect, test } from 'bun:test'
import type { GroupRead, LivePartition, RecordTimestamp } from '#/types/consumer'
import { groupFlags, oldestFacts, partitionKey, timestampRefs } from './liveFacts'

function part(p: Partial<LivePartition> & { topic: string; partition: number }): LivePartition {
  const committed = p.committed ?? 0
  const end = p.end ?? 0
  return {
    start: 0,
    member_id: 'm1',
    client_id: 'svc-0',
    ...p,
    committed,
    end,
    lag: p.lag !== undefined ? p.lag : committed < 0 ? null : Math.max(0, end - committed),
  }
}

function group(partitions: LivePartition[], members = 1): GroupRead {
  return {
    ts: 0,
    state: members ? 'Stable' : 'Empty',
    members: Array.from({ length: members }, (_, i) => ({ id: `m${i + 1}`, client_id: `svc-${i}`, host: 'h' })),
    partitions,
  }
}

function stamp(topic: string, partition: number, offset: number, timestamp: number | null, reason?: RecordTimestamp['reason']): RecordTimestamp {
  return { topic, partition, offset, record_offset: offset, timestamp, reason }
}

describe('timestampRefs', () => {
  test('lagging partitions only, most lagging first, from the first unread offset', () => {
    const refs = timestampRefs(
      group([
        part({ topic: 'a', partition: 0, committed: 10, end: 20 }),
        part({ topic: 'a', partition: 1, committed: 5, end: 5 }),
        part({ topic: 'b', partition: 0, committed: 2, start: 50, end: 500 }),
      ]),
    )
    expect(refs).toEqual([
      { topic: 'b', partition: 0, offset: 50 },
      { topic: 'a', partition: 0, offset: 10 },
    ])
  })

  test('capped', () => {
    const parts = Array.from({ length: 10 }, (_, i) => part({ topic: 't', partition: i, committed: 0, end: i + 1 }))
    expect(timestampRefs(group(parts), 3).map((r) => r.partition)).toEqual([9, 8, 7])
  })
})

describe('oldestFacts', () => {
  const read = group([
    part({ topic: 'a', partition: 0, committed: 10, end: 20 }),
    part({ topic: 'a', partition: 1, committed: 30, end: 40 }),
    part({ topic: 'b', partition: 0, committed: 0, end: 5 }),
  ])

  test('oldest per partition, topic and group, as of the lookup', () => {
    const f = oldestFacts(read, [stamp('a', 0, 10, 1_000), stamp('a', 1, 30, 4_000), stamp('b', 0, 0, 7_000)], 10_000)
    expect(f.byPartition.get(partitionKey('a', 1))?.ageMs).toBe(6_000)
    expect(f.byTopic.get('a')).toEqual({ ageMs: 9_000, ts: 1_000, partial: false, notAuthorized: false })
    expect(f.group?.ageMs).toBe(9_000)
  })

  test('a partition not looked up makes the topic a lower bound', () => {
    const f = oldestFacts(read, [stamp('a', 1, 30, 4_000)], 10_000)
    expect(f.byTopic.get('a')).toEqual({ ageMs: 6_000, ts: 4_000, partial: true, notAuthorized: false })
  })

  test('no read access is reported as such', () => {
    const f = oldestFacts(read, [stamp('b', 0, 0, null, 'not_authorized')], 10_000)
    expect(f.byTopic.get('b')?.notAuthorized).toBe(true)
    expect(f.byTopic.get('b')?.ageMs).toBeNull()
  })
})

describe('groupFlags', () => {
  test('no members with lag', () => {
    const flags = groupFlags(group([part({ topic: 't', partition: 0, committed: 0, end: 10, member_id: undefined })], 0))
    expect(flags.map((f) => [f.kind, f.severe])).toEqual([['no-members', true]])
  })

  test('no members and nothing waiting is not flagged', () => {
    expect(groupFlags(group([part({ topic: 't', partition: 0, committed: 10, end: 10 })], 0))).toEqual([])
  })

  test('lagging partition without an owner', () => {
    const flags = groupFlags(group([part({ topic: 't', partition: 0, committed: 0, end: 10, member_id: undefined })]))
    expect(flags[0].kind).toBe('unowned')
  })

  test('committed below log start, except on compacted topics', () => {
    const read = group([part({ topic: 't', partition: 0, committed: 100, start: 400, end: 500 })])
    const flags = groupFlags(read)
    expect(flags[0].kind).toBe('deleted-unread')
    expect(flags[0].detail).toContain('300')
    const compacted = groupFlags(read, [{ topic: 't', compacted: true, timestamp_type: 'CreateTime', incoming: [] }])
    expect(compacted).toEqual([])
  })

  test('assigned partitions without a commit are a note, not an alarm', () => {
    const flags = groupFlags(group([part({ topic: 't', partition: 0, committed: -1, end: 10 })]))
    expect(flags.map((f) => [f.kind, f.severe])).toEqual([['no-commit', false]])
  })
})
