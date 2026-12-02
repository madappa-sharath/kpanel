import { useState, type ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import { Textarea } from '@ui-sdk/react/textarea'
import { CheckCircle2, Loader2, XCircle } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { sdkButtonClass, sdkSwitchClass, sdkSwitchThumbClass } from '#/components/sdk/styles'
import { useUpdateCluster } from '#/hooks/useClusterConnection'
import { api } from '#/lib/api'
import { pluralize } from '#/lib/utils'
import type { Cluster, Platform } from '#/types/cluster'
import {
  AwsAuthFields,
  CaCertInput,
  ClusterColorField,
  FormError,
  MskEndpointHelp,
  SaslAuthFields,
  TextField,
  fieldLabelClass,
} from './ClusterFormFields'
import { formFromCluster, toClusterRequest, type ClusterFormState } from './clusterFormState'

const PLATFORM_LABELS: Record<Platform, string> = {
  generic: 'Generic Kafka',
  aws: 'AWS MSK',
  confluent: 'Confluent Cloud',
}

type ConnectionTest =
  | { phase: 'idle' }
  | { phase: 'loading' }
  | { phase: 'ok'; brokerCount: number; identity?: string }
  | { phase: 'error'; message: string }

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-5">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{title}</p>
      {children}
    </div>
  )
}

function ConnectionTestResult({ test }: { test: ConnectionTest }) {
  if (test.phase === 'ok') {
    return (
      <div className="flex items-start gap-2 text-xs">
        <CheckCircle2
          className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
          aria-hidden="true"
        />
        <span className="text-emerald-600 dark:text-emerald-400">
          Connected · {test.brokerCount} {pluralize(test.brokerCount, 'broker')}
          {test.identity && (
            <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground">
              {test.identity}
            </span>
          )}
        </span>
      </div>
    )
  }
  if (test.phase === 'error') {
    return (
      <div role="alert" className="flex items-start gap-2 text-xs">
        <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
        <span className="text-destructive">{test.message}</span>
      </div>
    )
  }
  return null
}

interface EditClusterFormProps {
  cluster: Cluster
  onSuccess: () => void
  onCancel: () => void
}

/** Single-page edit form. Saving re-checks the connection and shows the result inline. */
export function EditClusterForm({ cluster, onSuccess, onCancel }: EditClusterFormProps) {
  const [form, setForm] = useState<ClusterFormState>(() => formFromCluster(cluster))
  const [test, setTest] = useState<ConnectionTest>({ phase: 'idle' })
  const { mutate, isPending, error } = useUpdateCluster(cluster.id)
  const patch = (update: Partial<ClusterFormState>) => setForm((s) => ({ ...s, ...update }))

  async function testConnection() {
    setTest({ phase: 'loading' })
    try {
      const status = await api.connections.status(cluster.id)
      setTest(
        status.connected
          ? { phase: 'ok', brokerCount: status.brokerCount ?? 0, identity: status.identity }
          : { phase: 'error', message: status.error ?? 'Could not connect' },
      )
    } catch (e) {
      setTest({ phase: 'error', message: (e as Error).message })
    }
  }

  function save() {
    mutate(toClusterRequest(form), {
      onSuccess: () => {
        onSuccess()
        testConnection()
      },
    })
  }

  const isBusy = isPending || test.phase === 'loading'

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <span className="text-xs text-muted-foreground">Platform:</span>
        <Badge variant="outline">{PLATFORM_LABELS[form.platform]}</Badge>
        <code className="ml-auto font-mono text-xs text-muted-foreground">{cluster.id}</code>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <Panel title="Connection">
          <TextField label="Name" value={form.name} onValueChange={(name) => patch({ name })} />

          <ClusterColorField value={form.color} onChange={(color) => patch({ color })} />

          <Field className="flex flex-col gap-1.5">
            <FieldLabel className={fieldLabelClass}>Broker addresses</FieldLabel>
            <Textarea
              value={form.brokers}
              onValueChange={(brokers) => patch({ brokers })}
              placeholder="broker-1:9092, broker-2:9092"
              rows={5}
              className="w-full resize-y rounded-md border border-border bg-background px-3 py-2 font-mono text-sm text-foreground shadow-2xs placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none"
            />
            <FieldDescription className="text-xs text-muted-foreground">
              Comma or newline separated · spaces are trimmed
            </FieldDescription>
          </Field>

          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-foreground">Enable TLS</p>
                <p className="text-xs text-muted-foreground">Encrypt traffic to Kafka brokers</p>
              </div>
              <Switch
                aria-label="Enable TLS"
                checked={form.tlsEnabled}
                onCheckedChange={(tlsEnabled) => patch({ tlsEnabled })}
                className={sdkSwitchClass}
              >
                <SwitchThumb className={sdkSwitchThumbClass} />
              </Switch>
            </div>
            {form.tlsEnabled && (
              <CaCertInput
                id="tls-ca-cert-edit"
                onChange={(tlsCaCert) => patch({ tlsCaCert })}
                hint={
                  cluster.tls?.caCertPath &&
                  !form.tlsCaCert && (
                    <p className="text-xs text-muted-foreground">
                      On file — upload a new .pem to replace
                    </p>
                  )
                }
              />
            )}
          </div>
        </Panel>

        <Panel title="Auth">
          {form.platform === 'aws' ? (
            <>
              <AwsAuthFields form={form} patch={patch} />
              <MskEndpointHelp />
            </>
          ) : (
            <SaslAuthFields
              form={form}
              patch={patch}
              passwordPlaceholder="Leave blank to keep existing"
            />
          )}
        </Panel>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-0 flex-1">
          <FormError error={error} />
          <ConnectionTestResult test={test} />
        </div>

        <div className="flex shrink-0 gap-2">
          <Button onClick={onCancel} className={sdkButtonClass('outline', 'sm')}>
            Cancel
          </Button>
          <Button
            onClick={save}
            disabled={isBusy || !form.name || !form.brokers}
            className={sdkButtonClass('primary', 'sm')}
          >
            {isPending ? (
              'Saving…'
            ) : test.phase === 'loading' ? (
              <>
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                Testing…
              </>
            ) : (
              'Save and test'
            )}
          </Button>
        </div>
      </div>
    </div>
  )
}
