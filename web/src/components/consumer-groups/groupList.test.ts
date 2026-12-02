import { describe, expect, test } from 'bun:test'
import type { ConsumerGroup } from '#/types/consumer'
import { filterGroups, summarizeGroups } from './groupList'

function group(overrides: Partial<ConsumerGroup> & { id: string }): ConsumerGroup {
  return {
    state: 'Stable',
    members: 1,
    topics: [],
    total_lag: 0,
    coordinator_id: 1,
    protocol_type: 'consumer',
    ...overrides,
  }
}

const ids = (groups: ConsumerGroup[]) => groups.map((g) => g.id)
const noFilters = { search: '', stateFilter: '', laggingOnly: false, sortBy: 'group-id' as const }

describe('filterGroups', () => {
  const groups = [
    group({ id: 'billing', state: 'PreparingRebalance', total_lag: 5 }),
    group({ id: 'audit', topics: ['orders'], total_lag: 0 }),
    group({ id: 'emails', state: 'CompletingRebalance', total_lag: 20 }),
  ]

  test('the Rebalancing filter covers both rebalance phases', () => {
    expect(ids(filterGroups(groups, { ...noFilters, stateFilter: 'Rebalancing' }))).toEqual([
      'billing',
      'emails',
    ])
  })

  test('matches subscribed topics and drops groups without lag', () => {
    expect(ids(filterGroups(groups, { ...noFilters, search: 'ORDERS' }))).toEqual(['audit'])
    expect(ids(filterGroups(groups, { ...noFilters, laggingOnly: true }))).toEqual(['billing', 'emails'])
  })

  test('sorts by lag with id as the tiebreak', () => {
    expect(ids(filterGroups(groups, { ...noFilters, sortBy: 'lag-desc' }))).toEqual([
      'emails',
      'billing',
      'audit',
    ])
  })
})

test('summarizeGroups counts states and lag', () => {
  const summary = summarizeGroups([
    group({ id: 'a', total_lag: 3, members: 2 }),
    group({ id: 'b', state: 'Dead' }),
    group({ id: 'c', state: 'Empty', members: 0 }),
  ])
  expect(summary).toMatchObject({
    total: 3,
    totalLag: 3,
    totalMembers: 3,
    lagging: 1,
    stable: 1,
    dead: 1,
    empty: 1,
    stablePct: 33,
  })
})
