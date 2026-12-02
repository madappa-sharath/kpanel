import { useState, type ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Dialog, DialogBackdrop, DialogClose, DialogContent } from '@ui-sdk/react/dialog'
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import { toast } from '@ui-sdk/react/toast'
import { LoaderCircle } from 'lucide-react'
import { DialogHeader } from '#/components/shared/DialogHeader'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { OptionSelect, type SelectOption } from '#/components/shared/OptionSelect'
import {
  sdkButtonClass,
  sdkDialogBackdropClass,
  sdkDialogContentClass,
  sdkSegmentedClass,
  sdkSegmentedItemClass,
  sdkStandaloneInputClass,
} from '#/components/sdk/styles'
import { useCreateAcls } from '#/hooks/useAcls'
import {
  RESOURCE_OPERATIONS,
  RESOURCE_TYPES,
  bindingKey,
  consumerBindings,
  normalizePrincipal,
  operationLabel,
  producerBindings,
  resourceTypeLabel,
} from '#/lib/acls'
import { cn, pluralize } from '#/lib/utils'
import type {
  AclBinding,
  AclOperation,
  AclPatternType,
  AclPermission,
  AclResourceType,
} from '#/types/acl'

type Mode = 'producer' | 'consumer' | 'custom'

const PATTERN_OPTIONS: SelectOption<AclPatternType>[] = [
  { value: 'literal', label: 'Exact name' },
  { value: 'prefixed', label: 'Name prefix' },
]

const PERMISSION_OPTIONS: SelectOption<AclPermission>[] = [
  { value: 'allow', label: 'Allow' },
  { value: 'deny', label: 'Deny' },
]

const labelClass = 'text-xs font-medium text-foreground'
const selectClass = 'h-9 w-full text-sm font-normal'

function FormField({
  label,
  description,
  children,
}: {
  label: string
  description?: ReactNode
  children: ReactNode
}) {
  return (
    <Field className="flex flex-col gap-1.5">
      <FieldLabel className={labelClass}>{label}</FieldLabel>
      {children}
      {description && (
        <FieldDescription className="text-[11px] text-muted-foreground">{description}</FieldDescription>
      )}
    </Field>
  )
}

function MonoInput({
  value,
  onValueChange,
  placeholder,
  disabled,
  autoFocus,
}: {
  value: string
  onValueChange?: (value: string) => void
  placeholder?: string
  disabled?: boolean
  autoFocus?: boolean
}) {
  return (
    <Input
      value={value}
      onValueChange={onValueChange}
      placeholder={placeholder}
      disabled={disabled}
      autoFocus={autoFocus}
      className={cn(sdkStandaloneInputClass, 'font-mono')}
    />
  )
}

function BindingsPreview({ bindings, missing }: { bindings: AclBinding[]; missing: string | null }) {
  return (
    <div className="rounded-lg border border-border bg-muted/35 p-3">
      <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        {bindings.length > 0
          ? `${bindings.length} ${pluralize(bindings.length, 'binding')} will be created`
          : 'Bindings preview'}
      </p>
      {bindings.length === 0 ? (
        <p className="text-xs text-muted-foreground">{missing}</p>
      ) : (
        <ul className="flex flex-col gap-1 font-mono text-xs">
          {bindings.map((b) => (
            <li key={bindingKey(b)} className="truncate">
              <span
                className={cn(
                  'font-semibold',
                  b.permission === 'deny'
                    ? 'text-destructive'
                    : 'text-emerald-600 dark:text-emerald-400',
                )}
              >
                {b.permission.toUpperCase()}
              </span>{' '}
              {b.principal} {operationLabel(b.operation)}{' '}
              {resourceTypeLabel(b.resource_type).toLowerCase()} {b.resource_name}
              {b.pattern_type === 'prefixed' ? '*' : ''}
              {b.host !== '*' && <span className="text-muted-foreground"> from {b.host}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

interface FailedBinding {
  binding: AclBinding
  error: string
}

function FailedBindings({ failed, total }: { failed: FailedBinding[]; total: number }) {
  return (
    <div
      role="alert"
      className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive"
    >
      <p className="font-medium">
        {failed.length} of {total} bindings failed:
      </p>
      <ul className="mt-1 space-y-0.5 font-mono text-[11px]">
        {failed.map(({ binding, error }) => (
          <li key={bindingKey(binding)}>
            {operationLabel(binding.operation)} {binding.resource_name}: {error}
          </li>
        ))}
      </ul>
    </div>
  )
}

interface CreateAclModalProps {
  clusterId: string
  initialTopic?: string
  initialGroup?: string
  onClose: () => void
}

/**
 * Producer and Consumer presets expand into the bindings a client needs;
 * Custom builds a single binding. A live preview shows what will be created.
 */
export function CreateAclModal({
  clusterId,
  initialTopic = '',
  initialGroup = '',
  onClose,
}: CreateAclModalProps) {
  const startWithGroup = initialGroup !== '' && initialTopic === ''
  const createAcls = useCreateAcls(clusterId)
  const [mode, setMode] = useState<Mode>(startWithGroup ? 'consumer' : 'producer')
  const [principal, setPrincipal] = useState('')
  const [host, setHost] = useState('*')
  const [pattern, setPattern] = useState<AclPatternType>('literal')
  const [topic, setTopic] = useState(initialTopic)
  const [group, setGroup] = useState(initialGroup)
  const [transactionalId, setTransactionalId] = useState('')
  const [resourceType, setResourceType] = useState<AclResourceType>(startWithGroup ? 'group' : 'topic')
  const [resourceName, setResourceName] = useState(initialTopic || initialGroup)
  const [operation, setOperation] = useState<AclOperation>('read')
  const [permission, setPermission] = useState<AclPermission>('allow')
  const [failed, setFailed] = useState<FailedBinding[]>([])
  const [error, setError] = useState<string | null>(null)

  const isCluster = resourceType === 'cluster'

  /** Keeps the operation valid for the new resource type. */
  function changeResourceType(type: AclResourceType) {
    setResourceType(type)
    if (!RESOURCE_OPERATIONS[type].includes(operation)) {
      setOperation(RESOURCE_OPERATIONS[type][0])
    }
  }

  function missingInput(): string | null {
    if (!normalizePrincipal(principal)) return 'Principal is required'
    if (mode === 'producer' && !topic.trim()) return 'Topic is required'
    if (mode === 'consumer' && (!topic.trim() || !group.trim())) {
      return 'Topic and consumer group are required'
    }
    if (mode === 'custom' && !isCluster && !resourceName.trim()) return 'Resource name is required'
    return null
  }

  function buildBindings(): AclBinding[] {
    switch (mode) {
      case 'producer':
        return producerBindings({ principal, host, pattern, topic, transactionalId })
      case 'consumer':
        return consumerBindings({ principal, host, pattern, topic, group })
      case 'custom':
        return [
          {
            principal: normalizePrincipal(principal),
            host: host.trim() || '*',
            resource_type: resourceType,
            resource_name: isCluster ? 'kafka-cluster' : resourceName.trim(),
            pattern_type: isCluster ? 'literal' : pattern,
            operation,
            permission,
          },
        ]
    }
  }

  const missing = missingInput()
  const bindings = missing ? [] : buildBindings()

  async function submit() {
    if (missing) {
      setError(missing)
      return
    }
    setError(null)
    setFailed([])
    try {
      const { results } = await createAcls.mutateAsync(bindings)
      const errors = results
        .filter((r) => r.error)
        .map((r) => ({ binding: r, error: r.error! }))
      if (errors.length > 0) {
        setFailed(errors)
        return
      }
      toast.success(`${bindings.length} ACL ${pluralize(bindings.length, 'binding')} created`, {
        description: normalizePrincipal(principal),
      })
      onClose()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const patternSelect = (
    <OptionSelect
      label="Match pattern"
      options={PATTERN_OPTIONS}
      value={pattern}
      onValueChange={setPattern}
      className={selectClass}
    />
  )

  return (
    <Dialog
      open
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose()
      }}
    >
      <DialogBackdrop className={sdkDialogBackdropClass} />
      <DialogContent className={cn(sdkDialogContentClass, 'max-w-lg')}>
        <DialogHeader
          title="Create ACLs"
          description="Presets expand into the bindings a client needs for existing topics and groups. Review the preview before creating."
          closeLabel="Close create ACL dialog"
        />

        <div className="flex flex-col gap-3.5">
          <FilterTabs
            label="ACL creation mode"
            value={mode}
            onValueChange={setMode}
            className={cn(sdkSegmentedClass, 'w-full')}
            itemClassName={cn(sdkSegmentedItemClass, 'flex-1 justify-center')}
            options={[
              { value: 'producer', label: 'Producer' },
              { value: 'consumer', label: 'Consumer' },
              { value: 'custom', label: 'Custom' },
            ]}
          />

          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <FormField label="Principal" description='A bare name becomes "User:<name>".'>
              <MonoInput value={principal} onValueChange={setPrincipal} placeholder="User:alice" autoFocus />
            </FormField>
            <FormField label="Host">
              <MonoInput value={host} onValueChange={setHost} placeholder="*" />
            </FormField>
          </div>

          {mode === 'producer' && (
            <>
              <div className="grid grid-cols-[1fr_9rem] gap-3">
                <FormField label="Topic">
                  <MonoInput value={topic} onValueChange={setTopic} placeholder="orders" />
                </FormField>
                <FormField label="Match">{patternSelect}</FormField>
              </div>
              <FormField
                label="Transactional ID (optional)"
                description="Only required for transactional producers."
              >
                <MonoInput
                  value={transactionalId}
                  onValueChange={setTransactionalId}
                  placeholder="orders-tx"
                />
              </FormField>
            </>
          )}

          {mode === 'consumer' && (
            <div className="grid grid-cols-[1fr_1fr_8.5rem] gap-3">
              <FormField label="Topic">
                <MonoInput value={topic} onValueChange={setTopic} placeholder="orders" />
              </FormField>
              <FormField label="Consumer group">
                <MonoInput value={group} onValueChange={setGroup} placeholder="orders-processor" />
              </FormField>
              <FormField label="Match">{patternSelect}</FormField>
            </div>
          )}

          {mode === 'custom' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Resource type">
                  <OptionSelect
                    label="Resource type"
                    options={RESOURCE_TYPES}
                    value={resourceType}
                    onValueChange={changeResourceType}
                    className={selectClass}
                  />
                </FormField>
                {isCluster ? (
                  <FormField label="Resource name">
                    <MonoInput value="kafka-cluster" disabled />
                  </FormField>
                ) : (
                  <FormField
                    label="Resource name"
                    description='"*" with an exact match covers every name.'
                  >
                    <MonoInput value={resourceName} onValueChange={setResourceName} placeholder="orders" />
                  </FormField>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <FormField label="Match">
                  {isCluster ? (
                    <Input value="Exact name" disabled className={sdkStandaloneInputClass} />
                  ) : (
                    patternSelect
                  )}
                </FormField>
                <FormField label="Operation">
                  <OptionSelect
                    label="Operation"
                    options={RESOURCE_OPERATIONS[resourceType].map((op) => ({
                      value: op,
                      label: operationLabel(op),
                    }))}
                    value={operation}
                    onValueChange={setOperation}
                    className={selectClass}
                  />
                </FormField>
                <FormField label="Permission">
                  <OptionSelect
                    label="Permission"
                    options={PERMISSION_OPTIONS}
                    value={permission}
                    onValueChange={setPermission}
                    className={selectClass}
                  />
                </FormField>
              </div>
            </>
          )}

          <BindingsPreview bindings={bindings} missing={missing} />

          {failed.length > 0 && <FailedBindings failed={failed} total={bindings.length} />}
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 border-t border-border pt-3">
            <DialogClose className={sdkButtonClass('outline', 'sm')}>
              {failed.length > 0 ? 'Close' : 'Cancel'}
            </DialogClose>
            <Button
              onClick={submit}
              disabled={createAcls.isPending || bindings.length === 0}
              data-agent-confirm={`Creates ${bindings.length} Kafka ACL ${pluralize(bindings.length, 'binding')} on this cluster`}
              className={sdkButtonClass('primary', 'sm')}
            >
              <LoaderCircle data-show="pending" className="size-3.5 animate-spin" aria-hidden="true" />
              Create ACLs
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
