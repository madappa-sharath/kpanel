import { Check, Copy } from 'lucide-react'
import { cn } from '#/lib/utils'

interface CopyStateIconProps {
  copied: boolean
  /** Size classes shared by both icons. */
  className?: string
  /** Extra classes for the check mark shown after a successful copy. */
  copiedClassName?: string
}

/** Copy icon that turns into a check mark while `copied` is true. */
export function CopyStateIcon({
  copied,
  className = 'size-3.5',
  copiedClassName = 'text-emerald-700 dark:text-emerald-400',
}: CopyStateIconProps) {
  return copied ? (
    <Check className={cn(className, copiedClassName)} aria-hidden="true" />
  ) : (
    <Copy className={className} aria-hidden="true" />
  )
}
