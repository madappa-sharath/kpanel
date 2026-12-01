import { createTestRouter } from '../../../../test/dom'
import { afterEach, describe, expect, mock, test } from 'bun:test'
import { useState } from 'react'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createAgent } from '@ui-sdk/react/agent'
import { TopicsView } from './index'
import { TopicPartitionsView } from './$topicName/partitions'
import { TopicConfigView } from './$topicName/config'
import { DeleteTopicDialogView } from '../../../../components/topics/DeleteTopicModal'
import type { TopicListState } from '../../../../stores/appStore'
import type { Topic, TopicDetail } from '../../../../types/topic'

afterEach(() => {
  cleanup()
})

let approveConfirm = false
const agent = createAgent({
  allow: (step) => !step.confirm || approveConfirm,
})

const sampleTopics: Topic[] = [
  ...Array.from({ length: 16 }, (_, i) => ({
    name: `orders-v${String(i + 1).padStart(2, '0')}`,
    partitions: i === 0 ? 12 : 3,
    replication_factor: 3,
    internal: false,
    message_count: i === 0 ? 150_000 : (i + 1) * 500,
    log_size_bytes: i === 0 ? 50_000_000 : (i + 1) * 250_000,
    leader_log_size_bytes: i === 0 ? 16_000_000 : (i + 1) * 80_000,
    replica_overhead_bytes: i === 0 ? 34_000_000 : (i + 1) * 170_000,
    under_replicated_partitions: i === 1 ? 2 : 0,
    isr_health: (i === 1 ? 'degraded' : 'healthy') as 'healthy' | 'degraded',
  })),
  {
    name: '__consumer_offsets',
    partitions: 50,
    replication_factor: 3,
    internal: true,
    message_count: 1000,
    log_size_bytes: 1_000_000,
    leader_log_size_bytes: 333_333,
    replica_overhead_bytes: 666_667,
    under_replicated_partitions: 0,
    isr_health: 'healthy',
  },
  {
    name: '__transaction_state',
    partitions: 50,
    replication_factor: 3,
    internal: true,
    message_count: 50,
    log_size_bytes: 100_000,
    leader_log_size_bytes: 33_333,
    replica_overhead_bytes: 66_667,
    under_replicated_partitions: 0,
    isr_health: 'healthy',
  },
]

const sampleTopicDetail: TopicDetail = {
  name: 'orders-v01',
  log_size_bytes: 12_000_000,
  leader_log_size_bytes: 4_000_000,
  replica_overhead_bytes: 8_000_000,
  log_size_available: true,
  partitions: [
    {
      partition: 0,
      leader: 1,
      replicas: [1, 2, 3],
      isr: [1, 2, 3],
      log_start_offset: 0,
      high_watermark: 5000,
    },
    {
      partition: 1,
      leader: 2,
      replicas: [2, 3, 1],
      isr: [2, 3],
      log_start_offset: 0,
      high_watermark: 500,
    },
    {
      partition: 2,
      leader: 3,
      replicas: [3, 1, 2],
      isr: [3, 1, 2],
      log_start_offset: 0,
      high_watermark: 600,
    },
  ],
  config: {
    'retention.ms': { value: '86400000', source: 'dynamic' },
    'cleanup.policy': { value: 'delete', source: 'default' },
    'min.insync.replicas': { value: '2', source: 'static' },
  },
}

function StatefulTopicsHarness() {
  const [listState, setListState] = useState<TopicListState>({
    search: '',
    showInternal: false,
    sortKey: 'name',
    sortDir: 'asc',
    page: 1,
  })
  return (
    <TopicsView
      clusterId="prod-us"
      topics={sampleTopics}
      listState={listState}
      onPatchState={(patch) =>
        setListState((prev) => ({ ...prev, ...patch }))
      }
    />
  )
}

describe('TopicsView', () => {
  test('agent discovers every control and filters, sorts, and toggles internal topics', async () => {
    const { Provider } = createTestRouter(() => <StatefulTopicsHarness />)
    render(<Provider />)
    await screen.findByText('Topics')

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
      'Filter topics by health',
      'Show internal (2)',
      'Sort topics',
      'Search topics',
      'Topics pagination',
      'Jump to topic page',
    ]) {
      expect(labels, `${expectedLabel} missing from snapshot`).toContain(
        expectedLabel,
      )
    }

    expect(screen.queryByText('__consumer_offsets')).toBeNull()

    const degradedStep = await agent.act({
      steps: [
        {
          ref: 'Filter topics by health',
          action: 'setValue',
          args: ['Degraded (1)'],
        },
      ],
    })
    expect(degradedStep.ok, degradedStep.error?.message).toBe(true)
    expect(screen.getByText('orders-v02')).toBeTruthy()
    expect(screen.queryByText('orders-v01')).toBeNull()

    const internalSearch = await agent.act({
      steps: [
        {
          ref: 'Filter topics by health',
          action: 'setValue',
          args: ['All (16)'],
        },
        { ref: 'Show internal (2)', action: 'setChecked', args: [true] },
        { ref: 'Search topics', action: 'setValue', args: ['__consumer'] },
      ],
    })
    expect(internalSearch.ok, internalSearch.error?.message).toBe(true)
    expect(screen.getByText('__consumer_offsets')).toBeTruthy()
  })

  test('keyboard Space toggles Show internal switch', async () => {
    const user = userEvent.setup()
    const { Provider } = createTestRouter(() => <StatefulTopicsHarness />)
    render(<Provider />)

    const toggle = await screen.findByRole('switch', {
      name: 'Show internal (2)',
    })
    expect(toggle.getAttribute('aria-checked')).toBe('false')
    toggle.focus()
    await user.keyboard(' ')
    expect(toggle.getAttribute('aria-checked')).toBe('true')
  })
})

describe('TopicPartitionsView', () => {
  test('agent filters partitions by issues and broker ID', async () => {
    const { Provider } = createTestRouter(() => (
      <TopicPartitionsView
        clusterId="prod-us"
        topicName="orders-v01"
        topic={sampleTopicDetail}
      />
    ))
    render(<Provider />)
    await screen.findByText('#0')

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

    const filterIssues = await agent.act({
      steps: [
        { ref: 'Filter partitions', action: 'setValue', args: ['Issues (1)'] },
      ],
    })
    expect(filterIssues.ok, filterIssues.error?.message).toBe(true)
    expect(screen.getByText('#1')).toBeTruthy()
    expect(screen.queryByText('#0')).toBeNull()
  })
})

describe('TopicConfigView', () => {
  test('toggles Hide defaults with Space and gates config save behind data-agent-confirm', async () => {
    const user = userEvent.setup()
    const onSaveConfig = mock(async () => {})
    render(
      <TopicConfigView
        topicName="orders-v01"
        topic={sampleTopicDetail}
        writeModeEnabled
        onSaveConfig={onSaveConfig}
      />,
    )

    expect(screen.queryByText('cleanup.policy')).toBeNull()
    const hideSwitch = screen.getByRole('switch', { name: 'Hide defaults' })
    expect(hideSwitch.getAttribute('aria-checked')).toBe('true')
    hideSwitch.focus()
    await user.keyboard(' ')
    expect(hideSwitch.getAttribute('aria-checked')).toBe('false')
    expect(screen.getByText('cleanup.policy')).toBeTruthy()

    const openEdit = await agent.act({
      steps: [
        { ref: 'Edit retention.ms', action: 'press' },
        {
          ref: 'New value for retention.ms',
          action: 'setValue',
          args: ['172800000'],
        },
      ],
    })
    expect(openEdit.ok, openEdit.error?.message).toBe(true)

    approveConfirm = false
    const denied = await agent.act({
      steps: [{ ref: 'Save config', action: 'press' }],
    })
    expect(denied.ok).toBe(false)
    expect(onSaveConfig).toHaveBeenCalledTimes(0)

    approveConfirm = true
    const approved = await agent.act({
      steps: [{ ref: 'Save config', action: 'press' }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(onSaveConfig).toHaveBeenCalledWith('retention.ms', '172800000')
  })
})

describe('TopicConfigView keyboard save', () => {
  test('Enter saves through the Save config button once and closes the editor', async () => {
    const user = userEvent.setup()
    const onSaveConfig = mock(async () => {})
    render(
      <TopicConfigView
        topicName="orders-v01"
        topic={sampleTopicDetail}
        writeModeEnabled
        onSaveConfig={onSaveConfig}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Edit retention.ms' }))
    const input = screen.getByRole('textbox', {
      name: 'New value for retention.ms',
    })
    await user.clear(input)
    await user.type(input, '3600000{Enter}')

    await waitFor(() => {
      expect(onSaveConfig).toHaveBeenCalledTimes(1)
    })
    expect(onSaveConfig).toHaveBeenCalledWith('retention.ms', '3600000')
    await waitFor(() => {
      expect(
        screen.queryByRole('textbox', { name: 'New value for retention.ms' }),
      ).toBeNull()
    })
  })

  test('hides edit controls in read-only mode', () => {
    render(
      <TopicConfigView
        topicName="orders-v01"
        topic={sampleTopicDetail}
        writeModeEnabled={false}
        onSaveConfig={async () => {}}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Edit retention.ms' })).toBeNull()
  })
})

describe('DeleteTopicDialogView', () => {
  test('gates Delete forever behind data-agent-confirm and supports Cancel', async () => {
    const onClose = mock(() => {})
    const onConfirmDelete = mock(async () => {})

    render(
      <DeleteTopicDialogView
        open
        topicName="orders-v01"
        onConfirmDelete={onConfirmDelete}
        onClose={onClose}
      />,
    )

    await screen.findByText('Delete topic orders-v01?')

    const fillName = await agent.act({
      steps: [
        { ref: 'Confirm topic name', action: 'setValue', args: ['orders-v01'] },
      ],
    })
    expect(fillName.ok, fillName.error?.message).toBe(true)

    approveConfirm = false
    const denied = await agent.act({
      steps: [{ ref: 'Delete forever', action: 'press' }],
    })
    expect(denied.ok).toBe(false)
    expect(onConfirmDelete).toHaveBeenCalledTimes(0)

    approveConfirm = true
    const approved = await agent.act({
      steps: [{ ref: 'Delete forever', action: 'press' }],
    })
    expect(approved.ok, approved.error?.message).toBe(true)
    expect(onConfirmDelete).toHaveBeenCalledTimes(1)
  })

  test('Cancel deletion closes the alert dialog', async () => {
    const user = userEvent.setup()
    const onClose = mock(() => {})

    render(
      <DeleteTopicDialogView
        open
        topicName="orders-v01"
        onConfirmDelete={async () => {}}
        onClose={onClose}
      />,
    )

    const cancel = await screen.findByRole('button', {
      name: 'Cancel deletion',
    })
    await user.click(cancel)
    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1)
    })
  })
})
