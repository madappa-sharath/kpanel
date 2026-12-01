import { useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/react/dialog'
import { Field, FieldDescription, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/react/segmented-control'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectItemText,
  SelectTrigger,
  SelectValue,
} from '@ui-sdk/react/select'
import { toast } from '@ui-sdk/react/toast'
import { Check, ChevronDown, LoaderCircle, X } from 'lucide-react'
import { useCreateAcls } from '../../hooks/useAcls'
import {
  RESOURCE_OPERATIONS,
  RESOURCE_TYPES,
  bindingKey,
  consumerBindings,
  normalizePrincipal,
  operationLabel,
  producerBindings,
  resourceTypeLabel,
} from '../../lib/acls'
import type {
  AclBinding,
  AclOperation,
  AclPatternType,
  AclPermission,
  AclResourceType,
} from '../../types/acl'
import {
  sdkButtonClass,
  sdkDialogBackdropClass,
  sdkDialogContentClass,
  sdkSegmentedClass,
  sdkSegmentedIndicatorClass,
  sdkSegmentedItemClass,
  sdkSelectContentClass,
  sdkSelectItemClass,
  sdkSelectTriggerClass,
  sdkStandaloneInputClass,
} from '#/components/sdk/styles'
import { cn } from '#/lib/utils'

type Mode = 'producer' | 'consumer' | 'custom'

interface CreateAclModalProps {
  clusterId: string
  initialTopic?: string
  initialGroup?: string
  onClose: () => void
}

export function CreateAclModal({
  clusterId,
  initialTopic = '',
  initialGroup = '',
  onClose,
}: CreateAclModalProps) {
  const createAcls = useCreateAcls(clusterId)
  const [mode, setMode] = useState<Mode>(initialGroup && !initialTopic ? 'consumer' : 'producer')
  const [principal, setPrincipal] = useState('')
  const [host, setHost] = useState('*')
  const [pattern, setPattern] = useState<AclPatternType>('literal')
  const [topic, setTopic] = useState(initialTopic)
  const [group, setGroup] = useState(initialGroup)
  const [transactionalId, setTransactionalId] = useState('')
  const [resourceType, setResourceType] = useState<AclResourceType>(
    initialGroup && !initialTopic ? 'group' : 'topic',
  )
  const [resourceName, setResourceName] = useState(initialTopic || initialGroup)
  const [operation, setOperation] = useState<AclOperation>('read')
  const [permission, setPermission] = useState<AclPermission>('allow')
  const [failed, setFailed] = useState<{ binding: AclBinding; error: string }[]>([])
  const [error, setError] = useState<string | null>(null)

  function changeResourceType(type: AclResourceType) {
    setResourceType(type)
    if (!RESOURCE_OPERATIONS[type].includes(operation)) {
      setOperation(RESOURCE_OPERATIONS[type][0])
    }
  }

  const missing =
    !normalizePrincipal(principal)
      ? 'Principal is required'
      : mode === 'producer' && !topic.trim()
        ? 'Topic is required'
        : mode === 'consumer' && (!topic.trim() || !group.trim())
          ? 'Topic and consumer group are required'
          : mode === 'custom' && resourceType !== 'cluster' && !resourceName.trim()
            ? 'Resource name is required'
            : null

  const bindings: AclBinding[] = missing
    ? []
    : mode === 'producer'
      ? producerBindings({ principal, host, pattern, topic, transactionalId })
      : mode === 'consumer'
        ? consumerBindings({ principal, host, pattern, topic, group })
        : [
            {
              principal: normalizePrincipal(principal),
              host: host.trim() || '*',
              resource_type: resourceType,
              resource_name: resourceType === 'cluster' ? 'kafka-cluster' : resourceName.trim(),
              pattern_type: resourceType === 'cluster' ? 'literal' : pattern,
              operation,
              permission,
            },
          ]

  async function handleSubmit() {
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
      if (errors.length === 0) {
        toast.success(
          `${bindings.length} ACL binding${bindings.length === 1 ? '' : 's'} created`,
          { description: normalizePrincipal(principal) },
        )
        onClose()
        return
      }
      setFailed(errors)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const patternSelect = (
    <Select
      items={[
        { value: 'literal', label: 'Exact name' },
        { value: 'prefixed', label: 'Name prefix' },
      ]}
      value={pattern}
      onValueChange={(v) => {
        if (v) setPattern(v as AclPatternType)
      }}
    >
      <SelectTrigger
        aria-label="Match pattern"
        className={cn(sdkSelectTriggerClass, 'h-9 w-full text-sm font-normal')}
      >
        <SelectValue />
        <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent className={sdkSelectContentClass}>
        <SelectItem value="literal" className={sdkSelectItemClass}>
          <SelectItemText>Exact name</SelectItemText>
          <SelectItemIndicator>
            <Check className="size-3.5" aria-hidden="true" />
          </SelectItemIndicator>
        </SelectItem>
        <SelectItem value="prefixed" className={sdkSelectItemClass}>
          <SelectItemText>Name prefix</SelectItemText>
          <SelectItemIndicator>
            <Check className="size-3.5" aria-hidden="true" />
          </SelectItemIndicator>
        </SelectItem>
      </SelectContent>
    </Select>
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
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <DialogTitle className="text-base font-semibold text-foreground">
              Create ACLs
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs text-muted-foreground">
              Presets expand into the bindings a client needs for existing topics and groups.
              Review the preview before creating.
            </DialogDescription>
          </div>
          <DialogClose
            aria-label="Close create ACL dialog"
            className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
          >
            <X className="size-4" aria-hidden="true" />
          </DialogClose>
        </div>

        <div className="flex flex-col gap-3.5">
          <SegmentedControl
            aria-label="ACL creation mode"
            value={mode}
            onValueChange={(v) => setMode(v as Mode)}
            className={cn(sdkSegmentedClass, 'w-full')}
          >
            <SegmentedControlIndicator className={sdkSegmentedIndicatorClass} />
            <SegmentedControlItem value="producer" className={cn(sdkSegmentedItemClass, 'flex-1 justify-center')}>
              Producer
            </SegmentedControlItem>
            <SegmentedControlItem value="consumer" className={cn(sdkSegmentedItemClass, 'flex-1 justify-center')}>
              Consumer
            </SegmentedControlItem>
            <SegmentedControlItem value="custom" className={cn(sdkSegmentedItemClass, 'flex-1 justify-center')}>
              Custom
            </SegmentedControlItem>
          </SegmentedControl>

          <div className="grid grid-cols-[1fr_8rem] gap-3">
            <Field className="flex flex-col gap-1.5">
              <FieldLabel className="text-xs font-medium text-foreground">Principal</FieldLabel>
              <Input
                value={principal}
                onValueChange={setPrincipal}
                placeholder="User:alice"
                className={cn(sdkStandaloneInputClass, 'font-mono')}
                autoFocus
              />
              <FieldDescription className="text-[11px] text-muted-foreground">
                A bare name becomes &quot;User:&lt;name&gt;&quot;.
              </FieldDescription>
            </Field>
            <Field className="flex flex-col gap-1.5">
              <FieldLabel className="text-xs font-medium text-foreground">Host</FieldLabel>
              <Input
                value={host}
                onValueChange={setHost}
                placeholder="*"
                className={cn(sdkStandaloneInputClass, 'font-mono')}
              />
            </Field>
          </div>

          {mode === 'producer' && (
            <>
              <div className="grid grid-cols-[1fr_9rem] gap-3">
                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-medium text-foreground">Topic</FieldLabel>
                  <Input
                    value={topic}
                    onValueChange={setTopic}
                    placeholder="orders"
                    className={cn(sdkStandaloneInputClass, 'font-mono')}
                  />
                </Field>
                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-medium text-foreground">Match</FieldLabel>
                  {patternSelect}
                </Field>
              </div>
              <Field className="flex flex-col gap-1.5">
                <FieldLabel className="text-xs font-medium text-foreground">
                  Transactional ID (optional)
                </FieldLabel>
                <Input
                  value={transactionalId}
                  onValueChange={setTransactionalId}
                  placeholder="orders-tx"
                  className={cn(sdkStandaloneInputClass, 'font-mono')}
                />
                <FieldDescription className="text-[11px] text-muted-foreground">
                  Only required for transactional producers.
                </FieldDescription>
              </Field>
            </>
          )}

          {mode === 'consumer' && (
            <div className="grid grid-cols-[1fr_1fr_8.5rem] gap-3">
              <Field className="flex flex-col gap-1.5">
                <FieldLabel className="text-xs font-medium text-foreground">Topic</FieldLabel>
                <Input
                  value={topic}
                  onValueChange={setTopic}
                  placeholder="orders"
                  className={cn(sdkStandaloneInputClass, 'font-mono')}
                />
              </Field>
              <Field className="flex flex-col gap-1.5">
                <FieldLabel className="text-xs font-medium text-foreground">
                  Consumer group
                </FieldLabel>
                <Input
                  value={group}
                  onValueChange={setGroup}
                  placeholder="orders-processor"
                  className={cn(sdkStandaloneInputClass, 'font-mono')}
                />
              </Field>
              <Field className="flex flex-col gap-1.5">
                <FieldLabel className="text-xs font-medium text-foreground">Match</FieldLabel>
                {patternSelect}
              </Field>
            </div>
          )}

          {mode === 'custom' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-medium text-foreground">
                    Resource type
                  </FieldLabel>
                  <Select
                    items={RESOURCE_TYPES.map((t) => ({ value: t.value, label: t.label }))}
                    value={resourceType}
                    onValueChange={(v) => {
                      if (v) changeResourceType(v as AclResourceType)
                    }}
                  >
                    <SelectTrigger
                      aria-label="Resource type"
                      className={cn(sdkSelectTriggerClass, 'h-9 w-full text-sm font-normal')}
                    >
                      <SelectValue />
                      <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    </SelectTrigger>
                    <SelectContent className={sdkSelectContentClass}>
                      {RESOURCE_TYPES.map((t) => (
                        <SelectItem key={t.value} value={t.value} className={sdkSelectItemClass}>
                          <SelectItemText>{t.label}</SelectItemText>
                          <SelectItemIndicator>
                            <Check className="size-3.5" aria-hidden="true" />
                          </SelectItemIndicator>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                {resourceType === 'cluster' ? (
                  <Field className="flex flex-col gap-1.5">
                    <FieldLabel className="text-xs font-medium text-foreground">
                      Resource name
                    </FieldLabel>
                    <Input
                      value="kafka-cluster"
                      disabled
                      className={cn(sdkStandaloneInputClass, 'font-mono')}
                    />
                  </Field>
                ) : (
                  <Field className="flex flex-col gap-1.5">
                    <FieldLabel className="text-xs font-medium text-foreground">
                      Resource name
                    </FieldLabel>
                    <Input
                      value={resourceName}
                      onValueChange={setResourceName}
                      placeholder="orders"
                      className={cn(sdkStandaloneInputClass, 'font-mono')}
                    />
                    <FieldDescription className="text-[11px] text-muted-foreground">
                      &quot;*&quot; with an exact match covers every name.
                    </FieldDescription>
                  </Field>
                )}
              </div>

              <div className="grid grid-cols-3 gap-3">
                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-medium text-foreground">Match</FieldLabel>
                  {resourceType === 'cluster' ? (
                    <Input
                      value="Exact name"
                      disabled
                      className={sdkStandaloneInputClass}
                    />
                  ) : (
                    patternSelect
                  )}
                </Field>

                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-medium text-foreground">Operation</FieldLabel>
                  <Select
                    items={RESOURCE_OPERATIONS[resourceType].map((op) => ({
                      value: op,
                      label: operationLabel(op),
                    }))}
                    value={operation}
                    onValueChange={(v) => {
                      if (v) setOperation(v as AclOperation)
                    }}
                  >
                    <SelectTrigger
                      aria-label="Operation"
                      className={cn(sdkSelectTriggerClass, 'h-9 w-full text-sm font-normal')}
                    >
                      <SelectValue />
                      <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    </SelectTrigger>
                    <SelectContent className={sdkSelectContentClass}>
                      {RESOURCE_OPERATIONS[resourceType].map((op) => (
                        <SelectItem key={op} value={op} className={sdkSelectItemClass}>
                          <SelectItemText>{operationLabel(op)}</SelectItemText>
                          <SelectItemIndicator>
                            <Check className="size-3.5" aria-hidden="true" />
                          </SelectItemIndicator>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>

                <Field className="flex flex-col gap-1.5">
                  <FieldLabel className="text-xs font-medium text-foreground">
                    Permission
                  </FieldLabel>
                  <Select
                    items={[
                      { value: 'allow', label: 'Allow' },
                      { value: 'deny', label: 'Deny' },
                    ]}
                    value={permission}
                    onValueChange={(v) => {
                      if (v) setPermission(v as AclPermission)
                    }}
                  >
                    <SelectTrigger
                      aria-label="Permission"
                      className={cn(sdkSelectTriggerClass, 'h-9 w-full text-sm font-normal')}
                    >
                      <SelectValue />
                      <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    </SelectTrigger>
                    <SelectContent className={sdkSelectContentClass}>
                      <SelectItem value="allow" className={sdkSelectItemClass}>
                        <SelectItemText>Allow</SelectItemText>
                        <SelectItemIndicator>
                          <Check className="size-3.5" aria-hidden="true" />
                        </SelectItemIndicator>
                      </SelectItem>
                      <SelectItem value="deny" className={sdkSelectItemClass}>
                        <SelectItemText>Deny</SelectItemText>
                        <SelectItemIndicator>
                          <Check className="size-3.5" aria-hidden="true" />
                        </SelectItemIndicator>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>
            </>
          )}

          <div className="rounded-lg border border-border bg-muted/35 p-3">
            <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {bindings.length > 0
                ? `${bindings.length} binding${bindings.length === 1 ? '' : 's'} will be created`
                : 'Bindings preview'}
            </p>
            {bindings.length === 0 ? (
              <p className="text-xs text-muted-foreground">{missing}</p>
            ) : (
              <ul className="flex flex-col gap-1 font-mono text-xs">
                {bindings.map((b) => (
                  <li key={bindingKey(b)} className="truncate">
                    <span
                      className={
                        b.permission === 'deny'
                          ? 'font-semibold text-destructive'
                          : 'font-semibold text-emerald-600 dark:text-emerald-400'
                      }
                    >
                      {b.permission.toUpperCase()}
                    </span>{' '}
                    {b.principal} {operationLabel(b.operation)}{' '}
                    {resourceTypeLabel(b.resource_type).toLowerCase()} {b.resource_name}
                    {b.pattern_type === 'prefixed' ? '*' : ''}
                    {b.host !== '*' && (
                      <span className="text-muted-foreground"> from {b.host}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {failed.length > 0 && (
            <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
              <p className="font-medium">
                {failed.length} of {bindings.length} bindings failed:
              </p>
              <ul className="mt-1 space-y-0.5 font-mono text-[11px]">
                {failed.map((f) => (
                  <li key={bindingKey(f.binding)}>
                    {operationLabel(f.binding.operation)} {f.binding.resource_name}: {f.error}
                  </li>
                ))}
              </ul>
            </div>
          )}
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
              onClick={handleSubmit}
              disabled={createAcls.isPending || bindings.length === 0}
              data-agent-confirm={`Creates ${bindings.length} Kafka ACL binding${bindings.length === 1 ? '' : 's'} on this cluster`}
              className={sdkButtonClass('primary', 'sm')}
            >
              <LoaderCircle
                data-show="pending"
                className="size-3.5 animate-spin"
                aria-hidden="true"
              />
              Create ACLs
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
