import { useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/react/collapsible'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'
import {
  ChevronDown,
  Cpu,
  Search,
  Users,
  X,
} from 'lucide-react'
import { useConsumerGroup } from '../../../../../hooks/useConsumerGroups'
import { EmptyState } from '../../../../../components/shared/EmptyState'
import { Skeleton } from '#/components/ui/skeleton'
import {
  focusRing,
  sdkInputClass,
  sdkInputGroupClass,
} from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'
import type { GroupDetail, GroupMember } from '../../../../../types/consumer'

export interface GroupMembersViewProps {
  clusterId: string
  group?: GroupDetail
  isLoading?: boolean
  error?: Error | null
}

function MemberAssignments({
  clusterId,
  member,
}: {
  clusterId: string
  member: GroupMember
}) {
  const totalPartitions = member.assignments.reduce(
    (sum, a) => sum + a.partitions.length,
    0,
  )

  if (member.assignments.length === 0) {
    return <span className="text-xs text-muted-foreground">No partitions</span>
  }

  if (member.assignments.length <= 2) {
    return (
      <div className="flex flex-wrap gap-1.5">
        {member.assignments.map((a) => (
          <Link
            key={a.topic}
            to="/clusters/$clusterId/topics/$topicName"
            params={{ clusterId, topicName: a.topic }}
            className={cn(
              'inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 font-mono text-xs text-foreground no-underline hover:bg-muted',
              focusRing,
            )}
          >
            <span className="max-w-48 truncate">{a.topic}</span>
            <span className="text-muted-foreground">
              [{a.partitions.join(',')}]
            </span>
          </Link>
        ))}
      </div>
    )
  }

  return (
    <Collapsible>
      <CollapsibleTrigger
        aria-label={`Toggle assignments for ${member.client_id || member.id}`}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted cursor-pointer',
          focusRing,
        )}
      >
        {(state) => (
          <>
            <ChevronDown
              className={cn(
                'size-3.5 text-muted-foreground transition-transform duration-150',
                !state.open && '-rotate-90',
              )}
              aria-hidden="true"
            />
            {member.assignments.length} topics ({totalPartitions} partitions)
          </>
        )}
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {member.assignments.map((a) => (
            <Link
              key={a.topic}
              to="/clusters/$clusterId/topics/$topicName"
              params={{ clusterId, topicName: a.topic }}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 font-mono text-xs text-foreground no-underline hover:bg-muted',
                focusRing,
              )}
            >
              <span className="max-w-48 truncate">{a.topic}</span>
              <span className="text-muted-foreground">
                [{a.partitions.join(',')}]
              </span>
            </Link>
          ))}
        </div>
      </CollapsiblePanel>
    </Collapsible>
  )
}

export function GroupMembersView({
  clusterId,
  group,
  isLoading = false,
  error = null,
}: GroupMembersViewProps) {
  const [search, setSearch] = useState('')

  const members = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = [...(group?.members ?? [])].sort(
      (a, b) => b.member_lag - a.member_lag || a.client_id.localeCompare(b.client_id),
    )
    if (!q) return list
    return list.filter(
      (m) =>
        m.client_id.toLowerCase().includes(q) ||
        m.host.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.assignments.some((a) => a.topic.toLowerCase().includes(q)),
    )
  }, [group, search])

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className={cn(
                'flex items-center justify-between gap-4 px-4 py-3.5',
                i < 2 && 'border-b border-border',
              )}
            >
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-4 w-20" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto w-full max-w-7xl p-6">
        <div
          role="alert"
          className="rounded-lg border border-destructive/35 bg-destructive/10 px-4 py-3 text-sm text-destructive"
        >
          {error.message}
        </div>
      </div>
    )
  }

  if (!group) return null

  return (
    <div className="mx-auto w-full max-w-7xl p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {members.length} of {group.members.length} active member
          {group.members.length === 1 ? '' : 's'}
        </p>
        {group.members.length > 0 && (
          <InputGroup className={cn(sdkInputGroupClass, 'w-64')}>
            <Search
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search group members"
              placeholder="Filter by client, host, or topic…"
              value={search}
              onValueChange={setSearch}
              className={sdkInputClass}
            />
            <InputClear
              aria-label="Clear member search"
              className={cn(
                'inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer',
                focusRing,
              )}
            >
              <X className="size-3" aria-hidden="true" />
            </InputClear>
          </InputGroup>
        )}
      </div>

      {members.length === 0 ? (
        <EmptyState
          icon={<Users size={32} />}
          title={
            group.members.length === 0
              ? 'No active members'
              : 'No matching members'
          }
          description={
            group.members.length === 0
              ? 'This consumer group has no active consumers connected.'
              : 'Try a different client ID, host, or topic filter.'
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="px-4 py-2.5">Client ID</th>
                  <th className="px-4 py-2.5">Host</th>
                  <th className="px-4 py-2.5">Assigned Partitions</th>
                  <th className="px-4 py-2.5 text-right">Member Lag</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {members.map((m) => (
                  <tr key={m.id} className="align-top hover:bg-muted/25">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
                        <Cpu
                          className="size-3.5 shrink-0 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <span>{m.client_id || m.id}</span>
                      </div>
                      {m.client_id && m.id !== m.client_id && (
                        <span className="mt-0.5 block max-w-64 truncate font-mono text-[11px] text-muted-foreground">
                          {m.id}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {m.host}
                    </td>
                    <td className="px-4 py-3">
                      <MemberAssignments clusterId={clusterId} member={m} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                      <span
                        className={cn(
                          m.member_lag > 0
                            ? 'text-foreground'
                            : 'text-muted-foreground',
                        )}
                      >
                        {formatNumber(m.member_lag)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

export function GroupMembersPage() {
  const { clusterId, groupId } = useParams({ strict: false }) as {
    clusterId: string
    groupId: string
  }
  const { data: group, isLoading, error } = useConsumerGroup(clusterId, groupId)

  return (
    <GroupMembersView
      clusterId={clusterId}
      group={group}
      isLoading={isLoading}
      error={error as Error | null}
    />
  )
}
