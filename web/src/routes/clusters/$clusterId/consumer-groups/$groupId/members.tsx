import { useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@ui-sdk/react/collapsible'
import { ChevronDown, Cpu, Users } from 'lucide-react'
import { EmptyState } from '#/components/shared/EmptyState'
import { Page } from '#/components/shared/PageHeader'
import { SearchField } from '#/components/shared/SearchField'
import { TableSkeleton } from '#/components/shared/TableSkeleton'
import { ErrorBanner } from '#/components/ui/error-banner'
import { useConsumerGroup } from '#/hooks/useConsumerGroups'
import { focusRing } from '#/components/sdk/styles'
import { cn, formatNumber, pluralize } from '#/lib/utils'
import type { GroupDetail, GroupMember } from '#/types/consumer'

export interface GroupMembersViewProps {
  clusterId: string
  group?: GroupDetail
  isLoading?: boolean
  error?: Error | null
}

function AssignmentChips({ clusterId, member }: { clusterId: string; member: GroupMember }) {
  return member.assignments.map((a) => (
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
      <span className="text-muted-foreground">[{a.partitions.join(',')}]</span>
    </Link>
  ))
}

/** Topic chips inline for one or two topics; a collapsible summary beyond that. */
function MemberAssignments({ clusterId, member }: { clusterId: string; member: GroupMember }) {
  if (member.assignments.length === 0) {
    return <span className="text-xs text-muted-foreground">No partitions</span>
  }

  if (member.assignments.length <= 2) {
    return (
      <div className="flex flex-wrap gap-1.5">
        <AssignmentChips clusterId={clusterId} member={member} />
      </div>
    )
  }

  const totalPartitions = member.assignments.reduce((sum, a) => sum + a.partitions.length, 0)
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
          <AssignmentChips clusterId={clusterId} member={member} />
        </div>
      </CollapsiblePanel>
    </Collapsible>
  )
}

function MemberRow({ clusterId, member }: { clusterId: string; member: GroupMember }) {
  return (
    <tr className="align-top hover:bg-muted/25">
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
          <Cpu className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span>{member.client_id || member.id}</span>
        </div>
        {member.client_id && member.id !== member.client_id && (
          <span className="mt-0.5 block max-w-64 truncate font-mono text-[11px] text-muted-foreground">
            {member.id}
          </span>
        )}
      </td>
      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{member.host}</td>
      <td className="px-4 py-3">
        <MemberAssignments clusterId={clusterId} member={member} />
      </td>
      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
        <span className={member.member_lag > 0 ? 'text-foreground' : 'text-muted-foreground'}>
          {formatNumber(member.member_lag)}
        </span>
      </td>
    </tr>
  )
}

/** Matches client id, host, member id, or an assigned topic. */
function matchesSearch(member: GroupMember, query: string) {
  return [member.client_id, member.host, member.id, ...member.assignments.map((a) => a.topic)].some(
    (text) => text.toLowerCase().includes(query),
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
    const query = search.trim().toLowerCase()
    return (group?.members ?? [])
      .filter((m) => !query || matchesSearch(m, query))
      .sort((a, b) => b.member_lag - a.member_lag || a.client_id.localeCompare(b.client_id))
  }, [group, search])

  if (isLoading) {
    return (
      <Page spacing="tab">
        <TableSkeleton rows={3} cells={['h-4 w-44', 'h-4 w-32', 'h-4 w-20']} />
      </Page>
    )
  }
  if (error) {
    return (
      <Page spacing="tab">
        <ErrorBanner>{error.message}</ErrorBanner>
      </Page>
    )
  }

  if (!group) return null

  return (
    <Page spacing="tab">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          {members.length} of {group.members.length} active{' '}
          {pluralize(group.members.length, 'member')}
        </p>
        {group.members.length > 0 && (
          <SearchField
            label="Search group members"
            clearLabel="Clear member search"
            placeholder="Filter by client, host, or topic…"
            value={search}
            onValueChange={setSearch}
            className="w-64"
          />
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
                {members.map((member) => (
                  <MemberRow key={member.id} clusterId={clusterId} member={member} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Page>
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
