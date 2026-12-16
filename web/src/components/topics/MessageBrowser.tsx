import { useEffect, useRef, useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Toggle } from '@ui-sdk/react/toggle'
import { Download, LoaderCircle, Radio } from 'lucide-react'
import { OptionSelect } from '#/components/shared/OptionSelect'
import { sdkButtonClass, sdkToggleClass } from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'
import type { Message, PeekRequest } from '#/types/topic'
import { MessageList, MessageListTools, filterMessages } from './MessageList'
import {
  NEWEST,
  StartPointControls,
  partitionOptions,
  startPointRequest,
  type StartPoint,
} from './StartPoint'

const LIVE_INTERVALS = [
  { value: '1000', label: '1s' },
  { value: '2000', label: '2s' },
  { value: '5000', label: '5s' },
  { value: '10000', label: '10s' },
  { value: '30000', label: '30s' },
  { value: '60000', label: '1m' },
]

const FETCH_LIMITS = [10, 20, 50, 100, 200, 500].map((n) => ({
  value: String(n),
  label: `${n} msgs`,
}))

function LiveToggle({ live, onLiveChange }: { live: boolean; onLiveChange: (live: boolean) => void }) {
  return (
    <Toggle
      pressed={live}
      onPressedChange={onLiveChange}
      aria-label="Live tail messages"
      className={sdkToggleClass}
    >
      <span className="relative flex size-2 items-center justify-center">
        {live && (
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-75" />
        )}
        <span
          className={cn(
            'relative inline-flex size-1.5 rounded-full',
            live ? 'bg-emerald-500' : 'bg-muted-foreground/50',
          )}
        />
      </span>
      <Radio className="size-3.5" aria-hidden="true" />
      Live
    </Toggle>
  )
}

interface MessageBrowserProps {
  clusterId: string
  topicName: string
  messages: Message[]
  isLoading: boolean
  partitions: number[]
  initialPartition?: number
  /** Live tail pauses while the browser is hidden. */
  isVisible?: boolean
  onFetch: (opts: PeekRequest) => void
}

/** Fetches records from a start point, once or repeatedly in live-tail mode. */
export function MessageBrowser({
  clusterId,
  topicName,
  messages,
  isLoading,
  partitions,
  initialPartition,
  isVisible = true,
  onFetch,
}: MessageBrowserProps) {
  const [limit, setLimit] = useState(20)
  const [partition, setPartition] = useState(
    initialPartition != null ? String(initialPartition) : 'all',
  )
  // Follow the partition the parent asks for (e.g. a "view messages" link on a partition row).
  const [prevInitialPartition, setPrevInitialPartition] = useState(initialPartition)
  if (initialPartition !== prevInitialPartition) {
    setPrevInitialPartition(initialPartition)
    if (initialPartition != null) setPartition(String(initialPartition))
  }
  const [start, setStart] = useState<StartPoint>(NEWEST)
  const [isLive, setIsLive] = useState(false)
  const [liveIntervalMs, setLiveIntervalMs] = useState(5_000)
  const [filterText, setFilterText] = useState('')

  function fetchMessages() {
    onFetch({
      limit,
      partition: partition === 'all' ? undefined : Number(partition),
      ...startPointRequest(start),
    })
  }

  // The interval always calls the latest fetchMessages, with current options.
  const fetchRef = useRef(fetchMessages)
  fetchRef.current = fetchMessages

  useEffect(() => {
    if (!isLive || !isVisible) return
    fetchRef.current()
    const id = setInterval(() => fetchRef.current(), liveIntervalMs)
    return () => clearInterval(id)
  }, [isLive, liveIntervalMs, isVisible])

  const displayMessages = filterMessages(messages, filterText)

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-xl border border-border bg-card/70 px-3 py-2">
        <StartPointControls
          label="Fetch starting point"
          tailLabel="Last N"
          offsetPlaceholder="Start offset"
          value={start}
          onChange={setStart}
        />
        <OptionSelect
          label="Select partition"
          options={partitionOptions(partitions)}
          value={partition}
          onValueChange={setPartition}
          disabled={partitions.length === 0}
          className="w-36"
        />
        <OptionSelect
          label="Message fetch limit"
          options={FETCH_LIMITS}
          value={String(limit)}
          onValueChange={(v) => setLimit(Number(v))}
          className="w-28 font-mono"
          itemClassName="font-mono"
        />

        <Button
          onClick={fetchMessages}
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

        <LiveToggle live={isLive} onLiveChange={setIsLive} />
        {isLive && (
          <OptionSelect
            label="Live tail interval"
            options={LIVE_INTERVALS}
            value={String(liveIntervalMs)}
            onValueChange={(v) => setLiveIntervalMs(Number(v))}
            className="w-20 font-mono"
            itemClassName="font-mono"
          />
        )}

        <div className="flex-1" />

        {messages.length > 0 && (
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-xs tabular-nums text-muted-foreground">
              {formatNumber(messages.length)} loaded
            </span>
            <MessageListTools
              value={filterText}
              onChange={setFilterText}
              total={messages.length}
              shown={displayMessages}
              clusterId={clusterId}
              topicName={topicName}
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
          messages.length === 0 && (
            <Button
              onClick={fetchMessages}
              disabled={isLoading}
              className={sdkButtonClass('primary', 'sm')}
            >
              <Download className="size-3.5" aria-hidden="true" />
              Fetch latest {limit} messages
            </Button>
          )
        }
      />
    </div>
  )
}
