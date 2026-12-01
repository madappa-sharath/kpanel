import { Link, Outlet, useParams } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'
import { sdkButtonClass } from '#/components/sdk/styles'

export function SchemaLayout() {
  const { clusterId, schemaId } = useParams({ strict: false }) as {
    clusterId: string
    schemaId: string
  }

  return (
    <div className="mx-auto w-full max-w-7xl shrink-0 px-6 py-5">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-mono text-xl font-semibold tracking-tight text-foreground">
            {schemaId}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">Schema subject</p>
        </div>
        <Link
          to="/clusters/$clusterId/schemas"
          params={{ clusterId }}
          className={sdkButtonClass('outline', 'sm')}
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          All schemas
        </Link>
      </div>
      <Outlet />
    </div>
  )
}
