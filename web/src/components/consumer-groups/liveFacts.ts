import type { GroupRead, LivePartition, RecordTimestamp, TopicContext } from '#/types/consumer'

// The server looks up at most this many partitions per request.
export const MAX_TIMESTAMP_LOOKUPS = 64

export interface OffsetRef {
  topic: string
  partition: number
  offset: number
}

// The first unprocessed offset still in the log: the committed offset, or
// the log start when retention removed records the group never read.
export function firstUnread(p: LivePartition) {
  return Math.max(p.committed, p.start)
}

// Partitions with a backlog, most lagging first, so the lookup cap drops the
// least interesting ones.
export function timestampRefs(read: GroupRead, cap = MAX_TIMESTAMP_LOOKUPS): OffsetRef[] {
  return read.partitions
    .filter((p) => p.lag !== null && p.lag > 0 && firstUnread(p) < p.end)
    .sort((a, b) => (b.lag ?? 0) - (a.lag ?? 0) || a.topic.localeCompare(b.topic) || a.partition - b.partition)
    .slice(0, cap)
    .map((p) => ({ topic: p.topic, partition: p.partition, offset: firstUnread(p) }))
}

export interface Oldest {
  // Age of the oldest unprocessed message, at the time it was looked up.
  ageMs: number | null
  // Timestamp of that message.
  ts: number | null
  // Some lagging partitions weren't looked up or failed: the age is a lower bound.
  partial: boolean
  notAuthorized: boolean
}

const keyOf = (topic: string, partition: number) => `${topic}\u0000${partition}`

export interface OldestFacts {
  byPartition: Map<string, Oldest>
  byTopic: Map<string, Oldest>
  group: Oldest | null
}

export function partitionKey(topic: string, partition: number) {
  return keyOf(topic, partition)
}

// Ages from record timestamps looked up at checkedAt. A lookup only counts
// while the partition's first unread offset still matches it; once the
// consumer moves on, the next lookup replaces it.
export function oldestFacts(read: GroupRead, stamps: RecordTimestamp[], checkedAt: number): OldestFacts {
  const found = new Map<string, RecordTimestamp>()
  for (const s of stamps) found.set(keyOf(s.topic, s.partition), s)

  const byPartition = new Map<string, Oldest>()
  const byTopic = new Map<string, Oldest>()
  let group: Oldest | null = null
  const merge = (into: Oldest | null | undefined, o: Oldest): Oldest => {
    if (!into) return { ...o }
    const older = o.ts !== null && (into.ts === null || o.ts < into.ts)
    return {
      ageMs: older ? o.ageMs : into.ageMs,
      ts: older ? o.ts : into.ts,
      partial: into.partial || o.partial,
      notAuthorized: into.notAuthorized || o.notAuthorized,
    }
  }
  for (const p of read.partitions) {
    if (p.lag === null || p.lag <= 0) continue
    const s = found.get(keyOf(p.topic, p.partition))
    const current = s && s.offset === firstUnread(p)
    const o: Oldest =
      current && s.timestamp !== null
        ? { ageMs: Math.max(0, checkedAt - s.timestamp), ts: s.timestamp, partial: false, notAuthorized: false }
        : { ageMs: null, ts: null, partial: true, notAuthorized: !!current && s.reason === 'not_authorized' }
    byPartition.set(keyOf(p.topic, p.partition), o)
    byTopic.set(p.topic, merge(byTopic.get(p.topic), o))
    group = merge(group, o)
  }
  return { byPartition, byTopic, group }
}

export type FlagKind = 'no-members' | 'unowned' | 'deleted-unread' | 'no-commit'

export interface Flag {
  kind: FlagKind
  // Facts that mean messages can't be processed, or were lost.
  severe: boolean
  title: string
  detail: string
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

// Statements that hold from one read, without knowing what's normal for
// the group.
export function groupFlags(read: GroupRead, contexts: TopicContext[] = []): Flag[] {
  const compacted = new Set(contexts.filter((c) => c.compacted).map((c) => c.topic))
  const lagging = read.partitions.filter((p) => (p.lag ?? 0) > 0)
  const flags: Flag[] = []

  if (read.members.length === 0 && lagging.length > 0) {
    flags.push({
      kind: 'no-members',
      severe: true,
      title: 'No members',
      detail: `Nothing is reading. ${plural(lagging.length, 'partition')} have messages waiting.`,
    })
  } else {
    const unowned = lagging.filter((p) => !p.member_id)
    if (unowned.length > 0) {
      flags.push({
        kind: 'unowned',
        severe: true,
        title: `${plural(unowned.length, 'partition')} with lag and no member`,
        detail: `No member is assigned ${[...new Set(unowned.map((p) => p.topic))].join(', ')}.`,
      })
    }
  }

  const deleted = read.partitions.filter((p) => p.committed >= 0 && p.committed < p.start && !compacted.has(p.topic))
  if (deleted.length > 0) {
    const lost = deleted.reduce((a, p) => a + (p.start - p.committed), 0)
    flags.push({
      kind: 'deleted-unread',
      severe: true,
      title: 'Messages deleted before they were read',
      detail: `On ${plural(deleted.length, 'partition')} the committed offset is below the log start: retention removed ${lost.toLocaleString()} messages this group never read.`,
    })
  }

  const noCommit = read.partitions.filter((p) => p.committed < 0)
  if (noCommit.length > 0) {
    flags.push({
      kind: 'no-commit',
      severe: false,
      title: `${plural(noCommit.length, 'assigned partition')} without a commit`,
      detail: 'Not counted in lag. Where the group starts on them depends on its auto.offset.reset setting.',
    })
  }
  return flags
}

// Average rate over a Kafka-recorded window, in messages per second.
export function windowRate(messages: number, windowMs: number) {
  return messages / (windowMs / 1000)
}
