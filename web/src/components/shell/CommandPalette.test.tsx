import { createTestRouter } from '../../test/dom'
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createAgent } from '@ui-sdk/react/agent'
import { CommandPalette } from './CommandPalette'
import { useAppStore } from '../../stores/appStore'

let approveConfirm = false
const agent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

beforeEach(() => {
  approveConfirm = false
  useAppStore.getState().setWriteModeEnabled(false)
})

afterEach(() => {
  cleanup()
  useAppStore.getState().setWriteModeEnabled(false)
})

function renderPalette() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, enabled: false } },
  })
  const { Provider } = createTestRouter(() => (
    <CommandPalette clusterId="prod-us" />
  ))
  render(
    <QueryClientProvider client={queryClient}>
      <Provider />
    </QueryClientProvider>,
  )
}

async function openPalette() {
  const user = userEvent.setup()
  await user.click(
    await screen.findByRole('button', { name: 'Open command palette' }),
  )
  await screen.findByRole('dialog', { name: 'Command palette' })
  return user
}

describe('CommandPalette write-mode action', () => {
  test('marks enabling write mode for a person and toggles the store', async () => {
    renderPalette()
    const user = await openPalette()

    const enable = screen.getByRole('option', { name: /Enable Write mode/ })
    expect(enable.getAttribute('data-agent-confirm')).toContain(
      'Enables write mode',
    )

    await user.click(enable)
    await waitFor(() => {
      expect(useAppStore.getState().writeModeEnabled).toBe(true)
    })
    expect(window.sessionStorage.getItem('kpanel-write-mode')).toBe('enabled')

    await openPalette()
    const lock = screen.getByRole('option', {
      name: /Switch to Read-only mode/,
    })
    expect(lock.getAttribute('data-agent-confirm')).toBeNull()
    await user.click(lock)
    await waitFor(() => {
      expect(useAppStore.getState().writeModeEnabled).toBe(false)
    })
    expect(window.sessionStorage.getItem('kpanel-write-mode')).toBeNull()
  })

  test('agent cannot enable write mode from the palette without a person', async () => {
    renderPalette()
    await openPalette()

    const denied = await agent.act({
      steps: [
        {
          ref: 'Search topics, consumer groups, brokers, or commands',
          action: 'setValue',
          args: ['Enable Write mode'],
        },
      ],
    })
    expect(denied.ok).toBe(false)
    expect(denied.error?.message).toContain('Enables write mode')
    expect(useAppStore.getState().writeModeEnabled).toBe(false)
  })
})
