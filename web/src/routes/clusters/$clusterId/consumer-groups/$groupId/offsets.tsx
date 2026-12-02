import { useMemo, useState } from 'react'
import { Link, useParams } from '@tanstack/react-router'
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from '@ui-sdk/react/accordion'
import { Button } from '@ui-sdk/react/button'
import { ArrowUpRight, ChevronDown, Layers } from 'lucide-react'
import { EmptyState } from '#/components/shared/EmptyState'
import { OptionSelect } from '#/components/shared/OptionSelect'
import { Page } from '#/components/shared/PageHeader'
import { SwitchField } from '#/components/shared/SwitchField'
import { TableSkeleton } from '#/components/shared/TableSkeleton'
import { ErrorBanner } from '#/components/ui/error-banner'
import { focusRing, sdkButtonClass } from '#/components/sdk/styles'
import { useConsumerGroup } from '#/hooks/useConsumerGroups'
import { cn, formatNumber, pluralize } from '#/lib/utils'
import type { GroupDetail, GroupOffset } from '#/types/consumer'

function LagValue({ lag }: { lag: number }) {
  return (
    <span
      className={cn(
        'font-mono text-xs tabular-nums',
        lag > 0 ? 'text-foreground' : 'text-muted-foreground',
      )}
    >
      {formatNumber(lag)}
    </span>
  )
}

interface TopicOffsets {
  topic: string
  partitions: GroupOffset[]
  totalLag: number
  maxLogEnd: number
}

interface OffsetFilters {
  topic: string
  sortByLag: boolean
  laggingOnly: boolean
}

/** Groups offsets by topic, drops topics left empty by the filters, and sorts. */
function offsetsByTopic(offsets: GroupOffset[], filters: OffsetFilters): TopicOffsets[] {
  const byTopic = new Map<string, GroupOffset[]>()
  for (const offset of offsets) {
    byTopic.set(offset.topic, [...(byTopic.get(offset.topic) ?? []), offset])
  }

  return [...byTopic.entries()]
    .filter(([topic]) => filters.topic === 'all' || topic === filters.topic)
    .map(([topic, all]) => {
      const partitions = all
        .filter((p) => !filters.laggingOnly || p.lag > 0)
        .sort((a, b) => (filters.sortByLag ? b.lag - a.lag : a.partition - b.partition))
      return {
        topic,
        partitions,
        totalLag: partitions.reduce((sum, p) => sum + p.lag, 0),
        maxLogEnd: partitions.length ? Math.max(...partitions.map((p) => p.log_end_offset)) : 0,
      }
    })
    .filter((t) => t.partitions.length > 0)
    .sort((a, b) =>
      filters.sortByLag
        ? b.totalLag - a.totalLag || a.topic.localeCompare(b.topic)
        : a.topic.localeCompare(b.topic),
    )
}

function PartitionOffsetsTable({
  partitions,
  memberLabels,
}: {
  partitions: GroupOffset[]
  memberLabels: Map<string, string>
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="border-b border-border bg-muted/15 text-left text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <th className="px-4 py-2">Partition</th>
            <th className="px-4 py-2 text-right">Committed</th>
            <th className="px-4 py-2 text-right">Log End</th>
            <th className="px-4 py-2 text-right">Lag</th>
            <th className="px-4 py-2">Assigned Member</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border font-mono tabular-nums">
          {partitions.map((o) => (
            <tr key={`${o.topic}-${o.partition}`} className="hover:bg-muted/25">
              <td className="px-4 py-2 font-medium text-foreground">#{o.partition}</td>
              <td className="px-4 py-2 text-right text-muted-foreground">
                {formatNumber(o.committed_offset)}
              </td>
              <td className="px-4 py-2 text-right text-muted-foreground">
                {formatNumber(o.log_end_offset)}
              </td>
              <td className="px-4 py-2 text-right">
                <LagValue lag={o.lag} />
              </td>
              <td className="max-w-56 truncate px-4 py-2 text-muted-foreground">
                {o.member_id ? (
                  (memberLabels.get(o.member_id) ?? o.member_id)
                ) : (
                  <span className="opacity-40">—</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TopicOffsetsItem({
  clusterId,
  offsets,
  memberLabels,
}: {
  clusterId: string
  offsets: TopicOffsets
  memberLabels: Map<string, string>
}) {
  return (
    <AccordionItem
      value={offsets.topic}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <AccordionHeader className="m-0">
        <AccordionTrigger
          className={cn(
            'grid w-full grid-cols-1 items-center gap-2 bg-muted/30 px-4 py-3 text-left transition-colors hover:bg-muted/55 cursor-pointer sm:grid-cols-[minmax(0,1.6fr)_100px_140px]',
            focusRing,
          )}
        >
          {(state) => (
            <>
              <div className="flex min-w-0 items-center gap-2">
                <ChevronDown
                  className={cn(
                    'size-4 shrink-0 text-muted-foreground transition-transform duration-150',
                    !state.open && '-rotate-90',
                  )}
                  aria-hidden="true"
                />
                <span className="truncate font-mono text-xs font-semibold text-foreground">
                  {offsets.topic}
                </span>
              </div>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {offsets.partitions.length} {pluralize(offsets.partitions.length, 'part')}
              </span>
              <div className="flex items-center justify-end gap-1.5 text-xs">
                <span className="text-muted-foreground">Lag</span>
                <LagValue lag={offsets.totalLag} />
              </div>
            </>
          )}
        </AccordionTrigger>
      </AccordionHeader>

      <AccordionPanel>
        <div className="border-t border-border">
          <div className="flex items-center justify-between border-b border-border bg-muted/20 px-4 py-1.5 text-xs">
            <span className="text-muted-foreground">
              Max log end:{' '}
              <span className="font-mono text-foreground">{formatNumber(offsets.maxLogEnd)}</span>
            </span>
            <Link
              to="/clusters/$clusterId/topics/$topicName"
              params={{ clusterId, topicName: offsets.topic }}
              className={cn(
                'inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground no-underline hover:text-foreground',
                focusRing,
              )}
            >
              Open topic
              <ArrowUpRight className="size-3" aria-hidden="true" />
            </Link>
          </div>
          <PartitionOffsetsTable partitions={offsets.partitions} memberLabels={memberLabels} />
        </div>
      </AccordionPanel>
    </AccordionItem>
  )
}

export interface GroupOffsetsViewProps {
  clusterId: string
  group?: GroupDetail
  isLoading?: boolean
  error?: Error | null
}

export function GroupOffsetsView({
  clusterId,
  group,
  isLoading = false,
  error = null,
}: GroupOffsetsViewProps) {
  const [topicFilter, setTopicFilter] = useState('all')
  const [sortByLag, setSortByLag] = useState(false)
  const [laggingOnly, setLaggingOnly] = useState(false)
  const [openTopics, setOpenTopics] = useState<string[]>([])

  const topics = useMemo(
    () => Array.from(new Set((group?.offsets ?? []).map((o) => o.topic))).sort(),
    [group],
  )
  /** Member id → client id, for the "Assigned Member" column. */
  const memberLabels = useMemo(
    () => new Map((group?.members ?? []).map((m) => [m.id, m.client_id || m.id])),
    [group],
  )
  const topicOffsets = useMemo(
    () =>
      offsetsByTopic(group?.offsets ?? [], { topic: topicFilter, sortByLag, laggingOnly }),
    [group, topicFilter, sortByLag, laggingOnly],
  )

  if (isLoading) {
    return (
      <Page spacing="tab">
        <TableSkeleton rows={3} cells={['h-4 w-48', 'h-4 w-24']} />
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

  const visibleTopics = topicOffsets.map((t) => t.topic)
  const allExpanded =
    visibleTopics.length > 0 && visibleTopics.every((t) => openTopics.includes(t))

  return (
    <Page spacing="tab">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <OptionSelect
            label="Filter by topic"
            options={[
              { value: 'all', label: `All topics (${topics.length})` },
              ...topics.map((t) => ({ value: t, label: t })),
            ]}
            value={topicFilter}
            onValueChange={setTopicFilter}
            className="w-60"
          />
          <SwitchField label="Sort by lag" checked={sortByLag} onCheckedChange={setSortByLag} />
          <SwitchField
            label="Lagging partitions only"
            checked={laggingOnly}
            onCheckedChange={setLaggingOnly}
          />
        </div>

        {visibleTopics.length > 0 && (
          <Button
            onClick={() => setOpenTopics(allExpanded ? [] : visibleTopics)}
            className={sdkButtonClass('outline', 'xs')}
          >
            {allExpanded ? 'Collapse all topics' : 'Expand all topics'}
          </Button>
        )}
      </div>

      {topicOffsets.length === 0 ? (
        <EmptyState
          icon={<Layers size={32} />}
          title="No offset data"
          description={
            laggingOnly
              ? 'No partitions currently have lag.'
              : 'This consumer group has no committed offsets.'
          }
        />
      ) : (
        <Accordion
          multiple
          aria-label="Topic offsets"
          value={openTopics}
          onValueChange={setOpenTopics}
          className="flex flex-col gap-2.5"
        >
          {topicOffsets.map((offsets) => (
            <TopicOffsetsItem
              key={offsets.topic}
              clusterId={clusterId}
              offsets={offsets}
              memberLabels={memberLabels}
            />
          ))}
        </Accordion>
      )}
    </Page>
  )
}

export function GroupOffsetsPage() {
  const { clusterId, groupId } = useParams({ strict: false }) as {
    clusterId: string
    groupId: string
  }
  const { data: group, isLoading, error } = useConsumerGroup(clusterId, groupId)

  return (
    <GroupOffsetsView
      clusterId={clusterId}
      group={group}
      isLoading={isLoading}
      error={error as Error | null}
    />
  )
}
