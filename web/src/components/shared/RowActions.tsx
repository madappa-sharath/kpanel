import { Button } from '@ui-sdk/react/button'
import { Menu, MenuContent, MenuItem, MenuItemIcon, MenuSeparator, MenuTrigger } from '@ui-sdk/react/menu'
import { MoreHorizontal, PanelRightOpen, type LucideIcon } from 'lucide-react'
import { sdkButtonClass, sdkMenuContentClass, sdkMenuItemClass } from '#/components/sdk/styles'

export interface RowAction<T extends string> {
  value: T
  label: string
  icon: LucideIcon
  /** Draws a separator above this item. */
  separated?: boolean
}

interface RowActionsProps<T extends string> {
  /** Name of the row's subject, for accessible labels. */
  name: string
  actions: RowAction<T>[]
  onAction: (action: T) => void
  /** Shows a quick-inspect button before the menu when set. */
  onQuickInspect?: () => void
}

/** Trailing table cell content: an optional quick-inspect button and a "…" menu. */
export function RowActions<T extends string>({
  name,
  actions,
  onAction,
  onQuickInspect,
}: RowActionsProps<T>) {
  return (
    <div className="inline-flex items-center justify-end gap-0.5">
      {onQuickInspect && (
        <Button
          aria-label={`Quick inspect ${name}`}
          onClick={onQuickInspect}
          className={sdkButtonClass(
            'ghost',
            'xs',
            'size-7 p-0 text-muted-foreground hover:text-foreground',
          )}
        >
          <PanelRightOpen className="size-3.5" aria-hidden="true" />
        </Button>
      )}
      <Menu onAction={(value) => onAction(value as T)}>
        <MenuTrigger
          aria-label={`Actions for ${name}`}
          className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
        >
          <MoreHorizontal className="size-4" aria-hidden="true" />
        </MenuTrigger>
        <MenuContent side="bottom" align="end" sideOffset={4} className={sdkMenuContentClass}>
          {actions.map(({ value, label, icon: Icon, separated }) => [
            separated && <MenuSeparator key={`${value}-separator`} className="my-1 h-px bg-border" />,
            <MenuItem key={value} value={value} className={sdkMenuItemClass}>
              <MenuItemIcon>
                <Icon className="size-3.5 text-muted-foreground" />
              </MenuItemIcon>
              {label}
            </MenuItem>,
          ])}
        </MenuContent>
      </Menu>
    </div>
  )
}
