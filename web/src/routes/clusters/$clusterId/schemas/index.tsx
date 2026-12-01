// Screen-9: Schema List (conditional — only when schema registry URL is configured)

import { Link, useParams } from '@tanstack/react-router'
import { ArrowRight, Database } from 'lucide-react'
import { sdkButtonClass } from '#/components/sdk/styles'

export function SchemasPage() {
  const { clusterId } = useParams({ strict: false }) as { clusterId: string }

  return (
    <div className="mx-auto w-full max-w-7xl shrink-0 px-6 py-5">
      <div className="mb-5">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">Schema Registry</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Inspect subjects, versions, and compatibility rules for Avro, JSON Schema, and Protobuf
        </p>
      </div>

      <div className="rounded-xl border border-border bg-card p-6">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              <Database className="size-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                No schema registry configured
              </h2>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">
                This cluster does not have a Schema Registry URL configured yet. Once connected,
                subjects, schema versions, and field definitions appear here.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {['Avro', 'JSON Schema', 'Protobuf'].map((format) => (
                  <span
                    key={format}
                    className="rounded-md border border-border bg-muted/40 px-2 py-0.5 font-mono text-[11px] text-muted-foreground"
                  >
                    {format}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <Link
            to="/clusters/$clusterId/settings"
            params={{ clusterId }}
            className={sdkButtonClass('outline', 'sm')}
          >
            Connection settings
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  )
}
