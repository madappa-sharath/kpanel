export interface ConsumerGroup {
  id: string
  state: 'Stable' | 'Empty' | 'PreparingRebalance' | 'CompletingRebalance' | 'Dead' | string
  members: number
  topics: string[]
  total_lag: number
  coordinator_id: number
  protocol_type: string
}

export interface PartitionAssignment {
  topic: string
  partitions: number[]
}

export interface GroupMember {
  id: string
  client_id: string
  host: string
  assignments: PartitionAssignment[]
  member_lag: number
}

export interface GroupOffset {
  topic: string
  partition: number
  committed_offset: number
  log_end_offset: number
  lag: number
  member_id?: string
}

export interface GroupDetail {
  id: string
  state: string
  protocol: string
  protocol_type: string
  coordinator_id: number
  members: GroupMember[]
  offsets: GroupOffset[]
}

export interface LagSnapshot {
  ts: number
  total_lag: number
  by_topic: Record<string, number>
  produce_rate: number | null
  consume_rate: number | null
  commits: number | null
  topic_rates?: Record<string, TopicRate>
}

export interface TopicRate {
  produce_rate: number
  consume_rate: number
  commits: number
}

// One read of the group's offsets. Committed is -1 and lag null where the
// group has no commit yet.
export interface LivePartition {
  topic: string
  partition: number
  committed: number
  start: number
  end: number
  lag: number | null
  member_id?: string
  client_id?: string
}

export interface LiveMember {
  id: string
  client_id: string
  host: string
}

export interface GroupRead {
  ts: number
  state: string
  members: LiveMember[]
  partitions: LivePartition[]
}

export interface IncomingWindow {
  window_ms: number
  messages: number
  // Retention removed records that may fall inside the window.
  at_least: boolean
}

export interface TopicContext {
  topic: string
  compacted: boolean
  timestamp_type: 'CreateTime' | 'LogAppendTime' | string
  incoming: IncomingWindow[]
  error?: string
}

export interface RecordTimestamp {
  topic: string
  partition: number
  offset: number
  record_offset: number
  timestamp: number | null
  reason?: 'out_of_range' | 'not_authorized' | 'no_record' | 'error'
  error?: string
}

export interface LagEvent {
  ts: number
  kind: 'members' | 'state' | 'reset'
  detail: string
}

export interface Tracking {
  connection_id: string
  group_id: string
  interval_ms: number
  started_at: number
  ends_at: number
  stopped_at: number | null
  last_error?: string
  snapshots: LagSnapshot[]
  events: LagEvent[]
}

export interface TrackingSummary {
  connection_id: string
  group_id: string
  started_at: number
  ends_at: number
  stopped_at: number | null
  samples: number
}

export interface ResetOffsetsDiff {
  topic: string
  partition: number
  old_offset: number
  new_offset: number
  delta: number
}

export interface ResetOffsetsResult {
  active_members: number
  dry_run: boolean
  diff: ResetOffsetsDiff[]
}

export interface ResetOffsetsRequest {
  scope: 'all' | 'topic'
  topic?: string
  strategy: 'earliest' | 'latest' | 'timestamp' | 'offset'
  timestamp_ms?: number
  offset?: number
  dry_run: boolean
  force: boolean
}
