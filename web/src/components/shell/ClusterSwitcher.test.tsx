import '../../test/dom'
import { afterEach, describe, expect, mock, test } from 'bun:test'
import { cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { ClusterSwitcherView } from './ClusterSwitcher'
import type { Cluster } from '../../types/cluster'

afterEach(() => {
  cleanup()
})

const agent = createAgent()

const clusters: Cluster[] = [
  {
    id: 'local-dev',
    name: 'Local Dev',
    platform: 'generic',
    color: 'blue',
    brokers: ['localhost:9092'],
    auth: { mechanism: 'none' },
    tls: { enabled: false },
  },
  {
    id: 'prod-msk',
    name: 'Prod MSK',
    platform: 'aws',
    color: 'amber',
    brokers: ['b-1.prod.kafka.us-east-1.amazonaws.com:9098'],
    auth: { mechanism: 'aws_iam' },
    tls: { enabled: true },
  },
]

describe('ClusterSwitcherView', () => {
  test('opens popover command menu and selects a cluster via agent', async () => {
    const onSelect = mock(() => {})

    render(
      <ClusterSwitcherView
        clusters={clusters}
        activeClusterId="local-dev"
        onSelect={onSelect}
      />,
    )

    const openStep = await agent.act({
      steps: [{ ref: 'Switch cluster (Local Dev)', action: 'press' }],
    })
    expect(openStep.ok, openStep.error?.message).toBe(true)

    await screen.findByPlaceholderText('Search clusters…')

    const pickStep = await agent.act({
      steps: [{ ref: 'Search clusters', action: 'run', args: ['Prod MSK'] }],
    })
    expect(pickStep.ok, pickStep.error?.message).toBe(true)
    expect(onSelect).toHaveBeenCalledWith('prod-msk')
  })
})
