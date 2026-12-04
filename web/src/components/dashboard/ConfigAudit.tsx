import { useRef, useState } from 'react'
import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from '@ui-sdk/react/accordion'
import { Button } from '@ui-sdk/react/button'
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverTitle,
  PopoverTrigger,
} from '@ui-sdk/react/popover'
import { AlertTriangle, CheckCircle2, ChevronDown, Info, X } from 'lucide-react'
import { FilterTabs } from '#/components/shared/FilterTabs'
import { SearchField } from '#/components/shared/SearchField'
import { Pill } from '#/components/ui/pill'
import { SectionTitle } from '#/components/ui/section-title'
import { TableSkeleton } from '#/components/shared/TableSkeleton'
import { focusRing, sdkButtonClass, sdkPopoverContentClass } from '#/components/sdk/styles'
import { cn } from '#/lib/utils'
import {
  CONFIG_CATEGORIES,
  groupRules,
  type AuditCounts,
  type ConfigFilter,
  type EvaluatedRule,
  type RuleSection,
  type RuleStatus,
} from './configRules'

/** Filter, search and expanded-section state for the audit, shared with the shortcuts above it. */
export function useConfigAuditControls() {
  const [filter, setFilter] = useState<ConfigFilter>('all')
  const [query, setQuery] = useState('')
  const [openCategories, setOpenCategories] = useState<string[]>([...CONFIG_CATEGORIES])
  const sectionRef = useRef<HTMLElement>(null)

  return {
    sectionRef,
    filter,
    setFilter,
    query,
    setQuery,
    openCategories,
    setOpenCategories,
    /** Switches to `next`, expands every category and scrolls the audit into view. */
    showFilter(next: ConfigFilter) {
      setFilter(next)
      setOpenCategories([...CONFIG_CATEGORIES])
      // Wait a frame so the filtered list has rendered before scrolling to it.
      requestAnimationFrame(() => {
        const section = sectionRef.current
        if (!section) return
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
        section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
        section.focus({ preventScroll: true })
      })
    },
    resetFilters() {
      setFilter('all')
      setQuery('')
    },
  }
}

export type ConfigAuditControls = ReturnType<typeof useConfigAuditControls>

function StatusPill({ status }: { status: RuleStatus }) {
  switch (status) {
    case 'warning':
      return (
        <Pill tone="warning">
          <AlertTriangle className="size-3" aria-hidden="true" />
          Warning
        </Pill>
      )
    case 'good':
      return (
        <Pill tone="success">
          <CheckCircle2 className="size-3" aria-hidden="true" />
          Passing
        </Pill>
      )
    case 'info':
      return (
        <Pill tone="info">
          <Info className="size-3" aria-hidden="true" />
          Notice
        </Pill>
      )
    case null:
      return <Pill>Configured</Pill>
  }
}

function RuleExplainer({ rule }: { rule: EvaluatedRule }) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`Explain ${rule.label}`}
        className={sdkButtonClass('ghost', 'xs', 'size-7 p-0')}
      >
        <Info className="size-3.5" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        side="left"
        align="center"
        sideOffset={8}
        className={cn(sdkPopoverContentClass, 'w-72')}
      >
        <div className="flex items-start justify-between gap-2">
          <PopoverTitle className="text-xs font-semibold text-foreground">
            {rule.label}
          </PopoverTitle>
          <PopoverClose
            aria-label={`Close ${rule.label} details`}
            className={sdkButtonClass('ghost', 'xs', 'size-6 p-0')}
          >
            <X className="size-3" aria-hidden="true" />
          </PopoverClose>
        </div>
        <p className="mt-1 font-mono text-[11px] text-muted-foreground">
          {rule.kafkaKey} = {rule.value}
        </p>
        <PopoverDescription className="mt-2 text-xs leading-relaxed text-foreground/90">
          {rule.why}
        </PopoverDescription>
        {rule.recommendation && (
          <p className="mt-2 rounded-md bg-muted/60 px-2.5 py-1.5 text-xs text-foreground">
            {rule.recommendation}
          </p>
        )}
      </PopoverContent>
    </Popover>
  )
}

function RuleRow({ rule }: { rule: EvaluatedRule }) {
  const needsAttention = rule.status === 'warning' || rule.status === 'info'

  return (
    <div className="grid grid-cols-1 items-center gap-2 px-4 py-3 text-sm transition-colors hover:bg-muted/25 md:grid-cols-[minmax(0,1.2fr)_180px_minmax(0,1.4fr)_auto] md:gap-4">
      <div className="min-w-0">
        <div className="font-medium text-foreground">{rule.label}</div>
        <div className="truncate font-mono text-xs text-muted-foreground">{rule.kafkaKey}</div>
      </div>

      <div className="flex items-center gap-2">
        <span
          className={cn(
            'font-mono text-xs tabular-nums',
            rule.isDefault ? 'text-muted-foreground' : 'font-semibold text-foreground',
          )}
        >
          {rule.value}
        </span>
        <span
          className={cn(
            'rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide',
            rule.isDefault ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-foreground',
          )}
        >
          {rule.isDefault ? 'default' : 'override'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={rule.status} />
        {needsAttention && (
          <span
            className={cn(
              'text-xs',
              rule.status === 'warning'
                ? 'text-amber-800 dark:text-amber-300'
                : 'text-muted-foreground',
            )}
          >
            {rule.recommendation}
          </span>
        )}
      </div>

      <div className="flex justify-end">
        <RuleExplainer rule={rule} />
      </div>
    </div>
  )
}

function CategorySection({ section }: { section: RuleSection }) {
  const { category, rules, warnings } = section

  return (
    <AccordionItem
      value={category}
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <AccordionHeader className="m-0">
        <AccordionTrigger
          className={cn(
            'flex w-full items-center justify-between gap-3 bg-muted/35 px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wider text-foreground transition-colors hover:bg-muted/60 cursor-pointer',
            focusRing,
          )}
        >
          {(state) => (
            <>
              <div className="flex items-center gap-2">
                <ChevronDown
                  className={cn(
                    'size-4 text-muted-foreground transition-transform duration-150',
                    !state.open && '-rotate-90',
                  )}
                  aria-hidden="true"
                />
                <span>{category}</span>
                <span className="rounded-full bg-background px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted-foreground ring-1 ring-border">
                  {rules.length}
                </span>
                {warnings > 0 && (
                  <Pill tone="warning" className="normal-case tracking-normal">
                    {warnings} warning{warnings > 1 ? 's' : ''}
                  </Pill>
                )}
              </div>
              <span className="text-[11px] font-normal normal-case tracking-normal text-muted-foreground">
                {state.open ? 'Hide' : 'Show'}
              </span>
            </>
          )}
        </AccordionTrigger>
      </AccordionHeader>
      <AccordionPanel>
        <div className="divide-y divide-border border-t border-border">
          {rules.map((rule) => (
            <RuleRow key={rule.kafkaKey} rule={rule} />
          ))}
        </div>
      </AccordionPanel>
    </AccordionItem>
  )
}

function ConfigAuditSkeleton() {
  return (
    <TableSkeleton
      rows={4}
      cells={['h-4 w-48', 'h-4 w-24', 'h-5 w-20']}
      rowClassName="justify-between gap-4 px-4 py-3"
    />
  )
}

const FILTER_OPTIONS: { value: ConfigFilter; label: string; count: keyof AuditCounts }[] = [
  { value: 'all', label: 'All', count: 'total' },
  { value: 'warning', label: 'Warnings', count: 'warning' },
  { value: 'custom', label: 'Overrides', count: 'custom' },
  { value: 'good', label: 'Passing', count: 'good' },
]

interface ConfigAuditToolbarProps {
  controls: ConfigAuditControls
  counts: AuditCounts
  visibleCategories: string[]
}

function ConfigAuditToolbar({ controls, counts, visibleCategories }: ConfigAuditToolbarProps) {
  const { filter, setFilter, query, setQuery, openCategories, setOpenCategories } = controls
  const allOpen =
    visibleCategories.length > 0 &&
    visibleCategories.every((category) => openCategories.includes(category))

  return (
    <div className="flex flex-wrap items-center gap-2">
      <FilterTabs
        label="Configuration filter"
        value={filter}
        onValueChange={setFilter}
        options={FILTER_OPTIONS.map((option) => ({
          value: option.value,
          label: `${option.label} (${counts[option.count]})`,
        }))}
      />

      <SearchField
        label="Search cluster configuration"
        clearLabel="Clear configuration search"
        placeholder="Filter configs…"
        value={query}
        onValueChange={setQuery}
        className="w-56"
      />

      {visibleCategories.length > 0 && (
        <Button
          onClick={() => setOpenCategories(allOpen ? [] : visibleCategories)}
          className={sdkButtonClass('ghost', 'sm')}
        >
          {allOpen ? 'Collapse sections' : 'Expand sections'}
        </Button>
      )}
    </div>
  )
}

interface ConfigAuditProps {
  rules: EvaluatedRule[]
  counts: AuditCounts
  controls: ConfigAuditControls
  hasOverview: boolean
  isLoading: boolean
}

export function ConfigAudit({ rules, counts, controls, hasOverview, isLoading }: ConfigAuditProps) {
  const sections = groupRules(rules, controls.filter, controls.query)
  const visibleCount = sections.reduce((sum, section) => sum + section.rules.length, 0)

  return (
    <section
      ref={controls.sectionRef}
      tabIndex={-1}
      aria-label="Cluster configuration"
      className="scroll-mt-4 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <SectionTitle>Broker Configuration Audit</SectionTitle>
          {hasOverview && (
            <span className="text-xs text-muted-foreground">
              {visibleCount} of {counts.total} shown
            </span>
          )}
        </div>
        {hasOverview && (
          <ConfigAuditToolbar
            controls={controls}
            counts={counts}
            visibleCategories={sections.map((section) => section.category)}
          />
        )}
      </div>

      {isLoading ? (
        <ConfigAuditSkeleton />
      ) : sections.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card/50 p-8 text-center">
          <p className="text-sm font-medium text-foreground">
            No configuration entries match your filters
          </p>
          <Button onClick={controls.resetFilters} className={sdkButtonClass('outline', 'xs')}>
            Reset configuration filters
          </Button>
        </div>
      ) : (
        <Accordion
          multiple
          aria-label="Cluster configuration categories"
          value={controls.openCategories}
          onValueChange={controls.setOpenCategories}
          className="flex flex-col gap-2.5"
        >
          {sections.map((section) => (
            <CategorySection key={section.category} section={section} />
          ))}
        </Accordion>
      )}
    </section>
  )
}
