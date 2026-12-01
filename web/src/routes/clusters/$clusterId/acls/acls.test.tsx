import { createTestRouter } from '../../../../test/dom'
import { afterEach, describe, expect, mock, test } from 'bun:test'
import { cleanup, render, screen } from '@testing-library/react'
import { createAgent } from '@ui-sdk/react/agent'
import { AclsView } from './index'
import { useAppStore } from '../../../../stores/appStore'
import type { AclBinding } from '../../../../types/acl'

afterEach(() => {
  cleanup()
  useAppStore.getState().setWriteModeEnabled(false)
})

let approveConfirm = false
const agent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const sampleAcls: AclBinding[] = [
  {
    principal: 'User:alice',
    host: '*',
    resource_type: 'topic',
    resource_name: 'orders',
    pattern_type: 'literal',
    operation: 'read',
    permission: 'allow',
  },
  {
    principal: 'User:bob',
    host: '10.0.0.5',
    resource_type: 'topic',
    resource_name: 'payments-',
    pattern_type: 'prefixed',
    operation: 'write',
    permission: 'deny',
  },
  {
    principal: 'User:alice',
    host: '*',
    resource_type: 'group',
    resource_name: 'orders-consumer',
    pattern_type: 'literal',
    operation: 'read',
    permission: 'allow',
  },
]

describe('AclsView', () => {
  test('filters bindings by permission and search with named controls', async () => {
    const { Provider } = createTestRouter(() => (
      <AclsView
        clusterId="prod-us"
        acls={sampleAcls}
        isLoading={false}
        iamManaged={false}
      />
    ))
    render(<Provider />)
    await screen.findByText('Access Control')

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

    const denyStep = await agent.act({
      steps: [
        {
          ref: 'Filter ACLs by permission',
          action: 'setValue',
          args: ['Deny (1)'],
        },
      ],
    })
    expect(denyStep.ok, denyStep.error?.message).toBe(true)
    expect(screen.getByText('User:bob')).toBeTruthy()
    expect(screen.queryByText('User:alice')).toBeNull()

    const searchStep = await agent.act({
      steps: [
        {
          ref: 'Filter ACLs by permission',
          action: 'setValue',
          args: ['All (3)'],
        },
        {
          ref: 'Search ACL bindings',
          action: 'setValue',
          args: ['orders-consumer'],
        },
      ],
    })
    expect(searchStep.ok, searchStep.error?.message).toBe(true)
    const groupLink = screen.getByRole('link', { name: 'orders-consumer' })
    expect(groupLink.getAttribute('href')).toBe(
      '/clusters/prod-us/consumer-groups/orders-consumer/offsets',
    )
    expect(screen.queryByText('payments-')).toBeNull()
  })

  test('gates Enable writes behind data-agent-confirm', async () => {
    const onEnableWriteMode = mock(() => {})
    const { Provider } = createTestRouter(() => (
      <AclsView
        clusterId="prod-us"
        acls={sampleAcls}
        isLoading={false}
        iamManaged={false}
        writeMode={false}
        onEnableWriteMode={onEnableWriteMode}
      />
    ))
    render(<Provider />)
    await screen.findByText('Access Control')

    approveConfirm = false
    const denied = await agent.act({
      steps: [{ ref: 'Enable writes', action: 'press' }],
    })
    expect(denied.ok).toBe(false)
    expect(onEnableWriteMode).toHaveBeenCalledTimes(0)

    approveConfirm = true
    const approved = await agent.act({
      steps: [{ ref: 'Enable writes', action: 'press' }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(onEnableWriteMode).toHaveBeenCalledTimes(1)
  })

  test('gates ACL deletion behind alert-dialog and data-agent-confirm', async () => {
    useAppStore.getState().setWriteModeEnabled(true)
    const onDeleteBinding = mock(async () => {})

    const { Provider } = createTestRouter(() => (
      <AclsView
        clusterId="prod-us"
        acls={sampleAcls}
        isLoading={false}
        iamManaged={false}
        writeMode
        onDeleteBinding={onDeleteBinding}
      />
    ))
    render(<Provider />)
    await screen.findByText('User:bob')

    const openConfirm = await agent.act({
      steps: [
        {
          ref: 'Delete ACL Deny User:bob Write on topic names starting with "payments-" from 10.0.0.5',
          action: 'press',
        },
      ],
    })
    expect(openConfirm.ok, openConfirm.error?.message).toBe(true)
    await screen.findByText('Delete ACL binding')

    approveConfirm = false
    const denied = await agent.act({
      steps: [{ ref: 'Confirm delete', action: 'press' }],
    })
    expect(denied.ok).toBe(false)
    expect(onDeleteBinding).toHaveBeenCalledTimes(0)

    approveConfirm = true
    const approved = await agent.act({
      steps: [{ ref: 'Confirm delete', action: 'press' }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(onDeleteBinding).toHaveBeenCalledTimes(1)
  })
})
