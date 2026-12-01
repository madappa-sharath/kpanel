import { Database } from 'lucide-react'
import { EmptyState } from '../../../../../components/shared/EmptyState'

export function SchemaDetailPage() {
  return (
    <div className="rounded-xl border border-border bg-card p-6">
      <EmptyState
        icon={<Database size={28} />}
        title="Schema detail unavailable"
        description="Configure a Schema Registry URL on this cluster to browse versions and field definitions."
      />
    </div>
  )
}
