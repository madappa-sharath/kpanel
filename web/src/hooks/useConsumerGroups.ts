import { useRef } from 'react'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { timestampRefs } from '#/components/consumer-groups/liveFacts'
import { api } from '#/lib/api'
import { queryKeys } from '#/lib/queryKeys'
import type { GroupDetail, GroupRead, Tracking, ResetOffsetsRequest } from '#/types/consumer'

export function useConsumerGroups(clusterId: string) {
  return useQuery({
    queryKey: queryKeys.groups.all(clusterId),
    queryFn: () => api.groups.list(clusterId),
    enabled: !!clusterId,
  })
}

export function useConsumerGroup(clusterId: string, groupId: string) {
  return useQuery({
    queryKey: queryKeys.groups.detail(clusterId, groupId),
    queryFn: () => api.groups.get(clusterId, groupId),
    enabled: !!clusterId && !!groupId,
  })
}

// Keep at most this many reads in the browser: an hour at the live interval.
const MAX_LIVE_READS = 720
export const LIVE_INTERVAL_MS = 5_000

const memberIds = (read: GroupRead) => read.members.map((m) => m.id).sort().join(',')

function withLiveOffsets(detail: GroupDetail, read: GroupRead): GroupDetail {
  const live = new Map(read.partitions.map((p) => [`${p.topic}\u0000${p.partition}`, p]))
  return {
    ...detail,
    offsets: detail.offsets.map((o) => {
      const p = live.get(`${o.topic}\u0000${o.partition}`)
      return p && p.lag !== null ? { ...o, committed_offset: p.committed, log_end_offset: p.end, lag: p.lag } : o
    }),
  }
}

/**
 * Reads the group's offsets every 5 s while the page is open and visible, and
 * keeps the reads in the query cache so rates can be measured between them.
 * The server keeps nothing; leaving the page drops the reads.
 */
export function useLiveLag(clusterId: string, groupId: string) {
  const queryClient = useQueryClient()
  const key = queryKeys.groups.live(clusterId, groupId)
  return useQuery({
    queryKey: key,
    queryFn: async () => {
      const read = await api.groups.lag(clusterId, groupId)
      // Keep the header's offsets in step with the live read.
      queryClient.setQueryData<GroupDetail>(queryKeys.groups.detail(clusterId, groupId), (detail) =>
        detail && withLiveOffsets(detail, read),
      )
      const prev = queryClient.getQueryData<GroupRead[]>(key) ?? []
      const last = prev[prev.length - 1]
      if (last && memberIds(last) !== memberIds(read)) {
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(clusterId, groupId), exact: true })
      }
      return [...prev, read].slice(-MAX_LIVE_READS)
    },
    enabled: !!clusterId && !!groupId,
    // A second read soon after opening, so rates show without a long wait.
    refetchInterval: (query) => ((query.state.data?.length ?? 0) < 2 ? 2_000 : LIVE_INTERVAL_MS),
    gcTime: 0,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
}

/** What Kafka records about the topics: produced messages per window, cleanup policy, timestamp type. */
export function useTopicsContext(clusterId: string, groupId: string, topics: string[]) {
  return useQuery({
    queryKey: queryKeys.groups.lagContext(clusterId, groupId, topics),
    queryFn: () => api.groups.lagContext(clusterId, groupId, topics),
    enabled: !!clusterId && !!groupId && topics.length > 0,
    refetchInterval: 60_000,
    placeholderData: keepPreviousData,
  })
}

/**
 * Timestamps of the oldest unprocessed message on the most lagging
 * partitions, looked up every 15 s from the latest read.
 */
export function useOldestMessages(clusterId: string, groupId: string, latest: GroupRead | undefined) {
  const latestRef = useRef(latest)
  latestRef.current = latest
  return useQuery({
    queryKey: queryKeys.groups.lagTimestamps(clusterId, groupId, ''),
    queryFn: async () => {
      const read = latestRef.current!
      const refs = timestampRefs(read)
      const stamps = refs.length ? await api.groups.lagTimestamps(clusterId, groupId, refs) : []
      return { read, stamps, checkedAt: Date.now() }
    },
    enabled: !!latest,
    refetchInterval: 15_000,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  })
}

export function useTracking(clusterId: string, groupId: string) {
  return useQuery({
    queryKey: queryKeys.groups.tracking(clusterId, groupId),
    queryFn: () => api.groups.tracking(clusterId, groupId),
    enabled: !!clusterId && !!groupId,
    refetchInterval: (query) => (query.state.data && query.state.data.stopped_at === null ? query.state.data.interval_ms : false),
  })
}

export function useTrackingActions(clusterId: string, groupId: string) {
  const queryClient = useQueryClient()
  const key = queryKeys.groups.tracking(clusterId, groupId)
  const settle = (data: Tracking | null | undefined) => {
    queryClient.setQueryData(key, data ?? null)
    queryClient.invalidateQueries({ queryKey: queryKeys.tracked.all() })
  }
  return {
    start: useMutation({
      mutationFn: (durationMs: number) => api.groups.startTracking(clusterId, groupId, durationMs),
      onSuccess: settle,
    }),
    stop: useMutation({
      mutationFn: () => api.groups.stopTracking(clusterId, groupId),
      onSuccess: settle,
    }),
    discard: useMutation({
      mutationFn: () => api.groups.discardTracking(clusterId, groupId),
      onSuccess: () => settle(null),
    }),
  }
}

/** Tracked groups across connections, for the header indicator. */
export function useTracked() {
  return useQuery({
    queryKey: queryKeys.tracked.all(),
    queryFn: () => api.tracked.list(),
    refetchInterval: (query) => (query.state.data?.some((r) => r.stopped_at === null) ? 15_000 : 60_000),
  })
}

export function useResetOffsets(clusterId: string, groupId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: ResetOffsetsRequest) =>
      api.groups.resetOffsets(clusterId, groupId, body),
    onSuccess: (_data, variables) => {
      if (!variables.dry_run) {
        // Invalidate group detail so offsets refresh after a real reset
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.detail(clusterId, groupId) })
        // Offsets jumped: drop the live reads so the jump doesn't count as processing.
        queryClient.removeQueries({ queryKey: queryKeys.groups.live(clusterId, groupId) })
        queryClient.invalidateQueries({ queryKey: queryKeys.groups.tracking(clusterId, groupId) })
      }
    },
  })
}
