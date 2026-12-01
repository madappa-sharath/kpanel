import '../../test/dom'
import { afterEach, describe, expect, mock, test } from 'bun:test'
import { useState } from 'react'
import { cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { SettingsView } from './index'
import type { Cluster } from '../../types/cluster'

afterEach(() => {
  cleanup()
})

let approveConfirm = false
const agent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const sampleClusters: Cluster[] = [
  {
    id: 'local-dev',
    name: 'Local Dev',
    platform: 'generic',
    brokers: ['localhost:9092'],
    auth: { mechanism: 'none' },
    tls: { enabled: false },
  },
  {
    id: 'prod-msk',
    name: 'Prod MSK',
    platform: 'aws',
    brokers: ['b-1.prod.kafka.us-east-1.amazonaws.com:9098'],
    auth: { mechanism: 'aws_iam' },
    tls: { enabled: true },
  },
]

describe('SettingsView', () => {
  test('exposes theme, write mode, and cluster delete confirmation to agent', async () => {
    const onDelete = mock(() => {})

    function Harness() {
      const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('dark')
      const [writeMode, setWriteMode] = useState(false)
      return (
        <SettingsView
          clusters={sampleClusters}
          isLoading={false}
          theme={theme}
          writeModeEnabled={writeMode}
          onThemeChange={setTheme}
          onWriteModeChange={setWriteMode}
          onConnect={() => {}}
          onEdit={() => {}}
          onDelete={onDelete}
        />
      )
    }

    render(<Harness />)
    await screen.findByText('Settings')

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

    approveConfirm = false
    const themeStep = await agent.act({
      steps: [{ ref: 'Theme preference', action: 'setValue', args: ['Light'] }],
    })
    expect(themeStep.ok, themeStep.error?.message).toBe(true)

    // Enabling write mode via agent must require confirmation.
    const writeDenied = await agent.act({
      steps: [{ ref: 'Enable write mode', action: 'setChecked', args: [true] }],
    })
    expect(writeDenied.ok).toBe(false)

    approveConfirm = true
    const writeApproved = await agent.act({
      steps: [{ ref: 'Enable write mode', action: 'setChecked', args: [true] }],
    })
    expect(writeApproved.ok, writeApproved.error?.message).toBe(true)

    // Disabling write mode (locking back to read-only) requires no confirmation.
    approveConfirm = false
    const writeDisable = await agent.act({
      steps: [{ ref: 'Enable write mode', action: 'setChecked', args: [false] }],
    })
    expect(writeDisable.ok, writeDisable.error?.message).toBe(true)

    const openDelete = await agent.act({
      steps: [{ ref: 'Delete Local Dev', action: 'press' }],
    })
    expect(openDelete.ok, openDelete.error?.message).toBe(true)
    await screen.findByText('Delete Local Dev?')

    approveConfirm = false
    const denied = await agent.act({
      steps: [{ ref: 'Delete cluster', action: 'press' }],
    })
    expect(denied.ok).toBe(false)
    expect(onDelete).toHaveBeenCalledTimes(0)

    approveConfirm = true
    const approved = await agent.act({
      steps: [{ ref: 'Delete cluster', action: 'press' }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(onDelete).toHaveBeenCalledTimes(1)
  })
})
