import { Link } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Badge } from '#/components/ui/badge'
import { sdkButtonClass } from '#/components/sdk/styles'

const LOG_LINES = [
  { ts: '00:00:00.001', level: 'INFO', msg: 'Broker starting up...' },
  { ts: '00:00:00.042', level: 'INFO', msg: 'Loading partition metadata' },
  { ts: '00:00:00.314', level: 'INFO', msg: 'Consumer group rebalancing' },
  { ts: '00:00:00.628', level: 'WARN', msg: 'ISR shrunk for unknown topic' },
  {
    ts: '00:00:01.000',
    level: 'ERROR',
    msg: 'UnknownTopicOrPartitionException: This is not the route you are looking for',
  },
  { ts: '00:00:01.001', level: 'ERROR', msg: 'Message delivery failed. Retries exhausted (3/3)' },
  { ts: '00:00:01.002', level: 'WARN', msg: 'Routing to dead-letter queue: /dev/null' },
  { ts: '00:00:01.003', level: 'INFO', msg: 'Sending you home instead' },
]

const levelColor: Record<string, string> = {
  INFO: 'text-muted-foreground',
  WARN: 'text-amber-600 dark:text-amber-400',
  ERROR: 'text-destructive',
}

export function NotFoundPage() {
  const path = window.location.pathname

  return (
    <>
      <style>{`
        @keyframes kp-fade-up {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .kp-log-line {
          opacity: 0;
          animation: kp-fade-up 0.35s ease forwards;
        }
      `}</style>

      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background px-6">
        {/* Ghost watermark */}
        <div className="pointer-events-none absolute inset-0 flex select-none items-center justify-center">
          <span className="text-[22rem] leading-none font-black text-foreground opacity-[0.03]">
            404
          </span>
        </div>

        {/* Card */}
        <div className="relative z-10 w-full max-w-2xl">
          {/* Badge row */}
          <div className="mb-6 flex items-center gap-2">
            <Badge
              variant="outline"
              className="border-border px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
            >
              kpanel broker-0
            </Badge>
            <span className="truncate font-mono text-xs text-muted-foreground/50">{path}</span>
          </div>

          {/* Huge 404 */}
          <h1 className="mb-4 text-[8rem] leading-none font-black tracking-tighter text-foreground">
            404
          </h1>

          {/* Description */}
          <p className="mb-8 max-w-lg text-base leading-relaxed text-muted-foreground">
            Topic not found.{' '}
            <span className="font-mono text-sm italic">UnknownTopicOrPartitionException</span> —
            this route was never produced and has no committed offsets.
          </p>

          {/* Terminal */}
          <div className="mb-8 overflow-hidden rounded-xl border border-border">
            <div className="flex items-center gap-2 border-b border-border bg-muted/60 px-4 py-2.5">
              <span className="size-3 rounded-full bg-red-500/80" />
              <span className="size-3 rounded-full bg-amber-500/80" />
              <span className="size-3 rounded-full bg-green-500/80" />
              <span className="ml-2 font-mono text-xs text-muted-foreground/60">
                kpanel — broker-0 — bash
              </span>
            </div>

            <div className="space-y-1.5 overflow-x-auto bg-zinc-950 p-4 font-mono text-xs dark:bg-black/80">
              {LOG_LINES.map((line, i) => (
                <div
                  key={i}
                  className="kp-log-line flex gap-3 whitespace-nowrap"
                  style={{ animationDelay: `${i * 0.1}s` }}
                >
                  <span className="shrink-0 text-zinc-600">{line.ts}</span>
                  <span className={`w-11 shrink-0 font-semibold ${levelColor[line.level]}`}>
                    {line.level}
                  </span>
                  <span className="text-zinc-300">{line.msg}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3">
            <Link to="/welcome" className={sdkButtonClass('primary', 'md', 'h-10 px-5 no-underline')}>
              Go home
            </Link>
            <Button
              onClick={() => window.history.back()}
              className={sdkButtonClass('ghost', 'md', 'h-10 px-5')}
            >
              ← Go back
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}
