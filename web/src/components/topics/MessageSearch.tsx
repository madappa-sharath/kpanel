import { useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { LoaderCircle, Search } from 'lucide-react'
import { OptionSelect } from '#/components/shared/OptionSelect'
import { SearchField } from '#/components/shared/SearchField'
import { sdkButtonClass } from '#/components/sdk/styles'
import { formatNumber } from '#/lib/utils'
import type { SearchRequest, SearchResponse } from '#/types/topic'
import { MessageList, MessageListTools, filterMessages } from './MessageList'
import { SearchSyntaxHelp } from './SearchSyntaxHelp'
import {
  NEWEST,
  StartPointControls,
  partitionOptions,
  startPointRequest,
  type StartPoint,
} from './StartPoint'

const SCAN_LIMITS = [500, 1_000, 2_000, 5_000, 10_000, 25_000, 50_000].map((n) => ({
  value: String(n),
  label: `Scan ${formatNumber(n)}`,
}))

const RESULT_LIMITS = [20, 50, 100, 200, 500].map((n) => ({
  value: String(n),
  label: `Max ${formatNumber(n)}`,
}))

interface SearchParams {
  query: string
  partition: string
  start: StartPoint
  scanLimit: number
  limit: number
}

/** Whether two searches would return the same results. Start points only count for their strategy. */
function sameParams(a: SearchParams, b: SearchParams): boolean {
  return (
    a.query === b.query &&
    a.partition === b.partition &&
    a.start.strategy === b.start.strategy &&
    a.scanLimit === b.scanLimit &&
    a.limit === b.limit &&
    (a.start.strategy !== 'offset' || a.start.offset === b.start.offset) &&
    (a.start.strategy !== 'timestamp' || a.start.timestamp === b.start.timestamp)
  )
}

function toSearchRequest(params: SearchParams): SearchRequest {
  return {
    query: params.query,
    limit: params.limit,
    scan_limit: params.scanLimit,
    ...(params.partition !== 'all' ? { partition: Number(params.partition) } : {}),
    ...startPointRequest(params.start),
  }
}

const formatDuration = (ms: number) => (ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`)

/** Why the search stopped early, if it did. */
function stopReason(result: SearchResponse, limit: number): string | null {
  if (result.timed_out) return '· timed out — try a narrower scope'
  if (result.limit_reached) return `· capped at ${formatNumber(limit)} results`
  if (result.truncated) return '· older messages not searched — widen Scan'
  return null
}

function ResultSummary({ result, ran }: { result: SearchResponse; ran: SearchParams }) {
  const reason = stopReason(result, ran.limit)
  return (
    <>
      <span className="text-muted-foreground">
        <span className="font-mono font-semibold text-foreground">
          {formatNumber(result.matched)}
        </span>{' '}
        {result.matched === 1 ? 'match' : 'matches'} for{' '}
        <span className="font-mono text-foreground">{ran.query}</span> · scanned{' '}
        <span className="font-mono font-medium text-foreground">
          {formatNumber(result.scanned)}
        </span>
        {result.searchable > result.scanned && <> of {formatNumber(result.searchable)}</>} ·{' '}
        {formatDuration(result.duration_ms)}
      </span>
      {reason && <span className="text-amber-600 dark:text-amber-400">{reason}</span>}
    </>
  )
}

function emptyMessage(result: SearchResponse | null, filtering: boolean): string {
  if (filtering) return 'No result matches the filter'
  if (result === null) return 'Enter a text or JSON expression above and press ↵ to search this topic.'
  if (result.truncated) {
    return `Nothing matched in the ${formatNumber(result.scanned)} messages scanned — widen Scan or adjust the starting offset.`
  }
  return 'No message in this topic matched the query.'
}

interface MessageSearchProps {
  clusterId: string
  topicName: string
  partitions: number[]
  onSearch: (opts: SearchRequest) => Promise<SearchResponse>
}

/** Server-side search over a topic by text or JSON field expression. */
export function MessageSearch({ clusterId, topicName, partitions, onSearch }: MessageSearchProps) {
  const [query, setQuery] = useState('')
  const [partition, setPartition] = useState('all')
  const [start, setStart] = useState<StartPoint>(NEWEST)
  const [scanLimit, setScanLimit] = useState(1000)
  const [limit, setLimit] = useState(20)

  const [result, setResult] = useState<SearchResponse | null>(null)
  const [ran, setRan] = useState<SearchParams | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [filterText, setFilterText] = useState('')

  const current: SearchParams = {
    query: query.trim(),
    partition,
    start,
    scanLimit,
    limit,
  }
  const isStale = ran !== null && !sameParams(ran, current)

  async function runSearch() {
    if (!current.query || isSearching) return
    setIsSearching(true)
    setError(null)
    try {
      setResult(await onSearch(toSearchRequest(current)))
      setRan(current)
      setFilterText('')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setIsSearching(false)
    }
  }

  const resultMessages = result?.messages ?? []
  const displayMessages = filterMessages(resultMessages, filterText)

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 flex-col gap-2.5 rounded-xl border border-border bg-card/70 p-3">
        <div className="flex items-center gap-2">
          <SearchField
            label="Search topic messages"
            clearLabel="Clear search query"
            placeholder='Find text anywhere, or JSON filter like user.id == "abc"'
            value={query}
            onValueChange={setQuery}
            onKeyDown={(e) => {
              if (e.key === 'Enter') runSearch()
            }}
            className="h-9 flex-1 px-3"
            inputClassName="font-mono text-xs"
          />
          <Button
            onClick={runSearch}
            disabled={isSearching || current.query === ''}
            className={sdkButtonClass('primary', 'md', 'h-9 min-w-28 text-xs')}
          >
            {isSearching ? (
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Search className="size-3.5" aria-hidden="true" />
            )}
            {isSearching ? 'Searching…' : 'Search'}
          </Button>
          <SearchSyntaxHelp onInsertExample={setQuery} />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-0.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Scope
          </span>
          <StartPointControls
            label="Search starting point"
            tailLabel="Newest"
            offsetPlaceholder="Offset"
            value={start}
            onChange={setStart}
          />
          <OptionSelect
            label="Search partition scope"
            options={partitionOptions(partitions)}
            value={partition}
            onValueChange={setPartition}
            disabled={partitions.length === 0}
            className="w-36"
          />
          <OptionSelect
            label="Scan budget"
            options={SCAN_LIMITS}
            value={String(scanLimit)}
            onValueChange={(v) => setScanLimit(Number(v))}
            className="w-32 font-mono"
            itemClassName="font-mono"
          />
          <OptionSelect
            label="Maximum search results"
            options={RESULT_LIMITS}
            value={String(limit)}
            onValueChange={(v) => setLimit(Number(v))}
            className="w-28 font-mono"
            itemClassName="font-mono"
          />
        </div>
      </div>

      {error !== null && (
        <p role="alert" className="shrink-0 text-xs text-destructive">
          {error}
        </p>
      )}

      {result !== null && ran !== null && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-lg border border-border bg-card/60 px-3 py-2 text-xs">
          <ResultSummary result={result} ran={ran} />
          <div className="flex-1" />
          {isStale && (
            <span className="text-amber-600 dark:text-amber-400">
              Options changed — press ↵ to re-run
            </span>
          )}
          {resultMessages.length > 0 && (
            <MessageListTools
              value={filterText}
              onChange={setFilterText}
              total={resultMessages.length}
              shown={displayMessages}
              clusterId={clusterId}
              topicName={topicName}
            />
          )}
        </div>
      )}

      <MessageList
        messages={displayMessages}
        emptyMessage={emptyMessage(result, filterText !== '' && resultMessages.length > 0)}
      />
    </div>
  )
}
