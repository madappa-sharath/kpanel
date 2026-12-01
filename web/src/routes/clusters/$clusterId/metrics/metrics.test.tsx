import { createTestRouter } from '../../../../test/dom'
import { afterEach, describe, expect, mock, test } from 'bun:test'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MetricsView } from './index'
import type { MetricsResponse } from '../../../../types/metrics'

afterEach(() => {
  cleanup()
})

const metrics: MetricsResponse = {
  window: {
    start: '2026-01-01T00:00:00Z',
    end: '2026-01-01T03:00:00Z',
    period_seconds: 300,
  },
  series: [
    {
      id: 'cpu_user',
      label: 'CPU User %',
      unit: 'Percent',
      datapoints: [
        { ts: 1, v: 10 },
        { ts: 2, v: 42.36 },
      ],
    },
    {
      id: 'disk_used',
      label: 'Disk Used %',
      unit: 'Percent',
      datapoints: [],
    },
    {
      id: 'bytes_in',
      label: 'Bytes In/sec',
      unit: 'Bytes/Second',
      datapoints: [{ ts: 1, v: 2_500_000 }],
    },
    {
      id: 'bytes_out',
      label: 'Bytes Out/sec',
      unit: 'Bytes/Second',
      datapoints: [{ ts: 1, v: 512 }],
    },
  ],
}

describe('MetricsView', () => {
  test('links non-MSK clusters to brokers and hides CloudWatch controls', async () => {
    const { Provider } = createTestRouter(() => (
      <MetricsView
        clusterId="local-dev"
        isAWS={false}
        range="3h"
        onRangeChange={() => {}}
        isLoading={false}
      />
    ))
    render(<Provider />)

    await screen.findByText('CloudWatch metrics require an AWS MSK cluster')
    expect(
      screen.getByRole('link', { name: 'Inspect brokers' }).getAttribute('href'),
    ).toBe('/clusters/local-dev/brokers')
    expect(screen.queryByRole('button', { name: 'Refresh metrics' })).toBeNull()
    expect(screen.queryByRole('radiogroup', { name: 'Metrics time range' })).toBeNull()
  })

  test('formats the latest datapoint per card and refreshes on demand', async () => {
    const onRefresh = mock(async () => {})
    const { Provider } = createTestRouter(() => (
      <MetricsView
        clusterId="prod-msk"
        isAWS
        region="us-east-1"
        range="3h"
        onRangeChange={() => {}}
        metricsData={metrics}
        isLoading={false}
        onRefresh={onRefresh}
      />
    ))
    render(<Provider />)

    await screen.findByText('MSK · us-east-1')
    expect(screen.getByText('42.4%')).toBeTruthy()
    expect(screen.getByText('2.5 MB/s')).toBeTruthy()
    expect(screen.getByText('512 B/s')).toBeTruthy()
    // Disk series with no datapoints shows a placeholder.
    expect(screen.getByText('—')).toBeTruthy()

    await userEvent.setup().click(
      screen.getByRole('button', { name: 'Refresh metrics' }),
    )
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  test('surfaces CloudWatch permission errors', async () => {
    const { Provider } = createTestRouter(() => (
      <MetricsView
        clusterId="prod-msk"
        isAWS
        range="3h"
        onRangeChange={() => {}}
        isLoading={false}
        error={new Error('cloudwatch: AccessDeniedException: not authorized')}
      />
    ))
    render(<Provider />)
    await screen.findByText('CloudWatch access denied')
  })
})
