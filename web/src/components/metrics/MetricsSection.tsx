import type { LucideIcon } from 'lucide-react'
import { SectionTitle } from '#/components/ui/section-title'
import type { MetricsResponse } from '#/types/metrics'
import { MetricsChart } from './MetricsChart'
import { MetricsErrorBanner } from './MetricsErrorBanner'
import { TimeRangePicker, type TimeRange } from './TimeRangePicker'

interface MetricsSectionProps {
  /** Accessible name of the section. */
  label: string
  icon?: LucideIcon
  /** Series ids to chart, with their titles. */
  charts: { id: string; title: string }[]
  data?: MetricsResponse
  isLoading: boolean
  error: Error | null
  range: TimeRange
  onRangeChange: (range: TimeRange) => void
}

/** "CloudWatch Metrics" heading with a range picker over a grid of charts. */
export function MetricsSection({
  label,
  icon: Icon,
  charts,
  data,
  isLoading,
  error,
  range,
  onRangeChange,
}: MetricsSectionProps) {
  return (
    <section aria-label={label}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <SectionTitle className="flex items-center gap-1.5">
          {Icon && <Icon className="size-3.5" aria-hidden="true" />}
          CloudWatch Metrics
        </SectionTitle>
        <TimeRangePicker value={range} onChange={onRangeChange} />
      </div>
      <MetricsErrorBanner error={error} />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {charts.map(({ id, title }) => (
          <div key={id} className="rounded-xl border border-border bg-card p-4">
            <p className="mb-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {title}
            </p>
            <MetricsChart series={data?.series.find((s) => s.id === id)} isLoading={isLoading} />
          </div>
        ))}
      </div>
    </section>
  )
}
