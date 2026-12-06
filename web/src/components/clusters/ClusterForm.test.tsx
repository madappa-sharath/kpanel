import '#/test/dom'
import { afterEach, describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { ClusterForm } from './ClusterForm'
import type { Cluster } from '#/types/cluster'

afterEach(() => {
  cleanup()
})

const agent = createAgent()

function renderWithQuery(ui: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

const existingCluster: Cluster = {
  id: 'staging-kafka',
  name: 'Staging Kafka',
  platform: 'generic',
  color: 'blue',
  brokers: ['broker-1:9092', 'broker-2:9092'],
  auth: { mechanism: 'sasl_plain', credentialUsername: 'alice' },
  tls: { enabled: false },
}

describe('ClusterForm', () => {
  test('walks add wizard using ui-sdk RadioGroup, Input, Switch, Select, and PasswordInput', async () => {
    renderWithQuery(<ClusterForm onSuccess={() => {}} onCancel={() => {}} />)

    const step1 = await agent.act({
      steps: [
        { ref: 'Cluster platform', action: 'setValue', args: ['Generic Kafka'] },
        { ref: 'Next', action: 'press' },
      ],
    })
    expect(step1.ok, step1.error?.message).toBe(true)

    const step2 = await agent.act({
      steps: [
        { ref: 'Name', action: 'setValue', args: ['dev-cluster'] },
        { ref: 'Broker addresses', action: 'setValue', args: ['localhost:9092'] },
        { ref: 'Enable TLS', action: 'setChecked', args: [true] },
        { ref: 'Next', action: 'press' },
      ],
    })
    expect(step2.ok, step2.error?.message).toBe(true)

    const authStep = await agent.act({
      steps: [
        { ref: 'Auth mechanism', action: 'setValue', args: ['SASL PLAIN'] },
        { ref: 'Username', action: 'setValue', args: ['alice'] },
        { ref: 'Password', action: 'setValue', args: ['secret-pass'] },
      ],
    })
    expect(authStep.ok, authStep.error?.message).toBe(true)
    expect(screen.getByRole('button', { name: 'Show password' })).toBeTruthy()
  })

  test('exposes all named controls in edit mode without unnamed elements', async () => {
    renderWithQuery(
      <ClusterForm
        cluster={existingCluster}
        onSuccess={() => {}}
        onCancel={() => {}}
      />,
    )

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
  })

  test('offers to remove a stored client certificate in edit mode', async () => {
    renderWithQuery(
      <ClusterForm
        cluster={{
          ...existingCluster,
          tls: { enabled: true, clientCertPath: '/x/staging-kafka-client.pem', clientKeyRef: 'k' },
        }}
        onSuccess={() => {}}
        onCancel={() => {}}
      />,
    )

    const result = await agent.act({
      steps: [{ ref: 'Remove client certificate', action: 'press' }],
    })
    expect(result.ok, result.error?.message).toBe(true)
    expect(screen.getByText(/will be removed when you save/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Keep client certificate' })).toBeTruthy()
  })

  test('redacts a pasted client private key from agent snapshots', async () => {
    renderWithQuery(
      <ClusterForm
        cluster={{ ...existingCluster, tls: { enabled: true } }}
        onSuccess={() => {}}
        onCancel={() => {}}
      />,
    )
    const key = '-----BEGIN PRIVATE KEY-----\nc2VjcmV0LWtleS1ieXRlcw==\n-----END PRIVATE KEY-----'

    const result = await agent.act({
      steps: [
        { ref: 'Paste Client private key PEM', action: 'press' },
        { ref: 'Client private key', action: 'setValue', args: [key] },
      ],
    })
    expect(result.ok, result.error?.message).toBe(true)
    const snapshot = JSON.stringify(agent.snapshot())
    expect(snapshot).not.toContain('c2VjcmV0LWtleS1ieXRlcw')
    expect(snapshot).toContain('[redacted]')
  })
})
