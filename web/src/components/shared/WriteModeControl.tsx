import { Button } from '@ui-sdk/react/button'
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import { toast } from '@ui-sdk/react/toast'
import { Shield, ShieldAlert } from 'lucide-react'
import type { ReactNode } from 'react'
import { useAppStore } from '../../stores/appStore'
import { cn } from '../../lib/utils'
import {
  sdkButtonClass,
  sdkPopoverContentClass,
  sdkSwitchClass,
  sdkSwitchThumbClass,
} from '#/components/sdk/styles'

interface WriteModeControlProps {
  showLabel?: boolean
  align?: 'start' | 'center' | 'end'
  className?: string
}

interface WriteModeBannerProps {
  className?: string
  description?: string
}

export function WriteModeControl({
  showLabel = true,
  align = 'end',
  className,
}: WriteModeControlProps) {
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)
  const setWriteModeEnabled = useAppStore((s) => s.setWriteModeEnabled)

  function handleToggle(next: boolean) {
    setWriteModeEnabled(next)
    if (next) {
      toast.info('Write mode enabled', {
        description: 'Mutating Kafka actions are unlocked for this browser tab.',
      })
    } else {
      toast.info('Read-only mode active', {
        description: 'Mutating Kafka actions are locked.',
      })
    }
  }

  return (
    <Popover>
      <PopoverTrigger
        aria-label={writeModeEnabled ? 'Write mode enabled' : 'Read-only mode'}
        className={cn(
          sdkButtonClass(writeModeEnabled ? 'outline' : 'ghost', showLabel ? 'xs' : 'icon'),
          showLabel ? 'h-7 gap-1.5 px-2.5 text-xs' : 'size-7',
          writeModeEnabled
            ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 hover:bg-amber-500/18 dark:text-amber-300'
            : 'text-muted-foreground',
          className,
        )}
      >
        {writeModeEnabled ? (
          <ShieldAlert className="size-3.5" aria-hidden="true" />
        ) : (
          <Shield className="size-3.5" aria-hidden="true" />
        )}
        {showLabel && <span>{writeModeEnabled ? 'Write mode' : 'Read-only'}</span>}
      </PopoverTrigger>

      <PopoverContent align={align} sideOffset={6} className={cn(sdkPopoverContentClass, 'w-72')}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <PopoverTitle className="text-xs font-semibold text-foreground">
              {writeModeEnabled ? 'Write mode enabled' : 'Read-only mode'}
            </PopoverTitle>
            <PopoverDescription className="mt-1 text-xs leading-relaxed text-muted-foreground">
              {writeModeEnabled
                ? 'Create, delete, produce, reset, and config edits are unlocked for this browser tab.'
                : 'Mutating operations are locked by default. Enable write mode when you need to make changes.'}
            </PopoverDescription>
          </div>
          <Switch
            aria-label="Toggle write mode"
            checked={writeModeEnabled}
            onCheckedChange={handleToggle}
            data-agent-confirm={
              !writeModeEnabled
                ? 'Enables write mode and unlocks mutating Kafka operations for this browser tab'
                : undefined
            }
            className={cn(
              sdkSwitchClass,
              writeModeEnabled && 'data-checked:border-amber-500 data-checked:bg-amber-500',
            )}
          >
            <SwitchThumb className={sdkSwitchThumbClass} />
          </Switch>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function WriteModeBanner({
  className,
  description = 'Create, delete, reset, and save controls are available after write mode is enabled.',
}: WriteModeBannerProps) {
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)
  const setWriteModeEnabled = useAppStore((s) => s.setWriteModeEnabled)

  if (writeModeEnabled) return null

  return (
    <div
      className={cn(
        'mb-3 flex min-w-0 flex-wrap items-center justify-end gap-2 text-xs text-muted-foreground',
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center justify-end gap-2 text-right">
        <Shield className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="shrink-0 font-medium text-foreground">Read-only</span>
        <span className="hidden sm:inline">·</span>
        <span className="min-w-0 truncate">{description}</span>
      </div>
      <Button
        onClick={() => setWriteModeEnabled(true)}
        data-agent-confirm="Enables write mode and unlocks mutating Kafka operations for this browser tab"
        className={sdkButtonClass(
          'outline',
          'xs',
          'border-amber-500/40 bg-amber-500/8 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300',
        )}
      >
        <ShieldAlert className="size-3.5" aria-hidden="true" />
        Enable writes
      </Button>
    </div>
  )
}

export function WriteModeGate({
  children,
  fallback = null,
}: {
  children: ReactNode
  fallback?: ReactNode
}) {
  const writeModeEnabled = useAppStore((s) => s.writeModeEnabled)
  if (!writeModeEnabled) return <>{fallback}</>
  return <>{children}</>
}
