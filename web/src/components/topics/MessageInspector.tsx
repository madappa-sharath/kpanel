import { useMemo, useState, type ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'
import { toast } from '@ui-sdk/react/toast'
import { ChevronDown, ChevronUp, X } from 'lucide-react'
import { CopyStateIcon } from '#/components/shared/CopyStateIcon'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { sdkButtonClass, sdkSegmentedItemClass } from '#/components/sdk/styles'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'
import { cn, formatBytes, formatNumber } from '#/lib/utils'
import type { Message } from '#/types/topic'
import { JsonHighlight } from './JsonHighlight'
import { formatPayload, messageId } from './messageFormat'

type PayloadView = 'formatted' | 'raw' | 'headers'

const copyIconProps = {
  className: 'size-3',
  copiedClassName: 'text-emerald-600 dark:text-emerald-400',
}

function PayloadBody({
  message,
  view,
  formatted,
}: {
  message: Message
  view: PayloadView
  formatted: { isJson: boolean; text: string }
}) {
  if (view === 'headers') {
    const headers = Object.entries(message.headers)
    if (headers.length === 0) {
      return (
        <div className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          No headers on this record.
        </div>
      )
    }
    return (
      <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background/60">
        {headers.map(([name, value]) => (
          <div
            key={name}
            className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-3 px-3 py-2 font-mono text-xs"
          >
            <span className="break-all text-muted-foreground">{name}</span>
            <span className="break-all text-foreground">{value}</span>
          </div>
        ))}
      </div>
    )
  }

  if (message.value_encoding === 'base64') {
    return (
      <div className="rounded-lg border border-border bg-background/60 p-3 font-mono text-xs italic text-muted-foreground">
        [binary — base64 encoded payload ({formatBytes(message.size)})]
      </div>
    )
  }

  const preClass =
    'm-0 overflow-x-auto rounded-lg border border-border bg-background/70 p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground'

  if (view === 'formatted' && formatted.isJson) {
    return (
      <pre className={cn(preClass, 'break-words')}>
        <JsonHighlight source={formatted.text} />
      </pre>
    )
  }
  return (
    <pre className={cn(preClass, 'break-all')}>
      {view === 'formatted' ? formatted.text : message.value}
    </pre>
  )
}

function MessageKey({ message, copyButton }: { message: Message; copyButton: ReactNode }) {
  const isText = message.key != null && message.key_encoding !== 'base64'
  return (
    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2">
      <div className="flex min-w-0 items-center gap-2 text-xs">
        <span className="shrink-0 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Key
        </span>
        {message.key == null ? (
          <span className="font-mono text-xs italic text-muted-foreground">(null)</span>
        ) : !isText ? (
          <span className="font-mono text-xs italic text-muted-foreground">[binary — base64]</span>
        ) : (
          <span className="truncate font-mono text-xs font-medium text-foreground">
            {message.key}
          </span>
        )}
      </div>
      {isText && copyButton}
    </div>
  )
}

interface MessageInspectorProps {
  message: Message
  hasPrev: boolean
  hasNext: boolean
  onPrev: () => void
  onNext: () => void
  onClose: () => void
}

/** Detail pane for one record: metadata, key, and the payload as formatted JSON, raw text, or headers. */
export function MessageInspector({
  message,
  hasPrev,
  hasNext,
  onPrev,
  onNext,
  onClose,
}: MessageInspectorProps) {
  const [view, setView] = useState<PayloadView>('formatted')
  const { copy, isCopied } = useCopyToClipboard()
  const id = messageId(message)
  const formatted = useMemo(() => formatPayload(message), [message])
  const headerCount = Object.keys(message.headers).length

  async function copyWithToast(text: string, copyKey: string, label: string) {
    const ok = await copy(text, copyKey)
    if (ok) toast.success(`${label} copied`)
    else toast.error(`Could not copy ${label.toLowerCase()}`)
  }

  const navButtonClass = sdkButtonClass('ghost', 'xs', 'size-6 p-0')
  const copyButtonClass = sdkButtonClass('outline', 'xs', 'h-6 px-2 text-[11px]')
  const viewItemClass = cn(sdkSegmentedItemClass, 'h-6 px-2 text-[11px]')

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
          <Button aria-label="Previous message" disabled={!hasPrev} onClick={onPrev} className={navButtonClass}>
            <ChevronUp className="size-3.5" aria-hidden="true" />
          </Button>
          <Button aria-label="Next message" disabled={!hasNext} onClick={onNext} className={navButtonClass}>
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </Button>
          <span className="mx-0.5 h-3.5 w-px bg-border" aria-hidden="true" />
          <Button aria-label="Close message inspector" onClick={onClose} className={navButtonClass}>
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
          {formatted.isJson && (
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
            onClick={() => copyWithToast(message.value, `value-${id}`, 'Value')}
            className={copyButtonClass}
          >
            <CopyStateIcon copied={isCopied(`value-${id}`)} {...copyIconProps} />
            Value
          </Button>
          <Button
            onClick={() =>
              copyWithToast(JSON.stringify(message, null, 2), `msg-${id}`, 'Full message')
            }
            className={copyButtonClass}
          >
            <CopyStateIcon copied={isCopied(`msg-${id}`)} {...copyIconProps} />
            JSON
          </Button>
        </div>
      </div>

      <MessageKey
        message={message}
        copyButton={
          <Button
            aria-label="Copy message key"
            onClick={() => copyWithToast(message.key ?? '', `key-${id}`, 'Message key')}
            className={sdkButtonClass('ghost', 'xs', 'size-6 shrink-0 p-0')}
          >
            <CopyStateIcon copied={isCopied(`key-${id}`)} {...copyIconProps} />
          </Button>
        }
      />

      <div className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-2.5 pb-1.5">
        <FilterTabs
          label="Message payload view"
          value={view}
          onValueChange={setView}
          itemClassName={viewItemClass}
          options={[
            { value: 'formatted', label: 'Formatted' },
            { value: 'raw', label: 'Raw' },
            { value: 'headers', label: `Headers (${headerCount})` },
          ]}
        />
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-3.5">
        <PayloadBody message={message} view={view} formatted={formatted} />
      </div>
    </div>
  )
}
