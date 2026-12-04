import { useMemo, useRef, useState, type ReactNode, type Ref } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu'
import { ChevronDown, Circle, OctagonAlert, Info, Square, Trash2 } from 'lucide-react'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { SearchField } from '#/components/shared/SearchField'
import { focusRing, sdkButtonClass, sdkMenuContentClass, sdkMenuItemClass } from '#/components/sdk/styles'
import {
  LIVE_INTERVAL_MS,
  useLiveLag,
  useOldestMessages,
  useTracking,
  useTrackingActions,
  useTopicsContext,
} from '#/hooks/useConsumerGroups'
import { cn, formatNumber, pluralize } from '#/lib/utils'
import type { GroupRead, LagEvent, LagSnapshot, Tracking, TopicContext } from '#/types/consumer'
import { LagChart } from './LagChart'
import { ThroughputChart } from './ThroughputChart'
import {
  chartRows,
  computeStats,
  fmtCount,
  fmtDuration,
  fmtEta,
  fmtRate,
  fmtSignedRate,
  readsToSnapshots,
  topicSnapshots,
  type WindowStats,
} from './lagStats'
import {
  groupFlags,
  oldestFacts,
  partitionKey,
  windowRate,
  type Flag,
  type Oldest,
  type OldestFacts,
} from './liveFacts'
import { fmtTime } from './sessionChart'

const TRACK_DURATIONS = [
  { value: String(15 * 60_000), label: '15 minutes' },
  { value: String(60 * 60_000), label: '1 hour' },
  { value: String(4 * 60 * 60_000), label: '4 hours' },
]
const TOPIC_FILTER_MIN = 7
type Source = 'live' | 'tracking'

interface LiveLagProps {
  clusterId: string
  groupId: string
}

export function LiveLag({ clusterId, groupId }: LiveLagProps) {
  const live = useLiveLag(clusterId, groupId)
  const reads = live.data ?? []
  const latest = reads[reads.length - 1]
  const { data: tracking } = useTracking(clusterId, groupId)
  const [sourceOverride, setSourceOverride] = useState<Source | null>(null)
  const source: Source = tracking ? (sourceOverride ?? 'tracking') : 'live'

  const topics = useMemo(
    () => [...new Set((latest?.partitions ?? []).map((p) => p.topic))].sort(),
    [latest],
  )
  const contexts = useTopicsContext(clusterId, groupId, topics).data ?? []
  const oldestQuery = useOldestMessages(clusterId, groupId, latest)
  const oldest = useMemo(
    () =>
      // Against the read the lookup used, so every age is as of the same moment.
      oldestQuery.data
        ? oldestFacts(oldestQuery.data.read, oldestQuery.data.stamps, oldestQuery.data.checkedAt)
        : null,
    [oldestQuery.data],
  )
  const liveSnapshots = useMemo(() => readsToSnapshots(reads), [reads])
  const snapshots = source === 'tracking' && tracking ? tracking.snapshots : liveSnapshots
  const intervalMs = source === 'tracking' && tracking ? tracking.interval_ms : LIVE_INTERVAL_MS

  const [topicOverride, setTopicOverride] = useState<string | null>(null)
  const single = topics.length === 1
  const selected = single ? topics[0] : topicOverride && topics.includes(topicOverride) ? topicOverride : null
  const topicTableRef = useRef<HTMLDivElement>(null)
  const clearTopic = () => {
    const previous = selected
    setTopicOverride(null)
    // The Clear button unmounts, so hand focus back to the row it charted.
    requestAnimationFrame(() => {
      const table = topicTableRef.current
      const row = [...(table?.querySelectorAll<HTMLElement>('[data-topic]') ?? [])].find(
        (el) => el.dataset.topic === previous,
      )
      ;(row ?? table)?.focus()
    })
  }

  let body: ReactNode
  if (live.isLoading) {
    body = <Placeholder>Reading offsets…</Placeholder>
  } else if (!latest) {
    body = (
      <Placeholder className="text-destructive">
        {live.error ? (live.error as Error).message : 'No data'}
      </Placeholder>
    )
  } else if (latest.partitions.length === 0) {
    body = <Placeholder>This group has no committed offsets or assigned partitions.</Placeholder>
  } else {
    body = (
      <div className="flex min-w-0 flex-col gap-5">
        <Flags flags={groupFlags(latest, contexts)} />
        <Summary
          read={latest}
          snapshots={snapshots}
          oldest={oldest?.group ?? null}
          contexts={contexts}
          source={source}
          tracking={tracking ?? null}
        />
        {/* A single-topic group always charts its topic, so its row is static and selected. */}
        <TopicTable
          ref={topicTableRef}
          read={latest}
          snapshots={snapshots}
          oldest={oldest}
          contexts={contexts}
          selected={selected}
          onSelect={single ? undefined : (t) => setTopicOverride(t === selected ? null : t)}
        />
        <Charts
          snapshots={snapshots}
          intervalMs={intervalMs}
          topic={selected}
          events={source === 'tracking' && tracking ? tracking.events : []}
          onClearTopic={single ? undefined : clearTopic}
        />
        {selected !== null && <PartitionTable read={latest} topic={selected} oldest={oldest} />}
        <TimestampNote contexts={contexts} />
      </div>
    )
  }

  return (
    <div className="min-w-0">
      <div className="mb-3 flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-foreground">Consumer progress</p>
          <p className="text-xs text-muted-foreground">
            {source === 'tracking' && tracking ? (
              <TrackingCaption tracking={tracking} />
            ) : (
              <>
                Offsets read every {LIVE_INTERVAL_MS / 1000} s while this page is open
                {reads.length > 1 && <> · watching for {fmtDuration((latest!.ts - reads[0].ts) / 1000)}</>}
                {' '}· nothing runs after you leave
              </>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {tracking && (
            <FilterTabs
              label="Chart source"
              value={source}
              onValueChange={setSourceOverride}
              options={[
                { value: 'live', label: 'Since you opened this page' },
                { value: 'tracking', label: 'Tracked' },
              ]}
            />
          )}
          <TrackControl clusterId={clusterId} groupId={groupId} tracking={tracking ?? null} />
        </div>
      </div>
      {live.error && latest && (
        <p className="mb-2 text-xs text-destructive">Last read failed: {(live.error as Error).message}</p>
      )}
      {source === 'tracking' && tracking?.last_error && (
        <p className="mb-2 text-xs text-destructive">Last tracked sample failed: {tracking.last_error}</p>
      )}
      <div className="min-w-0 rounded-xl border border-border bg-card p-5">{body}</div>
    </div>
  )
}

function TrackingCaption({ tracking }: { tracking: Tracking }) {
  const end = tracking.stopped_at
  return (
    <>
      Tracked by the server every {tracking.interval_ms / 1000} s from {fmtTime(tracking.started_at)}
      {end === null ? (
        <> · {fmtDuration(Math.max(0, tracking.ends_at - Date.now()) / 1000)} left · keeps going after you leave</>
      ) : (
        <> to {fmtTime(end)} · stopped</>
      )}
    </>
  )
}

function TrackControl({
  clusterId,
  groupId,
  tracking,
}: {
  clusterId: string
  groupId: string
  tracking: Tracking | null
}) {
  const actions = useTrackingActions(clusterId, groupId)
  const active = tracking && tracking.stopped_at === null
  return (
    <div className="flex items-center gap-2">
      {active ? (
        <>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
            <Circle className="size-2.5 animate-pulse fill-red-500 text-red-500" aria-hidden="true" />
            Tracking
          </span>
          <Button
            onClick={() => actions.stop.mutate()}
            className={sdkButtonClass('outline', 'xs')}
            aria-label="Stop tracking"
          >
            <Square className="size-3" aria-hidden="true" />
            Stop
          </Button>
        </>
      ) : (
        <Menu onAction={(v) => actions.start.mutate(Number(v))}>
          <MenuTrigger
            aria-label={tracking ? 'Track again' : 'Track'}
            className={sdkButtonClass('outline', 'xs')}
          >
            <Circle className="size-2.5 fill-red-500 text-red-500" aria-hidden="true" />
            {tracking ? 'Track again' : 'Track'}
            <ChevronDown className="size-3 text-muted-foreground" aria-hidden="true" />
          </MenuTrigger>
          <MenuContent side="bottom" align="end" sideOffset={4} className={sdkMenuContentClass}>
            <p className="px-2 py-1 text-[11px] text-muted-foreground">
              Keep tracking in the background for
            </p>
            {TRACK_DURATIONS.map((d) => (
              <MenuItem key={d.value} value={d.value} className={sdkMenuItemClass}>
                {d.label}
              </MenuItem>
            ))}
          </MenuContent>
        </Menu>
      )}
      {tracking && !active && (
        <Button
          onClick={() => actions.discard.mutate()}
          className={sdkButtonClass('ghost', 'xs', 'text-muted-foreground')}
          aria-label="Discard tracked samples"
        >
          <Trash2 className="size-3" aria-hidden="true" />
          Discard
        </Button>
      )}
    </div>
  )
}

function Flags({ flags }: { flags: Flag[] }) {
  if (!flags.length) return null
  return (
    <ul className="flex flex-col gap-2">
      {flags.map((f) => (
        <li
          key={f.kind}
          className={cn(
            'flex items-start gap-2 rounded-lg border px-3 py-2 text-xs',
            f.severe ? 'border-destructive/30 bg-destructive/10' : 'border-border bg-muted/40',
          )}
        >
          {f.severe ? (
            <OctagonAlert className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden="true" />
          ) : (
            <Info className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
          )}
          <p>
            <span className={cn('font-semibold', f.severe ? 'text-destructive' : 'text-foreground')}>
              {f.title}.
            </span>{' '}
            <span className="text-muted-foreground">{f.detail}</span>
          </p>
        </li>
      ))}
    </ul>
  )
}

function kafkaRate(contexts: TopicContext[], topics: string[] | null, windowMs: number) {
  let messages = 0
  let atLeast = false
  let found = false
  for (const c of contexts) {
    if (topics && !topics.includes(c.topic)) continue
    const w = c.incoming.find((x) => x.window_ms === windowMs)
    if (!w) continue
    found = true
    messages += w.messages
    atLeast ||= w.at_least
  }
  return found ? { rate: windowRate(messages, windowMs), atLeast } : null
}

function fmtOldest(o: Oldest | null | undefined) {
  if (!o) return '—'
  if (o.ageMs === null) return o.notAuthorized ? 'no read access' : '…'
  return `${o.partial ? '≥ ' : ''}${fmtDuration(o.ageMs / 1000)}`
}

function Summary({
  read,
  snapshots,
  oldest,
  contexts,
  source,
  tracking,
}: {
  read: GroupRead
  snapshots: LagSnapshot[]
  oldest: Oldest | null
  contexts: TopicContext[]
  source: Source
  tracking: Tracking | null
}) {
  const stats = useMemo(() => computeStats(snapshots, Infinity), [snapshots])
  const lag = read.partitions.reduce((a, p) => a + (p.lag ?? 0), 0)
  const since = snapshots[0]?.ts
  const sinceLabel = source === 'tracking' && tracking ? 'tracking started' : 'you opened this page'
  const k1 = kafkaRate(contexts, null, 60_000)
  const k15 = kafkaRate(contexts, null, 15 * 60_000)
  const k60 = kafkaRate(contexts, null, 60 * 60_000)

  return (
    <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <Tile label="Lag" value={formatNumber(lag)} unit="messages">
        {stats && since !== undefined ? (
          <Note>
            {fmtSigned(stats.lag.delta)} since {sinceLabel}
          </Note>
        ) : (
          <Note>committed partitions only</Note>
        )}
      </Tile>
      <Tile label="Oldest waiting" value={lag > 0 ? fmtOldest(oldest) : '—'}>
        {lag === 0 ? (
          <Note>nothing waiting</Note>
        ) : oldest?.ts ? (
          <Note>
            message time {fmtTime(oldest.ts)}
            {oldest.partial && ' · not every partition checked'}
          </Note>
        ) : (
          <Note>reading message timestamps…</Note>
        )}
      </Tile>
      <Tile label="Incoming" dot="bg-amber-500" value={stats ? fmtRate(stats.incoming.now) : '—'}>
        {stats ? <Note>last {fmtDuration(stats.nowWindowMs / 1000)}, measured</Note> : <Note>measuring…</Note>}
        {k1 && k15 && k60 && (
          <Note wrap>
            Kafka: 1m {fmtRate(k1.rate)} · 15m {fmtRate(k15.rate)} · 1h {k60.atLeast ? '≥ ' : ''}
            {fmtRate(k60.rate)}
          </Note>
        )}
      </Tile>
      <Tile label="Processed" dot="bg-emerald-500" value={stats ? fmtRate(stats.processing.now) : '—'}>
        {stats ? (
          <>
            <Note>last {fmtDuration(stats.nowWindowMs / 1000)}, from committed offsets</Note>
            <Note wrap>{progressNote(stats, lag)}</Note>
          </>
        ) : (
          <Note>measuring…</Note>
        )}
      </Tile>
      <BacklogTile stats={stats} lag={lag} />
    </div>
  )
}

function progressNote(stats: WindowStats, lag: number) {
  if (stats.sinceCommitMs === null) {
    return lag > 0
      ? `offsets haven't moved in the ${fmtDuration(stats.ratedMs / 1000)} watched`
      : 'no commits while watched'
  }
  if (stats.sinceCommitMs < 1_000) return 'offsets moved in the last sample'
  return `offsets last moved ${fmtDuration(stats.sinceCommitMs / 1000)} ago`
}

function BacklogTile({ stats, lag }: { stats: WindowStats | null; lag: number }) {
  if (!stats) {
    return (
      <Tile label="Backlog change" value="—">
        <Note>measuring…</Note>
      </Tile>
    )
  }
  const change = stats.incoming.now - stats.processing.now
  const shrinking = change < -0.05
  return (
    <Tile label="Backlog change" value={fmtSignedRate(change)}>
      <Note>in − out, same samples</Note>
      {lag > 0 && shrinking && <Note>clears in ~{fmtEta(lag / -change)} at these rates</Note>}
      {change > Math.max(0.5, 0.05 * stats.incoming.now) && stats.processing.now > 0 && (
        <Note>growing while processing {fmtRate(stats.processing.now)}</Note>
      )}
    </Tile>
  )
}

function fmtSigned(n: number) {
  if (n === 0) return '±0'
  return `${n > 0 ? '+' : '−'}${fmtCount(Math.abs(n))}`
}

function Tile({
  label,
  value,
  unit,
  dot,
  children,
}: {
  label: string
  value: string
  unit?: string
  dot?: string
  children?: ReactNode
}) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-background/50 px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        {dot && <span className={cn('size-2 rounded-full', dot)} aria-hidden="true" />}
        {label}
      </p>
      <p className="mt-0.5 truncate">
        <span className="text-2xl font-semibold tabular-nums text-foreground">{value}</span>
        {unit && <span className="ml-1.5 text-xs text-muted-foreground">{unit}</span>}
      </p>
      <div className="mt-1 flex flex-col gap-0.5">{children}</div>
    </div>
  )
}

function Note({ children, wrap }: { children: ReactNode; wrap?: boolean }) {
  return <p className={cn('text-[11px] text-muted-foreground', !wrap && 'truncate')}>{children}</p>
}

interface TopicRow {
  topic: string
  /** Summed lag of partitions with a committed offset; null when none have one. */
  lag: number | null
  /** Every partition has a committed offset and zero lag. */
  caughtUp: boolean
  oldest: Oldest | undefined
  stats: WindowStats | null
  hourRate: { rate: number; atLeast: boolean } | null
}

function TopicTable({
  ref,
  read,
  snapshots,
  oldest,
  contexts,
  selected,
  onSelect,
}: {
  ref?: Ref<HTMLDivElement>
  read: GroupRead
  snapshots: LagSnapshot[]
  oldest: OldestFacts | null
  contexts: TopicContext[]
  selected: string | null
  /** Absent when the group has one topic, which is always charted. */
  onSelect?: (topic: string) => void
}) {
  const [filter, setFilter] = useState('')
  const rows = useMemo(() => {
    const byTopic = new Map<string, { lag: number | null; caughtUp: boolean }>()
    for (const p of read.partitions) {
      const t = byTopic.get(p.topic) ?? { lag: null, caughtUp: true }
      if (p.lag !== null && p.lag !== undefined) t.lag = (t.lag ?? 0) + p.lag
      t.caughtUp &&= p.lag === 0
      byTopic.set(p.topic, t)
    }
    return [...byTopic.entries()]
      .map(
        ([topic, { lag, caughtUp }]): TopicRow => ({
          topic,
          lag,
          caughtUp,
          oldest: oldest?.byTopic.get(topic),
          stats: computeStats(topicSnapshots(snapshots, topic), Infinity),
          hourRate: kafkaRate(contexts, [topic], 60 * 60_000),
        }),
      )
      // Name order, so rows hold their place as lag changes between reads.
      .sort((a, b) => a.topic.localeCompare(b.topic))
  }, [read, snapshots, oldest, contexts])

  const q = filter.trim().toLowerCase()
  const matching = q ? rows.filter((r) => r.topic.toLowerCase().includes(q)) : rows

  return (
    <div ref={ref} tabIndex={-1} aria-label="Topics" className="min-w-0 outline-none">
      <div className="mb-2 flex min-w-0 flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {rows.length} {pluralize(rows.length, 'topic')}
          {rows.length > 1 && ' · select one to chart its lag and throughput'}
        </p>
        {rows.length >= TOPIC_FILTER_MIN && (
          <SearchField
            label="Filter topics"
            clearLabel="Clear topic filter"
            value={filter}
            onValueChange={setFilter}
            placeholder="Filter topics"
            className="w-56"
          />
        )}
      </div>
      <div className="min-w-0 overflow-x-auto">
        {/* Fixed column widths keep columns still as values change between reads. */}
        <table className="w-full min-w-[760px] table-fixed text-xs">
          <thead className="text-left text-[11px] text-muted-foreground">
            <tr className="border-b border-border">
              <th className="py-1.5 pr-4 font-normal">Topic</th>
              <th className="w-24 py-1.5 pr-4 text-right font-normal">Lag</th>
              <th className="w-32 py-1.5 pr-4 text-right font-normal">Oldest waiting</th>
              <th className="w-20 py-1.5 pr-4 text-right font-normal">In</th>
              <th className="w-20 py-1.5 pr-4 text-right font-normal">Out</th>
              <th className="w-24 py-1.5 pr-4 text-right font-normal">Backlog</th>
              <th className="w-32 py-1.5 pr-1 text-right font-normal">Produced, 1h avg</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {matching.map((r) => (
              <TopicTableRow key={r.topic} row={r} selected={selected === r.topic} onSelect={onSelect} />
            ))}
            {matching.length === 0 && (
              <tr>
                <td colSpan={7} className="py-3 text-center font-sans text-muted-foreground">
                  No topics match
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function TopicTableRow({
  row,
  selected,
  onSelect,
}: {
  row: TopicRow
  selected: boolean
  onSelect?: (topic: string) => void
}) {
  const s = row.stats
  const change = s ? s.incoming.now - s.processing.now : null
  const lagging = row.lag !== null && row.lag > 0
  const nameClass = cn(
    'block max-w-full truncate rounded px-1 py-0.5 text-left font-mono text-xs',
    !row.caughtUp && 'text-foreground',
  )
  // Cells stay on one line so values arriving between reads never change row height.
  const cell = 'truncate py-1 pr-4 text-right'
  return (
    // Caught-up topics stay in place, dimmed, so rows never come and go between reads.
    <tr
      className={cn(
        'border-b border-border last:border-0',
        row.caughtUp && 'text-muted-foreground',
        selected && 'bg-accent/60',
      )}
    >
      <td className="py-1 pr-4">
        {onSelect ? (
          <Button
            onClick={() => onSelect(row.topic)}
            aria-pressed={selected}
            aria-label={`Chart ${row.topic}`}
            title={row.topic}
            data-topic={row.topic}
            className={cn(nameClass, 'cursor-pointer hover:underline', focusRing)}
          >
            {row.topic}
          </Button>
        ) : (
          <span title={row.topic} className={nameClass}>
            {row.topic}
          </span>
        )}
      </td>
      <td className={cell}>{row.lag === null ? '—' : formatNumber(row.lag)}</td>
      <td className={cell}>{lagging ? fmtOldest(row.oldest) : '—'}</td>
      <td className={cell}>{s ? fmtRate(s.incoming.now) : '—'}</td>
      <td className={cell}>{s ? fmtRate(s.processing.now) : '—'}</td>
      <td className={cell}>{change === null ? '—' : fmtSignedRate(change)}</td>
      <td className="truncate py-1 pr-1 text-right text-muted-foreground">
        {row.hourRate ? `${row.hourRate.atLeast ? '≥ ' : ''}${fmtRate(row.hourRate.rate)}` : '—'}
      </td>
    </tr>
  )
}

function Charts({
  snapshots,
  intervalMs,
  topic,
  events,
  onClearTopic,
}: {
  snapshots: LagSnapshot[]
  intervalMs: number
  topic: string | null
  events: LagEvent[]
  onClearTopic?: () => void
}) {
  const { rows, gaps } = useMemo(() => {
    if (!topic) return { rows: [], gaps: [] }
    let scoped = topicSnapshots(snapshots, topic)
    const firstRated = scoped.findIndex((s) => s.produce_rate !== null)
    if (firstRated > 0) scoped = scoped.slice(firstRated)
    return chartRows(scoped, [], intervalMs)
  }, [snapshots, topic, intervalMs])

  return (
    <div className="min-w-0">
      {/* A sum across topics is dominated by the busiest ones, so multi-topic
          groups chart one topic at a time, chosen from the table. */}
      {topic && (
        <div className="mb-2 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
          <span>Charting</span>
          <span className="truncate font-mono text-foreground">{topic}</span>
          {onClearTopic && (
            <Button onClick={onClearTopic} className={sdkButtonClass('ghost', 'xs')} aria-label="Clear charted topic">
              Clear
            </Button>
          )}
        </div>
      )}
      {!topic ? (
        <Placeholder className="h-32 rounded-lg border border-dashed border-border">
          Select a topic above to chart its lag and throughput.
        </Placeholder>
      ) : rows.length < 2 ? (
        <Placeholder className="h-32">Charts appear after the second read.</Placeholder>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="min-w-0">
            <p className="mb-1 text-xs text-muted-foreground">Lag — messages</p>
            <LagChart rows={rows} gaps={gaps} events={events} />
          </div>
          <div className="min-w-0">
            <p className="mb-1 text-xs text-muted-foreground">Incoming vs processed — messages/s, 15 s average</p>
            <ThroughputChart rows={rows} gaps={gaps} events={events} />
          </div>
        </div>
      )}
      {events.length > 0 && (
        <ul className="mt-3 flex flex-col gap-0.5 text-[11px] text-muted-foreground">
          {events.map((e, i) => (
            <li key={`${e.ts}-${i}`} className="flex gap-2">
              <span className="font-mono tabular-nums">{fmtTime(e.ts)}</span>
              <span>{e.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PartitionTable({ read, topic, oldest }: { read: GroupRead; topic: string; oldest: OldestFacts | null }) {
  const parts = read.partitions.filter((p) => p.topic === topic)
  return (
    <div className="min-w-0">
      <p className="mb-2 text-xs text-muted-foreground">
        Partitions of <span className="font-mono text-foreground">{topic}</span>
      </p>
      <div className="min-w-0 overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="text-left text-[11px] text-muted-foreground">
            <tr className="border-b border-border">
              <th className="py-1.5 pr-4 font-normal">Partition</th>
              <th className="py-1.5 pr-4 font-normal">Member</th>
              <th className="py-1.5 pr-4 text-right font-normal">Committed</th>
              <th className="py-1.5 pr-4 text-right font-normal">End</th>
              <th className="py-1.5 pr-4 text-right font-normal">Lag</th>
              <th className="py-1.5 pr-1 text-right font-normal">Oldest waiting</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {parts.map((p) => (
              <tr key={p.partition} className="border-b border-border last:border-0">
                <td className="py-1.5 pr-4">{p.partition}</td>
                <td className="max-w-56 truncate py-1.5 pr-4 text-muted-foreground" title={p.client_id}>
                  {p.client_id || <span className="font-sans">unassigned</span>}
                </td>
                <td className="py-1.5 pr-4 text-right">
                  {p.committed < 0 ? <span className="font-sans text-muted-foreground">no commit</span> : formatNumber(p.committed)}
                </td>
                <td className="py-1.5 pr-4 text-right">{formatNumber(p.end)}</td>
                <td className="py-1.5 pr-4 text-right">{p.lag === null ? '—' : formatNumber(p.lag)}</td>
                <td className="py-1.5 pr-1 text-right">
                  {(p.lag ?? 0) > 0 ? fmtOldest(oldest?.byPartition.get(partitionKey(p.topic, p.partition))) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function TimestampNote({ contexts }: { contexts: TopicContext[] }) {
  const logAppend = contexts.filter((c) => c.timestamp_type === 'LogAppendTime').map((c) => c.topic)
  return (
    <p className="text-[11px] text-muted-foreground">
      Oldest waiting is the age of the first unprocessed message, from its record timestamp. With CreateTime
      the producer sets it, so clock skew or replayed records shift it.
      {logAppend.length > 0 && <> {logAppend.join(', ')} use LogAppendTime, set by the broker.</>} Kafka rates
      come from the topic's time index and cover time before you opened this page.
    </p>
  )
}

function Placeholder({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex h-48 items-center justify-center text-sm text-muted-foreground', className)}>
      {children}
    </div>
  )
}
