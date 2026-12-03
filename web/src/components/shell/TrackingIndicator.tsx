import { useNavigate } from '@tanstack/react-router'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu'
import { Circle } from 'lucide-react'
import { sdkButtonClass, sdkMenuContentClass, sdkMenuItemClass } from '#/components/sdk/styles'
import { fmtDuration } from '#/components/consumer-groups/lagStats'
import { useTracked } from '#/hooks/useConsumerGroups'

/** Shows which consumer groups kpanel is tracking in the background. */
export function TrackingIndicator() {
  const { data } = useTracked()
  const navigate = useNavigate()
  const active = (data ?? []).filter((r) => r.stopped_at === null)
  if (active.length === 0) return null

  return (
    <Menu
      onAction={(value) => {
        const [clusterId, groupId] = JSON.parse(value) as [string, string]
        navigate({ to: '/clusters/$clusterId/consumer-groups/$groupId/lag', params: { clusterId, groupId } })
      }}
    >
      <MenuTrigger
        aria-label={`${active.length} consumer group${active.length === 1 ? '' : 's'} tracked`}
        className={sdkButtonClass('ghost', 'xs', 'gap-1.5 text-xs')}
      >
        <Circle className="size-2.5 animate-pulse fill-red-500 text-red-500" aria-hidden="true" />
        {active.length} tracked
      </MenuTrigger>
      <MenuContent side="bottom" align="end" sideOffset={4} className={sdkMenuContentClass}>
        <p className="px-2 py-1 text-[11px] text-muted-foreground">Sampled every 5 s until they end</p>
        {active.map((r) => (
          <MenuItem
            key={`${r.connection_id}/${r.group_id}`}
            value={JSON.stringify([r.connection_id, r.group_id])}
            className={sdkMenuItemClass}
          >
            <span className="font-mono">{r.group_id}</span>
            <span className="ml-auto pl-4 text-[11px] text-muted-foreground">
              {r.connection_id} · {fmtDuration(Math.max(0, r.ends_at - Date.now()) / 1000)} left
            </span>
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  )
}
