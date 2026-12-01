import { createTestRouter } from '../../../test/dom'
import { afterEach, describe, expect, mock, test } from 'bun:test'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createAgent } from '@ui-sdk/react/agent'
import { ClusterDashboardView } from './index'
import type { Cluster } from '../../../types/cluster'
import type { ClusterOverview, ClusterStatus } from '../../../types/broker'

afterEach(() => {
  cleanup()
})

const agent = createAgent()

const sampleCluster: Cluster = {
  id: 'prod-us',
  name: 'Production US',
  platform: 'aws',
  brokers: ['b-1.kafka.internal:9098', 'b-2.kafka.internal:9098'],
  auth: { mechanism: 'aws_iam' },
  tls: { enabled: true },
}

const sampleStatus: ClusterStatus = {
  connected: true,
  brokerCount: 3,
  controllerId: 1,
  identity: 'arn:aws:sts::123456789012:assumed-role/kpanel-dev/session',
}

const sampleOverview: ClusterOverview = {
  clusterId: 'lkc-prod-9981',
  kafkaVersion: '3.7.0',
  controllerId: 1,
  brokerCount: 3,
  brokers: [
    { nodeId: 1, host: 'b-1.kafka.internal', port: 9098, rack: 'use1-az1', isController: true },
    { nodeId: 2, host: 'b-2.kafka.internal', port: 9098, rack: 'use1-az2', isController: false },
    { nodeId: 3, host: 'b-3.kafka.internal', port: 9098, rack: 'use1-az3', isController: false },
  ],
  totalPartitions: 120,
  underReplicated: 2,
  offlinePartitions: 0,
  topicCount: 24,
  consumerGroupCount: 11,
  configs: {
    'default.replication.factor': { value: '2', source: 'static' },
    'min.insync.replicas': { value: '2', source: 'static' },
    'unclean.leader.election.enable': { value: 'false', source: 'default' },
    'auto.create.topics.enable': { value: 'true', source: 'default' },
    'log.retention.hours': { value: '168', source: 'default' },
    'log.retention.bytes': { value: '-1', source: 'default' },
  },
}

describe('ClusterDashboardView', () => {
  test('agent can discover every control by name and filter cluster configs', async () => {
    const onRefresh = mock(() => Promise.resolve())
    const { Provider } = createTestRouter(() => (
      <ClusterDashboardView
        clusterId="prod-us"
        cluster={sampleCluster}
        status={sampleStatus}
        overview={sampleOverview}
        onRefresh={onRefresh}
      />
    ))

    render(<Provider />)
    await screen.findByText('Production US')

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== 'more')
    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`,
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expectedLabel of [
      'Cluster quick actions',
      'Refresh',
      'Copy cluster ID',
      'Configuration filter',
      'Search cluster configuration',
      'Cluster configuration categories',
      'In-sync replica coverage',
    ]) {
      expect(labels, `${expectedLabel} missing from snapshot`).toContain(
        expectedLabel,
      )
    }

    const filterWarnings = await agent.act({
      steps: [
        {
          ref: 'Configuration filter',
          action: 'setValue',
          args: ['Warnings (2)'],
        },
      ],
    })
    expect(filterWarnings.ok, filterWarnings.error?.message).toBe(true)
    expect(screen.getByText('2 of 6 shown')).toBeTruthy()
    expect(screen.getByText('Replication Factor')).toBeTruthy()
    expect(screen.getByText('Auto-create Topics')).toBeTruthy()
    expect(screen.queryByText('Log Retention Hours')).toBeNull()

    const searchResult = await agent.act({
      steps: [
        {
          ref: 'Configuration filter',
          action: 'setValue',
          args: ['All (6)'],
        },
        {
          ref: 'Search cluster configuration',
          action: 'setValue',
          args: ['retention'],
        },
      ],
    })
    expect(searchResult.ok, searchResult.error?.message).toBe(true)
    expect(screen.getByText('2 of 6 shown')).toBeTruthy()
    expect(screen.getByText('Log Retention Hours')).toBeTruthy()
    expect(screen.getByText('Log Retention Bytes')).toBeTruthy()
    expect(screen.queryByText('Replication Factor')).toBeNull()

    const refreshResult = await agent.act({
      steps: [{ ref: 'Refresh', action: 'press' }],
    })
    expect(refreshResult.ok, refreshResult.error?.message).toBe(true)
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })

  test('explanation popover opens via keyboard and closes on Escape', async () => {
    const user = userEvent.setup()
    const { Provider } = createTestRouter(() => (
      <ClusterDashboardView
        clusterId="prod-us"
        cluster={sampleCluster}
        status={sampleStatus}
        overview={sampleOverview}
      />
    ))

    render(<Provider />)
    const explainBtn = await screen.findByRole('button', {
      name: 'Explain Replication Factor',
    })
    await user.click(explainBtn)

    await waitFor(() => {
      expect(
        screen.getByText(/single broker outage leaves no margin/i),
      ).toBeTruthy()
    })

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(
        screen.queryByText(/single broker outage leaves no margin/i),
      ).toBeNull()
    })
  })

  test('does not double-subtract offline partitions and separates unknown/rebalancing group states', async () => {
    const overviewWithOffline: ClusterOverview = {
      ...sampleOverview,
      totalPartitions: 10,
      offlinePartitions: 2,
      underReplicated: 3, // server counts the 2 offline partitions inside underReplicated
      consumerGroupCount: 5,
    }
    const groups = [
      { id: 'g-stable', state: 'Stable', members: 2, topics: ['orders'], total_lag: 0, coordinator_id: 1, protocol_type: 'consumer' },
      { id: 'g-assign', state: 'Assigning', members: 1, topics: ['orders'], total_lag: 5, coordinator_id: 1, protocol_type: 'consumer' },
      { id: 'g-reconcile', state: 'Reconciling', members: 1, topics: ['orders'], total_lag: 1, coordinator_id: 1, protocol_type: 'consumer' },
      { id: 'g-empty', state: 'Empty', members: 0, topics: [], total_lag: 0, coordinator_id: 1, protocol_type: 'consumer' },
      { id: 'g-unknown', state: 'Unknown', members: 0, topics: [], total_lag: 0, coordinator_id: 1, protocol_type: 'consumer' },
    ]
    const { Provider } = createTestRouter(() => (
      <ClusterDashboardView
        clusterId="prod-us"
        cluster={sampleCluster}
        status={sampleStatus}
        overview={overviewWithOffline}
        groups={groups}
      />
    ))

    render(<Provider />)
    await screen.findByText('Production US')

    // 10 total, 3 unhealthy (max of 3 under-replicated and 2 offline) => 7 healthy (70%), not 5 (50%).
    expect(screen.getByText('7 / 10 (70%)')).toBeTruthy()
    expect(screen.getByText('2 rebalancing')).toBeTruthy()
    expect(screen.getByText('1 stable · 1 empty · 1 other')).toBeTruthy()
  })
})
