// Add Cluster wizard — 3-step (add): Platform → Connection → Auth
// Edit mode (cluster prop): flat single-page form with "Save and test"

import { useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from '@ui-sdk/react/password-input'
import { Radio, RadioGroup, RadioIndicator } from '@ui-sdk/react/radio'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import { Textarea } from '@ui-sdk/react/textarea'
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleOff,
  Eye,
  EyeOff,
  Info,
  Loader2,
  XCircle,
} from 'lucide-react'
import type {
  AddClusterRequest,
  AuthMechanism,
  Cluster,
  ClusterColor,
  Platform,
} from '../../types/cluster'
import { useAddCluster, useUpdateCluster } from '../../hooks/useClusterConnection'
import { api } from '../../lib/api'
import { slugify, cn } from '../../lib/utils'
import { CLUSTER_COLORS, clusterColorStyles, normalizeClusterColor } from '../../lib/clusterColors'
import { Badge } from '#/components/ui/badge'
import {
  focusRing,
  sdkButtonClass,
  sdkSelectContentClass,
  sdkSelectItemClass,
  sdkSelectTriggerClass,
  sdkStandaloneInputClass,
  sdkSwitchClass,
  sdkSwitchThumbClass,
} from '#/components/sdk/styles'

type Step = 'platform' | 'connection' | 'auth'

interface FormState {
  platform: Platform
  color: ClusterColor
  name: string
  brokers: string
  mechanism: AuthMechanism
  username: string
  password: string
  awsProfile: string
  awsRegion: string
  awsClusterName: string
  tlsEnabled: boolean
  tlsCaCert: string // PEM content of newly-uploaded cert; '' = keep existing
}

const INITIAL: FormState = {
  platform: 'generic',
  color: 'none',
  name: '',
  brokers: '',
  mechanism: 'none',
  username: '',
  password: '',
  awsProfile: 'default',
  awsRegion: 'us-east-1',
  awsClusterName: '',
  tlsEnabled: false,
  tlsCaCert: '',
}

const AUTH_MECHANISMS: { value: AuthMechanism; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'sasl_plain', label: 'SASL PLAIN' },
  { value: 'sasl_scram_sha256', label: 'SASL SCRAM-SHA-256' },
  { value: 'sasl_scram_sha512', label: 'SASL SCRAM-SHA-512' },
]

const PLATFORMS: { value: Platform; label: string; sub: string }[] = [
  {
    value: 'generic',
    label: 'Generic Kafka',
    sub: 'Self-hosted, Redpanda, Aiven, or any Kafka-compatible broker',
  },
  {
    value: 'aws',
    label: 'AWS MSK',
    sub: 'IAM auth + CloudWatch metrics + auto-discovery',
  },
  {
    value: 'confluent',
    label: 'Confluent Cloud',
    sub: 'Confluent-managed Kafka with API key auth',
  },
]

const FIELD_LABEL_CLASS =
  'block text-[11px] font-medium uppercase tracking-wider text-muted-foreground'

interface ClusterFormProps {
  onSuccess: () => void
  onCancel: () => void
  cluster?: Cluster // when present = edit mode
}

export function ClusterForm({ onSuccess, onCancel, cluster }: ClusterFormProps) {
  const isEdit = !!cluster

  function initialState(): FormState {
    if (!cluster) return INITIAL
    const awsCfg = cluster.platform === 'aws' ? cluster.platformConfig?.aws : undefined
    return {
      platform: cluster.platform,
      color: normalizeClusterColor(cluster.color),
      name: cluster.name,
      brokers: cluster.brokers.join(', '),
      mechanism: cluster.platform === 'aws' ? 'aws_iam' : (cluster.auth?.mechanism ?? 'none'),
      username: cluster.auth?.credentialUsername ?? '',
      password: '',
      awsProfile: awsCfg?.profile ?? 'default',
      awsRegion: awsCfg?.region ?? 'us-east-1',
      awsClusterName: awsCfg?.clusterName ?? '',
      tlsEnabled: cluster.tls?.enabled ?? false,
      tlsCaCert: '', // never pre-fill cert content — server keeps existing if blank
    }
  }

  const existingCaCert = isEdit && cluster!.tls?.caCertPath

  const STEPS: Step[] = ['platform', 'connection', 'auth']

  const [step, setStep] = useState<Step>('platform')
  const [form, setForm] = useState<FormState>(initialState)
  const [saved, setSaved] = useState(false)

  type TestState =
    | { phase: 'idle' }
    | { phase: 'loading' }
    | { phase: 'ok'; brokerCount: number; identity?: string }
    | { phase: 'error'; message: string }
  const [testState, setTestState] = useState<TestState>({ phase: 'idle' })

  const addMutation = useAddCluster()
  const updateMutation = useUpdateCluster(cluster?.id ?? '')
  const { mutate, isPending, error } = isEdit ? updateMutation : addMutation

  function patch(u: Partial<FormState>) {
    setForm((s) => ({ ...s, ...u }))
  }

  function submit() {
    const body: AddClusterRequest = {
      name: form.name,
      platform: form.platform,
      color: form.color === 'none' ? undefined : form.color,
      brokers: form.brokers
        .split(/[,\n]/)
        .map((b) => b.trim())
        .filter(Boolean),
      auth: {
        mechanism: form.platform === 'aws' ? 'aws_iam' : form.mechanism,
        username: form.username || undefined,
        password: form.password || undefined,
        awsProfile: form.platform === 'aws' ? form.awsProfile : undefined,
        awsRegion: form.platform === 'aws' ? form.awsRegion : undefined,
        awsClusterName: form.platform === 'aws' ? form.awsClusterName || undefined : undefined,
      },
      tls: form.tlsEnabled
        ? { enabled: true, caCert: form.tlsCaCert || undefined }
        : { enabled: false },
    }

    if (isEdit) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      ;(mutate as any)(body, {
        onSuccess: async () => {
          onSuccess()
          setSaved(true)
          setTestState({ phase: 'loading' })
          try {
            const status = await api.connections.status(cluster!.id)
            setSaved(false)
            if (status.connected) {
              setTestState({
                phase: 'ok',
                brokerCount: status.brokerCount ?? 0,
                identity: status.identity,
              })
            } else {
              setTestState({ phase: 'error', message: status.error ?? 'Could not connect' })
            }
          } catch (e) {
            setSaved(false)
            setTestState({ phase: 'error', message: (e as Error).message })
          }
        },
      })
    } else {
      mutate(body as Parameters<typeof mutate>[0], { onSuccess })
    }
  }

  const platformLabel: Record<Platform, string> = {
    generic: 'Generic Kafka',
    aws: 'AWS MSK',
    confluent: 'Confluent Cloud',
  }

  // ── Edit mode: two side-by-side panels ─────────────────────────────────────
  if (isEdit) {
    const isBusy = isPending || testState.phase === 'loading'

    return (
      <div className="space-y-4">
        {/* Meta row */}
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">Platform:</span>
          <Badge variant="outline">{platformLabel[form.platform]}</Badge>
          <code className="ml-auto font-mono text-xs text-muted-foreground">{cluster!.id}</code>
        </div>

        {/* Two panels */}
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          {/* ── Left panel: Connection ── */}
          <div className="space-y-4 rounded-xl border border-border bg-card p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Connection
            </p>

            <Field className="flex flex-col gap-1.5">
              <FieldLabel className={FIELD_LABEL_CLASS}>Name</FieldLabel>
              <Input
                value={form.name}
                onValueChange={(v) => patch({ name: v })}
                className={sdkStandaloneInputClass}
              />
            </Field>

            <ClusterColorField value={form.color} onChange={(color) => patch({ color })} />

            <Field className="flex flex-col gap-1.5">
              <FieldLabel className={FIELD_LABEL_CLASS}>Broker addresses</FieldLabel>
              <Textarea
                value={form.brokers}
                onValueChange={(v) => patch({ brokers: v })}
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
                <div className="space-y-1.5">
                  <label htmlFor="tls-ca-cert-edit" className={FIELD_LABEL_CLASS}>
                    CA certificate{' '}
                    <span className="normal-case text-muted-foreground/70">(optional)</span>
                  </label>
                  {existingCaCert && !form.tlsCaCert && (
                    <p className="text-xs text-muted-foreground">
                      On file — upload a new .pem to replace
                    </p>
                  )}
                  <input
                    id="tls-ca-cert-edit"
                    type="file"
                    accept=".pem,.crt,.cer"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      if (!file) {
                        patch({ tlsCaCert: '' })
                        return
                      }
                      file.text().then((content) => patch({ tlsCaCert: content }))
                    }}
                    className={cn(
                      sdkStandaloneInputClass,
                      'cursor-pointer py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-muted file:px-2 file:py-1 file:text-xs file:font-medium file:text-foreground',
                    )}
                  />
                </div>
              )}
            </div>
          </div>

          {/* ── Right panel: Auth ── */}
          <div className="space-y-4 rounded-xl border border-border bg-card p-5">
            <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
              Auth
            </p>

            {form.platform === 'aws' ? (
              <>
                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className={FIELD_LABEL_CLASS}>AWS Profile</FieldLabel>
                  <Input
                    value={form.awsProfile}
                    onValueChange={(v) => patch({ awsProfile: v })}
                    className={cn(sdkStandaloneInputClass, 'font-mono')}
                  />
                </Field>
                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className={FIELD_LABEL_CLASS}>AWS Region</FieldLabel>
                  <Input
                    value={form.awsRegion}
                    onValueChange={(v) => patch({ awsRegion: v })}
                    className={cn(sdkStandaloneInputClass, 'font-mono')}
                  />
                </Field>
                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className={FIELD_LABEL_CLASS}>
                    CloudWatch cluster name{' '}
                    <span className="normal-case text-muted-foreground/70">(optional)</span>
                  </FieldLabel>
                  <Input
                    value={form.awsClusterName}
                    onValueChange={(v) => patch({ awsClusterName: v })}
                    placeholder="my-msk-cluster"
                    className={cn(sdkStandaloneInputClass, 'font-mono')}
                  />
                  <FieldDescription className="text-xs text-muted-foreground">
                    Required for CloudWatch metrics. Use the plain cluster name from the AWS
                    console.
                  </FieldDescription>
                </Field>
                <div className="space-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
                  <p className="flex items-start gap-1.5">
                    <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      MSK brokers come in two flavors depending on how your cluster is configured:
                    </span>
                  </p>
                  <ul className="ml-5 space-y-1">
                    <li>
                      <span className="font-medium text-foreground">VPC-only (default):</span> port{' '}
                      <code className="font-mono">9098</code>, e.g.{' '}
                      <code className="font-mono">b-1.cluster….kafka.us-east-1.amazonaws.com:9098</code>
                    </li>
                    <li>
                      <span className="font-medium text-foreground">Public access:</span> port{' '}
                      <code className="font-mono">9198</code>, hostname includes{' '}
                      <code className="font-mono">-public</code>, e.g.{' '}
                      <code className="font-mono">b-1-public.cluster….amazonaws.com:9198</code>
                    </li>
                  </ul>
                  <p className="ml-5">
                    Check <span className="italic">Networking → Public access</span> in the AWS
                    console if unsure.
                  </p>
                </div>
              </>
            ) : (
              <>
                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className={FIELD_LABEL_CLASS}>Auth mechanism</FieldLabel>
                  <Select
                    items={AUTH_MECHANISMS}
                    value={form.mechanism}
                    onValueChange={(v) => {
                      if (v) patch({ mechanism: v as AuthMechanism })
                    }}
                  >
                    <SelectTrigger
                      aria-label="Auth mechanism"
                      className={cn(sdkSelectTriggerClass, 'h-9 w-full text-sm font-normal')}
                    >
                      <SelectValue />
                      <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    </SelectTrigger>
                    <SelectContent className={sdkSelectContentClass}>
                      {AUTH_MECHANISMS.map((m) => (
                        <SelectItem key={m.value} value={m.value} className={sdkSelectItemClass}>
                          <SelectItemText>{m.label}</SelectItemText>
                          <SelectItemIndicator>
                            <Check className="size-3.5" aria-hidden="true" />
                          </SelectItemIndicator>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                {form.mechanism !== 'none' && (
                  <>
                    <Field className="flex flex-col gap-1.5">
                      <FieldLabel className={FIELD_LABEL_CLASS}>Username</FieldLabel>
                      <Input
                        value={form.username}
                        onValueChange={(v) => patch({ username: v })}
                        className={sdkStandaloneInputClass}
                      />
                    </Field>
                    <Field className="flex flex-col gap-1.5">
                      <FieldLabel className={FIELD_LABEL_CLASS}>Password</FieldLabel>
                      <PasswordInput
                        value={form.password}
                        onValueChange={(v) => patch({ password: v })}
                        className="flex h-9 items-center rounded-md border border-border bg-background px-3 shadow-2xs transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20"
                      >
                        <PasswordInputControl
                          placeholder="Leave blank to keep existing"
                          className="w-full min-w-0 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none"
                        />
                        <PasswordInputToggle
                          aria-label="Show password"
                          className={cn(
                            'ml-1.5 inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-pointer',
                            focusRing,
                          )}
                        >
                          {(state) =>
                            state.visible ? (
                              <EyeOff className="size-3.5" aria-hidden="true" />
                            ) : (
                              <Eye className="size-3.5" aria-hidden="true" />
                            )
                          }
                        </PasswordInputToggle>
                      </PasswordInput>
                    </Field>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        {/* Footer: error / test result / actions */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-0 flex-1">
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
                {(error as Error).message}
              </div>
            )}
            {testState.phase === 'ok' && (
              <div className="flex items-start gap-2 text-xs">
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-hidden="true"
                />
                <span className="text-emerald-600 dark:text-emerald-400">
                  Connected · {testState.brokerCount} broker
                  {testState.brokerCount !== 1 ? 's' : ''}
                  {testState.identity && (
                    <span className="mt-0.5 block font-mono text-[11px] text-muted-foreground">
                      {testState.identity}
                    </span>
                  )}
                </span>
              </div>
            )}
            {testState.phase === 'error' && (
              <div role="alert" className="flex items-start gap-2 text-xs">
                <XCircle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden="true" />
                <span className="text-destructive">{testState.message}</span>
              </div>
            )}
          </div>

          <div className="flex shrink-0 gap-2">
            <Button onClick={onCancel} className={sdkButtonClass('outline', 'sm')}>
              Cancel
            </Button>
            <Button
              onClick={submit}
              disabled={isBusy || !form.name || !form.brokers}
              className={sdkButtonClass('primary', 'sm')}
            >
              {isPending ? (
                'Saving…'
              ) : testState.phase === 'loading' ? (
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

  // ── Add mode: 3-step wizard ──────────────────────────────────────────────────
  return (
    <div>
      {/* Step indicator */}
      <div className="mb-5 flex items-center gap-1.5">
        {STEPS.map((s, i) => (
          <div key={s} className="flex items-center gap-1.5">
            <div
              className={cn(
                'flex size-6 items-center justify-center rounded-full border text-xs font-medium',
                step === s
                  ? 'border-primary bg-primary text-primary-foreground'
                  : STEPS.indexOf(step) > i
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'border-border bg-muted text-muted-foreground',
              )}
            >
              {i + 1}
            </div>
            <span
              className={cn(
                'text-xs capitalize',
                step === s ? 'font-medium text-foreground' : 'text-muted-foreground',
              )}
            >
              {s}
            </span>
            {i < STEPS.length - 1 && <span className="text-xs text-muted-foreground/40">—</span>}
          </div>
        ))}
      </div>

      {/* Step: Platform */}
      {step === 'platform' && (
        <div className="flex flex-col gap-4">
          <RadioGroup
            aria-label="Cluster platform"
            value={form.platform}
            onValueChange={(v) => {
              if (v) patch({ platform: v as Platform })
            }}
            className="flex flex-col gap-2"
          >
            {PLATFORMS.map(({ value, label, sub }) => (
              <Field
                key={value}
                onClick={() => patch({ platform: value })}
                className={cn(
                  'flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors',
                  'border-border bg-muted/25 hover:bg-muted/50',
                  'has-[:is([data-checked])]:border-amber-500/50 has-[:is([data-checked])]:bg-amber-500/8',
                )}
              >
                <Radio
                  value={value}
                  className={cn(
                    'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-border bg-background transition-colors',
                    'data-checked:border-amber-500 data-checked:bg-amber-500',
                    focusRing,
                  )}
                >
                  <RadioIndicator className="size-1.5 rounded-full bg-white" />
                </Radio>
                <div>
                  <FieldLabel className="block cursor-pointer text-sm font-medium text-foreground">
                    {label}
                  </FieldLabel>
                  <FieldDescription className="mt-0.5 text-xs text-muted-foreground">
                    {sub}
                  </FieldDescription>
                </div>
              </Field>
            ))}
          </RadioGroup>

          <div className="flex justify-end gap-2">
            <Button onClick={onCancel} className={sdkButtonClass('outline', 'sm')}>
              Cancel
            </Button>
            <Button
              onClick={() => setStep('connection')}
              className={sdkButtonClass('primary', 'sm')}
            >
              Next
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      {/* Step: Connection */}
      {step === 'connection' && (
        <div className="flex flex-col gap-3.5">
          <Field className="flex flex-col gap-1.5">
            <FieldLabel className={FIELD_LABEL_CLASS}>Name</FieldLabel>
            <Input
              value={form.name}
              onValueChange={(v) => patch({ name: v })}
              placeholder="production-msk"
              className={sdkStandaloneInputClass}
              autoFocus
            />
          </Field>

          <ClusterColorField value={form.color} onChange={(color) => patch({ color })} />

          <Field className="flex flex-col gap-1.5">
            <FieldLabel className={FIELD_LABEL_CLASS}>Broker addresses</FieldLabel>
            <Input
              value={form.brokers}
              onValueChange={(v) => patch({ brokers: v })}
              placeholder="broker-1:9092, broker-2:9092"
              className={cn(sdkStandaloneInputClass, 'font-mono')}
            />
            <FieldDescription className="text-xs text-muted-foreground">
              Comma-separated host:port pairs
            </FieldDescription>
          </Field>

          {/* TLS */}
          <div className="flex items-center justify-between gap-3 pt-1">
            <span className="text-sm text-foreground">Enable TLS</span>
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
            <div className="space-y-1.5">
              <label htmlFor="tls-ca-cert-add" className={FIELD_LABEL_CLASS}>
                CA certificate{' '}
                <span className="normal-case text-muted-foreground/70">(optional)</span>
              </label>
              <input
                id="tls-ca-cert-add"
                type="file"
                accept=".pem,.crt,.cer"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (!file) {
                    patch({ tlsCaCert: '' })
                    return
                  }
                  file.text().then((content) => patch({ tlsCaCert: content }))
                }}
                className={cn(
                  sdkStandaloneInputClass,
                  'cursor-pointer py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-muted file:px-2 file:py-1 file:text-xs file:font-medium file:text-foreground',
                )}
              />
              {form.tlsCaCert && (
                <p className="text-xs text-emerald-600 dark:text-emerald-400">
                  {Math.round((form.tlsCaCert.length / 1024) * 10) / 10} KB ready to upload
                </p>
              )}
            </div>
          )}

          {form.name && (
            <p className="text-xs text-muted-foreground">
              id: <span className="font-mono text-amber-600 dark:text-amber-400">{slugify(form.name)}</span>{' '}
              (generated once, never changes)
            </p>
          )}

          <div className="flex justify-between pt-1">
            <Button onClick={() => setStep('platform')} className={sdkButtonClass('outline', 'sm')}>
              ← Back
            </Button>
            <Button
              onClick={() => setStep('auth')}
              disabled={!form.name || !form.brokers}
              className={sdkButtonClass('primary', 'sm')}
            >
              Next
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      )}

      {/* Step: Auth */}
      {step === 'auth' && (
        <div className="flex flex-col gap-3.5">
          {form.platform === 'aws' ? (
            <>
              <Field className="flex flex-col gap-1.5">
                <FieldLabel className={FIELD_LABEL_CLASS}>AWS Profile</FieldLabel>
                <Input
                  value={form.awsProfile}
                  onValueChange={(v) => patch({ awsProfile: v })}
                  className={cn(sdkStandaloneInputClass, 'font-mono')}
                />
              </Field>
              <Field className="flex flex-col gap-1.5">
                <FieldLabel className={FIELD_LABEL_CLASS}>AWS Region</FieldLabel>
                <Input
                  value={form.awsRegion}
                  onValueChange={(v) => patch({ awsRegion: v })}
                  className={cn(sdkStandaloneInputClass, 'font-mono')}
                />
              </Field>
              <Field className="flex flex-col gap-1.5">
                <FieldLabel className={FIELD_LABEL_CLASS}>
                  CloudWatch cluster name{' '}
                  <span className="normal-case text-muted-foreground/70">(optional)</span>
                </FieldLabel>
                <Input
                  value={form.awsClusterName}
                  onValueChange={(v) => patch({ awsClusterName: v })}
                  placeholder="my-msk-cluster"
                  className={cn(sdkStandaloneInputClass, 'font-mono')}
                />
                <FieldDescription className="text-xs text-muted-foreground">
                  Required for CloudWatch metrics. Use the plain MSK cluster name from the AWS
                  console.
                </FieldDescription>
              </Field>
            </>
          ) : (
            <>
              <Field className="flex flex-col gap-1.5">
                <FieldLabel className={FIELD_LABEL_CLASS}>Auth mechanism</FieldLabel>
                <Select
                  items={AUTH_MECHANISMS}
                  value={form.mechanism}
                  onValueChange={(v) => {
                    if (v) patch({ mechanism: v as AuthMechanism })
                  }}
                >
                  <SelectTrigger
                    aria-label="Auth mechanism"
                    className={cn(sdkSelectTriggerClass, 'h-9 w-full text-sm font-normal')}
                  >
                    <SelectValue />
                    <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  </SelectTrigger>
                  <SelectContent className={sdkSelectContentClass}>
                    {AUTH_MECHANISMS.map((m) => (
                      <SelectItem key={m.value} value={m.value} className={sdkSelectItemClass}>
                        <SelectItemText>{m.label}</SelectItemText>
                        <SelectItemIndicator>
                          <Check className="size-3.5" aria-hidden="true" />
                        </SelectItemIndicator>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {form.mechanism !== 'none' && (
                <>
                  <Field className="flex flex-col gap-1.5">
                    <FieldLabel className={FIELD_LABEL_CLASS}>Username</FieldLabel>
                    <Input
                      value={form.username}
                      onValueChange={(v) => patch({ username: v })}
                      className={sdkStandaloneInputClass}
                    />
                  </Field>
                  <Field className="flex flex-col gap-1.5">
                    <FieldLabel className={FIELD_LABEL_CLASS}>Password</FieldLabel>
                    <PasswordInput
                      value={form.password}
                      onValueChange={(v) => patch({ password: v })}
                      className="flex h-9 items-center rounded-md border border-border bg-background px-3 shadow-2xs transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20"
                    >
                      <PasswordInputControl className="w-full min-w-0 bg-transparent text-sm text-foreground outline-none" />
                      <PasswordInputToggle
                        aria-label="Show password"
                        className={cn(
                          'ml-1.5 inline-flex size-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground cursor-pointer',
                          focusRing,
                        )}
                      >
                        {(state) =>
                          state.visible ? (
                            <EyeOff className="size-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="size-3.5" aria-hidden="true" />
                          )
                        }
                      </PasswordInputToggle>
                    </PasswordInput>
                  </Field>
                </>
              )}
            </>
          )}

          {error && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
              {(error as Error).message}
            </div>
          )}

          <div className="flex justify-between pt-1">
            <Button
              onClick={() => setStep('connection')}
              className={sdkButtonClass('outline', 'sm')}
            >
              ← Back
            </Button>
            <Button
              onClick={submit}
              disabled={isPending}
              className={sdkButtonClass('primary', 'sm')}
            >
              {isPending ? (
                'Saving…'
              ) : saved ? (
                <>
                  <Check className="size-3.5" aria-hidden="true" />
                  Saved!
                </>
              ) : (
                'Save cluster'
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function ClusterColorField({
  value,
  onChange,
}: {
  value: ClusterColor
  onChange: (color: ClusterColor) => void
}) {
  return (
    <div className="space-y-1.5">
      <span className={FIELD_LABEL_CLASS}>Color</span>
      <RadioGroup
        aria-label="Cluster color"
        value={value}
        onValueChange={(v) => {
          if (v) onChange(v as ClusterColor)
        }}
        className="flex flex-wrap gap-2"
      >
        {CLUSTER_COLORS.map((color) => {
          const selected = value === color.value
          return (
            <Radio
              key={color.value}
              value={color.value}
              title={color.label}
              aria-label={`Cluster color: ${color.label}`}
              className={cn(
                'inline-flex size-8 cursor-pointer items-center justify-center rounded-md border border-border bg-background transition-colors hover:bg-muted/70',
                selected && 'ring-2 ring-offset-2 ring-offset-background',
                selected && clusterColorStyles[color.value].ring,
                focusRing,
              )}
            >
              {color.value === 'none' ? (
                <CircleOff className="size-4 text-muted-foreground/70" aria-hidden="true" />
              ) : (
                <span className={cn('size-4 rounded-full', clusterColorStyles[color.value].dot)} />
              )}
            </Radio>
          )
        })}
      </RadioGroup>
    </div>
  )
}
