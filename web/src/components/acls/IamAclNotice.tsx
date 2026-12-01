import { Button } from '@ui-sdk/react/button'
import { toast } from '@ui-sdk/react/toast'
import { Copy, ExternalLink, KeyRound } from 'lucide-react'
import { MSK_IAM_DOCS_URL, iamPresets, type MskClusterRef } from '../../lib/acls'
import { sdkButtonClass } from '#/components/sdk/styles'

interface IamAclNoticeProps {
  cluster?: MskClusterRef
}

export function IamAclNotice({ cluster }: IamAclNoticeProps) {
  const presets = iamPresets(cluster)

  async function copyPresetPolicy(
    label: string,
    statements: { actions: string[]; resource: string }[],
  ) {
    const policy = {
      Version: '2012-10-17',
      Statement: statements.map((s) => ({
        Effect: 'Allow',
        Action: s.actions,
        Resource: s.resource,
      })),
    }
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(JSON.stringify(policy, null, 2))
      toast.success('IAM policy JSON copied', { description: label })
    } catch {
      toast.error('Could not copy IAM policy JSON')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3 rounded-xl border border-border bg-card p-5">
        <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-600 dark:text-amber-400">
          <KeyRound className="size-4" aria-hidden="true" />
        </div>
        <div className="min-w-0 text-sm">
          <p className="font-semibold text-foreground">Access is managed by AWS IAM</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            This connection authenticates with IAM. AWS MSK authorizes IAM clients through IAM
            policies attached to their role or user and does not evaluate Kafka ACLs for them.
            Grant access by attaching the statements below to the client&apos;s IAM policy.
          </p>
          <a
            href={MSK_IAM_DOCS_URL}
            target="_blank"
            rel="noreferrer"
            className="mt-2.5 inline-flex items-center gap-1 text-xs font-medium text-primary underline underline-offset-4 hover:text-primary/80"
          >
            AWS MSK IAM access control use cases
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {presets.map((preset) => (
          <div key={preset.label} className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-foreground">{preset.label}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{preset.description}</p>
              </div>
              <Button
                aria-label={`Copy ${preset.label} IAM policy JSON`}
                onClick={() => copyPresetPolicy(preset.label, preset.statements)}
                className={sdkButtonClass('outline', 'xs')}
              >
                <Copy className="size-3" aria-hidden="true" />
                Copy JSON
              </Button>
            </div>
            <div className="mt-3 flex flex-col gap-2">
              {preset.statements.map((s) => (
                <div
                  key={s.resource}
                  className="rounded-lg border border-border bg-muted/35 p-2.5 font-mono text-xs"
                >
                  <p className="text-foreground">{s.actions.join(', ')}</p>
                  <p className="mt-1 break-all text-[11px] text-muted-foreground">{s.resource}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
