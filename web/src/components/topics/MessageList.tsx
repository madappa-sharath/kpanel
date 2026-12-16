import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Resizable, ResizableHandle, ResizablePanel } from '@ui-sdk/react/resizable'
import { ListFilter, MessageSquare } from 'lucide-react'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { SearchField } from '#/components/shared/SearchField'
import { sdkResizableHandleClass } from '#/components/sdk/styles'
import { cn, formatBytes, formatNumber, relativeTime } from '#/lib/utils'
import type { Message } from '#/types/topic'
import { MessageExportMenu } from './MessageExportMenu'
import { MessageInspector } from './MessageInspector'
import { messageId, summarizePayload } from './messageFormat'

export { filterMessages } from './messageFormat'

/**
 * Filter box and Export menu above the message list. Export writes the rows
 * the filter leaves shown.
 */
export function MessageListTools({
  value,
  onChange,
  total,
  shown,
  clusterId,
  topicName,
}: {
  value: string
  onChange: (next: string) => void
  total: number
  shown: Message[]
  clusterId: string
  topicName: string
}) {
  const narrowed = shown.length < total
  return (
    <div className="flex items-center gap-2">
      {value !== '' && (
        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
          {formatNumber(shown.length)} / {formatNumber(total)}
        </span>
      )}
      <SearchField
        label="Filter loaded messages"
        clearLabel="Clear filter"
        placeholder={`Filter ${formatNumber(total)} loaded…`}
        icon={ListFilter}
        value={value}
        onValueChange={onChange}
        className="h-7 w-60"
        inputClassName="text-xs"
      />
      <MessageExportMenu
        messages={shown}
        narrowed={narrowed}
        clusterId={clusterId}
        topicName={topicName}
      />
    </div>
  )
}

type TimeMode = 'rel' | 'abs'

/** Column widths shrink while the inspector takes up half the space. */
function columnWidths(isSplit: boolean, timeMode: TimeMode) {
  return {
    offset: isSplit ? 'w-14' : 'w-20',
    time: timeMode === 'abs' ? 'w-40' : isSplit ? 'w-24' : 'w-28',
    key: isSplit ? 'w-24' : 'w-36',
  }
}

type Columns = ReturnType<typeof columnWidths>

const timeToggleItemClass =
  'relative z-1 cursor-pointer rounded-xs px-1.5 py-0.5 text-[10px] font-medium normal-case tracking-normal text-muted-foreground data-checked:text-foreground'

function ListHeader({
  columns,
  timeMode,
  onTimeModeChange,
}: {
  columns: Columns
  timeMode: TimeMode
  onTimeModeChange: (mode: TimeMode) => void
}) {
  return (
    <div className="flex shrink-0 items-center gap-2.5 border-b border-border bg-muted/40 px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
      <span className="w-8 shrink-0">Part</span>
      <span className={cn('shrink-0', columns.offset)}>Offset</span>
      <div className={cn('flex shrink-0 items-center gap-1.5', columns.time)}>
        <span>Time</span>
        <FilterTabs
          label="Timestamp format"
          value={timeMode}
          onValueChange={onTimeModeChange}
          className="relative isolate inline-flex items-center rounded border border-border bg-background/80 p-0.5"
          indicatorClassName="rounded-xs bg-muted shadow-2xs"
          itemClassName={timeToggleItemClass}
          options={[
            { value: 'rel', label: 'Rel' },
            { value: 'abs', label: 'Abs' },
          ]}
        />
      </div>
      <span className={cn('shrink-0', columns.key)}>Key</span>
      <span className="min-w-0 flex-1">Payload</span>
      <span className="w-14 shrink-0 text-right">Size</span>
    </div>
  )
}

function MessageKeyPreview({ message }: { message: Message }) {
  if (message.key == null) return <span className="text-muted-foreground/70">(null)</span>
  if (message.key_encoding === 'base64') {
    return <span className="italic text-muted-foreground">[binary]</span>
  }
  return <span className="font-medium text-foreground">{message.key}</span>
}

interface MessageRowProps {
  message: Message
  columns: Columns
  timeMode: TimeMode
  selected: boolean
  focusable: boolean
  buttonRef: (el: HTMLButtonElement | null) => void
  onClick: () => void
}

function MessageRow({
  message,
  columns,
  timeMode,
  selected,
  focusable,
  buttonRef,
  onClick,
}: MessageRowProps) {
  const preview = summarizePayload(message)
  const muted = 'font-mono tabular-nums text-muted-foreground'

  return (
    <Button
      role="option"
      aria-label={`Partition ${message.partition} offset ${message.offset}${message.key ? ` ${message.key}` : ''}`}
      aria-selected={selected}
      tabIndex={focusable ? 0 : -1}
      ref={buttonRef}
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2.5 border-l-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        selected
          ? 'border-l-amber-500 bg-muted/65 text-foreground'
          : 'border-l-transparent bg-transparent text-foreground hover:bg-muted/35',
      )}
    >
      <span className="w-8 shrink-0">
        <span className="inline-flex rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-muted-foreground">
          P{message.partition}
        </span>
      </span>
      <span className={cn('shrink-0', muted, columns.offset)}>{formatNumber(message.offset)}</span>
      <span className={cn('shrink-0 text-[11px]', muted, columns.time)}>
        {timeMode === 'abs'
          ? new Date(message.timestamp).toLocaleString()
          : relativeTime(message.timestamp)}
      </span>
      <span className={cn('shrink-0 truncate font-mono', columns.key)}>
        <MessageKeyPreview message={message} />
      </span>
      <span
        className={cn(
          'min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground',
          preview.isBinary && 'italic',
        )}
      >
        {preview.text}
      </span>
      <span className={cn('w-14 shrink-0 text-right text-[11px]', muted)}>
        {formatBytes(message.size)}
      </span>
    </Button>
  )
}

function EmptyMessages({ message, action }: { message: string; action?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-card/30 px-6 py-12 text-center">
      <div className="flex size-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
        <MessageSquare className="size-4" aria-hidden="true" />
      </div>
      <p className="max-w-sm text-sm text-muted-foreground">{message}</p>
      {action}
    </div>
  )
}

/**
 * Keyboard-navigable message stream. Selecting a row opens the inspector in a
 * resizable split; arrow keys move the selection and Escape closes it.
 */
export function MessageList({
  messages,
  emptyMessage,
  emptyAction,
}: {
  messages: Message[]
  emptyMessage: string
  emptyAction?: ReactNode
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [timeMode, setTimeMode] = useState<TimeMode>('rel')
  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map())
  // Last row the user moved to, kept after the inspector closes so arrows resume from there.
  const cursorRef = useRef<string | null>(null)
  // Opening or closing the inspector remounts the list, so focus is restored once the row renders.
  const pendingFocusRef = useRef<string | null>(null)

  const selectedIndex = useMemo(
    () => (selectedId === null ? -1 : messages.findIndex((m) => messageId(m) === selectedId)),
    [messages, selectedId],
  )
  // The selected message can disappear when the list is refiltered or reloaded.
  const selectedMessage = selectedIndex >= 0 ? messages[selectedIndex] : null
  const activeId = selectedMessage ? selectedId : null

  function selectIndex(index: number) {
    if (index < 0 || index >= messages.length) return
    const id = messageId(messages[index])
    cursorRef.current = id
    setSelectedId(id)
    rowRefs.current.get(id)?.scrollIntoView({ block: 'nearest' })
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (activeId !== null) {
        e.preventDefault()
        pendingFocusRef.current = activeId
        setSelectedId(null)
      }
      return
    }
    if ((e.key !== 'ArrowUp' && e.key !== 'ArrowDown') || messages.length === 0) return
    e.preventDefault()

    const cursor = activeId ?? cursorRef.current
    const current = messages.findIndex((m) => messageId(m) === cursor)
    const last = messages.length - 1
    const down = e.key === 'ArrowDown'
    let next: number
    if (current === -1) next = down ? 0 : last
    else next = down ? Math.min(current + 1, last) : Math.max(current - 1, 0)

    selectIndex(next)
    rowRefs.current.get(messageId(messages[next]))?.focus()
  }

  if (messages.length === 0) {
    return <EmptyMessages message={emptyMessage} action={emptyAction} />
  }

  const columns = columnWidths(selectedMessage !== null, timeMode)

  const stream = (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-card">
      <ListHeader columns={columns} timeMode={timeMode} onTimeModeChange={setTimeMode} />
      <div
        role="listbox"
        aria-label="Messages"
        className="min-h-0 flex-1 divide-y divide-border overflow-y-auto"
        onKeyDown={handleKeyDown}
      >
        {messages.map((message, i) => {
          const id = messageId(message)
          const selected = activeId === id
          return (
            <MessageRow
              key={id}
              message={message}
              columns={columns}
              timeMode={timeMode}
              selected={selected}
              focusable={selected || (activeId === null && i === 0)}
              buttonRef={(el) => {
                if (!el) {
                  rowRefs.current.delete(id)
                  return
                }
                rowRefs.current.set(id, el)
                if (pendingFocusRef.current === id) {
                  pendingFocusRef.current = null
                  el.focus()
                }
              }}
              onClick={() => {
                cursorRef.current = id
                pendingFocusRef.current = id
                setSelectedId(selected ? null : id)
                rowRefs.current.get(id)?.scrollIntoView({ block: 'nearest' })
              }}
            />
          )
        })}
      </div>
    </div>
  )

  if (!selectedMessage) {
    return <div className="min-h-0 flex-1 flex flex-col">{stream}</div>
  }

  return (
    <Resizable autoSaveId="kpanel-message-split" className="min-h-0 flex-1">
      <ResizablePanel id="message-stream" defaultSize={56} minSize={30} className="flex min-h-0 flex-col">
        {stream}
      </ResizablePanel>
      <ResizableHandle aria-label="Resize message inspector" className={sdkResizableHandleClass}>
        <div className="h-10 w-1 rounded-full bg-border transition-colors group-hover:bg-muted-foreground/60 group-data-dragging:bg-foreground" />
      </ResizableHandle>
      <ResizablePanel id="message-inspector" defaultSize={44} minSize={28} className="flex min-h-0 flex-col">
        <MessageInspector
          message={selectedMessage}
          hasPrev={selectedIndex > 0}
          hasNext={selectedIndex < messages.length - 1}
          onPrev={() => selectIndex(selectedIndex - 1)}
          onNext={() => selectIndex(selectedIndex + 1)}
          onClose={() => setSelectedId(null)}
        />
      </ResizablePanel>
    </Resizable>
  )
}
