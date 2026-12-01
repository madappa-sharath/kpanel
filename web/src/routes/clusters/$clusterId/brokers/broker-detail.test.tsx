import '../../../../test/dom'
import { afterEach, describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from '@tanstack/react-router'
import { cleanup, render, screen } from '@testing-library/react'
import { BrokerDetailPage } from './$brokerId'
import { queryKeys } from '../../../../lib/queryKeys'
import type { Broker } from '../../../../types/broker'
import type { Cluster } from '../../../../types/cluster'

afterEach(() => {
  cleanup()
})

const brokers: Broker[] = [
  {
    nodeId: 1,
    host: 'broker-1.internal',
    port: 9092,
    rack: 'us-east-1a',
    isController: true,
    leaderPartitions: 30,
    replicas: 90,
    logSizeBytes: 0,
  },
  {
    nodeId: 2,
    host: 'broker-2.internal',
    port: 9092,
    isController: false,
    leaderPartitions: 10,
    replicas: 30,
    logSizeBytes: 2_000_000_000,
  },
]

function cluster(platform: Cluster['platform']): Cluster {
  return {
    id: 'prod-us',
    name: 'Prod US',
    platform,
    brokers: ['broker-1.internal:9092'],
    auth: { mechanism: 'none' },
    tls: { enabled: false },
  }
}

function renderBroker(brokerId: string, platform: Cluster['platform'] = 'generic') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, enabled: false } },
  })
  queryClient.setQueryData(queryKeys.connections.all(), [cluster(platform)])
  queryClient.setQueryData(queryKeys.brokers.all('prod-us'), brokers)

  const rootRoute = createRootRoute({ component: Outlet })
  const brokerRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/clusters/$clusterId/brokers/$brokerId',
    component: BrokerDetailPage,
  })
  const brokersRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/clusters/$clusterId/brokers',
    component: () => null,
  })
  const router = createRouter({
    routeTree: rootRoute.addChildren([brokerRoute, brokersRoute]),
    history: createMemoryHistory({
      initialEntries: [`/clusters/prod-us/brokers/${brokerId}`],
    }),
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  )
}

describe('BrokerDetailPage', () => {
  test('shows controller role, partition share, and a link back to all brokers', async () => {
    renderBroker('1')

    await screen.findByRole('heading', { name: 'broker-1' })
    expect(screen.getAllByText('Controller').length).toBeGreaterThan(0)
    expect(
      screen.getByRole('button', { name: 'Copy broker endpoint' }),
    ).toBeTruthy()

    const meters = screen.getAllByRole('meter')
    expect(meters).toHaveLength(2)
    expect(meters[0].getAttribute('aria-valuenow')).toBe('75')
    expect(meters[0].getAttribute('aria-valuetext')).toBe(
      '30 of 40 leader partitions (75%)',
    )
    expect(meters[1].getAttribute('aria-valuetext')).toBe(
      '90 of 120 replicas (75%)',
    )

    expect(
      screen.getByRole('link', { name: 'All brokers' }).getAttribute('href'),
    ).toBe('/clusters/prod-us/brokers')

    // Non-MSK clusters have no per-broker CloudWatch charts.
    expect(screen.getByText('Broker CloudWatch metrics unavailable')).toBeTruthy()
  })

  test('shows a placeholder for a broker without a rack', async () => {
    renderBroker('2')
    await screen.findByRole('heading', { name: 'broker-2' })
    expect(screen.getByText('Broker')).toBeTruthy()
    expect(screen.getByText('—')).toBeTruthy()
  })

  test('reports a broker id that is not in cluster metadata', async () => {
    renderBroker('9')
    await screen.findByText('Broker 9 not found in cluster metadata')
    expect(screen.queryAllByRole('meter')).toHaveLength(0)
    expect(
      screen.queryByRole('button', { name: 'Copy broker endpoint' }),
    ).toBeNull()
  })

  test('shows the CloudWatch time range picker for MSK clusters', async () => {
    renderBroker('1', 'aws')
    await screen.findByRole('heading', { name: 'broker-1' })
    expect(
      screen.getByRole('region', { name: 'CloudWatch broker metrics' }),
    ).toBeTruthy()
    expect(screen.getByRole('radiogroup', { name: 'Metrics time range' })).toBeTruthy()
  })
})
