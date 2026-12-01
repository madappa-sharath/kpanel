import { useParams, Link } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Moon, Sun, Monitor, BarChart2 } from 'lucide-react'
import { useClusters, useConnectionStatus } from '../../hooks/useCluster'
import { useAppStore } from '../../stores/appStore'
import { ClusterSwitcher } from './ClusterSwitcher'
import { CommandPalette } from './CommandPalette'
import { Badge } from '../ui/badge'
import { WriteModeControl } from '../shared/WriteModeControl'
import { sdkButtonClass } from '../sdk/styles'
import { cn } from '../../lib/utils'
import { clusterColorStyles, normalizeClusterColor } from '../../lib/clusterColors'

type Theme = 'light' | 'dark' | 'system'

const THEME_CYCLE: Theme[] = ['light', 'dark', 'system']

function ThemeIcon({ theme }: { theme: Theme }) {
  if (theme === 'dark') return <Moon className="size-3.5" aria-hidden="true" />
  if (theme === 'light') return <Sun className="size-3.5" aria-hidden="true" />
  return <Monitor className="size-3.5" aria-hidden="true" />
}

export function Header() {
  const params = useParams({ strict: false }) as {
    clusterId?: string
    topicName?: string
    groupId?: string
    brokerId?: string
    schemaId?: string
  }
  const activeClusterId = useAppStore((s) => s.activeClusterId)
  const theme = useAppStore((s) => s.theme)
  const setTheme = useAppStore((s) => s.setTheme)
  const clusterId = params.clusterId ?? activeClusterId
  const { data: clusters } = useClusters()
  const { data: status, isLoading } = useConnectionStatus(clusterId ?? '')

  const cluster = clusters?.find((c) => c.id === clusterId)
  const clusterColor = normalizeClusterColor(cluster?.color)

  function cycleTheme() {
    const idx = THEME_CYCLE.indexOf(theme)
    setTheme(THEME_CYCLE[(idx + 1) % THEME_CYCLE.length])
  }

  const hasBreadcrumbDetail = Boolean(
    params.topicName || params.groupId || params.brokerId || params.schemaId,
  )

  return (
    <header
      className={cn(
        'relative flex h-(--header-h) flex-shrink-0 items-center gap-3 border-b border-border bg-card px-4',
      )}
    >
      {clusterColor !== 'none' && (
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-x-0 top-0 h-1 animate-cluster-accent-pulse',
            clusterColorStyles[clusterColor].dot,
          )}
        />
      )}

      {/* Cluster switcher */}
      <ClusterSwitcher />

      {/* Breadcrumb */}
      {cluster && hasBreadcrumbDetail && (
        <nav
          aria-label="Breadcrumb"
          className="flex min-w-0 items-center gap-1.5 font-mono text-xs text-muted-foreground"
        >
          <span className="text-border">/</span>
          {params.topicName && (
            <>
              <Link
                to="/clusters/$clusterId/topics"
                params={{ clusterId: clusterId! }}
                className="shrink-0 text-muted-foreground no-underline transition-colors hover:text-foreground"
              >
                topics
              </Link>
              <span className="text-border">/</span>
              <span className="truncate text-foreground">{params.topicName}</span>
            </>
          )}
          {params.groupId && (
            <>
              <Link
                to="/clusters/$clusterId/consumer-groups"
                params={{ clusterId: clusterId! }}
                className="shrink-0 text-muted-foreground no-underline transition-colors hover:text-foreground"
              >
                groups
              </Link>
              <span className="text-border">/</span>
              <span className="truncate text-foreground">{params.groupId}</span>
            </>
          )}
          {params.brokerId && (
            <>
              <Link
                to="/clusters/$clusterId/brokers"
                params={{ clusterId: clusterId! }}
                className="shrink-0 text-muted-foreground no-underline transition-colors hover:text-foreground"
              >
                brokers
              </Link>
              <span className="text-border">/</span>
              <span className="truncate text-foreground">broker-{params.brokerId}</span>
            </>
          )}
          {params.schemaId && (
            <>
              <Link
                to="/clusters/$clusterId/schemas"
                params={{ clusterId: clusterId! }}
                className="shrink-0 text-muted-foreground no-underline transition-colors hover:text-foreground"
              >
                schemas
              </Link>
              <span className="text-border">/</span>
              <span className="truncate text-foreground">{params.schemaId}</span>
            </>
          )}
        </nav>
      )}

      {/* Metrics link — AWS MSK only */}
      {cluster?.platform === 'aws' && clusterId && (
        <Link
          to="/clusters/$clusterId/metrics"
          params={{ clusterId }}
          className="no-underline"
        >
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
      )}

      {/* Spacer */}
      <div className="flex-1" />

      <CommandPalette clusterId={clusterId ?? undefined} />

      {/* Connection status */}
      {clusterId && (
        <Badge
          variant="outline"
          title={status?.identity ?? undefined}
          className={cn(
            'gap-1.5 text-xs',
            isLoading || status === undefined
              ? 'border-amber-600/30 bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-400'
              : status.connected
                ? 'border-green-600/30 bg-green-50 text-green-600 dark:bg-green-950 dark:text-green-400'
                : 'border-destructive/30 bg-destructive/10 text-destructive',
          )}
        >
          <span
            className={cn(
              'size-1.5 rounded-full',
              isLoading || status === undefined
                ? 'animate-pulse bg-amber-500'
                : status.connected
                  ? 'animate-pulse bg-green-500'
                  : 'bg-destructive',
            )}
          />
          {isLoading || status === undefined
            ? 'checking'
            : status.connected
              ? 'connected'
              : 'disconnected'}
        </Badge>
      )}

      <WriteModeControl />

      {/* Theme toggle */}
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
