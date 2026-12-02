import type { ReactNode } from 'react'
import { Field, FieldLabel } from '@ui-sdk/react/field'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import { sdkSwitchClass, sdkSwitchThumbClass } from '#/components/sdk/styles'

/** Inline switch with a clickable label, for toolbar toggles like "Lagging only". */
export function SwitchField({
  label,
  checked,
  onCheckedChange,
}: {
  label: ReactNode
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <Field className="flex flex-row items-center gap-2">
      <Switch checked={checked} onCheckedChange={onCheckedChange} className={sdkSwitchClass}>
        <SwitchThumb className={sdkSwitchThumbClass} />
      </Switch>
      <FieldLabel className="cursor-pointer text-xs font-medium text-foreground select-none">
        {label}
      </FieldLabel>
    </Field>
  )
}
