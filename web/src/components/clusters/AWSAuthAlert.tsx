import { Button } from '@ui-sdk/react/button'
import { AlertTriangle } from 'lucide-react'
import { useClusterSession } from '#/hooks/useCluster'
import { CopyTextButton } from '#/components/shared/CopyTextButton'
import { Alert, AlertDescription } from '#/components/ui/alert'
import { sdkButtonClass } from '#/components/sdk/styles'

interface AWSAuthAlertProps {
  clusterId: string
  awsProfile: string
}

/** Banner shown when the AWS SSO session for the active cluster has expired. */
export function AWSAuthAlert({ clusterId, awsProfile }: AWSAuthAlertProps) {
  const { data: session, refetch, isFetching } = useClusterSession(clusterId)

  if (!session || session.valid) return null

  const cmd = `aws sso login --profile ${awsProfile}`

  return (
    <div className="px-6 pt-4">
      <Alert className="min-w-0 border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950">
        <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        <AlertDescription className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm text-amber-700 dark:text-amber-300">
              AWS SSO session expired for profile <code className="font-mono">{awsProfile}</code>
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Run: <code className="break-all font-mono text-foreground">{cmd}</code>
            </p>
          </div>
          <div className="flex shrink-0 items-center justify-end gap-1.5">
            <CopyTextButton
              text={cmd}
              label="Copy AWS SSO login command"
              what="SSO login command"
              className="h-7 gap-1"
            />
            <Button
              aria-label="Retry AWS SSO session check"
              pendingAnnouncement="Checking AWS SSO session"
              onClick={() => refetch()}
              disabled={isFetching}
              className={sdkButtonClass('ghost', 'xs', 'h-7')}
            >
              {isFetching ? 'Checking…' : 'Retry'}
            </Button>
          </div>
        </AlertDescription>
      </Alert>
    </div>
  )
}
