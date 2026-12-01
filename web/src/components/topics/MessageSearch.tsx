import { useMemo, useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import {
  Check,
  ChevronDown,
  CircleHelp,
  LoaderCircle,
  Search,
  X,
} from 'lucide-react'
import type { SearchRequest, SearchResponse } from '../../types/topic'
import { cn, formatNumber } from '../../lib/utils'
import {
  focusRing,
  sdkButtonClass,
  sdkInputClass,
  sdkInputGroupClass,
  sdkPopoverContentClass,
  sdkSegmentedClass,
  sdkSegmentedIndicatorClass,
  sdkSegmentedItemClass,
  sdkSelectContentClass,
  sdkSelectItemClass,
  sdkSelectTriggerClass,
  sdkStandaloneInputClass,
} from '#/components/sdk/styles'
import { MessageFilterInput, MessageList, filterMessages } from './MessageList'

const SCAN_LIMITS = [500, 1_000, 2_000, 5_000, 10_000, 25_000, 50_000].map(
  (n) => ({ value: String(n), label: `Scan ${formatNumber(n)}` }),
)

const RESULT_LIMITS = [20, 50, 100, 200, 500].map((n) => ({
  value: String(n),
  label: `Max ${formatNumber(n)}`,
}))

type Strategy = 'tail' | 'offset' | 'timestamp'

interface SearchParams {
  query: string
  partition: string
  strategy: Strategy
  startOffset: string
  startTimestamp: string
  scanLimit: number
  limit: number
}

function sameParams(a: SearchParams, b: SearchParams): boolean {
  return (
    a.query === b.query &&
    a.partition === b.partition &&
    a.strategy === b.strategy &&
    a.scanLimit === b.scanLimit &&
    a.limit === b.limit &&
    (a.strategy !== 'offset' || a.startOffset === b.startOffset) &&
    (a.strategy !== 'timestamp' || a.startTimestamp === b.startTimestamp)
  )
}

interface MessageSearchProps {
  partitions: number[]
  onSearch: (opts: SearchRequest) => Promise<SearchResponse>
}

export function MessageSearch({ partitions, onSearch }: MessageSearchProps) {
  const [query, setQuery] = useState('')
  const [partition, setPartition] = useState('all')
  const [strategy, setStrategy] = useState<Strategy>('tail')
  const [startOffset, setStartOffset] = useState('')
  const [startTimestamp, setStartTimestamp] = useState('')
  const [scanLimit, setScanLimit] = useState(1000)
  const [limit, setLimit] = useState(20)

  const [result, setResult] = useState<SearchResponse | null>(null)
  const [ran, setRan] = useState<SearchParams | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSearching, setIsSearching] = useState(false)
  const [filterText, setFilterText] = useState('')

  const partitionItems = useMemo(
    () => [
      { value: 'all', label: 'All partitions' },
      ...partitions.map((p) => ({ value: String(p), label: `Partition ${p}` })),
    ],
    [partitions],
  )

  const trimmedQuery = query.trim()
  const current: SearchParams = {
    query: trimmedQuery,
    partition,
    strategy,
    startOffset,
    startTimestamp,
    scanLimit,
    limit,
  }
  const isStale = ran !== null && !sameParams(ran, current)

  async function handleSearch() {
    if (!trimmedQuery || isSearching) return
    setIsSearching(true)
    setError(null)
    try {
      const opts: SearchRequest = {
        query: trimmedQuery,
        limit,
        scan_limit: scanLimit,
      }
      if (partition !== 'all') opts.partition = Number(partition)
      if (strategy === 'offset' && startOffset !== '') {
        opts.start_offset = Number(startOffset)
      }
      if (strategy === 'timestamp' && startTimestamp !== '') {
        opts.start_timestamp = new Date(startTimestamp).toISOString()
      }
      const next = await onSearch(opts)
      setResult(next)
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
          <InputGroup className={cn(sdkInputGroupClass, 'h-9 flex-1 px-3')}>
            <Search
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              aria-label="Search topic messages"
              placeholder='Find text anywhere, or JSON filter like user.id == "abc"'
              value={query}
              onValueChange={setQuery}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSearch()
              }}
              className={cn(sdkInputClass, 'font-mono text-xs')}
            />
            <InputClear
              aria-label="Clear search query"
              className={cn(
                'inline-flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer',
                focusRing,
              )}
            >
              <X className="size-3" aria-hidden="true" />
            </InputClear>
          </InputGroup>

          <Button
            onClick={handleSearch}
            disabled={isSearching || trimmedQuery === ''}
            className={sdkButtonClass('primary', 'md', 'h-9 min-w-28 text-xs')}
          >
            {isSearching ? (
              <LoaderCircle
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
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

          <SegmentedControl
            aria-label="Search starting point"
            value={strategy}
            onValueChange={(next) => {
              if (next === 'tail' || next === 'offset' || next === 'timestamp') {
                setStrategy(next)
              }
            }}
            className={sdkSegmentedClass}
          >
            <SegmentedControlIndicator className={sdkSegmentedIndicatorClass} />
            <SegmentedControlItem value="tail" className={sdkSegmentedItemClass}>
              Newest
            </SegmentedControlItem>
            <SegmentedControlItem
              value="offset"
              className={sdkSegmentedItemClass}
            >
              Offset
            </SegmentedControlItem>
            <SegmentedControlItem
              value="timestamp"
              className={sdkSegmentedItemClass}
            >
              Timestamp
            </SegmentedControlItem>
          </SegmentedControl>

          {strategy === 'offset' && (
            <Input
              type="number"
              min={0}
              aria-label="Starting offset"
              placeholder="Offset"
              value={startOffset}
              onValueChange={setStartOffset}
              className={cn(sdkStandaloneInputClass, 'h-8 w-28 font-mono text-xs')}
            />
          )}
          {strategy === 'timestamp' && (
            <Input
              type="datetime-local"
              aria-label="Starting timestamp"
              value={startTimestamp}
              onValueChange={setStartTimestamp}
              className={cn(sdkStandaloneInputClass, 'h-8 w-48 font-mono text-xs')}
            />
          )}

          <Select
            items={partitionItems}
            value={partition}
            onValueChange={(v) => {
              if (v) setPartition(v)
            }}
            disabled={partitions.length === 0}
          >
            <SelectTrigger
              aria-label="Search partition scope"
              className={cn(sdkSelectTriggerClass, 'w-36')}
            >
              <SelectValue />
              <ChevronDown
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </SelectTrigger>
            <SelectContent sideOffset={4} className={sdkSelectContentClass}>
              {partitionItems.map((item) => (
                <SelectItem
                  key={item.value}
                  value={item.value}
                  className={sdkSelectItemClass}
                >
                  {item.label}
                  <SelectItemIndicator>
                    <Check className="size-3.5" aria-hidden="true" />
                  </SelectItemIndicator>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            items={SCAN_LIMITS}
            value={String(scanLimit)}
            onValueChange={(v) => {
              if (v) setScanLimit(Number(v))
            }}
          >
            <SelectTrigger
              aria-label="Scan budget"
              className={cn(sdkSelectTriggerClass, 'w-32 font-mono')}
            >
              <SelectValue />
              <ChevronDown
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </SelectTrigger>
            <SelectContent sideOffset={4} className={sdkSelectContentClass}>
              {SCAN_LIMITS.map((item) => (
                <SelectItem
                  key={item.value}
                  value={item.value}
                  className={cn(sdkSelectItemClass, 'font-mono')}
                >
                  {item.label}
                  <SelectItemIndicator>
                    <Check className="size-3.5" aria-hidden="true" />
                  </SelectItemIndicator>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            items={RESULT_LIMITS}
            value={String(limit)}
            onValueChange={(v) => {
              if (v) setLimit(Number(v))
            }}
          >
            <SelectTrigger
              aria-label="Maximum search results"
              className={cn(sdkSelectTriggerClass, 'w-28 font-mono')}
            >
              <SelectValue />
              <ChevronDown
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </SelectTrigger>
            <SelectContent sideOffset={4} className={sdkSelectContentClass}>
              {RESULT_LIMITS.map((item) => (
                <SelectItem
                  key={item.value}
                  value={item.value}
                  className={cn(sdkSelectItemClass, 'font-mono')}
                >
                  {item.label}
                  <SelectItemIndicator>
                    <Check className="size-3.5" aria-hidden="true" />
                  </SelectItemIndicator>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {error !== null && (
        <p role="alert" className="shrink-0 text-xs text-destructive">
          {error}
        </p>
      )}

      {result !== null && ran !== null && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 rounded-lg border border-border bg-card/60 px-3 py-2 text-xs">
          <span className="text-muted-foreground">
            <span className="font-mono font-semibold text-foreground">
              {formatNumber(result.matched)}
            </span>{' '}
            match{result.matched !== 1 ? 'es' : ''} for{' '}
            <span className="font-mono text-foreground">{ran.query}</span> ·
            scanned{' '}
            <span className="font-mono font-medium text-foreground">
              {formatNumber(result.scanned)}
            </span>
            {result.searchable > result.scanned && (
              <> of {formatNumber(result.searchable)}</>
            )}{' '}
            ·{' '}
            {result.duration_ms < 1000
              ? `${result.duration_ms}ms`
              : `${(result.duration_ms / 1000).toFixed(1)}s`}
          </span>

          {result.timed_out ? (
            <span className="text-amber-600 dark:text-amber-400">
              · timed out — try a narrower scope
            </span>
          ) : result.limit_reached ? (
            <span className="text-amber-600 dark:text-amber-400">
              · capped at {formatNumber(ran.limit)} results
            </span>
          ) : result.truncated ? (
            <span className="text-amber-600 dark:text-amber-400">
              · older messages not searched — widen Scan
            </span>
          ) : null}

          <div className="flex-1" />

          {isStale && (
            <span className="text-amber-600 dark:text-amber-400">
              Options changed — press ↵ to re-run
            </span>
          )}

          {resultMessages.length > 0 && (
            <MessageFilterInput
              value={filterText}
              onChange={setFilterText}
              total={resultMessages.length}
              shown={displayMessages.length}
            />
          )}
        </div>
      )}

      <MessageList
        messages={displayMessages}
        emptyMessage={
          filterText !== '' && resultMessages.length > 0
            ? 'No result matches the filter'
            : result === null
              ? 'Enter a text or JSON expression above and press ↵ to search this topic.'
              : result.truncated
                ? `Nothing matched in the ${formatNumber(result.scanned)} messages scanned — widen Scan or adjust the starting offset.`
                : 'No message in this topic matched the query.'
        }
      />
    </div>
  )
}

const SYNTAX_SECTIONS: {
  title: string
  note?: string
  rows: { query: string; desc: string }[]
}[] = [
  {
    title: 'Text search',
    note: 'Matched anywhere in key or value, case-insensitively.',
    rows: [
      { query: 'payment declined', desc: 'contains this phrase' },
      { query: 'order-4821', desc: 'matches an id in key or body' },
      { query: '"10.0.4.17"', desc: 'quote text containing . > < =' },
      { query: '$100 refund', desc: 'leading $ is literal text' },
    ],
  },
  {
    title: 'JSON field expressions',
    note: 'Dotted paths index into nested JSON objects. Click any example to insert it.',
    rows: [
      { query: 'user.id == "abc"', desc: 'equals string, number, or boolean' },
      { query: 'status != "done"', desc: 'not equals' },
      { query: 'latency > 100', desc: 'numeric comparison (> >= < <=)' },
      { query: 'name ~= "kafka"', desc: 'field contains substring' },
      { query: '$.user.premium', desc: 'field exists (requires $. prefix)' },
    ],
  },
]

function SearchSyntaxHelp({
  onInsertExample,
}: {
  onInsertExample: (q: string) => void
}) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label="Query syntax guide"
        className={sdkButtonClass('outline', 'icon', 'size-9')}
      >
        <CircleHelp className="size-4 text-muted-foreground" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        side="bottom"
        align="end"
        sideOffset={6}
        className={cn(sdkPopoverContentClass, 'w-[28rem] p-0')}
      >
        <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
          <PopoverTitle className="text-xs font-semibold text-foreground">
            Query Syntax
          </PopoverTitle>
          <PopoverClose
            aria-label="Close query syntax guide"
            className={sdkButtonClass('ghost', 'xs', 'size-6 p-0')}
          >
            <X className="size-3.5" aria-hidden="true" />
          </PopoverClose>
        </div>
        <div className="max-h-[65vh] overflow-y-auto">
          {SYNTAX_SECTIONS.map((section) => (
            <div
              key={section.title}
              className="border-b border-border px-4 py-3 last:border-b-0"
            >
              <p className="text-xs font-medium text-foreground">
                {section.title}
              </p>
              {section.note && (
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {section.note}
                </p>
              )}
              <div className="mt-2 flex flex-col gap-1.5">
                {section.rows.map((row) => (
                  <div
                    key={row.query}
                    className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)] items-baseline gap-3"
                  >
                    <PopoverClose
                      onClick={() => onInsertExample(row.query)}
                      className={cn(
                        'justify-self-start rounded bg-muted px-1.5 py-0.5 text-left font-mono text-[11px] text-foreground transition-colors hover:bg-muted/70 cursor-pointer break-all',
                        focusRing,
                      )}
                    >
                      {row.query}
                    </PopoverClose>
                    <span className="text-[11px] text-muted-foreground">
                      {row.desc}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
