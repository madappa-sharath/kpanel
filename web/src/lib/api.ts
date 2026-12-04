import type { VersionInfo } from '#/types/version'
import type { Cluster, SessionStatus, AWSContext, MSKCluster, AddClusterRequest, UpdateClusterRequest } from '#/types/cluster'
import type { MetricsResponse } from '#/types/metrics'
import type {
  Topic,
  TopicDetail,
  Message,
  PeekRequest,
  CreateTopicRequest,
  ProduceMessageRequest,
  ProduceMessageResponse,
  UpdateTopicPartitionsRequest,
  SearchRequest,
  SearchResponse,
} from '#/types/topic'
import type {
  ConsumerGroup,
  GroupDetail,
  GroupRead,
  RecordTimestamp,
  Tracking,
  TrackingSummary,
  ResetOffsetsRequest,
  ResetOffsetsResult,
  TopicContext,
} from '#/types/consumer'
import type { Broker, ClusterStatus, ClusterOverview } from '#/types/broker'
import type { AclBinding, AclResultsResponse } from '#/types/acl'

const BASE = '/api'

/** An error response from the API. `code` is set when the server classifies the failure. */
export class ApiError extends Error {
  status: number
  code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

const DEFAULT_TIMEOUT_MS = 15_000

async function request<T>(path: string, init?: RequestInit, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(`${BASE}${path}`, {
      headers: { 'Content-Type': 'application/json', ...init?.headers },
      ...init,
      signal: init?.signal ?? controller.signal,
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({ error: res.statusText }))) as { error?: string; code?: string }
      throw new ApiError(body.error ?? res.statusText, res.status, body.code)
    }
    const text = await res.text()
    return (text ? JSON.parse(text) : undefined) as T
  } finally {
    clearTimeout(timeout)
  }
}

// A scan may legitimately run for a while, and the server has its own deadline
// (searchTimeout / largeSearchTimeout in server/internal/api/topics.go). Stay
// clear of it so a slow scan returns partial results instead of being aborted
// here, which would surface as a bare AbortError.
function searchTimeoutMs(scanLimit?: number): number {
  return (scanLimit ?? 0) > 10_000 ? 195_000 : 75_000
}

export const api = {
  health: {
    get: () => request<{ status: string }>('/health'),
  },

  connections: {
    list: () => request<Cluster[]>('/connections'),
    add: (body: AddClusterRequest) =>
      request<Cluster>('/connections', { method: 'POST', body: JSON.stringify(body) }),
    update: (id: string, body: UpdateClusterRequest) =>
      request<Cluster>(`/connections/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
    delete: (id: string) =>
      request<void>(`/connections/${id}`, { method: 'DELETE' }),
    session: (id: string) =>
      request<SessionStatus>(`/connections/${id}/session`),
    status: (id: string) =>
      request<ClusterStatus>(`/connections/${id}/status`),
    overview: (id: string) =>
      request<ClusterOverview>(`/connections/${id}/overview`),
  },

  topics: {
    list: (clusterId: string) =>
      request<Topic[]>(`/connections/${clusterId}/topics`),
    create: (clusterId: string, body: CreateTopicRequest) =>
      request<{ ok: boolean }>(`/connections/${clusterId}/topics`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    get: (clusterId: string, name: string) =>
      request<TopicDetail>(`/connections/${clusterId}/topics/${encodeURIComponent(name)}`),
    delete: (clusterId: string, name: string) =>
      request<{ ok: boolean }>(`/connections/${clusterId}/topics/${encodeURIComponent(name)}`, {
        method: 'DELETE',
      }),
    peek: (clusterId: string, name: string, opts: PeekRequest) =>
      request<Message[]>(`/connections/${clusterId}/topics/${encodeURIComponent(name)}/peek`, {
        method: 'POST',
        body: JSON.stringify(opts),
      }),
    produce: (clusterId: string, name: string, body: ProduceMessageRequest) =>
      request<ProduceMessageResponse>(`/connections/${clusterId}/topics/${encodeURIComponent(name)}/produce`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    updateConfig: (clusterId: string, name: string, configs: Record<string, string>) =>
      request<{ ok: boolean }>(`/connections/${clusterId}/topics/${encodeURIComponent(name)}/config`, {
        method: 'PUT',
        body: JSON.stringify({ configs }),
      }),
    updatePartitions: (clusterId: string, name: string, body: UpdateTopicPartitionsRequest) =>
      request<{ ok: boolean }>(`/connections/${clusterId}/topics/${encodeURIComponent(name)}/partitions`, {
        method: 'PUT',
        body: JSON.stringify(body),
      }),
    search: (clusterId: string, name: string, opts: SearchRequest) =>
      request<SearchResponse>(
        `/connections/${clusterId}/topics/${encodeURIComponent(name)}/search`,
        { method: 'POST', body: JSON.stringify(opts) },
        searchTimeoutMs(opts.scan_limit),
      ),
  },

  groups: {
    list: (clusterId: string) =>
      request<ConsumerGroup[]>(`/connections/${clusterId}/groups`),
    get: (clusterId: string, groupId: string) =>
      request<GroupDetail>(`/connections/${clusterId}/groups/${encodeURIComponent(groupId)}`),
    lag: (clusterId: string, groupId: string) =>
      request<GroupRead>(`/connections/${clusterId}/groups/${encodeURIComponent(groupId)}/lag`),
    lagContext: (clusterId: string, groupId: string, topics: string[]) =>
      request<TopicContext[]>(
        `/connections/${clusterId}/groups/${encodeURIComponent(groupId)}/lag/context?` +
          new URLSearchParams(topics.map((t) => ['topic', t])).toString(),
      ),
    lagTimestamps: (clusterId: string, groupId: string, partitions: { topic: string; partition: number; offset: number }[]) =>
      request<RecordTimestamp[]>(`/connections/${clusterId}/groups/${encodeURIComponent(groupId)}/lag/timestamps`, {
        method: 'POST',
        body: JSON.stringify({ partitions }),
      }),
    tracking: (clusterId: string, groupId: string) =>
      request<Tracking | null>(`/connections/${clusterId}/groups/${encodeURIComponent(groupId)}/tracking`),
    startTracking: (clusterId: string, groupId: string, durationMs: number) =>
      request<Tracking>(`/connections/${clusterId}/groups/${encodeURIComponent(groupId)}/tracking`, {
        method: 'POST',
        body: JSON.stringify({ duration_ms: durationMs }),
      }),
    stopTracking: (clusterId: string, groupId: string) =>
      request<Tracking>(`/connections/${clusterId}/groups/${encodeURIComponent(groupId)}/tracking/stop`, {
        method: 'POST',
      }),
    discardTracking: (clusterId: string, groupId: string) =>
      request<void>(`/connections/${clusterId}/groups/${encodeURIComponent(groupId)}/tracking`, {
        method: 'DELETE',
      }),
    resetOffsets: (clusterId: string, groupId: string, body: ResetOffsetsRequest) =>
      request<ResetOffsetsResult>(`/connections/${clusterId}/groups/${encodeURIComponent(groupId)}/reset-offsets`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },

  tracked: {
    list: () => request<TrackingSummary[]>('/tracking'),
  },

  acls: {
    list: (clusterId: string) =>
      request<AclBinding[]>(`/connections/${clusterId}/acls`),
    create: (clusterId: string, bindings: AclBinding[]) =>
      request<AclResultsResponse>(`/connections/${clusterId}/acls`, {
        method: 'POST',
        body: JSON.stringify({ bindings }),
      }),
    delete: (clusterId: string, bindings: AclBinding[]) =>
      request<AclResultsResponse>(`/connections/${clusterId}/acls/delete`, {
        method: 'POST',
        body: JSON.stringify({ bindings }),
      }),
  },

  brokers: {
    list: (clusterId: string) =>
      request<Broker[]>(`/connections/${clusterId}/brokers`),
  },

  aws: {
    context: (profile?: string) => {
      const qs = profile ? `?profile=${encodeURIComponent(profile)}` : ''
      return request<AWSContext>(`/aws/context${qs}`)
    },
    profiles: () => request<{ profiles: string[] }>('/aws/profiles'),
  },

  msk: {
    discover: (region?: string, profile?: string) => {
      const params = new URLSearchParams()
      if (region) params.set('region', region)
      if (profile) params.set('profile', profile)
      const qs = params.toString()
      return request<MSKCluster[]>(`/msk/clusters${qs ? `?${qs}` : ''}`)
    },
    import: (arn: string, access: 'private' | 'public' = 'private', profile?: string) => {
      const params = new URLSearchParams({ access })
      if (profile) params.set('profile', profile)
      return request<Cluster>(
        `/msk/clusters/${encodeURIComponent(arn)}/import?${params.toString()}`,
        { method: 'POST' },
      )
    },
  },

  metrics: {
    get: (clusterId: string, params: Record<string, string>) =>
      request<MetricsResponse>(
        `/connections/${encodeURIComponent(clusterId)}/metrics?${new URLSearchParams(params)}`,
      ),
  },

  version: {
    get: () => request<VersionInfo>('/version'),
  },
} as const
