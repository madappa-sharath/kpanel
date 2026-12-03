import { describe, expect, test } from 'bun:test'
import type { GroupRead, LagSnapshot, LivePartition } from '#/types/consumer'
import { computeStats, fmtDuration, fmtSignedRate, readsToSnapshots, topicSnapshots } from './lagStats'

function part(topic: string, partition: number, committed: number, end: number): LivePartition {
  return { topic, partition, committed, start: 0, end, lag: committed < 0 ? null : Math.max(0, end - committed) }
}

function read(ts: number, partitions: LivePartition[]): GroupRead {
  return { ts, state: 'Stable', members: [], partitions }
}

describe('readsToSnapshots', () => {
  test('rates between reads, split by topic', () => {
    const snaps = readsToSnapshots([
      read(0, [part('orders', 0, 100, 200), part('payments', 0, 10, 10)]),
      read(10_000, [part('orders', 0, 150, 300), part('payments', 0, 10, 30)]),
    ])
    expect(snaps[0].produce_rate).toBeNull()
    expect(snaps[1].produce_rate).toBe(12) // (100 + 20) / 10 s
    expect(snaps[1].consume_rate).toBe(5)
    expect(snaps[1].commits).toBe(1)
    expect(snaps[1].topic_rates?.payments).toEqual({ produce_rate: 2, consume_rate: 0, commits: 0 })
    expect(snaps[1].total_lag).toBe(170)
  })

  test('first commit and rewinds are not processing; production still counts', () => {
    const snaps = readsToSnapshots([
      read(0, [part('t', 0, -1, 100), part('t', 1, 500, 600)]),
      read(1_000, [part('t', 0, 80, 110), part('t', 1, 0, 610)]),
    ])
    expect(snaps[1].produce_rate).toBe(20)
    expect(snaps[1].consume_rate).toBe(0)
  })

  test('uncommitted partitions are not lag', () => {
    const [snap] = readsToSnapshots([read(0, [part('t', 0, -1, 900), part('t', 1, 5, 9)])])
    expect(snap.total_lag).toBe(4)
  })

  test('no rates across a gap, e.g. while the tab was hidden', () => {
    const snaps = readsToSnapshots([
      read(0, [part('t', 0, 0, 0)]),
      read(60_000, [part('t', 0, 500, 900)]),
      read(65_000, [part('t', 0, 600, 1_000)]),
    ])
    expect(snaps[1].produce_rate).toBeNull()
    expect(snaps[2].produce_rate).toBe(20)
  })
})

interface Phase {
  secs: number
  inRate: number
  outRate: number
  // Seconds between commits; the consumer's progress lands all at once.
  commitEvery?: number
}

// Reads every 5 s of one partition, the way the Lag tab polls.
function simulate(phases: Phase[], startLag = 0): LagSnapshot[] {
  let ts = 0
  let end = startLag
  let committed = 0
  let processed = 0
  const reads = [read(0, [part('t', 0, committed, end)])]
  for (const p of phases) {
    for (let s = 5; s <= p.secs; s += 5) {
      ts += 5_000
      end += p.inRate * 5
      processed = Math.min(processed + p.outRate * 5, end)
      if ((ts / 1000) % (p.commitEvery ?? 5) === 0) committed = processed
      reads.push(read(ts, [part('t', 0, committed, end)]))
    }
  }
  return readsToSnapshots(reads)
}

describe('computeStats', () => {
  test('bulk dump: lag grows while the consumer is processing at full speed', () => {
    const stats = computeStats(simulate([{ secs: 300, inRate: 2000, outRate: 800 }], 100_000), Infinity)!
    expect(stats.incoming.now).toBe(2000)
    expect(stats.processing.now).toBe(800)
    expect(stats.lag.delta).toBeGreaterThan(0)
    expect(stats.sinceCommitMs).toBe(0)
  })

  test('dump over: in and out from the same samples, backlog shrinking', () => {
    const stats = computeStats(
      simulate([
        { secs: 120, inRate: 2000, outRate: 800 },
        { secs: 120, inRate: 50, outRate: 800 },
      ]),
      Infinity,
    )!
    expect(stats.incoming.now).toBe(50)
    expect(stats.processing.now).toBe(800)
  })

  test('a consumer that commits every 20 s reads at its real rate, not 0', () => {
    const stats = computeStats(simulate([{ secs: 300, inRate: 100, outRate: 100, commitEvery: 20 }]), Infinity)!
    expect(stats.commitGapMs).toBe(20_000)
    expect(stats.nowWindowMs).toBe(40_000)
    expect(stats.processing.now).toBeCloseTo(100, 0)
  })

  test('offsets that never move while watched', () => {
    const stats = computeStats(simulate([{ secs: 60, inRate: 10, outRate: 0 }], 500), Infinity)!
    expect(stats.processing.now).toBe(0)
    expect(stats.sinceCommitMs).toBeNull()
    expect(stats.ratedMs).toBe(60_000)
  })

  test('per topic, a stuck topic is visible behind a busy one', () => {
    const snaps = readsToSnapshots([
      read(0, [part('busy', 0, 0, 0), part('stuck', 0, 0, 50)]),
      read(5_000, [part('busy', 0, 500, 500), part('stuck', 0, 0, 100)]),
      read(10_000, [part('busy', 0, 1_000, 1_000), part('stuck', 0, 0, 150)]),
    ])
    const stuck = computeStats(topicSnapshots(snaps, 'stuck'), Infinity)!
    expect(stuck.processing.now).toBe(0)
    expect(stuck.incoming.now).toBe(10)
    const busy = computeStats(topicSnapshots(snaps, 'busy'), Infinity)!
    expect(busy.processing.now).toBe(100)
  })
})

test('fmtSignedRate', () => {
  expect(fmtSignedRate(1230)).toBe('+1.2K/s')
  expect(fmtSignedRate(-300)).toBe('−300/s')
  expect(fmtSignedRate(0.05)).toBe('±0/s')
})

test('fmtDuration rounds before splitting minutes and seconds', () => {
  expect(fmtDuration(119.6)).toBe('2m')
  expect(fmtDuration(125)).toBe('2m 5s')
})
