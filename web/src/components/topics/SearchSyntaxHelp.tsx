import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import { CircleHelp, X } from 'lucide-react'
import { focusRing, sdkButtonClass, sdkPopoverContentClass } from '#/components/sdk/styles'
import { cn } from '#/lib/utils'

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

/** Popover listing query examples; clicking one inserts it into the search box. */
export function SearchSyntaxHelp({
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
