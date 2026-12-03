import { Link, useParams } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { BarChart2, Monitor, Moon, Sun } from 'lucide-react'
import { WriteModeControl } from '#/components/shared/WriteModeControl'
import { Badge } from '#/components/ui/badge'
import { sdkButtonClass } from '#/components/sdk/styles'
import { useClusters, useConnectionStatus } from '#/hooks/useCluster'
import { clusterColorStyles, normalizeClusterColor } from '#/lib/clusterColors'
import { cn } from '#/lib/utils'
import { useAppStore, type Theme } from '#/stores/appStore'
import type { ClusterStatus } from '#/types/broker'
import { ClusterSwitcher } from './ClusterSwitcher'
import { CommandPalette } from './CommandPalette'
import { TrackingIndicator } from './TrackingIndicator'

const THEME_CYCLE: Theme[] = ['light', 'dark', 'system']

function ThemeIcon({ theme }: { theme: Theme }) {
  if (theme === 'dark') return <Moon className="size-3.5" aria-hidden="true" />
  if (theme === 'light') return <Sun className="size-3.5" aria-hidden="true" />
  return <Monitor className="size-3.5" aria-hidden="true" />
}

interface RouteParams {
  clusterId?: string
  topicName?: string
  groupId?: string
  brokerId?: string
  schemaId?: string
}

type SectionRoute =
  | '/clusters/$clusterId/topics'
  | '/clusters/$clusterId/consumer-groups'
  | '/clusters/$clusterId/brokers'
  | '/clusters/$clusterId/schemas'

const crumbLinkClass =
  'shrink-0 text-muted-foreground no-underline transition-colors hover:text-foreground'

/** "/ topics / orders" style trail for detail pages. Renders nothing on list pages. */
function Breadcrumb({ clusterId, params }: { clusterId: string; params: RouteParams }) {
  let section: { to: SectionRoute; label: string; current: string } | null = null
  if (params.topicName) {
    section = { to: '/clusters/$clusterId/topics', label: 'topics', current: params.topicName }
  } else if (params.groupId) {
    section = { to: '/clusters/$clusterId/consumer-groups', label: 'groups', current: params.groupId }
  } else if (params.brokerId) {
    section = { to: '/clusters/$clusterId/brokers', label: 'brokers', current: `broker-${params.brokerId}` }
  } else if (params.schemaId) {
    section = { to: '/clusters/$clusterId/schemas', label: 'schemas', current: params.schemaId }
  }
  if (!section) return null

  return (
    <nav
      aria-label="Breadcrumb"
      className="flex min-w-0 items-center gap-1.5 font-mono text-xs text-muted-foreground"
    >
      <span className="text-border">/</span>
      <Link to={section.to} params={{ clusterId }} className={crumbLinkClass}>
        {section.label}
      </Link>
      <span className="text-border">/</span>
      <span className="truncate text-foreground">{section.current}</span>
    </nav>
  )
}

type ConnectionState = 'checking' | 'connected' | 'disconnected'

const CONNECTION_STYLES: Record<ConnectionState, { badge: string; dot: string }> = {
  checking: {
    badge: 'border-amber-600/30 bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400',
    dot: 'animate-pulse bg-amber-500',
  },
  connected: {
    badge: 'border-green-600/30 bg-green-50 text-green-600 dark:bg-green-950 dark:text-green-400',
    dot: 'animate-pulse bg-green-500',
  },
  disconnected: {
    badge: 'border-destructive/30 bg-destructive/10 text-destructive',
    dot: 'bg-destructive',
  },
}

function ConnectionBadge({ status, isLoading }: { status?: ClusterStatus; isLoading: boolean }) {
  const state: ConnectionState =
    isLoading || status === undefined ? 'checking' : status.connected ? 'connected' : 'disconnected'
  const styles = CONNECTION_STYLES[state]

  return (
    <Badge
      variant="outline"
      title={status?.identity ?? undefined}
      className={cn('gap-1.5 text-xs', styles.badge)}
    >
      <span className={cn('size-1.5 rounded-full', styles.dot)} />
      {state}
    </Badge>
  )
}

function MetricsLink({ clusterId }: { clusterId: string }) {
  return (
    <Link to="/clusters/$clusterId/metrics" params={{ clusterId }} className="no-underline">
      {({ isActive }) => (
        <div
          className={cn(
            'flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors',
            isActive
              ? 'bg-accent font-medium text-foreground'
              : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
          )}
        >
          <BarChart2 className="size-3.5" aria-hidden="true" />
          Metrics
        </div>
      )}
    </Link>
  )
}

export function Header() {
  const params = useParams({ strict: false }) as RouteParams
  const activeClusterId = useAppStore((s) => s.activeClusterId)
  const theme = useAppStore((s) => s.theme)
  const setTheme = useAppStore((s) => s.setTheme)
  const clusterId = params.clusterId ?? activeClusterId
  const { data: clusters } = useClusters()
  const { data: status, isLoading } = useConnectionStatus(clusterId ?? '')

  const cluster = clusters?.find((c) => c.id === clusterId)
  const clusterColor = normalizeClusterColor(cluster?.color)

  function cycleTheme() {
    const next = (THEME_CYCLE.indexOf(theme) + 1) % THEME_CYCLE.length
    setTheme(THEME_CYCLE[next])
  }

  return (
    <header className="relative flex h-(--header-h) flex-shrink-0 items-center gap-3 border-b border-border bg-card px-4">
      {clusterColor !== 'none' && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-x-0 top-0 h-1 animate-cluster-accent-pulse',
            clusterColorStyles[clusterColor].dot,
          )}
        />
      )}

      <ClusterSwitcher />
      {cluster && clusterId && <Breadcrumb clusterId={clusterId} params={params} />}
      {cluster?.platform === 'aws' && clusterId && <MetricsLink clusterId={clusterId} />}

      <div className="flex-1" />

      <TrackingIndicator />
      <CommandPalette clusterId={clusterId ?? undefined} />
      {clusterId && <ConnectionBadge status={status} isLoading={isLoading} />}
      <WriteModeControl />
      <Button
        aria-label={`Cycle theme (current: ${theme})`}
        title={`Theme: ${theme}`}
        onClick={cycleTheme}
        className={sdkButtonClass('ghost', 'icon', 'size-7')}
      >
        <ThemeIcon theme={theme} />
      </Button>
    </header>
  )
}
