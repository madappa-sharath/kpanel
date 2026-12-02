import { describe, expect, test } from 'bun:test'
import type { ClusterOverview } from '#/types/broker'
import { countAudit, evaluateRules, groupRules } from './configRules'

function overview(brokerCount: number, configs: Record<string, string>): ClusterOverview {
  return {
    clusterId: 'c',
    kafkaVersion: '3.7.0',
    controllerId: 1,
    brokerCount,
    brokers: [],
    totalPartitions: 0,
    underReplicated: 0,
    offlinePartitions: 0,
    topicCount: 0,
    consumerGroupCount: 0,
    configs: Object.fromEntries(
      Object.entries(configs).map(([key, value]) => [key, { value, source: 'static' as const }]),
    ),
  }
}

describe('evaluateRules', () => {
  test('a single-broker cluster gets notices instead of replication warnings', () => {
    const [rule] = evaluateRules(overview(1, { 'default.replication.factor': '1' }))
    expect(rule.status).toBe('info')
    expect(rule.recommendation).toBe('Single-broker cluster — not suitable for production')
  })

  test('only rules for reported keys are evaluated', () => {
    const rules = evaluateRules(overview(3, { 'min.insync.replicas': '1', 'log.retention.ms': '1000' }))
    expect(rules.map((r) => [r.kafkaKey, r.status])).toEqual([
      ['min.insync.replicas', 'warning'],
      ['log.retention.ms', null],
    ])
  })
})

test('groupRules filters, then orders warnings first within each category', () => {
  const rules = evaluateRules(
    overview(3, {
      'unclean.leader.election.enable': 'false',
      'min.insync.replicas': '1',
      'auto.create.topics.enable': 'true',
      'log.retention.hours': '168',
    }),
  )
  expect(countAudit(rules)).toMatchObject({ total: 4, warning: 2, good: 1, custom: 4 })

  const sections = groupRules(rules, 'all', '')
  expect(sections.map((s) => [s.category, s.rules.map((r) => r.kafkaKey)])).toEqual([
    ['Reliability', ['min.insync.replicas', 'unclean.leader.election.enable']],
    ['Retention', ['log.retention.hours']],
    ['Governance', ['auto.create.topics.enable']],
  ])
  expect(groupRules(rules, 'warning', 'auto').map((s) => s.category)).toEqual(['Governance'])
})
