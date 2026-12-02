import { useState, type ReactNode } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Button } from '@ui-sdk/react/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandItemText,
  CommandList,
} from '@ui-sdk/react/command'
import { Input } from '@ui-sdk/react/input'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover'
import { toast } from '@ui-sdk/react/toast'
import { Check, ChevronsUpDown, Cloud, RefreshCw, Search } from 'lucide-react'
import { api } from '#/lib/api'
import { queryKeys } from '#/lib/queryKeys'
import { cn, pluralize } from '#/lib/utils'
import { CopyTextButton } from '#/components/shared/CopyTextButton'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { Badge } from '#/components/ui/badge'
import type { MSKCluster } from '#/types/cluster'
import { Skeleton } from '#/components/ui/skeleton'
import {
  sdkButtonClass,
  sdkCommandItemClass,
  sdkPopoverContentClass,
  sdkSegmentedItemClass,
  sdkStandaloneInputClass,
} from '#/components/sdk/styles'

type NetworkAccess = 'private' | 'public'

interface ProfileSelectorProps {
  /** Profile the server resolved, shown as the current value. */
  current: string
  profiles: string[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onSelect: (profile: string) => void
  compact?: boolean
}

/** Searchable profile picker, or a plain badge when ~/.aws/config lists no profiles. */
function ProfileSelector({
  current,
  profiles,
  open,
  onOpenChange,
  onSelect,
  compact = false,
}: ProfileSelectorProps) {
  if (profiles.length === 0) {
    return (
      <Badge variant="outline" className={cn('font-mono', compact ? 'px-1.5 py-0 text-xs' : 'text-xs')}>
        {current}
      </Badge>
    )
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        aria-label="AWS profile"
        onClick={(e) => e.stopPropagation()}
        className={sdkButtonClass(
          'outline',
          'xs',
          cn('justify-between gap-1.5 font-mono', compact ? 'h-6 px-1.5 text-xs' : 'h-7 w-36 text-xs'),
        )}
      >
        <span className="truncate">{current}</span>
        <ChevronsUpDown className="size-3 shrink-0 opacity-50" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className={cn(sdkPopoverContentClass, 'w-56 p-0')}>
        <PopoverTitle className="sr-only">Select AWS profile</PopoverTitle>
        <Command onAction={onSelect} className="flex flex-col">
          <div className="flex items-center gap-2 border-b border-border px-2.5 py-1.5">
            <Search className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
            <CommandInput
              aria-label="Search AWS profile"
              placeholder="Search profile…"
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none"
            />
          </div>
          <CommandList className="max-h-56 overflow-y-auto p-1">
            <CommandEmpty>
              {(state) =>
                state.empty ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">No matching profile.</p>
                ) : null
              }
            </CommandEmpty>
            <CommandGroup>
              {profiles.map((profile) => (
                <CommandItem key={profile} value={profile} className={cn(sdkCommandItemClass, 'font-mono')}>
                  <Check
                    className={cn('size-3 shrink-0', current === profile ? 'opacity-100' : 'opacity-0')}
                    aria-hidden="true"
                  />
                  <CommandItemText className="truncate">{profile}</CommandItemText>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

function DiscoveredClusterRow({
  cluster,
  access,
  onAccessChange,
  isImporting,
  onImport,
}: {
  cluster: MSKCluster
  access: NetworkAccess
  onAccessChange: (access: NetworkAccess) => void
  isImporting: boolean
  onImport: () => void
}) {
  const hasPublic = cluster.publicBrokers && cluster.publicBrokers.length > 0
  const brokerCount = access === 'public' ? cluster.publicBrokers.length : cluster.brokers.length

  return (
    <div className="space-y-2 border-b px-4 py-3 last:border-b-0">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-foreground">{cluster.name}</div>
          <div className="text-xs text-muted-foreground">
            {cluster.region} · {brokerCount} {pluralize(brokerCount, 'broker')}
          </div>
        </div>
        <Badge variant="outline" className="shrink-0 text-xs">
          {cluster.state}
        </Badge>
        <Button
          aria-label={`Import ${cluster.name}`}
          disabled={isImporting}
          onClick={onImport}
          className={sdkButtonClass('outline', 'xs', 'h-7 shrink-0')}
        >
          {isImporting ? 'Importing…' : 'Import'}
        </Button>
      </div>

      {hasPublic && (
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Connect via</span>
          <FilterTabs
            label={`Network access for ${cluster.name}`}
            value={access}
            onValueChange={onAccessChange}
            itemClassName={cn(sdkSegmentedItemClass, 'h-6 px-2.5')}
            options={[
              { value: 'private', label: 'VPC' },
              { value: 'public', label: 'Public' },
            ]}
          />
        </div>
      )}
    </div>
  )
}

interface AWSContextCardProps {
  defaultExpanded?: boolean
}

export function AWSContextCard({ defaultExpanded = false }: AWSContextCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded)
  // null = user hasn't typed yet, use AWS-resolved region; string = user override
  const [regionOverride, setRegionOverride] = useState<string | null>(null)
  // null = use env-derived AWS_PROFILE; string = user picked from dropdown
  const [profileOverride, setProfileOverride] = useState<string | null>(null)
  const [profilePickerOpen, setProfilePickerOpen] = useState(false)
  const [accessMode, setAccessMode] = useState<Record<string, NetworkAccess>>({})
  const [importError, setImportError] = useState<string | null>(null)
  const queryClient = useQueryClient()

  // Profiles defined in ~/.aws/config — empty when the file doesn't exist.
  const { data: profilesData } = useQuery({
    queryKey: queryKeys.aws.profiles(),
    queryFn: () => api.aws.profiles(),
    retry: false,
    staleTime: Infinity,
  })
  const profiles = profilesData?.profiles ?? []

  const { data: ctx, isLoading, isFetching: isChecking, refetch: recheck } = useQuery({
    queryKey: queryKeys.aws.context(profileOverride ?? undefined),
    queryFn: () => api.aws.context(profileOverride ?? undefined),
    retry: false,
    staleTime: 60_000,
  })

  // Derive region: user override takes precedence, otherwise use AWS-resolved value.
  // The resolved region also follows the picked profile (server returns the profile's region).
  const region = regionOverride ?? ctx?.region ?? ''
  const effectiveProfile = profileOverride ?? undefined

  const {
    data: mskClusters,
    isFetching: isDiscovering,
    refetch: discover,
    isFetched: hasDiscovered,
  } = useQuery({
    queryKey: queryKeys.msk.clusters(region, effectiveProfile),
    queryFn: () => api.msk.discover(region, effectiveProfile),
    enabled: false,
    retry: false,
  })

  const { mutate: importCluster, isPending: isImporting, variables: importingArgs } = useMutation({
    mutationFn: ({ arn, access }: { arn: string; access: NetworkAccess }) =>
      api.msk.import(arn, access, effectiveProfile),
    onSuccess: (_data, vars) => {
      setImportError(null)
      queryClient.invalidateQueries({ queryKey: queryKeys.connections.all() })
      const clusterName = mskClusters?.find((c) => c.arn === vars.arn)?.name
      toast.success('MSK cluster imported', { description: clusterName })
    },
    onError: (err: Error) => {
      setImportError(err.message)
    },
  })

  function handleProfileChange(profile: string) {
    setProfileOverride(profile)
    setProfilePickerOpen(false)
    // Reset region override so the new profile's home region takes effect.
    setRegionOverride(null)
    setImportError(null)
    // Drop every cached discovery, not just this profile's. The key is scoped by
    // profile and region, so a stale entry would otherwise reappear verbatim when
    // the user switches back, hiding clusters added or removed in the meantime.
    queryClient.removeQueries({ queryKey: ['msk', 'clusters'] })
  }

  const profileSelectorProps = {
    current: ctx?.profile ?? '—',
    profiles,
    open: profilePickerOpen,
    onOpenChange: setProfilePickerOpen,
    onSelect: handleProfileChange,
  }

  if (isLoading) {
    return (
      <div
        className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5"
        aria-hidden="true"
      >
        <Skeleton className="size-3.5 shrink-0 rounded-full" />
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-5 w-20" />
        <Skeleton className="ml-auto h-3 w-28" />
      </div>
    )
  }

  if (!ctx || (!ctx.valid && !ctx.recovery && profiles.length === 0)) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5">
        <Cloud className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="text-xs text-muted-foreground">AWS MSK</span>
        <span className="text-xs text-muted-foreground/60">No AWS credentials on this machine</span>
        <div className="ml-auto">
          <RecheckButton isChecking={isChecking} onRecheck={() => recheck()} />
        </div>
      </div>
    )
  }

  if (!expanded) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5">
        <Cloud className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="text-xs text-muted-foreground">AWS MSK</span>
        <ProfileSelector compact {...profileSelectorProps} />
        <span className="truncate text-xs text-muted-foreground/60">
          {ctx.valid ? ctx.account : 'credentials inactive'}
        </span>
        <Button
          onClick={() => setExpanded(true)}
          className={sdkButtonClass('ghost', 'xs', 'ml-auto h-6 px-2 text-xs')}
        >
          Discover clusters
        </Button>
      </div>
    )
  }

  const canDiscover = ctx.valid && !!region && !isDiscovering

  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="space-y-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            AWS MSK
          </h2>
          <div className="flex items-center gap-1">
            <RecheckButton isChecking={isChecking} onRecheck={() => recheck()} />
            <Button
              onClick={() => setExpanded(false)}
              className={sdkButtonClass('ghost', 'xs', 'h-6 px-2 text-xs')}
            >
              Collapse
            </Button>
          </div>
        </div>

        {/* Disabled rather than hidden, so controls keep their position across credential states. */}
        <div className="flex flex-wrap items-end gap-2">
          <FieldBox label="Profile">
            <ProfileSelector {...profileSelectorProps} />
          </FieldBox>
          <FieldBox label="Region">
            <Input
              value={region}
              onValueChange={setRegionOverride}
              placeholder="us-east-1"
              disabled={!ctx.valid}
              aria-label="AWS region"
              className={cn(sdkStandaloneInputClass, 'h-7 w-32 px-2 font-mono text-xs')}
            />
          </FieldBox>
          <Button
            onClick={() => discover()}
            disabled={!canDiscover}
            className={sdkButtonClass('outline', 'xs', 'h-7 gap-1.5')}
          >
            {isDiscovering ? (
              <>
                <RefreshCw className="size-3 animate-spin" aria-hidden="true" />
                Discovering…
              </>
            ) : (
              'Discover'
            )}
          </Button>
        </div>

        {ctx.valid ? (
          <p className="text-xs text-muted-foreground">
            Account <span className="font-mono text-foreground">{ctx.account}</span>
            {' · lists clusters this profile can see in the region above'}
          </p>
        ) : ctx.recovery ? (
          <p className="flex flex-wrap items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400">
            <span>
              Session expired for <span className="font-mono">{ctx.profile}</span> — run
            </span>
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
              {ctx.recovery}
            </code>
            <CopyTextButton
              text={ctx.recovery}
              label="Copy AWS recovery command"
              what="command"
              className="h-5 gap-1 px-1.5 text-xs"
            />
          </p>
        ) : (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            No valid credentials for <span className="font-mono">{ctx.profile}</span>
            {profiles.length > 0 && ' — pick another profile above'}
          </p>
        )}

        {hasDiscovered && !isDiscovering && mskClusters?.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No MSK clusters in <span className="font-mono">{region}</span> for this profile.
          </p>
        )}

        {importError && (
          <p role="alert" className="text-xs text-destructive">
            {importError}
          </p>
        )}
      </div>

      {mskClusters && mskClusters.length > 0 && (
        <div className="border-t border-border">
          {mskClusters.map((cluster) => {
            const access = accessMode[cluster.arn] ?? 'private'
            return (
              <DiscoveredClusterRow
                key={cluster.arn}
                cluster={cluster}
                access={access}
                onAccessChange={(next) => setAccessMode((s) => ({ ...s, [cluster.arn]: next }))}
                isImporting={isImporting && importingArgs?.arn === cluster.arn}
                onImport={() => importCluster({ arn: cluster.arn, access })}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}

function RecheckButton({
  isChecking,
  onRecheck,
}: {
  isChecking: boolean
  onRecheck: () => void
}) {
  return (
    <Button
      aria-label="Recheck AWS credentials"
      onClick={onRecheck}
      disabled={isChecking}
      className={sdkButtonClass('ghost', 'xs', 'h-6 gap-1 px-2 text-xs')}
    >
      <RefreshCw
        className={cn('size-2.5', isChecking && 'animate-spin')}
        aria-hidden="true"
      />
      {isChecking ? 'Checking…' : 'Recheck'}
    </Button>
  )
}

function FieldBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <span className="block text-[11px] uppercase tracking-wider text-muted-foreground">
        {label}
      </span>
      {children}
    </div>
  )
}
