import { useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
import { Radio, RadioGroup, RadioIndicator } from '@ui-sdk/react/radio'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import { ArrowRight } from 'lucide-react'
import {
  focusRing,
  sdkButtonClass,
  sdkSwitchClass,
  sdkSwitchThumbClass,
} from '#/components/sdk/styles'
import { useAddCluster } from '#/hooks/useClusterConnection'
import { cn, slugify } from '#/lib/utils'
import type { Cluster, Platform } from '#/types/cluster'
import {
  AwsAuthFields,
  CaCertInput,
  ClusterColorField,
  FormError,
  SaslAuthFields,
  TextField,
} from './ClusterFormFields'
import { EditClusterForm } from './EditClusterForm'
import {
  EMPTY_FORM,
  PLATFORMS,
  toClusterRequest,
  type ClusterFormState,
  type PatchForm,
} from './clusterFormState'

const STEPS = ['platform', 'connection', 'auth'] as const
type Step = (typeof STEPS)[number]

function StepIndicator({ current }: { current: Step }) {
  const currentIndex = STEPS.indexOf(current)
  return (
    <div className="mb-5 flex items-center gap-1.5">
      {STEPS.map((step, i) => (
        <div key={step} className="flex items-center gap-1.5">
          <div
            className={cn(
              'flex size-6 items-center justify-center rounded-full border text-xs font-medium',
              i === currentIndex
                ? 'border-primary bg-primary text-primary-foreground'
                : i < currentIndex
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                  : 'border-border bg-muted text-muted-foreground',
            )}
          >
            {i + 1}
          </div>
          <span
            className={cn(
              'text-xs capitalize',
              i === currentIndex ? 'font-medium text-foreground' : 'text-muted-foreground',
            )}
          >
            {step}
          </span>
          {i < STEPS.length - 1 && <span className="text-xs text-muted-foreground/40">—</span>}
        </div>
      ))}
    </div>
  )
}

function PlatformStep({ platform, patch }: { platform: Platform; patch: PatchForm }) {
  return (
    <RadioGroup
      aria-label="Cluster platform"
      value={platform}
      onValueChange={(v) => {
        if (v) patch({ platform: v as Platform })
      }}
      className="flex flex-col gap-2"
    >
      {PLATFORMS.map(({ value, label, description }) => (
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
              {description}
            </FieldDescription>
          </div>
        </Field>
      ))}
    </RadioGroup>
  )
}

function ConnectionStep({ form, patch }: { form: ClusterFormState; patch: PatchForm }) {
  const certKb = Math.round((form.tlsCaCert.length / 1024) * 10) / 10

  return (
    <>
      <TextField
        label="Name"
        value={form.name}
        onValueChange={(name) => patch({ name })}
        placeholder="production-msk"
        autoFocus
      />

      <ClusterColorField value={form.color} onChange={(color) => patch({ color })} />

      <TextField
        label="Broker addresses"
        value={form.brokers}
        onValueChange={(brokers) => patch({ brokers })}
        placeholder="broker-1:9092, broker-2:9092"
        description="Comma-separated host:port pairs"
        mono
      />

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
          <CaCertInput id="tls-ca-cert-add" onChange={(tlsCaCert) => patch({ tlsCaCert })} />
          {form.tlsCaCert && (
            <p className="text-xs text-emerald-600 dark:text-emerald-400">
              {certKb} KB ready to upload
            </p>
          )}
        </div>
      )}

      {form.name && (
        <p className="text-xs text-muted-foreground">
          id:{' '}
          <span className="font-mono text-amber-600 dark:text-amber-400">{slugify(form.name)}</span>{' '}
          (generated once, never changes)
        </p>
      )}
    </>
  )
}

function AddClusterWizard({ onSuccess, onCancel }: { onSuccess: () => void; onCancel: () => void }) {
  const [step, setStep] = useState<Step>('platform')
  const [form, setForm] = useState<ClusterFormState>(EMPTY_FORM)
  const { mutate, isPending, error } = useAddCluster()
  const patch: PatchForm = (update) => setForm((s) => ({ ...s, ...update }))

  const backButton = (to: Step) => (
    <Button onClick={() => setStep(to)} className={sdkButtonClass('outline', 'sm')}>
      ← Back
    </Button>
  )
  const nextButton = (to: Step, disabled = false) => (
    <Button
      onClick={() => setStep(to)}
      disabled={disabled}
      className={sdkButtonClass('primary', 'sm')}
    >
      Next
      <ArrowRight className="size-3.5" aria-hidden="true" />
    </Button>
  )

  return (
    <div>
      <StepIndicator current={step} />

      {step === 'platform' && (
        <div className="flex flex-col gap-4">
          <PlatformStep platform={form.platform} patch={patch} />
          <div className="flex justify-end gap-2">
            <Button onClick={onCancel} className={sdkButtonClass('outline', 'sm')}>
              Cancel
            </Button>
            {nextButton('connection')}
          </div>
        </div>
      )}

      {step === 'connection' && (
        <div className="flex flex-col gap-3.5">
          <ConnectionStep form={form} patch={patch} />
          <div className="flex justify-between pt-1">
            {backButton('platform')}
            {nextButton('auth', !form.name || !form.brokers)}
          </div>
        </div>
      )}

      {step === 'auth' && (
        <div className="flex flex-col gap-3.5">
          {form.platform === 'aws' ? (
            <AwsAuthFields form={form} patch={patch} />
          ) : (
            <SaslAuthFields form={form} patch={patch} />
          )}
          <FormError error={error} />
          <div className="flex justify-between pt-1">
            {backButton('connection')}
            <Button
              onClick={() => mutate(toClusterRequest(form), { onSuccess })}
              disabled={isPending}
              className={sdkButtonClass('primary', 'sm')}
            >
              {isPending ? 'Saving…' : 'Save cluster'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

interface ClusterFormProps {
  onSuccess: () => void
  onCancel: () => void
  /** Edits this cluster when set; otherwise runs the add-cluster wizard. */
  cluster?: Cluster
}

export function ClusterForm({ onSuccess, onCancel, cluster }: ClusterFormProps) {
  return cluster ? (
    <EditClusterForm cluster={cluster} onSuccess={onSuccess} onCancel={onCancel} />
  ) : (
    <AddClusterWizard onSuccess={onSuccess} onCancel={onCancel} />
  )
}
