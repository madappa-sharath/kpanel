import { useState } from 'react'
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
} from 'lucide-react'
import { useClusterOverview, useClusters } from '#/hooks/useCluster'
import { useTopics } from '#/hooks/useTopics'
import { useConsumerGroups } from '#/hooks/useConsumerGroups'
import { useAppStore } from '#/stores/appStore'
import {
  focusRing,
  sdkCommandDialogContentClass,
  sdkCommandGroupLabelClass,
  sdkCommandItemClass,
  sdkDialogBackdropClass,
} from '#/components/sdk/styles'
import { cn, formatNumber } from '#/lib/utils'

interface CommandPaletteProps {
  clusterId?: string
}

export function CommandPalette({ clusterId }: CommandPaletteProps) {
  const [open, setOpen] = useState(false)
  const navigate = useNavigate()
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)
  const setWriteModeEnabled = useAppStore((s) => s.setWriteModeEnabled)
  const setTheme = useAppStore((s) => s.setTheme)
  const setActiveCluster = useAppStore((s) => s.setActiveCluster)

  const activeId = open && clusterId ? clusterId : ''
  const { data: clusters } = useClusters()
  const { data: topics } = useTopics(activeId)
  const { data: groups } = useConsumerGroups(activeId)
  const { data: overview } = useClusterOverview(activeId)

  function handleAction(value: string) {
    setOpen(false)

    if (value.startsWith('nav:') && clusterId) {
      const target = value.slice(4)
      if (target === 'dashboard') {
        navigate({ to: '/clusters/$clusterId', params: { clusterId } })
      } else if (target === 'topics') {
        navigate({ to: '/clusters/$clusterId/topics', params: { clusterId } })
      } else if (target === 'groups') {
        navigate({
          to: '/clusters/$clusterId/consumer-groups',
          params: { clusterId },
        })
      } else if (target === 'brokers') {
        navigate({ to: '/clusters/$clusterId/brokers', params: { clusterId } })
      } else if (target === 'schemas') {
        navigate({ to: '/clusters/$clusterId/schemas', params: { clusterId } })
      } else if (target === 'acls') {
        navigate({
          to: '/clusters/$clusterId/acls',
          params: { clusterId },
          search: { resource: undefined },
        })
      }
      return
    }

    if (value.startsWith('topic:') && clusterId) {
      const topicName = value.slice(6)
      navigate({
        to: '/clusters/$clusterId/topics/$topicName',
        params: { clusterId, topicName },
      })
      return
    }

    if (value.startsWith('group:') && clusterId) {
      const groupId = value.slice(6)
      navigate({
        to: '/clusters/$clusterId/consumer-groups/$groupId/offsets',
        params: { clusterId, groupId },
      })
      return
    }

    if (value.startsWith('broker:') && clusterId) {
      const brokerId = value.slice(7)
      navigate({
        to: '/clusters/$clusterId/brokers/$brokerId',
        params: { clusterId, brokerId },
      })
      return
    }

    if (value.startsWith('cluster:')) {
      const nextId = value.slice(8)
      setActiveCluster(nextId)
      navigate({ to: '/clusters/$clusterId', params: { clusterId: nextId } })
      return
    }

    if (value === 'action:toggle-write-mode') {
      const next = !writeModeEnabled
      setWriteModeEnabled(next)
      toast.info(next ? 'Write mode enabled' : 'Switched to read-only mode')
      return
    }

    if (value === 'theme:dark') {
      setTheme('dark')
      return
    }
    if (value === 'theme:light') {
      setTheme('light')
      return
    }
    if (value === 'theme:system') {
      setTheme('system')
    }
  }

  const visibleTopics = (topics ?? []).filter((t) => !t.internal)
  const sortedGroups = [...(groups ?? [])].sort(
    (a, b) => b.total_lag - a.total_lag || a.id.localeCompare(b.id),
  )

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

        <Command onAction={handleAction} className="flex flex-col">
          <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
            <Search
              className="size-4 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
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
              <CommandGroup>
                <CommandGroupLabel className={sdkCommandGroupLabelClass}>
                  Navigation
                </CommandGroupLabel>
                <CommandItem
                  value="nav:dashboard"
                  keywords={['home', 'overview', 'cluster']}
                  className={sdkCommandItemClass}
                >
                  <CommandItemIcon>
                    <LayoutDashboard className="size-3.5 text-muted-foreground" />
                  </CommandItemIcon>
                  <CommandItemText>Cluster Dashboard</CommandItemText>
                </CommandItem>
                <CommandItem
                  value="nav:topics"
                  keywords={['streams', 'partitions']}
                  className={sdkCommandItemClass}
                >
                  <CommandItemIcon>
                    <MessageSquare className="size-3.5 text-muted-foreground" />
                  </CommandItemIcon>
                  <CommandItemText>Topics</CommandItemText>
                  {visibleTopics.length > 0 && (
                    <span className="ml-auto font-mono text-[11px] tabular-nums text-muted-foreground">
                      {formatNumber(visibleTopics.length)}
                    </span>
                  )}
                </CommandItem>
                <CommandItem
                  value="nav:groups"
                  keywords={['consumers', 'lag', 'offsets']}
                  className={sdkCommandItemClass}
                >
                  <CommandItemIcon>
                    <Users className="size-3.5 text-muted-foreground" />
                  </CommandItemIcon>
                  <CommandItemText>Consumer Groups</CommandItemText>
                  {sortedGroups.length > 0 && (
                    <span className="ml-auto font-mono text-[11px] tabular-nums text-muted-foreground">
                      {formatNumber(sortedGroups.length)}
                    </span>
                  )}
                </CommandItem>
                <CommandItem
                  value="nav:brokers"
                  keywords={['nodes', 'controller']}
                  className={sdkCommandItemClass}
                >
                  <CommandItemIcon>
                    <Server className="size-3.5 text-muted-foreground" />
                  </CommandItemIcon>
                  <CommandItemText>Brokers</CommandItemText>
                </CommandItem>
                <CommandItem
                  value="nav:schemas"
                  keywords={['registry', 'avro', 'protobuf']}
                  className={sdkCommandItemClass}
                >
                  <CommandItemIcon>
                    <Database className="size-3.5 text-muted-foreground" />
                  </CommandItemIcon>
                  <CommandItemText>Schema Registry</CommandItemText>
                </CommandItem>
                <CommandItem
                  value="nav:acls"
                  keywords={['security', 'permissions']}
                  className={sdkCommandItemClass}
                >
                  <CommandItemIcon>
                    <ShieldCheck className="size-3.5 text-muted-foreground" />
                  </CommandItemIcon>
                  <CommandItemText>Access Control Lists</CommandItemText>
                </CommandItem>
              </CommandGroup>
            )}

            {visibleTopics.length > 0 && (
              <>
                <CommandSeparator className="my-1 h-px bg-border" />
                <CommandGroup>
                  <CommandGroupLabel className={sdkCommandGroupLabelClass}>
                    Topics
                  </CommandGroupLabel>
                  {visibleTopics.map((topic) => (
                    <CommandItem
                      key={topic.name}
                      value={`topic:${topic.name}`}
                      keywords={['topic', topic.name]}
                      className={sdkCommandItemClass}
                    >
                      <CommandItemIcon>
                        <MessageSquare className="size-3.5 text-muted-foreground" />
                      </CommandItemIcon>
                      <CommandItemText className="min-w-0 truncate font-mono">
                        {topic.name}
                      </CommandItemText>
                      <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                        {topic.partitions}p
                        {topic.message_count !== null
                          ? ` · ${formatNumber(topic.message_count)} msgs`
                          : ''}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}

            {sortedGroups.length > 0 && (
              <>
                <CommandSeparator className="my-1 h-px bg-border" />
                <CommandGroup>
                  <CommandGroupLabel className={sdkCommandGroupLabelClass}>
                    Consumer Groups
                  </CommandGroupLabel>
                  {sortedGroups.map((group) => (
                    <CommandItem
                      key={group.id}
                      value={`group:${group.id}`}
                      keywords={['consumer', 'group', group.state, group.id]}
                      className={sdkCommandItemClass}
                    >
                      <CommandItemIcon>
                        <Users className="size-3.5 text-muted-foreground" />
                      </CommandItemIcon>
                      <CommandItemText className="min-w-0 truncate font-mono">
                        {group.id}
                      </CommandItemText>
                      <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                        {group.state} · lag {formatNumber(group.total_lag)}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}

            {overview && overview.brokers.length > 0 && (
              <>
                <CommandSeparator className="my-1 h-px bg-border" />
                <CommandGroup>
                  <CommandGroupLabel className={sdkCommandGroupLabelClass}>
                    Brokers
                  </CommandGroupLabel>
                  {overview.brokers.map((broker) => (
                    <CommandItem
                      key={broker.nodeId}
                      value={`broker:${broker.nodeId}`}
                      keywords={['broker', broker.host, String(broker.nodeId)]}
                      className={sdkCommandItemClass}
                    >
                      <CommandItemIcon>
                        <Server className="size-3.5 text-muted-foreground" />
                      </CommandItemIcon>
                      <CommandItemText className="font-mono">
                        broker-{broker.nodeId}
                      </CommandItemText>
                      <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                        {broker.host}:{broker.port}
                      </span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </>
            )}

            {clusters && clusters.length > 1 && (
              <>
                <CommandSeparator className="my-1 h-px bg-border" />
                <CommandGroup>
                  <CommandGroupLabel className={sdkCommandGroupLabelClass}>
                    Switch Cluster
                  </CommandGroupLabel>
                  {clusters
                    .filter((c) => c.id !== clusterId)
                    .map((cluster) => (
                      <CommandItem
                        key={cluster.id}
                        value={`cluster:${cluster.id}`}
                        keywords={['cluster', 'switch', cluster.name]}
                        className={sdkCommandItemClass}
                      >
                        <CommandItemIcon>
                          <Server className="size-3.5 text-muted-foreground" />
                        </CommandItemIcon>
                        <CommandItemText>{cluster.name}</CommandItemText>
                        <span className="ml-auto font-mono text-[11px] text-muted-foreground">
                          {cluster.id}
                        </span>
                      </CommandItem>
                    ))}
                </CommandGroup>
              </>
            )}

            <CommandSeparator className="my-1 h-px bg-border" />
            <CommandGroup>
              <CommandGroupLabel className={sdkCommandGroupLabelClass}>
                Workspace Actions
              </CommandGroupLabel>
              <CommandItem
                value="action:toggle-write-mode"
                keywords={['write', 'read-only', 'lock', 'unlock']}
                data-agent-confirm={
                  !writeModeEnabled
                    ? 'Enables write mode and unlocks mutating Kafka operations for this browser tab'
                    : undefined
                }
                className={sdkCommandItemClass}
              >
                <CommandItemIcon>
                  {writeModeEnabled ? (
                    <Shield className="size-3.5 text-muted-foreground" />
                  ) : (
                    <ShieldAlert className="size-3.5 text-amber-500" />
                  )}
                </CommandItemIcon>
                <CommandItemText>
                  {writeModeEnabled
                    ? 'Switch to Read-only mode'
                    : 'Enable Write mode'}
                </CommandItemText>
              </CommandItem>
              <CommandItem
                value="theme:dark"
                keywords={['theme', 'appearance', 'night']}
                className={sdkCommandItemClass}
              >
                <CommandItemIcon>
                  <Moon className="size-3.5 text-muted-foreground" />
                </CommandItemIcon>
                <CommandItemText>Theme: Dark</CommandItemText>
              </CommandItem>
              <CommandItem
                value="theme:light"
                keywords={['theme', 'appearance', 'day']}
                className={sdkCommandItemClass}
              >
                <CommandItemIcon>
                  <Sun className="size-3.5 text-muted-foreground" />
                </CommandItemIcon>
                <CommandItemText>Theme: Light</CommandItemText>
              </CommandItem>
              <CommandItem
                value="theme:system"
                keywords={['theme', 'appearance', 'auto']}
                className={sdkCommandItemClass}
              >
                <CommandItemIcon>
                  <Monitor className="size-3.5 text-muted-foreground" />
                </CommandItemIcon>
                <CommandItemText>Theme: System</CommandItemText>
              </CommandItem>
            </CommandGroup>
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
