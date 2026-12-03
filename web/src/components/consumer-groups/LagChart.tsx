import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts'
import { formatNumber } from '#/lib/utils'
import type { LagEvent } from '#/types/consumer'
import type { ChartRow } from './lagStats'
import { fmtCount } from './lagStats'
import {
  SESSION_CHART_HEIGHT,
  SESSION_CHART_MARGIN,
  SESSION_SYNC_ID,
  SESSION_TIME_AXIS,
  SESSION_Y_AXIS_WIDTH,
  eventLines,
  fmtTime,
  gapAreas,
} from './sessionChart'

export const LAG_COLOUR = '#ef4444'

interface LagChartProps {
  rows: ChartRow[]
  gaps: { from: number; to: number }[]
  events?: LagEvent[]
}

/** Lag in messages for one scope: the whole group or one topic. */
export function LagChart({ rows, gaps, events = [] }: LagChartProps) {
  return (
    <ResponsiveContainer width="100%" height={SESSION_CHART_HEIGHT}>
      <LineChart data={rows} margin={SESSION_CHART_MARGIN} syncId={SESSION_SYNC_ID}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        {gapAreas(gaps)}
        {eventLines(events)}
        <XAxis
          {...SESSION_TIME_AXIS}
          tickFormatter={fmtTime}
          tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
          minTickGap={60}
        />
        <YAxis
          tickFormatter={(v) => fmtCount(v as number)}
          tick={{ fill: 'var(--muted-foreground)', fontSize: 11 }}
          width={SESSION_Y_AXIS_WIDTH}
        />
        <Tooltip
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          formatter={((v: any) => [v == null ? '—' : formatNumber(v as number), 'Lag']) as any}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          labelFormatter={((ts: any) => fmtTime(ts as number)) as any}
          contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', fontSize: 12 }}
        />
        <Line type="monotone" dataKey="total_lag" name="Lag" stroke={LAG_COLOUR} strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  )
}
