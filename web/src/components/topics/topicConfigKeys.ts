/** Keys most people look for first; their rows are tinted. */
export const HIGHLIGHTED_KEYS = new Set([
  'cleanup.policy',
  'retention.ms',
  'retention.bytes',
  'min.insync.replicas',
  'compression.type',
  'max.message.bytes',
])

export const CONFIG_DESCRIPTIONS: Record<string, string> = {
  'retention.ms': 'How long messages are retained. -1 = unlimited.',
  'retention.bytes': 'Max size of a partition before oldest segments are deleted. -1 = unlimited.',
  'cleanup.policy': 'delete: remove old segments. compact: keep latest value per key.',
  'min.insync.replicas': 'Minimum ISR count required for a produce with acks=all to succeed.',
  'max.message.bytes': 'Maximum size of a single message batch in bytes.',
  'compression.type': 'Compression codec: none, gzip, snappy, lz4, zstd, producer.',
  'segment.bytes': 'Size of a single log segment file.',
  'segment.ms': 'Time before a new log segment is rolled even if not full.',
  'message.timestamp.type': 'CreateTime or LogAppendTime.',
  'unclean.leader.election.enable': 'Allow out-of-sync replicas to become leader.',
  'delete.retention.ms': 'For compacted topics: how long delete tombstones are retained.',
  'min.compaction.lag.ms': 'Minimum time a message remains uncompacted.',
  'max.compaction.lag.ms': 'Maximum time a message can remain uncompacted.',
  preallocate: 'Whether to preallocate log segment files.',
  'flush.messages': 'Force fsync after N messages.',
}
