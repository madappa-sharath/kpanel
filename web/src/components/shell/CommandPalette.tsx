import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandItemText,
  CommandList,
  CommandSeparator,
} from '@ui-sdk/react/command'
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogDescription,
  DialogShortcut,
  DialogTitle,
  DialogTrigger,
} from '@ui-sdk/react/dialog'
import { toast } from '@ui-sdk/react/toast'
import {
  Database,
  LayoutDashboard,
  MessageSquare,
  Monitor,
  Moon,
  Search,
  Server,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useClusterOverview, useClusters } from '#/hooks/useCluster'
import { useTopics } from '#/hooks/useTopics'
import { useConsumerGroups } from '#/hooks/useConsumerGroups'
import { useAppStore, type Theme } from '#/stores/appStore'
import {
  focusRing,
  sdkCommandDialogContentClass,
  sdkCommandGroupLabelClass,
  sdkCommandItemClass,
  sdkDialogBackdropClass,
} from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'

const NAV_ITEMS = [
  { page: 'dashboard', label: 'Cluster Dashboard', icon: LayoutDashboard, keywords: ['home', 'overview', 'cluster'] },
  { page: 'topics', label: 'Topics', icon: MessageSquare, keywords: ['streams', 'partitions'] },
  { page: 'groups', label: 'Consumer Groups', icon: Users, keywords: ['consumers', 'lag', 'offsets'] },
  { page: 'brokers', label: 'Brokers', icon: Server, keywords: ['nodes', 'controller'] },
  { page: 'schemas', label: 'Schema Registry', icon: Database, keywords: ['registry', 'avro', 'protobuf'] },
  { page: 'acls', label: 'Access Control Lists', icon: ShieldCheck, keywords: ['security', 'permissions'] },
] as const

type NavPage = (typeof NAV_ITEMS)[number]['page']

const THEME_ITEMS: { theme: Theme; label: string; icon: LucideIcon; keyword: string }[] = [
  { theme: 'dark', label: 'Theme: Dark', icon: Moon, keyword: 'night' },
  { theme: 'light', label: 'Theme: Light', icon: Sun, keyword: 'day' },
  { theme: 'system', label: 'Theme: System', icon: Monitor, keyword: 'auto' },
]

/** Splits an item value like "group:orders:v2" into its kind and the rest. */
function parseValue(value: string) {
  const i = value.indexOf(':')
  return { kind: value.slice(0, i), target: value.slice(i + 1) }
}

const metaClass = 'ml-auto shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground'

interface PaletteItemProps {
  value: string
  keywords: string[]
  icon: ReactNode
  label: ReactNode
  labelClassName?: string
  meta?: ReactNode
  confirm?: string
}

function PaletteItem({ value, keywords, icon, label, labelClassName, meta, confirm }: PaletteItemProps) {
  return (
    <CommandItem
      value={value}
      keywords={keywords}
      data-agent-confirm={confirm}
      className={sdkCommandItemClass}
    >
      <CommandItemIcon>{icon}</CommandItemIcon>
      <CommandItemText className={labelClassName}>{label}</CommandItemText>
      {meta !== undefined && <span className={metaClass}>{meta}</span>}
    </CommandItem>
  )
}

function PaletteGroup({
  label,
  separated = true,
  children,
}: {
  label: string
  /** Draws a rule above the group. */
  separated?: boolean
  children: ReactNode
}) {
  return (
    <>
      {separated && <CommandSeparator className="my-1 h-px bg-border" />}
      <CommandGroup>
        <CommandGroupLabel className={sdkCommandGroupLabelClass}>{label}</CommandGroupLabel>
        {children}
      </CommandGroup>
    </>
  )
}

const iconClass = 'size-3.5 text-muted-foreground'

interface CommandPaletteProps {
  clusterId?: string
}

/** ⌘K launcher for jumping to cluster pages, topics, groups, brokers, and workspace actions. */
export function CommandPalette({ clusterId }: CommandPaletteProps) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)
  const setWriteModeEnabled = useAppStore((s) => s.setWriteModeEnabled)
  const setTheme = useAppStore((s) => s.setTheme)
  const setActiveCluster = useAppStore((s) => s.setActiveCluster)

  // Only load cluster data while the palette is open.
  const activeId = open && clusterId ? clusterId : ''
  const { data: clusters } = useClusters()
  const { data: topics } = useTopics(activeId)
  const { data: groups } = useConsumerGroups(activeId)
  const { data: overview } = useClusterOverview(activeId)

  const visibleTopics = (topics ?? []).filter((t) => !t.internal)
  const sortedGroups = [...(groups ?? [])].sort(
    (a, b) => b.total_lag - a.total_lag || a.id.localeCompare(b.id),
  )
  const otherClusters = (clusters ?? []).filter((c) => c.id !== clusterId)
  const navCounts: Partial<Record<NavPage, number>> = {
    topics: visibleTopics.length,
    groups: sortedGroups.length,
  }

  function openPage(page: NavPage, clusterId: string) {
    const params = { clusterId }
    switch (page) {
      case 'dashboard':
        return navigate({ to: '/clusters/$clusterId', params })
      case 'topics':
        return navigate({ to: '/clusters/$clusterId/topics', params })
      case 'groups':
        return navigate({ to: '/clusters/$clusterId/consumer-groups', params })
      case 'brokers':
        return navigate({ to: '/clusters/$clusterId/brokers', params })
      case 'schemas':
        return navigate({ to: '/clusters/$clusterId/schemas', params })
      case 'acls':
        return navigate({ to: '/clusters/$clusterId/acls', params, search: { resource: undefined } })
    }
  }

  function runAction(value: string) {
    setOpen(false)
    const { kind, target } = parseValue(value)

    switch (kind) {
      case 'nav':
        if (clusterId) openPage(target as NavPage, clusterId)
        return
      case 'topic':
        if (clusterId) {
          navigate({
            to: '/clusters/$clusterId/topics/$topicName',
            params: { clusterId, topicName: target },
          })
        }
        return
      case 'group':
        if (clusterId) {
          navigate({
            to: '/clusters/$clusterId/consumer-groups/$groupId/offsets',
            params: { clusterId, groupId: target },
          })
        }
        return
      case 'broker':
        if (clusterId) {
          navigate({
            to: '/clusters/$clusterId/brokers/$brokerId',
            params: { clusterId, brokerId: target },
          })
        }
        return
      case 'cluster':
        setActiveCluster(target)
        navigate({ to: '/clusters/$clusterId', params: { clusterId: target } })
        return
      case 'action':
        if (target === 'toggle-write-mode') {
          setWriteModeEnabled(!writeModeEnabled)
          toast.info(!writeModeEnabled ? 'Write mode enabled' : 'Switched to read-only mode')
        }
        return
      case 'theme':
        setTheme(target as Theme)
        return
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        shortcut="mod+k"
        aria-label="Open command palette"
        className={cn(
          'inline-flex h-7 items-center gap-2 rounded-md border border-border bg-background/80 px-2.5 text-xs text-muted-foreground shadow-2xs transition-colors hover:bg-muted/70 hover:text-foreground cursor-pointer',
          focusRing,
        )}
      >
        <Search className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Jump to…</span>
        <DialogShortcut className="rounded border border-border/80 bg-muted/70 px-1 py-0.2 font-mono text-[10px] text-muted-foreground" />
      </DialogTrigger>

      <DialogBackdrop className={sdkDialogBackdropClass} />

      <DialogContent className={sdkCommandDialogContentClass}>
        <DialogTitle className="sr-only">Command palette</DialogTitle>
        <DialogDescription className="sr-only">
          Jump to topics, consumer groups, brokers, or cluster actions.
        </DialogDescription>

        <Command onAction={runAction} className="flex flex-col">
          <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
            <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <CommandInput
              aria-label="Search topics, consumer groups, brokers, or commands"
              placeholder="Jump to a topic, consumer group, broker, or action…"
              className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
            />
            <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
              ESC
            </kbd>
          </div>

          <CommandEmpty>
            {(state) =>
              state.empty ? (
                <div className="px-4 py-10 text-center text-xs text-muted-foreground">
                  No matching topics, groups, or commands.
                </div>
              ) : null
            }
          </CommandEmpty>

          <CommandList className="max-h-[min(26rem,60vh)] overflow-y-auto p-1.5">
            {clusterId && (
              <PaletteGroup label="Navigation" separated={false}>
                {NAV_ITEMS.map(({ page, label, icon: Icon, keywords }) => {
                  const count = navCounts[page]
                  return (
                    <PaletteItem
                      key={page}
                      value={`nav:${page}`}
                      keywords={[...keywords]}
                      icon={<Icon className={iconClass} />}
                      label={label}
                      meta={count ? formatNumber(count) : undefined}
                    />
                  )
                })}
              </PaletteGroup>
            )}

            {visibleTopics.length > 0 && (
              <PaletteGroup label="Topics">
                {visibleTopics.map((topic) => (
                  <PaletteItem
                    key={topic.name}
                    value={`topic:${topic.name}`}
                    keywords={['topic', topic.name]}
                    icon={<MessageSquare className={iconClass} />}
                    label={topic.name}
                    labelClassName="min-w-0 truncate font-mono"
                    meta={`${topic.partitions}p${
                      topic.message_count !== null ? ` · ${formatNumber(topic.message_count)} msgs` : ''
                    }`}
                  />
                ))}
              </PaletteGroup>
            )}

            {sortedGroups.length > 0 && (
              <PaletteGroup label="Consumer Groups">
                {sortedGroups.map((group) => (
                  <PaletteItem
                    key={group.id}
                    value={`group:${group.id}`}
                    keywords={['consumer', 'group', group.state, group.id]}
                    icon={<Users className={iconClass} />}
                    label={group.id}
                    labelClassName="min-w-0 truncate font-mono"
                    meta={`${group.state} · lag ${formatNumber(group.total_lag)}`}
                  />
                ))}
              </PaletteGroup>
            )}

            {overview && overview.brokers.length > 0 && (
              <PaletteGroup label="Brokers">
                {overview.brokers.map((broker) => (
                  <PaletteItem
                    key={broker.nodeId}
                    value={`broker:${broker.nodeId}`}
                    keywords={['broker', broker.host, String(broker.nodeId)]}
                    icon={<Server className={iconClass} />}
                    label={`broker-${broker.nodeId}`}
                    labelClassName="font-mono"
                    meta={`${broker.host}:${broker.port}`}
                  />
                ))}
              </PaletteGroup>
            )}

            {clusters && clusters.length > 1 && (
              <PaletteGroup label="Switch Cluster">
                {otherClusters.map((cluster) => (
                  <PaletteItem
                    key={cluster.id}
                    value={`cluster:${cluster.id}`}
                    keywords={['cluster', 'switch', cluster.name]}
                    icon={<Server className={iconClass} />}
                    label={cluster.name}
                    meta={cluster.id}
                  />
                ))}
              </PaletteGroup>
            )}

            <PaletteGroup label="Workspace Actions">
              <PaletteItem
                value="action:toggle-write-mode"
                keywords={['write', 'read-only', 'lock', 'unlock']}
                confirm={
                  writeModeEnabled
                    ? undefined
                    : 'Enables write mode and unlocks mutating Kafka operations for this browser tab'
                }
                icon={
                  writeModeEnabled ? (
                    <Shield className={iconClass} />
                  ) : (
                    <ShieldAlert className="size-3.5 text-amber-500" />
                  )
                }
                label={writeModeEnabled ? 'Switch to Read-only mode' : 'Enable Write mode'}
              />
              {THEME_ITEMS.map(({ theme, label, icon: Icon, keyword }) => (
                <PaletteItem
                  key={theme}
                  value={`theme:${theme}`}
                  keywords={['theme', 'appearance', keyword]}
                  icon={<Icon className={iconClass} />}
                  label={label}
                />
              ))}
            </PaletteGroup>
          </CommandList>

          <div className="flex items-center justify-between border-t border-border bg-muted/30 px-3.5 py-2 text-[11px] text-muted-foreground">
            <span>↑↓ navigate · ↵ open</span>
            <span>ESC close</span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  )
}
