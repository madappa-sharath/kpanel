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
import { Field, FieldLabel } from '@ui-sdk/react/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Layers,
} from 'lucide-react'
import { useConsumerGroup } from '../../../../../hooks/useConsumerGroups'
import { EmptyState } from '../../../../../components/shared/EmptyState'
import { Skeleton } from '#/components/ui/skeleton'
import {
  focusRing,
  sdkButtonClass,
  sdkSelectContentClass,
  sdkSelectItemClass,
  sdkSelectTriggerClass,
  sdkSwitchClass,
  sdkSwitchThumbClass,
} from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'
import type { GroupDetail, GroupOffset } from '../../../../../types/consumer'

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

interface TopicGroup {
  topic: string
  partitions: GroupOffset[]
  totalLag: number
  totalCommitted: number
  totalLogEnd: number
  maxLogEnd: number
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
    () =>
      Array.from(new Set((group?.offsets ?? []).map((o) => o.topic))).sort(),
    [group],
  )

  const topicSelectItems = useMemo(
    () => [
      { value: 'all', label: `All topics (${topics.length})` },
      ...topics.map((t) => ({ value: t, label: t })),
    ],
    [topics],
  )

  const memberMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const mem of group?.members ?? []) {
      m.set(mem.id, mem.client_id || mem.id)
    }
    return m
  }, [group])

  const topicGroups: TopicGroup[] = useMemo(() => {
    const all = group?.offsets ?? []
    const map = new Map<string, GroupOffset[]>()
    for (const o of all) {
      if (!map.has(o.topic)) map.set(o.topic, [])
      map.get(o.topic)!.push(o)
    }
    let groups = Array.from(map.entries()).map(([topic, rawPartitions]) => {
      const partitions = rawPartitions
        .filter((p) => !laggingOnly || p.lag > 0)
        .sort((a, b) => (sortByLag ? b.lag - a.lag : a.partition - b.partition))
      return {
        topic,
        partitions,
        totalLag: partitions.reduce((s, p) => s + p.lag, 0),
        totalCommitted: partitions.reduce(
          (s, p) => s + Math.max(0, p.committed_offset),
          0,
        ),
        totalLogEnd: partitions.reduce(
          (s, p) => s + Math.max(0, p.log_end_offset),
          0,
        ),
        maxLogEnd: partitions.length
          ? Math.max(...partitions.map((p) => p.log_end_offset))
          : 0,
      }
    })
    groups = groups.filter((g) => g.partitions.length > 0)
    if (topicFilter !== 'all') {
      groups = groups.filter((g) => g.topic === topicFilter)
    }
    if (sortByLag) {
      groups = [...groups].sort(
        (a, b) => b.totalLag - a.totalLag || a.topic.localeCompare(b.topic),
      )
    } else {
      groups = groups.sort((a, b) => a.topic.localeCompare(b.topic))
    }
    return groups
  }, [group, topicFilter, sortByLag, laggingOnly])

  const visibleTopicNames = topicGroups.map((g) => g.topic)
  const allExpanded =
    visibleTopicNames.length > 0 &&
    visibleTopicNames.every((t) => openTopics.includes(t))

  function handleToggleAll() {
    setOpenTopics(allExpanded ? [] : visibleTopicNames)
  }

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
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-4 w-24" />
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
        <div className="flex flex-wrap items-center gap-3">
          <Select
            items={topicSelectItems}
            value={topicFilter}
            onValueChange={(next) => setTopicFilter(next ?? 'all')}
          >
            <SelectTrigger
              aria-label="Filter by topic"
              className={cn(sdkSelectTriggerClass, 'w-60')}
            >
              <SelectValue />
              <ChevronDown
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </SelectTrigger>
            <SelectContent sideOffset={4} className={sdkSelectContentClass}>
              {topicSelectItems.map((item) => (
                <SelectItem
                  key={item.value}
                  value={item.value}
                  className={cn(
                    sdkSelectItemClass,
                    item.value !== 'all' && 'font-mono',
                  )}
                >
                  <span className="truncate">{item.label}</span>
                  <SelectItemIndicator>
                    <Check className="size-3.5" aria-hidden="true" />
                  </SelectItemIndicator>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Field className="flex flex-row items-center gap-2">
            <Switch
              checked={sortByLag}
              onCheckedChange={setSortByLag}
              className={sdkSwitchClass}
            >
              <SwitchThumb className={sdkSwitchThumbClass} />
            </Switch>
            <FieldLabel className="cursor-pointer text-xs font-medium text-foreground select-none">
              Sort by lag
            </FieldLabel>
          </Field>

          <Field className="flex flex-row items-center gap-2">
            <Switch
              checked={laggingOnly}
              onCheckedChange={setLaggingOnly}
              className={sdkSwitchClass}
            >
              <SwitchThumb className={sdkSwitchThumbClass} />
            </Switch>
            <FieldLabel className="cursor-pointer text-xs font-medium text-foreground select-none">
              Lagging partitions only
            </FieldLabel>
          </Field>
        </div>

        {visibleTopicNames.length > 0 && (
          <Button
            onClick={handleToggleAll}
            className={sdkButtonClass('outline', 'xs')}
          >
            {allExpanded ? 'Collapse all topics' : 'Expand all topics'}
          </Button>
        )}
      </div>

      {topicGroups.length === 0 ? (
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
          {topicGroups.map((g) => (
            <AccordionItem
              key={g.topic}
              value={g.topic}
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
                          {g.topic}
                        </span>
                      </div>

                      <span className="font-mono text-xs text-muted-foreground tabular-nums">
                        {g.partitions.length} part
                        {g.partitions.length === 1 ? '' : 's'}
                      </span>

                      <div className="flex items-center justify-end gap-1.5 text-xs">
                        <span className="text-muted-foreground">Lag</span>
                        <LagValue lag={g.totalLag} />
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
                      <span className="font-mono text-foreground">
                        {formatNumber(g.maxLogEnd)}
                      </span>
                    </span>
                    <Link
                      to="/clusters/$clusterId/topics/$topicName"
                      params={{ clusterId, topicName: g.topic }}
                      className={cn(
                        'inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground no-underline hover:text-foreground',
                        focusRing,
                      )}
                    >
                      Open topic
                      <ArrowUpRight className="size-3" aria-hidden="true" />
                    </Link>
                  </div>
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
                        {g.partitions.map((o) => {
                          const memberLabel = o.member_id
                            ? (memberMap.get(o.member_id) ?? o.member_id)
                            : null
                          return (
                            <tr
                              key={`${o.topic}-${o.partition}`}
                              className="hover:bg-muted/25"
                            >
                              <td className="px-4 py-2 font-medium text-foreground">
                                #{o.partition}
                              </td>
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
                                {memberLabel ?? (
                                  <span className="opacity-40">—</span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </AccordionPanel>
            </AccordionItem>
          ))}
        </Accordion>
      )}
    </div>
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
