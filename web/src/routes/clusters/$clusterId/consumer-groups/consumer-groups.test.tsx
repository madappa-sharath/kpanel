import { createTestRouter } from '../../../../test/dom'
import { afterEach, describe, expect, mock, test } from 'bun:test'
import { useState } from 'react'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createAgent } from '@ui-sdk/react/agent'
import { ConsumerGroupsView } from './index'
import { GroupMembersView } from './$groupId/members'
import { GroupOffsetsView } from './$groupId/offsets'
import { ResetOffsetsDialogView } from '../../../../components/consumer-groups/ResetOffsetsModal'
import type { GroupListState } from '../../../../stores/appStore'
import type {
  ConsumerGroup,
  GroupDetail,
  ResetOffsetsRequest,
  ResetOffsetsResult,
} from '../../../../types/consumer'

afterEach(() => {
  cleanup()
})

let approveConfirm = false
const agent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const sampleGroups: ConsumerGroup[] = Array.from({ length: 18 }, (_, i) => ({
  id: `service-group-${String(i + 1).padStart(2, '0')}`,
  state:
    i === 0
      ? 'PreparingRebalance'
      : i === 1
        ? 'Dead'
        : i % 4 === 0
          ? 'Empty'
          : 'Stable',
  members: i % 4 === 0 || i === 1 ? 0 : (i % 5) + 1,
  topics: i % 2 === 0 ? ['orders', 'payments'] : ['events'],
  total_lag: i === 0 ? 25_000 : i === 2 ? 3_500 : i % 3 === 0 ? 0 : i * 120,
  coordinator_id: (i % 3) + 1,
  protocol_type: 'consumer',
}))

const sampleGroupDetail: GroupDetail = {
  id: 'billing-worker',
  state: 'Stable',
  protocol: 'cooperative-sticky',
  protocol_type: 'consumer',
  coordinator_id: 2,
  members: [
    {
      id: 'm-1',
      client_id: 'billing-pod-a',
      host: '/10.0.1.12',
      assignments: [{ topic: 'orders', partitions: [0, 1] }],
      member_lag: 4200,
    },
  ],
  offsets: [
    {
      topic: 'orders',
      partition: 0,
      committed_offset: 1000,
      log_end_offset: 5000,
      lag: 4000,
      member_id: 'm-1',
    },
    {
      topic: 'orders',
      partition: 1,
      committed_offset: 2000,
      log_end_offset: 2200,
      lag: 200,
      member_id: 'm-1',
    },
    {
      topic: 'payments',
      partition: 0,
      committed_offset: 500,
      log_end_offset: 500,
      lag: 0,
    },
  ],
}

function StatefulGroupsHarness() {
  const [listState, setListState] = useState<GroupListState>({
    search: '',
    stateFilter: '',
    sortBy: 'lag-desc',
    laggingOnly: false,
    page: 1,
  })
  return (
    <ConsumerGroupsView
      clusterId="prod-us"
      groups={sampleGroups}
      listState={listState}
      onPatchState={(patch) =>
        setListState((prev) => ({ ...prev, ...patch }))
      }
    />
  )
}

describe('ConsumerGroupsView', () => {
  test('agent discovers every control and filters, sorts, and paginates groups', async () => {
    const { Provider } = createTestRouter(() => <StatefulGroupsHarness />)
    render(<Provider />)
    await screen.findByText('Consumer Groups')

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
        `${entry.component} ${entry.ref} has no name`,
      ).toBeTruthy()
    }

    const labels = components.map((entry) => entry.label)
    for (const expectedLabel of [
      'Filter by group state',
      'Lagging only',
      'Sort consumer groups',
      'Search consumer groups',
      'Consumer groups pagination',
      'Jump to page',
    ]) {
      expect(labels, `${expectedLabel} missing from snapshot`).toContain(
        expectedLabel,
      )
    }

    const filterSteps = await agent.act({
      steps: [
        { ref: 'Lagging only', action: 'setChecked', args: [true] },
        { ref: 'Sort consumer groups', action: 'setValue', args: ['Group ID A–Z'] },
        { ref: 'Search consumer groups', action: 'setValue', args: ['service-group-01'] },
      ],
    })
    expect(filterSteps.ok, filterSteps.error?.message).toBe(true)
    expect(screen.getByText('service-group-01')).toBeTruthy()
    expect(screen.queryByText('service-group-02')).toBeNull()
  })

  test('keyboard Space toggles Lagging only switch', async () => {
    const user = userEvent.setup()
    const { Provider } = createTestRouter(() => <StatefulGroupsHarness />)
    render(<Provider />)

    const toggle = await screen.findByRole('switch', { name: 'Lagging only' })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    toggle.focus()
    await user.keyboard(' ')
    expect(toggle.getAttribute('aria-checked')).toBe('true')
  })
})

describe('GroupOffsetsView', () => {
  test('agent and keyboard control topic filter, switches, and offset accordion', async () => {
    const user = userEvent.setup()
    const { Provider } = createTestRouter(() => (
      <GroupOffsetsView clusterId="prod-us" group={sampleGroupDetail} />
    ))

    render(<Provider />)
    await screen.findByText('orders')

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
        `${entry.component} ${entry.ref} has no name`,
      ).toBeTruthy()
    }

    const sortSwitch = screen.getByRole('switch', { name: 'Sort by lag' })
    sortSwitch.focus()
    await user.keyboard(' ')
    expect(sortSwitch.getAttribute('aria-checked')).toBe('true')

    const laggingSwitch = screen.getByRole('switch', {
      name: 'Lagging partitions only',
    })
    laggingSwitch.focus()
    await user.keyboard(' ')
    expect(laggingSwitch.getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByText('payments')).toBeNull()

    const expandResult = await agent.act({
      steps: [{ ref: 'Expand all topics', action: 'press' }],
    })
    expect(expandResult.ok, expandResult.error?.message).toBe(true)
    expect(screen.getByText('#0')).toBeTruthy()
    expect(screen.getByText('#1')).toBeTruthy()
    expect(screen.getAllByText('billing-pod-a')).toHaveLength(2)
  })
})

describe('GroupMembersView', () => {
  test('agent discovers member search and filters active members', async () => {
    const { Provider } = createTestRouter(() => (
      <GroupMembersView clusterId="prod-us" group={sampleGroupDetail} />
    ))
    render(<Provider />)
    await screen.findByText('billing-pod-a')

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
        `${entry.component} ${entry.ref} has no name`,
      ).toBeTruthy()
    }

    const searchResult = await agent.act({
      steps: [
        { ref: 'Search group members', action: 'setValue', args: ['nonexistent'] },
      ],
    })
    expect(searchResult.ok, searchResult.error?.message).toBe(true)
    expect(screen.getByText('No matching members')).toBeTruthy()
  })
})

describe('ResetOffsetsDialogView', () => {
  test('gates destructive offset reset behind data-agent-confirm and supports Cancel', async () => {
    const onClose = mock(() => {})
    const submitted: ResetOffsetsRequest[] = []
    const onSubmitReset = mock(
      async (body: ResetOffsetsRequest): Promise<ResetOffsetsResult> => {
        submitted.push(body)
        return {
          active_members: 1,
          dry_run: body.dry_run,
          diff: [
            {
              topic: body.topic ?? 'orders',
              partition: 0,
              old_offset: 1000,
              new_offset: 5000,
              delta: 4000,
            },
          ],
        }
      },
    )

    render(
      <ResetOffsetsDialogView
        open
        groupId="billing-worker"
        group={sampleGroupDetail}
        onSubmitReset={onSubmitReset}
        onClose={onClose}
      />,
    )

    await screen.findByText(/Reset Offsets/)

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
        `${entry.component} ${entry.ref} has no name`,
      ).toBeTruthy()
    }

    const previewResult = await agent.act({
      steps: [
        { ref: 'Allow reset with active members', action: 'setChecked', args: [true] },
        { ref: 'Target topic', action: 'setValue', args: ['orders'] },
        { ref: 'Reset strategy', action: 'setValue', args: ['Earliest'] },
        { ref: 'Preview offset changes', action: 'press' },
      ],
    })
    expect(previewResult.ok, previewResult.error?.message).toBe(true)
    expect(submitted).toHaveLength(1)
    expect(submitted[0]?.dry_run).toBe(true)

    await waitFor(() => {
      expect(screen.getByText(/Apply reset to 1 partition/)).toBeTruthy()
    })

    approveConfirm = false
    const denied = await agent.act({
      steps: [{ ref: 'Apply reset to 1 partition', action: 'press' }],
    })
    expect(denied.ok).toBe(false)
    expect(submitted).toHaveLength(1)

    approveConfirm = true
    const approved = await agent.act({
      steps: [{ ref: 'Apply reset to 1 partition', action: 'press' }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(submitted).toHaveLength(2)
    expect(submitted[1]?.dry_run).toBe(false)

    await waitFor(() => {
      expect(screen.getByText('Offsets reset successfully')).toBeTruthy()
    })
  })

  test('Cancel reset button closes the dialog and resets form state', async () => {
    const user = userEvent.setup()
    const onClose = mock(() => {})

    const { rerender } = render(
      <ResetOffsetsDialogView
        open
        groupId="billing-worker"
        group={sampleGroupDetail}
        onSubmitReset={async () => ({ active_members: 0, dry_run: true, diff: [] })}
        onClose={onClose}
      />,
    )

    const forceCheck = await screen.findByRole('checkbox', {
      name: 'Allow reset with active members',
    })
    await user.click(forceCheck)
    expect(forceCheck.getAttribute('aria-checked')).toBe('true')

    const cancelButton = await screen.findByRole('button', {
      name: 'Cancel reset',
    })
    await user.click(cancelButton)
    expect(onClose).toHaveBeenCalledTimes(1)

    rerender(
      <ResetOffsetsDialogView
        open
        groupId="billing-worker"
        group={sampleGroupDetail}
        onSubmitReset={async () => ({ active_members: 0, dry_run: true, diff: [] })}
        onClose={onClose}
      />,
    )
    const reopenedForce = await screen.findByRole('checkbox', {
      name: 'Allow reset with active members',
    })
    expect(reopenedForce.getAttribute('aria-checked')).toBe('false')
  })

  test('disables Preview until timestamp/offset value is entered and catches rejected preview errors', async () => {
    const onSubmitReset = mock(async () => {
      throw new Error('broker rejected offset reset')
    })

    render(
      <ResetOffsetsDialogView
        open
        groupId="billing-worker"
        group={sampleGroupDetail}
        onSubmitReset={onSubmitReset}
        onClose={() => {}}
      />,
    )

    await screen.findByText(/Reset Offsets/)

    const configureStep = await agent.act({
      steps: [
        { ref: 'Allow reset with active members', action: 'setChecked', args: [true] },
        { ref: 'Target topic', action: 'setValue', args: ['orders'] },
        { ref: 'Reset strategy', action: 'setValue', args: ['Exact offset'] },
      ],
    })
    expect(configureStep.ok, configureStep.error?.message).toBe(true)

    const previewBtn = screen.getByRole('button', { name: 'Preview offset changes' })
    expect(previewBtn.hasAttribute('disabled')).toBe(true)

    const switchLatest = await agent.act({
      steps: [{ ref: 'Reset strategy', action: 'setValue', args: ['Latest'] }],
    })
    expect(switchLatest.ok, switchLatest.error?.message).toBe(true)
    expect(previewBtn.hasAttribute('disabled')).toBe(false)

    const user = userEvent.setup()
    await user.click(previewBtn)
    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain(
        'broker rejected offset reset',
      )
    })
  })
})
