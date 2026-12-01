import { cn } from '#/lib/utils'

export const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'

export type SdkButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive'
export type SdkButtonSize = 'xs' | 'sm' | 'md' | 'icon'

export function sdkButtonClass(
  variant: SdkButtonVariant = 'outline',
  size: SdkButtonSize = 'sm',
  extra?: string,
) {
  return cn(
    'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium transition-colors select-none cursor-pointer',
    'disabled:pointer-events-none disabled:opacity-50 data-disabled:opacity-50 data-disabled:cursor-not-allowed data-pending:opacity-75',
    focusRing,
    variant === 'primary' &&
      'bg-primary text-primary-foreground shadow-xs hover:bg-primary/90',
    variant === 'secondary' &&
      'bg-secondary text-secondary-foreground hover:bg-secondary/80',
    variant === 'outline' &&
      'border border-border bg-background text-foreground shadow-2xs hover:bg-muted/70',
    variant === 'ghost' &&
      'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
    variant === 'destructive' &&
      'bg-destructive text-destructive-foreground shadow-xs hover:bg-destructive/90',
    size === 'xs' && 'h-7 px-2 text-xs',
    size === 'sm' && 'h-8 px-3 text-xs',
    size === 'md' && 'h-9 px-3.5 text-sm',
    size === 'icon' && 'size-8 p-0',
    extra,
  )
}

export const sdkInputGroupClass =
  'flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-sm shadow-2xs transition-colors has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring/20'

export const sdkInputClass =
  'w-full min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none disabled:cursor-not-allowed disabled:opacity-50'

export const sdkStandaloneInputClass = cn(
  'h-9 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground shadow-2xs placeholder:text-muted-foreground transition-colors',
  'focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none',
  'data-disabled:cursor-not-allowed data-disabled:opacity-50 data-invalid:border-destructive',
)

export const sdkSelectTriggerClass = cn(
  'inline-flex h-8 items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-foreground shadow-2xs transition-colors cursor-pointer',
  'hover:bg-muted/60 data-open:border-ring data-disabled:cursor-not-allowed data-disabled:opacity-50',
  focusRing,
)

export const sdkSelectContentClass =
  'min-w-(--anchor-width) max-h-(--available-height) overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg origin-(--transform-origin) transition-[opacity,scale] duration-120 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 motion-reduce:transition-none'

export const sdkSelectItemClass =
  'flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-xs text-popover-foreground outline-none select-none cursor-pointer data-highlighted:bg-muted data-selected:font-medium data-disabled:pointer-events-none data-disabled:opacity-50'

export const sdkMenuContentClass =
  'min-w-48 max-h-(--available-height) overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg origin-(--transform-origin) transition-[opacity,scale] duration-120 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 motion-reduce:transition-none'

export const sdkMenuItemClass =
  'flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-popover-foreground outline-none select-none cursor-pointer no-underline data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50'

export const sdkPopoverContentClass =
  'z-50 max-h-(--available-height) overflow-y-auto rounded-lg border border-border bg-popover p-3.5 text-sm text-popover-foreground shadow-lg origin-(--transform-origin) transition-[opacity,scale] duration-120 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 motion-reduce:transition-none'

export const sdkTooltipContentClass =
  'z-50 max-w-xs rounded-md bg-foreground px-2.5 py-1.5 text-xs text-background shadow-md origin-(--transform-origin) transition-[opacity,scale] duration-100 data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0 motion-reduce:transition-none'

export const sdkSegmentedClass =
  'relative isolate inline-flex items-center rounded-lg border border-border bg-muted/60 p-0.5'

export const sdkSegmentedIndicatorClass =
  'rounded-md bg-background shadow-xs ring-1 ring-border/70'

export const sdkSegmentedItemClass = cn(
  'relative z-1 inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors cursor-pointer select-none',
  'text-muted-foreground hover:text-foreground data-checked:text-foreground data-disabled:cursor-not-allowed data-disabled:opacity-45',
  focusRing,
)

export const sdkSwitchClass = cn(
  'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-border bg-muted p-0.5 transition-colors cursor-pointer',
  'data-checked:border-primary data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50',
  focusRing,
)

export const sdkSwitchThumbClass =
  'block size-3.5 rounded-full bg-background shadow-xs transition-transform duration-150 data-checked:translate-x-4 motion-reduce:transition-none'

export const sdkCheckboxClass = cn(
  'inline-flex size-4 shrink-0 items-center justify-center rounded border border-border bg-background text-primary-foreground transition-colors cursor-pointer',
  'data-checked:border-primary data-checked:bg-primary data-disabled:cursor-not-allowed data-disabled:opacity-50',
  focusRing,
)

export const sdkDialogBackdropClass =
  'fixed inset-0 bg-black/55 backdrop-blur-[2px] transition-opacity duration-150 data-starting-style:opacity-0 data-ending-style:opacity-0 motion-reduce:transition-none'

export const sdkDialogContentClass =
  'fixed inset-0 m-auto h-fit w-[min(34rem,calc(100vw-2rem))] max-h-[85vh] overflow-y-auto rounded-xl border border-border bg-card p-5 text-card-foreground shadow-2xl transition-[opacity,scale] duration-150 data-starting-style:scale-96 data-starting-style:opacity-0 data-ending-style:scale-96 data-ending-style:opacity-0 motion-reduce:transition-none'

export const sdkDrawerBackdropClass =
  'fixed inset-0 bg-black/45 backdrop-blur-[1px]'

export const sdkDrawerContentRightClass =
  'flex h-dvh w-[min(32rem,92vw)] flex-col border-l border-border bg-card text-card-foreground shadow-2xl outline-none'

export const sdkToggleClass = cn(
  'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-xs font-medium text-muted-foreground shadow-2xs transition-colors cursor-pointer select-none',
  'hover:bg-muted/70 hover:text-foreground',
  'data-pressed:border-emerald-600/45 data-pressed:bg-emerald-500/15 data-pressed:text-emerald-700 dark:data-pressed:text-emerald-300',
  'data-disabled:pointer-events-none data-disabled:opacity-50',
  focusRing,
)

export const sdkCommandDialogContentClass =
  'fixed inset-x-0 top-[12vh] mx-auto w-[min(40rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl transition-[opacity,scale] duration-150 data-starting-style:scale-97 data-starting-style:opacity-0 data-ending-style:scale-97 data-ending-style:opacity-0 motion-reduce:transition-none'

export const sdkCommandGroupLabelClass =
  'px-2.5 pt-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground'

export const sdkCommandItemClass = cn(
  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-popover-foreground outline-none select-none cursor-pointer transition-colors',
  'data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-45',
)

export const sdkResizableHandleClass = cn(
  'group flex items-center justify-center outline-none transition-colors',
  'focus-visible:outline-none',
)
