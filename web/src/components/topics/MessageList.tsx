import { type ReactNode, useMemo, useRef, useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from '@ui-sdk/react/resizable'
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import { toast } from '@ui-sdk/react/toast'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ListFilter,
  MessageSquare,
  X,
} from 'lucide-react'
import type { Message } from '../../types/topic'
import { cn, formatBytes, formatNumber, relativeTime } from '../../lib/utils'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'
import {
  focusRing,
  sdkButtonClass,
  sdkInputClass,
  sdkInputGroupClass,
  sdkResizableHandleClass,
  sdkSegmentedClass,
  sdkSegmentedIndicatorClass,
  sdkSegmentedItemClass,
} from '#/components/sdk/styles'

export function MessageFilterInput({
  value,
  onChange,
  total,
  shown,
}: {
  value: string
  onChange: (next: string) => void
  total: number
  shown: number
}) {
  return (
    <div className="flex items-center gap-2">
      {value !== '' && (
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          {formatNumber(shown)} / {formatNumber(total)}
        </span>
      )}
      <InputGroup className={cn(sdkInputGroupClass, 'h-7 w-60')}>
        <ListFilter
          className="size-3.5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          type="search"
          aria-label="Filter loaded messages"
          placeholder={`Filter ${formatNumber(total)} loaded…`}
          value={value}
          onValueChange={onChange}
          className={cn(sdkInputClass, 'text-xs')}
        />
        <InputClear
          aria-label="Clear filter"
          className={cn(
            'inline-flex size-4 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer',
            focusRing,
          )}
        >
          <X className="size-3" aria-hidden="true" />
        </InputClear>
      </InputGroup>
    </div>
  )
}

export function filterMessages(messages: Message[], text: string): Message[] {
  if (text === '') return messages
  const q = text.toLowerCase()
  return messages.filter(
    (m) =>
      (m.key_encoding !== 'base64' && (m.key?.toLowerCase().includes(q) ?? false)) ||
      (m.value_encoding !== 'base64' && m.value.toLowerCase().includes(q)),
  )
}

function summarizePayload(message: Message): { text: string; isBinary: boolean } {
  if (message.value_encoding === 'base64') {
    return { text: '[binary payload]', isBinary: true }
  }
  const compact = message.value.replace(/\s+/g, ' ').trim()
  if (compact.length <= 140) return { text: compact || '(empty)', isBinary: false }
  return { text: `${compact.slice(0, 140)}…`, isBinary: false }
}

const JSON_TOKEN_RE =
  /("(?:\\.|[^"\\])*"(?=\s*:))|("(?:\\.|[^"\\])*")|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g

function renderHighlightedJson(source: string): ReactNode[] {
  const parts: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  let tokenIdx = 0

  JSON_TOKEN_RE.lastIndex = 0
  while ((match = JSON_TOKEN_RE.exec(source)) !== null) {
    if (match.index > lastIndex) {
      parts.push(source.slice(lastIndex, match.index))
    }
    const [full, keyTok, strTok, boolNullTok, numTok] = match
    if (keyTok) {
      parts.push(
        <span key={tokenIdx++} className="text-sky-700 dark:text-sky-300">
          {full}
        </span>,
      )
    } else if (strTok) {
      parts.push(
        <span
          key={tokenIdx++}
          className="text-emerald-700 dark:text-emerald-300"
        >
          {full}
        </span>,
      )
    } else if (boolNullTok) {
      parts.push(
        <span
          key={tokenIdx++}
          className="text-violet-700 dark:text-violet-300"
        >
          {full}
        </span>,
      )
    } else if (numTok) {
      parts.push(
        <span key={tokenIdx++} className="text-amber-700 dark:text-amber-300">
          {full}
        </span>,
      )
    }
    lastIndex = match.index + full.length
  }
  if (lastIndex < source.length) {
    parts.push(source.slice(lastIndex))
  }
  return parts
}

export function MessageList({
  messages,
  emptyMessage,
  emptyAction,
}: {
  messages: Message[]
  emptyMessage: string
  emptyAction?: ReactNode
}) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null)
  const [timeMode, setTimeMode] = useState<'rel' | 'abs'>('rel')
  const { copy, isCopied } = useCopyToClipboard()
  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  const cursorRef = useRef<string | null>(null)

  const key = (m: Message) => `${m.partition}-${m.offset}`

  const selectedIndex = useMemo(
    () =>
      selectedKey !== null
        ? messages.findIndex((m) => key(m) === selectedKey)
        : -1,
    [messages, selectedKey],
  )

  const effectiveSelectedKey = selectedIndex >= 0 ? selectedKey : null
  const selectedMessage = selectedIndex >= 0 ? messages[selectedIndex] : null

  function selectIndex(idx: number) {
    if (idx < 0 || idx >= messages.length) return
    const nextKey = key(messages[idx])
    cursorRef.current = nextKey
    setSelectedKey(nextKey)
    const btn = rowRefs.current.get(nextKey)
    btn?.scrollIntoView({ block: 'nearest' })
  }

  function handleListKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      if (effectiveSelectedKey !== null) {
        e.preventDefault()
        setSelectedKey(null)
      }
      return
    }
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
    if (messages.length === 0) return
    e.preventDefault()
    const cursor = effectiveSelectedKey ?? cursorRef.current
    const idx = messages.findIndex((m) => key(m) === cursor)
    let next: number
    if (idx === -1) {
      next = e.key === 'ArrowDown' ? 0 : messages.length - 1
    } else {
      next =
        e.key === 'ArrowDown'
          ? Math.min(idx + 1, messages.length - 1)
          : Math.max(idx - 1, 0)
    }
    selectIndex(next)
    rowRefs.current.get(key(messages[next]))?.focus()
  }

  if (messages.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/30 px-6 py-12 text-center">
        <div className="flex size-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
          <MessageSquare className="size-4" aria-hidden="true" />
        </div>
        <p className="max-w-sm text-sm text-muted-foreground">{emptyMessage}</p>
        {emptyAction}
      </div>
    )
  }

  const showAbsolute = timeMode === 'abs'
  const isSplit = selectedMessage !== null

  const streamPanel = (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex shrink-0 items-center gap-2.5 border-b border-border bg-muted/40 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        <span className="w-8 shrink-0">Part</span>
        <span className={cn('shrink-0', isSplit ? 'w-14' : 'w-20')}>Offset</span>
        <div
          className={cn(
            'flex shrink-0 items-center gap-1.5',
            showAbsolute ? 'w-40' : isSplit ? 'w-24' : 'w-28',
          )}
        >
          <span>Time</span>
          <SegmentedControl
            aria-label="Timestamp format"
            value={timeMode}
            onValueChange={(next) => {
              if (next === 'rel' || next === 'abs') setTimeMode(next)
            }}
            className="relative isolate inline-flex items-center rounded border border-border bg-background/80 p-0.5"
          >
            <SegmentedControlIndicator className="rounded-xs bg-muted shadow-2xs" />
            <SegmentedControlItem
              value="rel"
              className="relative z-1 cursor-pointer rounded-xs px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal text-muted-foreground data-checked:text-foreground"
            >
              Rel
            </SegmentedControlItem>
            <SegmentedControlItem
              value="abs"
              className="relative z-1 cursor-pointer rounded-xs px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal text-muted-foreground data-checked:text-foreground"
            >
              Abs
            </SegmentedControlItem>
          </SegmentedControl>
        </div>
        <span className={cn('shrink-0', isSplit ? 'w-24' : 'w-36')}>Key</span>
        <span className="min-w-0 flex-1">Payload</span>
        <span className="w-14 shrink-0 text-right">Size</span>
      </div>

      <div
        role="listbox"
        aria-label="Messages"
        className="min-h-0 flex-1 divide-y divide-border overflow-y-auto"
        onKeyDown={handleListKeyDown}
      >
        {messages.map((m, i) => {
          const mKey = key(m)
          const selected = effectiveSelectedKey === mKey
          const preview = summarizePayload(m)
          return (
            <Button
              key={mKey}
              role="option"
              aria-label={`Partition ${m.partition} offset ${m.offset}${m.key ? ` ${m.key}` : ''}`}
              aria-selected={selected}
              tabIndex={selected || (effectiveSelectedKey === null && i === 0) ? 0 : -1}
              ref={(el) => {
                if (el) rowRefs.current.set(mKey, el)
                else rowRefs.current.delete(mKey)
              }}
              onClick={() => {
                cursorRef.current = mKey
                setSelectedKey(selected ? null : mKey)
                rowRefs.current.get(mKey)?.scrollIntoView({ block: 'nearest' })
              }}
              className={cn(
                'flex w-full items-center gap-2.5 border-l-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                selected
                  ? 'border-l-amber-500 bg-muted/65 text-foreground'
                  : 'border-l-transparent bg-transparent text-foreground hover:bg-muted/35',
              )}
            >
              <span className="w-8 shrink-0">
                <span className="inline-flex rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-muted-foreground">
                  P{m.partition}
                </span>
              </span>
              <span
                className={cn(
                  'shrink-0 font-mono tabular-nums text-muted-foreground',
                  isSplit ? 'w-14' : 'w-20',
                )}
              >
                {formatNumber(m.offset)}
              </span>
              <span
                className={cn(
                  'shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground',
                  showAbsolute ? 'w-40' : isSplit ? 'w-24' : 'w-28',
                )}
              >
                {showAbsolute
                  ? new Date(m.timestamp).toLocaleString()
                  : relativeTime(m.timestamp)}
              </span>
              <span
                className={cn(
                  'shrink-0 truncate font-mono',
                  isSplit ? 'w-24' : 'w-36',
                )}
              >
                {m.key == null ? (
                  <span className="text-muted-foreground/70">(null)</span>
                ) : m.key_encoding === 'base64' ? (
                  <span className="italic text-muted-foreground">[binary]</span>
                ) : (
                  <span className="font-medium text-foreground">{m.key}</span>
                )}
              </span>
              <span
                className={cn(
                  'min-w-0 flex-1 truncate font-mono text-[11px]',
                  preview.isBinary
                    ? 'italic text-muted-foreground'
                    : 'text-muted-foreground',
                )}
              >
                {preview.text}
              </span>
              <span className="w-14 shrink-0 text-right font-mono text-[11px] tabular-nums text-muted-foreground">
                {formatBytes(m.size)}
              </span>
            </Button>
          )
        })}
      </div>
    </div>
  )

  if (!selectedMessage) {
    return <div className="min-h-0 flex-1 flex flex-col">{streamPanel}</div>
  }

  return (
    <Resizable
      autoSaveId="kpanel-message-split"
      className="min-h-0 flex-1"
    >
      <ResizablePanel id="message-stream" defaultSize={56} minSize={30} className="flex min-h-0 flex-col">
        {streamPanel}
      </ResizablePanel>
      <ResizableHandle
        aria-label="Resize message inspector"
        className={sdkResizableHandleClass}
      >
        <div className="h-10 w-1 rounded-full bg-border transition-colors group-hover:bg-muted-foreground/60 group-data-dragging:bg-foreground" />
      </ResizableHandle>
      <ResizablePanel id="message-inspector" defaultSize={44} minSize={28} className="flex min-h-0 flex-col">
        <MessageDetailPanel
          message={selectedMessage}
          hasPrev={selectedIndex > 0}
          hasNext={selectedIndex < messages.length - 1}
          onPrev={() => selectIndex(selectedIndex - 1)}
          onNext={() => selectIndex(selectedIndex + 1)}
          onClose={() => setSelectedKey(null)}
          isCopied={isCopied}
          onCopy={copy}
        />
      </ResizablePanel>
    </Resizable>
  )
}

interface MessageDetailPanelProps {
  message: Message
  hasPrev: boolean
  hasNext: boolean
  onPrev: () => void
  onNext: () => void
  onClose: () => void
  isCopied: (key?: string) => boolean
  onCopy: (text: string, key?: string) => Promise<boolean>
}

type InspectorTab = 'formatted' | 'raw' | 'headers'

function MessageDetailPanel({
  message,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
  isCopied,
  onCopy,
}: MessageDetailPanelProps) {
  const [view, setView] = useState<InspectorTab>('formatted')
  const msgKey = `${message.partition}-${message.offset}`
  const headerEntries = Object.entries(message.headers)

  const parsedJson = useMemo(() => {
    if (message.value_encoding === 'base64') return { isJson: false, text: '' }
    try {
      const parsed = JSON.parse(message.value)
      return { isJson: true, text: JSON.stringify(parsed, null, 2) }
    } catch {
      return { isJson: false, text: message.value }
    }
  }, [message.value, message.value_encoding])

  async function copyWithToast(text: string, keyId: string, label: string) {
    const ok = await onCopy(text, keyId)
    if (ok) toast.success(`${label} copied`)
    else toast.error(`Could not copy ${label.toLowerCase()}`)
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/35 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="inline-flex rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-300">
            P{message.partition}
          </span>
          <span className="truncate font-mono text-xs font-semibold tabular-nums text-foreground">
            Offset {formatNumber(message.offset)}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            aria-label="Previous message"
            disabled={!hasPrev}
            onClick={onPrev}
            className={sdkButtonClass('ghost', 'xs', 'size-6 p-0')}
          >
            <ChevronUp className="size-3.5" aria-hidden="true" />
          </Button>
          <Button
            aria-label="Next message"
            disabled={!hasNext}
            onClick={onNext}
            className={sdkButtonClass('ghost', 'xs', 'size-6 p-0')}
          >
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </Button>
          <span className="mx-0.5 h-3.5 w-px bg-border" aria-hidden="true" />
          <Button
            aria-label="Close message inspector"
            onClick={onClose}
            className={sdkButtonClass('ghost', 'xs', 'size-6 p-0')}
          >
            <X className="size-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-background/40 px-3.5 py-2 text-[11px] text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span title={message.timestamp} className="font-mono tabular-nums">
            {new Date(message.timestamp).toLocaleString()}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{formatBytes(message.size)}</span>
          {parsedJson.isJson && (
            <>
              <span aria-hidden="true">·</span>
              <span className="rounded bg-emerald-500/10 px-1.5 py-0.2 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                JSON
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button
            onClick={() =>
              copyWithToast(message.value, `value-${msgKey}`, 'Value')
            }
            className={sdkButtonClass('outline', 'xs', 'h-6 px-2 text-[11px]')}
          >
            {isCopied(`value-${msgKey}`) ? (
              <Check className="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="size-3" aria-hidden="true" />
            )}
            Value
          </Button>
          <Button
            onClick={() =>
              copyWithToast(
                JSON.stringify(message, null, 2),
                `msg-${msgKey}`,
                'Full message',
              )
            }
            className={sdkButtonClass('outline', 'xs', 'h-6 px-2 text-[11px]')}
          >
            {isCopied(`msg-${msgKey}`) ? (
              <Check className="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="size-3" aria-hidden="true" />
            )}
            JSON
          </Button>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2 text-xs">
          <span className="shrink-0 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            Key
          </span>
          {message.key == null ? (
            <span className="font-mono text-xs italic text-muted-foreground">
              (null)
            </span>
          ) : message.key_encoding === 'base64' ? (
            <span className="font-mono text-xs italic text-muted-foreground">
              [binary — base64]
            </span>
          ) : (
            <span className="truncate font-mono text-xs font-medium text-foreground">
              {message.key}
            </span>
          )}
        </div>
        {message.key != null && message.key_encoding !== 'base64' && (
          <Button
            aria-label="Copy message key"
            onClick={() =>
              copyWithToast(message.key!, `key-${msgKey}`, 'Message key')
            }
            className={sdkButtonClass('ghost', 'xs', 'size-6 shrink-0 p-0')}
          >
            {isCopied(`key-${msgKey}`) ? (
              <Check className="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Copy className="size-3" aria-hidden="true" />
            )}
          </Button>
        )}
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-2.5 pb-1.5">
        <SegmentedControl
          aria-label="Message payload view"
          value={view}
          onValueChange={(next) => {
            if (next === 'formatted' || next === 'raw' || next === 'headers') {
              setView(next)
            }
          }}
          className={sdkSegmentedClass}
        >
          <SegmentedControlIndicator className={sdkSegmentedIndicatorClass} />
          <SegmentedControlItem
            value="formatted"
            className={cn(sdkSegmentedItemClass, 'h-6 px-2 text-[11px]')}
          >
            Formatted
          </SegmentedControlItem>
          <SegmentedControlItem
            value="raw"
            className={cn(sdkSegmentedItemClass, 'h-6 px-2 text-[11px]')}
          >
            Raw
          </SegmentedControlItem>
          <SegmentedControlItem
            value="headers"
            className={cn(sdkSegmentedItemClass, 'h-6 px-2 text-[11px]')}
          >
            Headers ({headerEntries.length})
          </SegmentedControlItem>
        </SegmentedControl>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-3.5">
        {view === 'headers' ? (
          headerEntries.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
              No headers on this record.
            </div>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background/60">
              {headerEntries.map(([k, v]) => (
                <div
                  key={k}
                  className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-3 px-3 py-2 font-mono text-xs"
                >
                  <span className="break-all text-muted-foreground">{k}</span>
                  <span className="break-all text-foreground">{v}</span>
                </div>
              ))}
            </div>
          )
        ) : message.value_encoding === 'base64' ? (
          <div className="rounded-lg border border-border bg-background/60 p-3 font-mono text-xs italic text-muted-foreground">
            [binary — base64 encoded payload ({formatBytes(message.size)})]
          </div>
        ) : view === 'formatted' && parsedJson.isJson ? (
          <pre className="m-0 overflow-x-auto rounded-lg border border-border bg-background/70 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words text-foreground">
            {renderHighlightedJson(parsedJson.text)}
          </pre>
        ) : (
          <pre className="m-0 overflow-x-auto rounded-lg border border-border bg-background/70 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-all text-foreground">
            {view === 'formatted' ? parsedJson.text : message.value}
          </pre>
        )}
      </div>
    </div>
  )
}
