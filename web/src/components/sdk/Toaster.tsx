import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from '@ui-sdk/react/toast'
import { AlertTriangle, CheckCircle2, Info, OctagonX, X } from 'lucide-react'

export function Toaster() {
  return (
    <ToastRegion side="bottom" align="end" aria-label="Notifications">
      {() => (
        <Toast className="flex items-start gap-2.5 rounded-lg border border-border bg-popover px-3.5 py-2.5 text-sm text-popover-foreground shadow-lg transition-[opacity,transform] duration-150 data-starting-style:translate-y-2 data-starting-style:opacity-0 data-ending-style:translate-y-2 data-ending-style:opacity-0 motion-reduce:transition-none">
          <CheckCircle2
            data-show="success"
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-emerald-700 dark:text-emerald-400"
          />
          <Info
            data-show="info"
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-blue-700 dark:text-blue-400"
          />
          <AlertTriangle
            data-show="warning"
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-400"
          />
          <OctagonX
            data-show="error"
            aria-hidden="true"
            className="mt-0.5 size-4 shrink-0 text-destructive"
          />
          <div className="min-w-0 flex-1">
            <ToastTitle className="font-medium leading-snug" />
            <ToastDescription className="mt-0.5 text-xs text-muted-foreground" />
          </div>
          <ToastClose
            aria-label="Dismiss notification"
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <X className="size-3.5" aria-hidden="true" />
          </ToastClose>
        </Toast>
      )}
    </ToastRegion>
  )
}
