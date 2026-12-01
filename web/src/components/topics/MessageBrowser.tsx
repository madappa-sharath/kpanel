import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Input } from '@ui-sdk/react/input'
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
import { Toggle } from '@ui-sdk/react/toggle'
import {
  Check,
  ChevronDown,
  Download,
  LoaderCircle,
  Radio,
} from 'lucide-react'
import type { Message, PeekRequest } from '../../types/topic'
import { cn, formatNumber } from '../../lib/utils'
import {
  sdkButtonClass,
  sdkSegmentedClass,
  sdkSegmentedIndicatorClass,
  sdkSegmentedItemClass,
  sdkSelectContentClass,
  sdkSelectItemClass,
  sdkSelectTriggerClass,
  sdkStandaloneInputClass,
  sdkToggleClass,
} from '#/components/sdk/styles'
import { MessageFilterInput, MessageList, filterMessages } from './MessageList'

const LIVE_INTERVALS = [
  { value: '1000', label: '1s', ms: 1_000 },
  { value: '2000', label: '2s', ms: 2_000 },
  { value: '5000', label: '5s', ms: 5_000 },
  { value: '10000', label: '10s', ms: 10_000 },
  { value: '30000', label: '30s', ms: 30_000 },
  { value: '60000', label: '1m', ms: 60_000 },
]

const FETCH_LIMITS = [10, 20, 50, 100, 200, 500].map((n) => ({
  value: String(n),
  label: `${n} msgs`,
}))

type Strategy = 'tail' | 'offset' | 'timestamp'

interface MessageBrowserProps {
  messages: Message[]
  isLoading: boolean
  partitions: number[]
  initialPartition?: number
  isVisible?: boolean
  onFetch: (opts: PeekRequest) => void
}

export function MessageBrowser({
  messages,
  isLoading,
  partitions,
  initialPartition,
  isVisible = true,
  onFetch,
}: MessageBrowserProps) {
  const [limit, setLimit] = useState(20)
  const [partition, setPartition] = useState<string>(
    initialPartition != null ? String(initialPartition) : 'all',
  )
  const [prevInitialPartition, setPrevInitialPartition] =
    useState(initialPartition)
  if (initialPartition !== prevInitialPartition) {
    setPrevInitialPartition(initialPartition)
    if (initialPartition != null) {
      setPartition(String(initialPartition))
    }
  }
  const [strategy, setStrategy] = useState<Strategy>('tail')
  const [startOffset, setStartOffset] = useState('')
  const [startTimestamp, setStartTimestamp] = useState('')
  const [isLive, setIsLive] = useState(false)
  const [liveIntervalMs, setLiveIntervalMs] = useState(5_000)
  const [filterText, setFilterText] = useState('')
  const liveCallbackRef = useRef<() => void>(() => {})

  const partitionItems = useMemo(
    () => [
      { value: 'all', label: 'All partitions' },
      ...partitions.map((p) => ({ value: String(p), label: `Partition ${p}` })),
    ],
    [partitions],
  )

  function buildOpts(): PeekRequest {
    const opts: PeekRequest = {
      limit,
      partition: partition === 'all' ? undefined : Number(partition),
    }
    if (strategy === 'offset' && startOffset !== '') {
      opts.start_offset = Number(startOffset)
    }
    if (strategy === 'timestamp' && startTimestamp !== '') {
      opts.start_timestamp = new Date(startTimestamp).toISOString()
    }
    return opts
  }

  function handleFetch() {
    onFetch(buildOpts())
  }

  // Keep ref in sync with latest closure for the polling interval.
  liveCallbackRef.current = () => onFetch(buildOpts())

  useEffect(() => {
    if (!isLive || !isVisible) return
    liveCallbackRef.current()
    const id = setInterval(() => liveCallbackRef.current(), liveIntervalMs)
    return () => clearInterval(id)
  }, [isLive, liveIntervalMs, isVisible])

  const displayMessages = filterMessages(messages, filterText)

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-border bg-card/70 px-3 py-2">
        <SegmentedControl
          aria-label="Fetch starting point"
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
            Last N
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
            placeholder="Start offset"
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
            aria-label="Select partition"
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
          items={FETCH_LIMITS}
          value={String(limit)}
          onValueChange={(v) => {
            if (v) setLimit(Number(v))
          }}
        >
          <SelectTrigger
            aria-label="Message fetch limit"
            className={cn(sdkSelectTriggerClass, 'w-28 font-mono')}
          >
            <SelectValue />
            <ChevronDown
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
          </SelectTrigger>
          <SelectContent sideOffset={4} className={sdkSelectContentClass}>
            {FETCH_LIMITS.map((item) => (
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

        <Button
          onClick={handleFetch}
          disabled={isLoading}
          className={sdkButtonClass('primary', 'sm')}
        >
          {isLoading ? (
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Download className="size-3.5" aria-hidden="true" />
          )}
          {isLoading ? 'Loading…' : 'Fetch'}
        </Button>

        <Toggle
          pressed={isLive}
          onPressedChange={setIsLive}
          aria-label="Live tail messages"
          className={sdkToggleClass}
        >
          <span className="relative flex size-2 items-center justify-center">
            {isLive && (
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-75" />
            )}
            <span
              className={cn(
                'relative inline-flex size-1.5 rounded-full',
                isLive ? 'bg-emerald-500' : 'bg-muted-foreground/50',
              )}
            />
          </span>
          <Radio className="size-3.5" aria-hidden="true" />
          Live
        </Toggle>

        {isLive && (
          <Select
            items={LIVE_INTERVALS}
            value={String(liveIntervalMs)}
            onValueChange={(v) => {
              if (v) setLiveIntervalMs(Number(v))
            }}
          >
            <SelectTrigger
              aria-label="Live tail interval"
              className={cn(sdkSelectTriggerClass, 'w-20 font-mono')}
            >
              <SelectValue />
              <ChevronDown
                className="size-3.5 shrink-0 text-muted-foreground"
                aria-hidden="true"
              />
            </SelectTrigger>
            <SelectContent sideOffset={4} className={sdkSelectContentClass}>
              {LIVE_INTERVALS.map((item) => (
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
        )}

        <div className="flex-1" />

        {messages.length > 0 && (
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {formatNumber(messages.length)} loaded
            </span>
            <MessageFilterInput
              value={filterText}
              onChange={setFilterText}
              total={messages.length}
              shown={displayMessages.length}
            />
          </div>
        )}
      </div>

      <MessageList
        messages={displayMessages}
        emptyMessage={
          filterText !== '' && messages.length > 0
            ? 'No loaded message matches the filter'
            : 'Click Fetch to inspect recent records, or toggle Live to tail incoming messages.'
        }
        emptyAction={
          messages.length === 0 ? (
            <Button
              onClick={handleFetch}
              disabled={isLoading}
              className={sdkButtonClass('primary', 'sm')}
            >
              <Download className="size-3.5" aria-hidden="true" />
              Fetch latest {limit} messages
            </Button>
          ) : undefined
        }
      />
    </div>
  )
}
