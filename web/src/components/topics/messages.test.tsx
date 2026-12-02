import { afterEach, describe, expect, it, mock } from 'bun:test'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createAgent } from '@ui-sdk/core/agent'
import { MessageBrowser } from './MessageBrowser'
import { MessageSearch } from './MessageSearch'
import type { Message, SearchResponse } from '#/types/topic'

afterEach(() => {
  cleanup()
})

const MESSAGES: Message[] = [
  {
    partition: 0,
    offset: 101,
    timestamp: '2026-11-30T12:00:00.000Z',
    key: 'order-101',
    value: JSON.stringify({ orderId: 101, status: 'paid', amount: 42.5 }),
    headers: { 'x-trace-id': 'abc-123', source: 'checkout' },
    size: 84,
  },
  {
    partition: 1,
    offset: 205,
    timestamp: '2026-11-30T12:01:00.000Z',
    key: 'order-205',
    value: JSON.stringify({ orderId: 205, status: 'pending', amount: 19 }),
    headers: {},
    size: 72,
  },
]

describe('MessageBrowser and MessageList', () => {
  it('renders inline payload previews, opens resizable inspector, switches views, and exposes named controls to agents', async () => {
    const user = userEvent.setup()
    const onFetch = mock(() => {})

    render(
      <MessageBrowser
        messages={MESSAGES}
        isLoading={false}
        partitions={[0, 1]}
        onFetch={onFetch}
      />,
    )

    const agent = createAgent()
    const initialSnap = agent.snapshot()
    const unnamed = initialSnap.filter(
      (n) =>
        n.component !== 'more' &&
        n.component !== 'closed' &&
        !n.label?.trim(),
    )
    expect(unnamed).toEqual([])

    expect(screen.getByText(/"orderId":101/)).toBeTruthy()

    const firstRow = screen.getByRole('option', { name: /order-101/i })
    await user.click(firstRow)

    expect(screen.getByText(/Offset 101/)).toBeTruthy()
    expect(screen.getByRole('separator', { name: 'Resize message inspector' })).toBeTruthy()

    await user.click(screen.getByRole('radio', { name: 'Headers (2)' }))
    expect(screen.getByText('x-trace-id')).toBeTruthy()
    expect(screen.getByText('abc-123')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Next message' }))
    expect(screen.getByText(/Offset 205/)).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Close message inspector' }))
    expect(screen.queryByRole('separator', { name: 'Resize message inspector' })).toBeNull()
  })

  it('keeps keyboard focus on the list when a row opens and closes the inspector', async () => {
    const user = userEvent.setup()

    render(
      <MessageBrowser messages={MESSAGES} isLoading={false} partitions={[0, 1]} onFetch={() => {}} />,
    )

    const firstRow = screen.getByRole('option', { name: /order-101/i })
    await user.click(firstRow)
    expect(document.activeElement).toBe(screen.getByRole('option', { name: /order-101/i }))

    await user.keyboard('{ArrowDown}')
    expect(screen.getByText(/Offset 205/)).toBeTruthy()

    await user.keyboard('{Escape}')
    expect(screen.queryByRole('separator', { name: 'Resize message inspector' })).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('option', { name: /order-205/i }))
  })

  it('toggles Live tail with keyboard/click and fetches messages', async () => {
    const user = userEvent.setup()
    const onFetch = mock(() => {})

    render(
      <MessageBrowser
        messages={[]}
        isLoading={false}
        partitions={[0, 1]}
        onFetch={onFetch}
      />,
    )

    await user.click(screen.getByRole('button', { name: /Fetch latest 20 messages/i }))
    expect(onFetch).toHaveBeenCalledTimes(1)

    const liveToggle = screen.getByRole('button', { name: 'Live tail messages' })
    expect(liveToggle.getAttribute('aria-pressed')).toBe('false')
    await user.click(liveToggle)
    expect(liveToggle.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('combobox', { name: 'Live tail interval' })).toBeTruthy()
  })

  it('updates partition selection when initialPartition prop changes', async () => {
    const onFetch = mock(() => {})
    const { rerender } = render(
      <MessageBrowser
        messages={[]}
        isLoading={false}
        partitions={[0, 1, 2]}
        initialPartition={undefined}
        onFetch={onFetch}
      />,
    )

    rerender(
      <MessageBrowser
        messages={[]}
        isLoading={false}
        partitions={[0, 1, 2]}
        initialPartition={2}
        onFetch={onFetch}
      />,
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: /Fetch latest 20 messages/i }))
    expect(onFetch).toHaveBeenCalledWith({ limit: 20, partition: 2 })
  })
})

describe('MessageSearch', () => {
  it('runs a search query and inserts examples from the syntax guide popover', async () => {
    const user = userEvent.setup()
    const onSearch = mock(async (): Promise<SearchResponse> => ({
      messages: [MESSAGES[0]],
      scanned: 250,
      matched: 1,
      searchable: 250,
      truncated: false,
      limit_reached: false,
      timed_out: false,
      duration_ms: 42,
    }))

    render(<MessageSearch partitions={[0, 1]} onSearch={onSearch} />)

    await user.click(screen.getByRole('button', { name: 'Query syntax guide' }))
    await user.click(screen.getByRole('button', { name: 'status != "done"' }))

    const searchInput = screen.getByRole('searchbox', {
      name: 'Search topic messages',
    }) as HTMLInputElement
    expect(searchInput.value).toBe('status != "done"')

    await user.click(screen.getByRole('button', { name: 'Search' }))
    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledTimes(1)
    })
    expect(screen.getByText(/order-101/)).toBeTruthy()
  })
})
