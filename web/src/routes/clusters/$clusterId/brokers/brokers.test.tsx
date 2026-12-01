import { createTestRouter } from '../../../../test/dom'
import { afterEach, describe, expect, test } from 'bun:test'
import { cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { BrokersView } from './index'
import type { Broker } from '../../../../types/broker'

afterEach(() => {
  cleanup()
})

const agent = createAgent()

const sampleBrokers: Broker[] = [
  {
    nodeId: 1,
    host: 'broker-1.internal',
    port: 9092,
    rack: 'us-east-1a',
    isController: true,
    leaderPartitions: 24,
    replicas: 72,
    logSizeBytes: 5_000_000_000,
  },
  {
    nodeId: 2,
    host: 'broker-2.internal',
    port: 9092,
    rack: 'us-east-1b',
    isController: false,
    leaderPartitions: 18,
    replicas: 70,
    logSizeBytes: 8_000_000_000,
  },
  {
    nodeId: 3,
    host: 'broker-3.internal',
    port: 9092,
    rack: 'us-east-1c',
    isController: false,
    leaderPartitions: 18,
    replicas: 68,
    logSizeBytes: 4_000_000_000,
  },
]

describe('BrokersView', () => {
  test('exposes named controls to agent and filters by role and search', async () => {
    const { Provider } = createTestRouter(() => (
      <BrokersView clusterId="prod-us" brokers={sampleBrokers} />
    ))
    render(<Provider />)
    await screen.findByText('Brokers')

    const components = agent
      .snapshot()
      .filter(
        (entry) =>
          !entry.offPage &&
          entry.component !== 'more' &&
          entry.component !== 'closed',
      )
    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no accessible name`,
      ).toBeTruthy()
    }

    const filterController = await agent.act({
      steps: [
        {
          ref: 'Filter brokers by role',
          action: 'setValue',
          args: ['Controller (1)'],
        },
      ],
    })
    expect(filterController.ok, filterController.error?.message).toBe(true)
    expect(screen.getByText('broker-1.internal:9092')).toBeTruthy()
    expect(screen.queryByText('broker-2.internal:9092')).toBeNull()

    const searchRack = await agent.act({
      steps: [
        {
          ref: 'Filter brokers by role',
          action: 'setValue',
          args: ['All (3)'],
        },
        {
          ref: 'Search brokers',
          action: 'setValue',
          args: ['us-east-1c'],
        },
      ],
    })
    expect(searchRack.ok, searchRack.error?.message).toBe(true)
    expect(screen.getByText('broker-3.internal:9092')).toBeTruthy()
    expect(screen.queryByText('broker-1.internal:9092')).toBeNull()
  })
})
