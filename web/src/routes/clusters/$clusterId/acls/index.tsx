import { useState } from 'react'
import { useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { toast } from '@ui-sdk/react/toast'
import { Lock, Plus, RefreshCw, ShieldAlert, ShieldCheck, Users, X } from 'lucide-react'
import { AclErrorState } from '#/components/acls/AclErrorState'
import { AclTable, AclTableSkeleton } from '#/components/acls/AclTable'
import { CreateAclModal } from '#/components/acls/CreateAclModal'
import { IamAclNotice } from '#/components/acls/IamAclNotice'
import { ConfirmModal } from '#/components/shared/ConfirmModal'
import { EmptyState } from '#/components/shared/EmptyState'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { OptionSelect } from '#/components/shared/OptionSelect'
import { Page } from '#/components/shared/PageHeader'
import { SearchField } from '#/components/shared/SearchField'
import { StatCard, StatGrid } from '#/components/shared/StatCard'
import { WriteModeGate } from '#/components/shared/WriteModeControl'
import { ErrorBanner } from '#/components/ui/error-banner'
import { sdkButtonClass } from '#/components/sdk/styles'
import { useAcls, useDeleteAcls } from '#/hooks/useAcls'
import { useClusters } from '#/hooks/useCluster'
import { useAppStore } from '#/stores/appStore'
import {
  RESOURCE_TYPES,
  bindingAppliesTo,
  describeBinding,
  operationLabel,
  parseResourceRef,
  resourceTypeLabel,
  type MskClusterRef,
  type ResourceRef,
} from '#/lib/acls'
import { cn } from '#/lib/utils'
import type { AclBinding } from '#/types/acl'

const ALL = '__all__'

type PermissionFilter = 'all' | 'allow' | 'deny'

interface AclFilters {
  scope: ResourceRef | null
  principal: string
  resourceType: string
  permission: PermissionFilter
  search: string
}

function filterBindings(bindings: AclBinding[], filters: AclFilters): AclBinding[] {
  const query = filters.search.trim().toLowerCase()
  return bindings.filter(
    (b) =>
      (!filters.scope || bindingAppliesTo(b, filters.scope)) &&
      (filters.principal === ALL || b.principal === filters.principal) &&
      (filters.resourceType === ALL || b.resource_type === filters.resourceType) &&
      (filters.permission === 'all' || b.permission === filters.permission) &&
      (!query ||
        [b.principal, b.resource_name, operationLabel(b.operation), b.host].some((text) =>
          text.toLowerCase().includes(query),
        )),
  )
}

interface AclCounts {
  total: number
  allow: number
  deny: number
  principals: number
  /** Bindings left after filtering. */
  matching: number
}

function AclStats({ counts, hasFilters }: { counts: AclCounts; hasFilters: boolean }) {
  return (
    <>
      <StatCard
        label="Total Bindings"
        corner={<ShieldCheck className="size-3.5" aria-hidden="true" />}
        value={counts.total.toLocaleString()}
        detail={hasFilters ? `${counts.matching.toLocaleString()} matching filter` : 'Active authorizer rules'}
      />
      <StatCard
        label="Principals"
        corner={<Users className="size-3.5" aria-hidden="true" />}
        value={counts.principals.toLocaleString()}
        detail="Distinct users and identities"
      />
      <StatCard
        label="Allow Rules"
        corner={<ShieldCheck className="size-3.5 text-emerald-500" aria-hidden="true" />}
        value={counts.allow.toLocaleString()}
        detail="Explicit grants"
      />
      <StatCard
        label="Deny Rules"
        corner={
          <ShieldAlert
            className={cn('size-3.5', counts.deny > 0 && 'text-destructive')}
            aria-hidden="true"
          />
        }
        value={counts.deny.toLocaleString()}
        valueClassName={counts.deny > 0 ? 'text-destructive' : undefined}
        detail={counts.deny > 0 ? 'Override matching allows' : 'No explicit denies'}
      />
    </>
  )
}

function ScopeBanner({ scope, onClear }: { scope: ResourceRef; onClear?: () => void }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2 text-xs">
      <div className="flex items-center gap-2 text-muted-foreground">
        <span>Showing ACLs applying to {resourceTypeLabel(scope.type).toLowerCase()}</span>
        <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
          {scope.name}
        </span>
      </div>
      {onClear && (
        <Button
          onClick={onClear}
          aria-label="Clear resource filter"
          className={sdkButtonClass('ghost', 'xs')}
        >
          <X className="size-3.5" aria-hidden="true" />
          Clear scope
        </Button>
      )}
    </div>
  )
}

export interface AclsViewProps {
  clusterId: string
  acls?: AclBinding[]
  isLoading: boolean
  isFetching?: boolean
  error?: Error | null
  iamManaged: boolean
  awsClusterRef?: MskClusterRef
  resourceFilter?: string
  writeMode?: boolean
  onEnableWriteMode?: () => void
  onRefresh?: () => Promise<unknown> | void
  onClearResource?: () => void
  onOpenCreate?: () => void
  onDeleteBinding?: (binding: AclBinding) => Promise<{ error?: string } | void>
}

export function AclsView({
  clusterId,
  acls,
  isLoading,
  isFetching = false,
  error = null,
  iamManaged,
  awsClusterRef,
  resourceFilter,
  writeMode = false,
  onEnableWriteMode,
  onRefresh,
  onClearResource,
  onOpenCreate,
  onDeleteBinding,
}: AclsViewProps) {
  const [search, setSearch] = useState('')
  const [principal, setPrincipal] = useState(ALL)
  const [resourceType, setResourceType] = useState(ALL)
  const [permission, setPermission] = useState<PermissionFilter>('all')
  const [pendingDelete, setPendingDelete] = useState<AclBinding | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const scope = parseResourceRef(resourceFilter)
  const all = acls ?? []
  const principals = [...new Set(all.map((a) => a.principal))].sort()
  const rows = filterBindings(all, { scope, principal, resourceType, permission, search })
  const counts: AclCounts = {
    total: all.length,
    allow: all.filter((a) => a.permission === 'allow').length,
    deny: all.filter((a) => a.permission === 'deny').length,
    principals: principals.length,
    matching: rows.length,
  }
  const hasFilters =
    search.trim() !== '' ||
    principal !== ALL ||
    resourceType !== ALL ||
    permission !== 'all' ||
    scope !== null

  async function confirmDelete() {
    if (!pendingDelete || !onDeleteBinding) return
    const target = pendingDelete
    setPendingDelete(null)
    setDeleteError(null)
    try {
      const result = await onDeleteBinding(target)
      if (result?.error) {
        setDeleteError(result.error)
      } else {
        toast.success('ACL deleted', { description: describeBinding(target) })
      }
    } catch (err) {
      setDeleteError((err as Error).message)
    }
  }

  return (
    <Page>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">Access Control</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {iamManaged
              ? 'Access for AWS IAM clients is governed by IAM policies'
              : 'Kafka ACL bindings by principal, operation, and resource'}
          </p>
        </div>

        {!iamManaged && (
          <div className="flex items-center gap-2">
            {acls && !writeMode && onEnableWriteMode && (
              <Button
                onClick={onEnableWriteMode}
                data-agent-confirm="Enables write mode and unlocks mutating Kafka operations for this browser tab"
                className={sdkButtonClass(
                  'outline',
                  'sm',
                  'border-amber-500/40 bg-amber-500/8 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300',
                )}
              >
                <Lock className="size-3.5" aria-hidden="true" />
                Enable writes
              </Button>
            )}
            {onRefresh && (
              <Button
                pendingAnnouncement="Refreshing ACL bindings"
                onClick={onRefresh}
                className={sdkButtonClass('outline', 'sm')}
              >
                <RefreshCw
                  className={cn('size-3.5', isFetching && !isLoading && 'animate-spin')}
                  aria-hidden="true"
                />
                Refresh ACLs
              </Button>
            )}
            {acls && onOpenCreate && (
              <WriteModeGate>
                <Button onClick={onOpenCreate} className={sdkButtonClass('primary', 'sm')}>
                  <Plus className="size-3.5" aria-hidden="true" />
                  Create ACLs
                </Button>
              </WriteModeGate>
            )}
          </div>
        )}
      </div>

      {iamManaged ? (
        <IamAclNotice cluster={awsClusterRef} />
      ) : (
        <>
          {!error && (
            <StatGrid label="ACL summary" isLoading={isLoading}>
              <AclStats counts={counts} hasFilters={hasFilters} />
            </StatGrid>
          )}

          {scope && <ScopeBanner scope={scope} onClear={onClearResource} />}

          {all.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <FilterTabs
                  label="Filter ACLs by permission"
                  value={permission}
                  onValueChange={setPermission}
                  options={[
                    { value: 'all', label: `All (${counts.total})` },
                    { value: 'allow', label: `Allow (${counts.allow})` },
                    { value: 'deny', label: `Deny (${counts.deny})` },
                  ]}
                />
                <OptionSelect
                  label="Filter by principal"
                  options={[
                    { value: ALL, label: 'All principals' },
                    ...principals.map((p) => ({ value: p, label: p })),
                  ]}
                  value={principal}
                  onValueChange={setPrincipal}
                  className="w-44"
                />
                {!scope && (
                  <OptionSelect
                    label="Filter by resource type"
                    options={[{ value: ALL, label: 'All resource types' }, ...RESOURCE_TYPES]}
                    value={resourceType}
                    onValueChange={setResourceType}
                    className="w-40"
                  />
                )}
              </div>

              <SearchField
                label="Search ACL bindings"
                clearLabel="Clear ACL search"
                placeholder="Search principal, resource, op…"
                value={search}
                onValueChange={setSearch}
                className="w-full sm:w-64"
              />
            </div>
          )}

          {deleteError && <ErrorBanner className="mb-4">{deleteError}</ErrorBanner>}

          {isLoading ? (
            <AclTableSkeleton />
          ) : error ? (
            <AclErrorState error={error} />
          ) : acls && all.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-6">
              <EmptyState
                icon={<ShieldCheck size={32} />}
                title="No ACL bindings"
                description="This cluster has an authorizer enabled but no ACL bindings yet. Only super users can access resources until bindings are created."
              />
            </div>
          ) : (
            <AclTable
              clusterId={clusterId}
              bindings={rows}
              onDelete={onDeleteBinding ? setPendingDelete : undefined}
            />
          )}
        </>
      )}

      <ConfirmModal
        open={!!pendingDelete}
        title="Delete ACL binding"
        description={pendingDelete ? `${describeBinding(pendingDelete)}.` : ''}
        confirmLabel="Confirm delete"
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </Page>
  )
}

export function AclsPage() {
  const { clusterId } = useParams({ strict: false }) as { clusterId: string }
  const { resource } = useSearch({ strict: false }) as { resource?: string }
  const navigate = useNavigate()
  const { data: clusters } = useClusters()
  const cluster = clusters?.find((c) => c.id === clusterId)
  const iamManaged = cluster?.auth?.mechanism === 'aws_iam'

  const writeMode = useAppStore((s) => s.writeModeEnabled)
  const setWriteMode = useAppStore((s) => s.setWriteModeEnabled)

  const { data: acls, isLoading, isFetching, error, refetch } = useAcls(
    clusterId,
    !!cluster && !iamManaged,
  )
  const deleteAcls = useDeleteAcls(clusterId)
  const [createOpen, setCreateOpen] = useState(false)
  const scope = parseResourceRef(resource)

  async function deleteBinding(target: AclBinding): Promise<{ error?: string } | void> {
    const { results } = await deleteAcls.mutateAsync([target])
    const result = results[0]
    if (result?.error) return { error: result.error }
    if (!result?.deleted) {
      return { error: 'No matching ACL was found; it may already have been deleted.' }
    }
  }

  return (
    <>
      <AclsView
        clusterId={clusterId}
        acls={acls}
        isLoading={isLoading}
        isFetching={isFetching}
        error={error as Error | null}
        iamManaged={iamManaged}
        awsClusterRef={cluster?.platformConfig?.aws}
        resourceFilter={resource}
        writeMode={writeMode}
        onEnableWriteMode={() => setWriteMode(true)}
        onRefresh={() => refetch()}
        onClearResource={() =>
          navigate({
            to: '/clusters/$clusterId/acls',
            params: { clusterId },
            search: { resource: undefined },
          })
        }
        onOpenCreate={() => setCreateOpen(true)}
        onDeleteBinding={deleteBinding}
      />
      {createOpen && (
        <CreateAclModal
          clusterId={clusterId}
          initialTopic={scope?.type === 'topic' ? scope.name : undefined}
          initialGroup={scope?.type === 'group' ? scope.name : undefined}
          onClose={() => setCreateOpen(false)}
        />
      )}
    </>
  )
}
