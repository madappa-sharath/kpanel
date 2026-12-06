import { useRef, useState, type ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import {
  PasswordInput,
  PasswordInputControl,
  PasswordInputToggle,
} from '@ui-sdk/react/password-input'
import { Radio, RadioGroup } from '@ui-sdk/react/radio'
import { Textarea } from '@ui-sdk/react/textarea'
import { AlertCircle, CircleOff, Eye, EyeOff, Info } from 'lucide-react'
import { OptionSelect } from '#/components/shared/OptionSelect'
import { focusRing, sdkButtonClass, sdkStandaloneInputClass } from '#/components/sdk/styles'
import { CLUSTER_COLORS, clusterColorStyles } from '#/lib/clusterColors'
import { cn } from '#/lib/utils'
import type { ClusterColor, TLSConfig } from '#/types/cluster'
import {
  AUTH_MECHANISMS,
  clientPairIncomplete,
  type ClusterFormState,
  type PatchForm,
} from './clusterFormState'

export const fieldLabelClass =
  'block text-[11px] font-medium uppercase tracking-wider text-muted-foreground'

export function OptionalHint() {
  return <span className="normal-case text-muted-foreground/70">(optional)</span>
}

interface TextFieldProps {
  label: ReactNode
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  description?: ReactNode
  mono?: boolean
  autoFocus?: boolean
}

export function TextField({
  label,
  value,
  onValueChange,
  placeholder,
  description,
  mono = false,
  autoFocus,
}: TextFieldProps) {
  return (
    <Field className="flex flex-col gap-1.5">
      <FieldLabel className={fieldLabelClass}>{label}</FieldLabel>
      <Input
        value={value}
        onValueChange={onValueChange}
        placeholder={placeholder}
        autoFocus={autoFocus}
        className={cn(sdkStandaloneInputClass, mono && 'font-mono')}
      />
      {description && (
        <FieldDescription className="text-xs text-muted-foreground">{description}</FieldDescription>
      )}
    </Field>
  )
}

export function ClusterColorField({
  value,
  onChange,
}: {
  value: ClusterColor
  onChange: (color: ClusterColor) => void
}) {
  return (
    <div className="space-y-1.5">
      <span className={fieldLabelClass}>Color</span>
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

/** PEM text taken from a picked file or pasted in. */
export function PemInput({
  id,
  label,
  accept = '.pem,.crt,.cer',
  placeholder = '-----BEGIN CERTIFICATE-----',
  hint,
  value,
  onChange,
  secret = false,
}: {
  id: string
  label: string
  accept?: string
  placeholder?: string
  /** Shown between the label and the picker. */
  hint?: ReactNode
  value: string
  onChange: (pem: string) => void
  /** Redacts the value from agent snapshots. */
  secret?: boolean
}) {
  const [paste, setPaste] = useState(false)
  // Each file pick or mode switch takes a new token; a read that finishes
  // after a newer one started is dropped.
  const readToken = useRef(0)
  return (
    <div className="space-y-1.5" data-agent-secret={secret || undefined}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className={fieldLabelClass}>
          {label} <OptionalHint />
        </label>
        <Button
          onClick={() => {
            readToken.current++
            setPaste((p) => !p)
            onChange('')
          }}
          aria-label={paste ? `Choose ${label} file` : `Paste ${label} PEM`}
          className={cn(sdkButtonClass('ghost', 'sm'), 'h-6 px-1.5 text-xs')}
        >
          {paste ? 'Choose file' : 'Paste PEM'}
        </Button>
      </div>
      {hint}
      {paste ? (
        <Textarea
          id={id}
          value={value}
          onValueChange={onChange}
          placeholder={placeholder}
          rows={4}
          spellCheck={false}
          className={cn(sdkStandaloneInputClass, 'h-auto resize-y py-2 font-mono text-xs')}
        />
      ) : (
        <input
          id={id}
          type="file"
          accept={accept}
          onChange={(e) => {
            const token = ++readToken.current
            const file = e.target.files?.[0]
            if (!file) {
              onChange('')
              return
            }
            file.text().then((pem) => {
              if (token === readToken.current) onChange(pem)
            })
          }}
          className={cn(
            sdkStandaloneInputClass,
            'cursor-pointer py-1.5 text-xs file:mr-2 file:rounded file:border-0 file:bg-muted file:px-2 file:py-1 file:text-xs file:font-medium file:text-foreground',
          )}
        />
      )}
    </div>
  )
}

/** CA certificate, client certificate and client key for a TLS connection. */
export function TlsFields({
  idPrefix,
  form,
  patch,
  stored,
}: {
  idPrefix: string
  form: ClusterFormState
  patch: PatchForm
  /** TLS material already saved for the cluster being edited. */
  stored?: TLSConfig
}) {
  const hasStoredPair = !!stored?.clientCertPath
  const enteringPair = !!form.tlsClientCert || !!form.tlsClientKey
  const kb = (pem: string) => Math.round((pem.length / 1024) * 10) / 10
  const onFile = (
    <p className="text-xs text-muted-foreground">On file — upload a new .pem to replace</p>
  )

  return (
    <div className="space-y-3">
      <PemInput
        id={`${idPrefix}-ca-cert`}
        label="CA certificate"
        value={form.tlsCaCert}
        onChange={(tlsCaCert) => patch({ tlsCaCert })}
        hint={stored?.caCertPath && !form.tlsCaCert && onFile}
      />
      {!stored && form.tlsCaCert && (
        <p className="text-xs text-emerald-600 dark:text-emerald-400">
          {kb(form.tlsCaCert)} KB ready to upload
        </p>
      )}

      <div className="space-y-3 border-t border-border pt-3">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs text-muted-foreground">
            Client certificate and key, for brokers that require mutual TLS. Set both or neither.
            The key is stored in the OS keychain.
          </p>
          {hasStoredPair && !enteringPair && (
            <Button
              onClick={() => patch({ tlsRemoveClientCert: !form.tlsRemoveClientCert })}
              className={cn(sdkButtonClass('outline', 'sm'), 'shrink-0')}
            >
              {form.tlsRemoveClientCert ? 'Keep client certificate' : 'Remove client certificate'}
            </Button>
          )}
        </div>
        {hasStoredPair && form.tlsRemoveClientCert && !enteringPair ? (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            The client certificate and key will be removed when you save.
          </p>
        ) : (
          <>
            <PemInput
              id={`${idPrefix}-client-cert`}
              label="Client certificate"
              value={form.tlsClientCert}
              onChange={(tlsClientCert) => patch({ tlsClientCert, tlsRemoveClientCert: false })}
              hint={hasStoredPair && !enteringPair && onFile}
            />
            <PemInput
              id={`${idPrefix}-client-key`}
              label="Client private key"
              accept=".pem,.key"
              placeholder="-----BEGIN PRIVATE KEY-----"
              secret
              value={form.tlsClientKey}
              onChange={(tlsClientKey) => patch({ tlsClientKey, tlsRemoveClientCert: false })}
              hint={hasStoredPair && !enteringPair && onFile}
            />
            {clientPairIncomplete(form) && (
              <p className="text-xs text-amber-600 dark:text-amber-400">
                Add both the client certificate and the private key.
              </p>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export function AwsAuthFields({ form, patch }: { form: ClusterFormState; patch: PatchForm }) {
  return (
    <>
      <TextField
        label="AWS Profile"
        value={form.awsProfile}
        onValueChange={(awsProfile) => patch({ awsProfile })}
        mono
      />
      <TextField
        label="AWS Region"
        value={form.awsRegion}
        onValueChange={(awsRegion) => patch({ awsRegion })}
        mono
      />
      <TextField
        label={
          <>
            CloudWatch cluster name <OptionalHint />
          </>
        }
        value={form.awsClusterName}
        onValueChange={(awsClusterName) => patch({ awsClusterName })}
        placeholder="my-msk-cluster"
        description="Required for CloudWatch metrics. Use the plain MSK cluster name from the AWS console."
        mono
      />
    </>
  )
}

/** Explains the two MSK broker endpoint styles. */
export function MskEndpointHelp() {
  return (
    <div className="space-y-1.5 border-t border-border pt-3 text-xs text-muted-foreground">
      <p className="flex items-start gap-1.5">
        <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <span>MSK brokers come in two flavors depending on how your cluster is configured:</span>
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
        Check <span className="italic">Networking → Public access</span> in the AWS console if
        unsure.
      </p>
    </div>
  )
}

/** Mechanism picker, plus username and password once a SASL mechanism is chosen. */
export function SaslAuthFields({
  form,
  patch,
  passwordPlaceholder,
}: {
  form: ClusterFormState
  patch: PatchForm
  passwordPlaceholder?: string
}) {
  return (
    <>
      <Field className="flex flex-col gap-1.5">
        <FieldLabel className={fieldLabelClass}>Auth mechanism</FieldLabel>
        <OptionSelect
          label="Auth mechanism"
          options={AUTH_MECHANISMS}
          value={form.mechanism}
          onValueChange={(mechanism) => patch({ mechanism })}
          className="h-9 w-full text-sm font-normal"
        />
      </Field>

      {form.mechanism !== 'none' && (
        <>
          <TextField
            label="Username"
            value={form.username}
            onValueChange={(username) => patch({ username })}
          />
          <Field className="flex flex-col gap-1.5">
            <FieldLabel className={fieldLabelClass}>Password</FieldLabel>
            <PasswordInput
              value={form.password}
              onValueChange={(password) => patch({ password })}
              className="flex h-9 items-center rounded-md border border-border bg-background px-3 shadow-2xs transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/20"
            >
              <PasswordInputControl
                placeholder={passwordPlaceholder}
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
  )
}

export function FormError({ error }: { error: Error | null }) {
  if (!error) return null
  return (
    <div
      role="alert"
      className="flex items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
    >
      <AlertCircle className="size-3.5 shrink-0" aria-hidden="true" />
      {error.message}
    </div>
  )
}
