import { Link } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Trash2 } from 'lucide-react'
import { StatusBadge } from '#/components/shared/StatusBadge'
import { WriteModeGate } from '#/components/shared/WriteModeControl'
import { Skeleton } from '#/components/ui/skeleton'
import { sdkButtonClass } from '#/components/sdk/styles'
import { bindingKey, describeBinding, operationLabel, resourceTypeLabel } from '#/lib/acls'
import type { AclBinding } from '#/types/acl'

const resourceLinkClass = 'font-mono text-xs text-foreground underline-offset-4 hover:underline'

/** Links literal topic and group names to their pages; wildcards and prefixes stay plain text. */
function ResourceName({ clusterId, binding }: { clusterId: string; binding: AclBinding }) {
  const { resource_type: type, resource_name: name } = binding
  const isLiteral = binding.pattern_type === 'literal' && name !== '*'

  if (isLiteral && type === 'topic') {
    return (
      <Link
        to="/clusters/$clusterId/topics/$topicName"
        params={{ clusterId, topicName: name }}
        className={resourceLinkClass}
      >
        {name}
      </Link>
    )
  }
  if (isLiteral && type === 'group') {
    return (
      <Link
        to="/clusters/$clusterId/consumer-groups/$groupId/offsets"
        params={{ clusterId, groupId: name }}
        className={resourceLinkClass}
      >
        {name}
      </Link>
    )
  }
  return <span className="font-mono text-xs text-foreground">{name}</span>
}

function AclRow({
  clusterId,
  binding,
  onDelete,
}: {
  clusterId: string
  binding: AclBinding
  onDelete?: (binding: AclBinding) => void
}) {
  const deny = binding.permission === 'deny'

  return (
    <tr className="transition-colors hover:bg-muted/35">
      <td className="px-4 py-3 font-mono text-xs font-medium text-foreground">
        {binding.principal}
      </td>
      <td className="px-4 py-3">
        <StatusBadge variant={deny ? 'error' : 'ok'} label={deny ? 'Deny' : 'Allow'} />
      </td>
      <td className="px-4 py-3 text-foreground">{operationLabel(binding.operation)}</td>
      <td className="px-4 py-3 text-muted-foreground">
        {resourceTypeLabel(binding.resource_type)}
      </td>
      <td className="px-4 py-3">
        <span className="inline-flex items-center gap-1.5">
          <ResourceName clusterId={clusterId} binding={binding} />
          {binding.pattern_type === 'prefixed' && (
            <span className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              prefix
            </span>
          )}
        </span>
      </td>
      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{binding.host}</td>
      <td className="px-4 py-3 text-right">
        {onDelete && (
          <WriteModeGate>
            <Button
              aria-label={`Delete ACL ${describeBinding(binding)}`}
              onClick={() => onDelete(binding)}
              className={sdkButtonClass(
                'ghost',
                'xs',
                'size-7 p-0 text-muted-foreground hover:text-destructive',
              )}
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
            </Button>
          </WriteModeGate>
        )}
      </td>
    </tr>
  )
}

const COLUMNS = ['Principal', 'Permission', 'Operation', 'Resource Type', 'Resource', 'Host']

interface AclTableProps {
  clusterId: string
  bindings: AclBinding[]
  /** Shows a delete button on each row when set. */
  onDelete?: (binding: AclBinding) => void
}

export function AclTable({ clusterId, bindings, onDelete }: AclTableProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-muted/35 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {COLUMNS.map((column) => (
                <th key={column} className="px-4 py-2.5">
                  {column}
                </th>
              ))}
              <th className="w-12 px-4 py-2.5 text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {bindings.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-muted-foreground">
                  No ACL bindings match the active filters.
                </td>
              </tr>
            ) : (
              bindings.map((binding) => (
                <AclRow
                  key={bindingKey(binding)}
                  clusterId={clusterId}
                  binding={binding}
                  onDelete={onDelete}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function AclTableSkeleton() {
  const cells = ['h-4 w-32', 'h-5 w-14', 'h-4 w-20', 'h-4 w-28', 'h-4 w-12']
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="border-b border-border bg-muted/30 px-4 py-2.5">
        <Skeleton className="h-3.5 w-64" />
      </div>
      <div className="divide-y divide-border">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 px-4 py-3">
            {cells.map((cell) => (
              <Skeleton key={cell} className={cell} />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
