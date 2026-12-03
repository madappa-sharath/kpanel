import type { GroupRead, LagSnapshot, TopicRate } from '#/types/consumer'

// Live in/out rates are measured from the same samples, so the backlog
// change they imply is real arithmetic. "Now" averages over 30 s, or two
// commit gaps for a consumer that commits less often, so the time between
// commits doesn't read as zero.
const NOW_WINDOW_MS = 30_000
const MAX_NOW_WINDOW_MS = 5 * 60_000

export interface RateStats {
  now: number
  avg: number
  peak: number
}

export interface WindowStats {
  incoming: RateStats
  processing: RateStats
  lag: { now: number; peak: number; delta: number }
  commits: { perMinute: number; msgsPerCommit: number | null } | null
  // What "now" averages over.
  nowWindowMs: number
  // Time since the committed offsets last moved; null if they haven't moved
  // while we watched.
  sinceCommitMs: number | null
  // Typical time between commits; 0 until there are two.
  commitGapMs: number
  // Time covered by rated samples: how long we have actually watched.
  ratedMs: number
}

interface Interval {
  ts: number
  dt: number
  produce: number
  consume: number
  commits: number
}

function intervals(snapshots: LagSnapshot[]): Interval[] {
  const out: Interval[] = []
  for (let i = 1; i < snapshots.length; i++) {
    const s = snapshots[i]
    if (s.produce_rate === null || s.consume_rate === null) continue
    out.push({
      ts: s.ts,
      dt: s.ts - snapshots[i - 1].ts,
      produce: s.produce_rate,
      consume: s.consume_rate,
      commits: s.commits ?? 0,
    })
  }
  return out
}

function weightedAvg(xs: Interval[], pick: (x: Interval) => number) {
  let sum = 0
  let ms = 0
  for (const x of xs) {
    sum += pick(x) * x.dt
    ms += x.dt
  }
  return ms ? sum / ms : 0
}

// Median time between samples where the committed offsets moved, ignoring
// pauses long enough to be outages rather than cadence.
function commitGapMs(xs: Interval[]) {
  const progress = xs.filter((x) => x.consume > 0).map((x) => x.ts)
  const gaps: number[] = []
  for (let i = 1; i < progress.length; i++) {
    const gap = progress[i] - progress[i - 1]
    if (gap <= MAX_NOW_WINDOW_MS) gaps.push(gap)
  }
  if (!gaps.length) return 0
  gaps.sort((a, b) => a - b)
  return gaps[Math.floor(gaps.length / 2)]
}

function rateStats(win: Interval[], recent: Interval[], pick: (x: Interval) => number): RateStats {
  return {
    now: weightedAvg(recent, pick),
    avg: weightedAvg(win, pick),
    peak: Math.max(0, ...win.map(pick)),
  }
}

export function computeStats(snapshots: LagSnapshot[], windowMs: number): WindowStats | null {
  const last = snapshots[snapshots.length - 1]
  if (!last || last.produce_rate === null || last.consume_rate === null) return null
  const all = intervals(snapshots)
  const gapMs = commitGapMs(all)
  const nowWindowMs = Math.min(MAX_NOW_WINDOW_MS, Math.max(NOW_WINDOW_MS, 2 * gapMs))
  const win = all.filter((x) => x.ts > last.ts - windowMs)
  const recent = all.filter((x) => x.ts > last.ts - nowWindowMs)
  if (!recent.length) return null

  const winSnaps = snapshots.filter((s) => s.ts > last.ts - windowMs)
  const totalMs = win.reduce((a, x) => a + x.dt, 0)
  const commits = win.reduce((a, x) => a + x.commits, 0)
  const consumed = win.reduce((a, x) => a + x.consume * (x.dt / 1000), 0)
  const lastProgress = [...all].reverse().find((x) => x.consume > 0)

  return {
    incoming: rateStats(win, recent, (x) => x.produce),
    processing: rateStats(win, recent, (x) => x.consume),
    lag: {
      now: last.total_lag,
      peak: Math.max(...winSnaps.map((s) => s.total_lag)),
      delta: last.total_lag - winSnaps[0].total_lag,
    },
    commits: totalMs ? { perMinute: commits / (totalMs / 60_000), msgsPerCommit: commits ? consumed / commits : null } : null,
    nowWindowMs,
    sinceCommitMs: lastProgress ? last.ts - lastProgress.ts : null,
    commitGapMs: gapMs,
    ratedMs: all.reduce((a, x) => a + x.dt, 0),
  }
}

// One snapshot series per topic, from the per-topic lag and rates.
export function topicSnapshots(snapshots: LagSnapshot[], topic: string): LagSnapshot[] {
  return snapshots.map((s) => {
    const r = s.topic_rates?.[topic]
    return {
      ts: s.ts,
      total_lag: s.by_topic[topic] ?? 0,
      by_topic: {},
      produce_rate: r ? r.produce_rate : null,
      consume_rate: r ? r.consume_rate : null,
      commits: r ? r.commits : null,
    }
  })
}

// Reads further apart than this aren't compared: the tab was hidden or a
// request failed, and a rate across the gap would average over time nobody saw.
export const LIVE_MAX_GAP_MS = 20_000

type PartKey = string
const partKey = (topic: string, partition: number): PartKey => `${topic}\u0000${partition}`

// Snapshots from successive reads of the group, with rates measured between
// each read and the previous one. Production counts on every partition,
// since all of it adds to lag; consumption only where both reads have a
// commit, and only forward, so a rewind doesn't read as negative progress.
export function readsToSnapshots(reads: GroupRead[], maxGapMs = LIVE_MAX_GAP_MS): LagSnapshot[] {
  const out: LagSnapshot[] = []
  let prev: Map<PartKey, { committed: number; end: number }> | null = null
  let prevTs = 0
  for (const read of reads) {
    const cur = new Map<PartKey, { committed: number; end: number }>()
    const byTopic: Record<string, number> = {}
    let total = 0
    for (const p of read.partitions) {
      cur.set(partKey(p.topic, p.partition), { committed: p.committed, end: p.end })
      if (p.lag !== null) {
        total += p.lag
        byTopic[p.topic] = (byTopic[p.topic] ?? 0) + p.lag
      }
    }
    const snap: LagSnapshot = { ts: read.ts, total_lag: total, by_topic: byTopic, produce_rate: null, consume_rate: null, commits: null }
    const dt = read.ts - prevTs
    if (prev && dt > 0 && dt <= maxGapMs) {
      const topics: Record<string, { produced: number; consumed: number; commits: number }> = {}
      for (const p of read.partitions) {
        const before = prev.get(partKey(p.topic, p.partition))
        if (!before) continue
        const t = (topics[p.topic] ??= { produced: 0, consumed: 0, commits: 0 })
        t.produced += Math.max(0, p.end - before.end)
        if (before.committed >= 0 && p.committed > before.committed) {
          t.consumed += p.committed - before.committed
          t.commits++
        }
      }
      const names = Object.keys(topics)
      if (names.length) {
        const secs = dt / 1000
        const rates: Record<string, TopicRate> = {}
        let produced = 0
        let consumed = 0
        let commits = 0
        for (const name of names) {
          const t = topics[name]
          rates[name] = { produce_rate: t.produced / secs, consume_rate: t.consumed / secs, commits: t.commits }
          produced += t.produced
          consumed += t.consumed
          commits += t.commits
        }
        snap.produce_rate = produced / secs
        snap.consume_rate = consumed / secs
        snap.commits = commits
        snap.topic_rates = rates
      }
    }
    out.push(snap)
    prev = cur
    prevTs = read.ts
  }
  return out
}

// Signed backlog change, e.g. "+1.2K/s".
export function fmtSignedRate(v: number) {
  if (Math.abs(v) < 0.1) return '±0/s'
  return `${v > 0 ? '+' : '−'}${fmtRate(Math.abs(v))}`
}

export function fmtRate(v: number) {
  if (v === 0) return '0/s'
  if (v > 0 && v < 0.1) return '<0.1/s'
  return `${fmtCount(v, v < 10 ? 1 : 0)}/s`
}

export function fmtCount(v: number, digits = 0) {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return v.toFixed(digits)
}

// An estimate, so whole minutes once it's over a minute.
export function fmtEta(seconds: number) {
  return fmtDuration(seconds < 60 ? seconds : Math.ceil(seconds / 60) * 60)
}

export function fmtDuration(seconds: number) {
  if (seconds < 60) return `${Math.ceil(seconds)}s`
  if (seconds < 600) {
    const whole = Math.round(seconds)
    const m = Math.floor(whole / 60)
    const sec = whole % 60
    return sec ? `${m}m ${sec}s` : `${m}m`
  }
  if (seconds < 3600) return `${Math.ceil(seconds / 60)}m`
  if (seconds >= 48 * 3600) return `${Math.round(seconds / 86_400)}d`
  const h = Math.floor(seconds / 3600)
  const m = Math.round((seconds % 3600) / 60)
  return m ? `${h}h ${m}m` : `${h}h`
}

export interface ChartRow {
  ts: number
  total_lag: number | null
  produce_rate: number | null
  consume_rate: number | null
  // Nested so a topic name can't collide with the fields above.
  topics: Record<string, number>
}

export const CHART_SMOOTHING_MS = 15_000

// Trailing average, so commits that land just either side of a sample don't
// show as a drop to zero followed by a spike.
function smoothed(snapshots: LagSnapshot[], i: number, pick: (s: LagSnapshot) => number | null) {
  const end = snapshots[i].ts
  let sum = 0
  let ms = 0
  for (let j = i; j > 0 && snapshots[j].ts > end - CHART_SMOOTHING_MS; j--) {
    const v = pick(snapshots[j])
    if (v === null) break
    const dt = snapshots[j].ts - snapshots[j - 1].ts
    sum += v * dt
    ms += dt
  }
  return ms ? sum / ms : pick(snapshots[i])
}

// Rows for both charts. A null row inside each gap breaks the lines instead of
// drawing a straight line across time nobody sampled.
export function chartRows(snapshots: LagSnapshot[], topics: string[], intervalMs: number) {
  const rows: ChartRow[] = []
  const gaps: { from: number; to: number }[] = []
  let prev: LagSnapshot | undefined
  for (const [i, s] of snapshots.entries()) {
    if (prev && s.ts - prev.ts > 3 * intervalMs) {
      gaps.push({ from: prev.ts, to: s.ts })
      rows.push({ ts: prev.ts + 1, total_lag: null, produce_rate: null, consume_rate: null, topics: {} })
    }
    const row: ChartRow = {
      ts: s.ts,
      total_lag: s.total_lag,
      produce_rate: s.produce_rate === null ? null : smoothed(snapshots, i, (x) => x.produce_rate),
      consume_rate: s.consume_rate === null ? null : smoothed(snapshots, i, (x) => x.consume_rate),
      topics: Object.fromEntries(topics.map((t) => [t, s.by_topic[t] ?? 0])),
    }
    rows.push(row)
    prev = s
  }
  return { rows, gaps }
}
