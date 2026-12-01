import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandItemText,
  CommandList,
} from '@ui-sdk/react/command'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover'
import { Check, ChevronsUpDown, Search } from 'lucide-react'
import { useClusters } from '../../hooks/useCluster'
import { useAppStore } from '../../stores/appStore'
import {
  sdkButtonClass,
  sdkCommandItemClass,
  sdkPopoverContentClass,
} from '#/components/sdk/styles'
import { cn } from '../../lib/utils'
import { clusterColorStyles, normalizeClusterColor } from '../../lib/clusterColors'
import type { Cluster, ClusterColor } from '../../types/cluster'

export interface ClusterSwitcherViewProps {
  clusters?: Cluster[]
  activeClusterId?: string | null
  onSelect: (id: string) => void
}

export function ClusterSwitcherView({
  clusters,
  activeClusterId,
  onSelect,
}: ClusterSwitcherViewProps) {
  const [open, setOpen] = useState(false)

  const active = clusters?.find((c) => c.id === activeClusterId)
  const activeColor = normalizeClusterColor(active?.color)

  function handleSelect(id: string) {
    if (!id) return
    setOpen(false)
    onSelect(id)
  }

  if (!clusters || clusters.length === 0) {
    return <span className="text-xs text-muted-foreground">no clusters</span>
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        aria-label={active ? `Switch cluster (${active.name})` : 'Switch cluster'}
        className={sdkButtonClass(
          'ghost',
          'sm',
          'h-8 max-w-56 justify-between gap-2 px-2 text-sm font-medium text-foreground',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {activeColor !== 'none' && <ClusterColorDot color={activeColor} />}
          <span className={cn('truncate', !active && 'text-muted-foreground')}>
            {active?.name ?? 'Select cluster…'}
          </span>
        </span>
        <ChevronsUpDown className="size-3 shrink-0 text-muted-foreground" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className={cn(sdkPopoverContentClass, 'w-72 p-0')}
      >
        <PopoverTitle className="sr-only">Switch cluster</PopoverTitle>
        <Command onAction={handleSelect} className="flex flex-col">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2">
            <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <CommandInput
              aria-label="Search clusters"
              placeholder="Search clusters…"
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted-foreground outline-none"
            />
          </div>
          <CommandList className="max-h-64 overflow-y-auto p-1">
            <CommandEmpty>
              {(state) =>
                state.empty ? (
                  <p className="py-5 text-center text-xs text-muted-foreground">
                    No clusters found.
                  </p>
                ) : null
              }
            </CommandEmpty>
            <CommandGroup>
              {clusters.map((c) => {
                const color = normalizeClusterColor(c.color)
                const isActive = activeClusterId === c.id
                return (
                  <CommandItem
                    key={c.id}
                    value={c.id}
                    keywords={[c.name, c.id]}
                    className={sdkCommandItemClass}
                  >
                    {color !== 'none' && <ClusterColorDot color={color} />}
                    <CommandItemText className="min-w-0 flex-1 truncate">
                      {c.name}
                    </CommandItemText>
                    <Check
                      className={cn(
                        'size-3.5 shrink-0 text-foreground',
                        isActive ? 'opacity-100' : 'opacity-0',
                      )}
                      aria-hidden="true"
                    />
                  </CommandItem>
                )
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

export function ClusterSwitcher() {
  const { data: clusters } = useClusters()
  const activeClusterId = useAppStore((s) => s.activeClusterId)
  const setActiveCluster = useAppStore((s) => s.setActiveCluster)
  const navigate = useNavigate()

  function handleSelect(id: string) {
    setActiveCluster(id)
    navigate({ to: '/clusters/$clusterId', params: { clusterId: id } })
  }

  return (
    <ClusterSwitcherView
      clusters={clusters}
      activeClusterId={activeClusterId}
      onSelect={handleSelect}
    />
  )
}

function ClusterColorDot({ color }: { color: ClusterColor }) {
  return (
    <span className="relative inline-flex size-2 shrink-0 items-center justify-center">
      <span className={cn('relative inline-flex size-2 rounded-full', clusterColorStyles[color].dot)} />
    </span>
  )
}
