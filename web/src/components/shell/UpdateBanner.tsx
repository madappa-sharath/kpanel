import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@ui-sdk/react/button'
import { toast } from '@ui-sdk/react/toast'
import { ArrowUpCircle, Check, Copy, ExternalLink, X } from 'lucide-react'
import { api } from '#/lib/api'
import { queryKeys } from '#/lib/queryKeys'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'
import { sdkButtonClass } from '#/components/sdk/styles'

export function UpdateBanner() {
  const [dismissed, setDismissed] = useState(false)
  const { copy, isCopied } = useCopyToClipboard()

  const { data } = useQuery({
    queryKey: queryKeys.version.info(),
    queryFn: api.version.get,
    // Hourly, so an open tab drops a pulled release soon after the server's
    // 6-hourly refresh does. The endpoint is local and cheap.
    staleTime: 60 * 60 * 1000,
    refetchInterval: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  })

  if (!data?.updateAvailable || !data.installCmd || dismissed) return null
  const installCmd = data.installCmd

  return (
    <div className="flex shrink-0 items-center gap-3 border-b border-border bg-amber-50 px-4 py-2.5 text-sm dark:bg-amber-950/30">
      <ArrowUpCircle className="size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />

      <span className="font-medium text-amber-900 dark:text-amber-200">
        kpanel {data.latest} available
      </span>
      <span className="text-xs text-amber-700 dark:text-amber-400">(you have {data.current})</span>
      {data.pending && data.pendingAt && (
        <span className="text-xs text-amber-700 dark:text-amber-400">
          · {data.pending} available{' '}
          {new Date(data.pendingAt).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
          })}
        </span>
      )}

      {data.latestReleaseURL && (
        <a
          href={data.latestReleaseURL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs text-amber-700 underline underline-offset-2 hover:text-amber-900 dark:text-amber-400 dark:hover:text-amber-200"
        >
          Release notes
          <ExternalLink className="size-3" aria-hidden="true" />
        </a>
      )}

      <div className="ml-auto flex items-center gap-1.5">
        <code className="rounded border border-amber-200 bg-amber-100 px-2 py-0.5 font-mono text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-300">
          {installCmd}
        </code>
        <Button
          aria-label="Copy install command"
          title="Copy install command"
          onClick={async () => {
            const ok = await copy(installCmd)
            if (ok) toast.success('Install command copied')
            else toast.error('Could not copy install command')
          }}
          className={sdkButtonClass(
            'ghost',
            'icon',
            'size-6 text-amber-700 hover:bg-amber-100 hover:text-amber-900 dark:text-amber-400 dark:hover:bg-amber-900 dark:hover:text-amber-200',
          )}
        >
          {isCopied() ? (
            <Check className="size-3.5" aria-hidden="true" />
          ) : (
            <Copy className="size-3.5" aria-hidden="true" />
          )}
        </Button>
        <Button
          aria-label="Dismiss update banner"
          title="Dismiss"
          onClick={() => setDismissed(true)}
          className={sdkButtonClass(
            'ghost',
            'icon',
            'size-6 text-amber-700 hover:bg-amber-100 hover:text-amber-900 dark:text-amber-400 dark:hover:bg-amber-900 dark:hover:text-amber-200',
          )}
        >
          <X className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
