import '../../../test/dom'
import { afterEach, describe, expect, test } from 'bun:test'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from '@tanstack/react-router'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { GroupLayout } from './consumer-groups/$groupId/__layout'
import { TopicLayout } from './topics/$topicName/__layout'

afterEach(() => {
  cleanup()
})

function buildLayoutRouter(initialPath: string) {
  const rootRoute = createRootRoute({ component: Outlet })
  const clusterRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: '/clusters/$clusterId',
    component: Outlet,
  })
  const groupRoute = createRoute({
    getParentRoute: () => clusterRoute,
    path: '/consumer-groups/$groupId',
    component: GroupLayout,
  })
  const groupMembers = createRoute({
    getParentRoute: () => groupRoute,
    path: '/members',
    component: () => <div>Members Content</div>,
  })
  const groupOffsets = createRoute({
    getParentRoute: () => groupRoute,
    path: '/offsets',
    component: () => <div>Offsets Content</div>,
  })
  const groupLag = createRoute({
    getParentRoute: () => groupRoute,
    path: '/lag',
    component: () => <div>Lag Content</div>,
  })

  const topicRoute = createRoute({
    getParentRoute: () => clusterRoute,
    path: '/topics/$topicName',
    component: TopicLayout,
  })
  const topicIndex = createRoute({
    getParentRoute: () => topicRoute,
    path: '/',
    component: () => <div>Topic Overview Content</div>,
  })
  const topicPartitions = createRoute({
    getParentRoute: () => topicRoute,
    path: '/partitions',
    component: () => <div>Topic Partitions Content</div>,
  })
  const topicConfig = createRoute({
    getParentRoute: () => topicRoute,
    path: '/config',
    component: () => <div>Topic Config Content</div>,
  })
  const topicMessages = createRoute({
    getParentRoute: () => topicRoute,
    path: '/messages',
    component: () => null,
  })
  const topicSearch = createRoute({
    getParentRoute: () => topicRoute,
    path: '/search',
    component: () => null,
  })

  const routeTree = rootRoute.addChildren([
    clusterRoute.addChildren([
      groupRoute.addChildren([groupMembers, groupOffsets, groupLag]),
      topicRoute.addChildren([
        topicIndex,
        topicPartitions,
        topicConfig,
        topicMessages,
        topicSearch,
      ]),
    ]),
  ])

  return createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [initialPath] }),
  })
}

describe('Layout section navigation and topic isolation', () => {
  test('GroupLayout renders real nav links with hrefs and no fake tabpanels', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, enabled: false } },
    })
    const router = buildLayoutRouter(
      '/clusters/prod-us/consumer-groups/orders-worker/offsets',
    )

    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )

    const nav = await screen.findByRole('navigation', {
      name: 'Consumer group sections',
    })
    expect(nav).toBeTruthy()
    expect(screen.queryAllByRole('tabpanel')).toHaveLength(0)

    const offsetsLink = screen.getByRole('link', { name: 'Offsets' })
    const membersLink = screen.getByRole('link', { name: 'Members' })
    const lagLink = screen.getByRole('link', { name: 'Lag' })

    expect(offsetsLink.getAttribute('href')).toBe(
      '/clusters/prod-us/consumer-groups/orders-worker/offsets',
    )
    expect(offsetsLink.getAttribute('aria-current')).toBe('page')
    expect(membersLink.getAttribute('href')).toBe(
      '/clusters/prod-us/consumer-groups/orders-worker/members',
    )
    expect(lagLink.getAttribute('href')).toBe(
      '/clusters/prod-us/consumer-groups/orders-worker/lag',
    )
  })

  test('TopicLayout renders real nav links and remounts message state when switching topics', async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, enabled: false } },
    })
    const router = buildLayoutRouter('/clusters/prod-us/topics/topic-a/messages')

    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    )

    await screen.findByRole('navigation', { name: 'Topic sections' })
    expect(screen.queryAllByRole('tabpanel')).toHaveLength(0)

    const overviewLink = screen.getByRole('link', { name: 'Overview' })
    const messagesLink = screen.getByRole('link', { name: 'Messages' })
    expect(overviewLink.getAttribute('aria-current')).toBeNull()
    expect(messagesLink.getAttribute('href')).toBe(
      '/clusters/prod-us/topics/topic-a/messages',
    )
    expect(messagesLink.getAttribute('aria-current')).toBe('page')

    // Toggle Live tail on topic-a, then navigate to topic-b; keyed TopicLayoutInner resets browser state.
    const user = userEvent.setup()
    const liveToggleA = screen.getByRole('button', { name: 'Live tail messages' })
    await user.click(liveToggleA)
    expect(liveToggleA.getAttribute('aria-pressed')).toBe('true')

    await router.navigate({
      to: '/clusters/$clusterId/topics/$topicName/messages',
      params: { clusterId: 'prod-us', topicName: 'topic-b' },
      search: { partition: undefined },
    })

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'topic-b' })).toBeTruthy()
      const liveToggleB = screen.getByRole('button', { name: 'Live tail messages' })
      expect(liveToggleB.getAttribute('aria-pressed')).toBe('false')
    })
  })
})
