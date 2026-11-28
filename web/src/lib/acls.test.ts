import { describe, expect, test } from 'bun:test'
import {
  bindingAppliesTo,
  consumerBindings,
  iamPresets,
  mskResourceArns,
  normalizePrincipal,
  parseResourceRef,
  producerBindings,
  RESOURCE_OPERATIONS,
} from './acls'
import type { AclBinding } from '../types/acl'

const ops = (bs: AclBinding[]) => bs.map((b) => `${b.resource_type}:${b.resource_name}:${b.operation}`)

describe('presets', () => {
  test('producer expands to write on the topic', () => {
    const bs = producerBindings({ principal: 'alice', topic: 'orders', pattern: 'literal' })
    expect(ops(bs)).toEqual(['topic:orders:write'])
    for (const b of bs) {
      expect(b.principal).toBe('User:alice')
      expect(b.host).toBe('*')
      expect(b.permission).toBe('allow')
      expect(b.pattern_type).toBe('literal')
    }
  })

  test('transactional producer adds the transactional id', () => {
    const bs = producerBindings({ principal: 'User:alice', topic: 'orders', pattern: 'prefixed', transactionalId: 'tx-' })
    expect(ops(bs)).toEqual(['topic:orders:write', 'transactional_id:tx-:write'])
    expect(bs.every((b) => b.pattern_type === 'prefixed')).toBe(true)
  })

  test('consumer expands to topic read and group read', () => {
    const bs = consumerBindings({ principal: 'bob', topic: 'payments', group: 'audit', pattern: 'literal', host: '10.0.0.1' })
    expect(ops(bs)).toEqual(['topic:payments:read', 'group:audit:read'])
    expect(bs.every((b) => b.host === '10.0.0.1')).toBe(true)
  })
})

describe('RESOURCE_OPERATIONS', () => {
  test('offers only operations that apply to the resource type', () => {
    expect(RESOURCE_OPERATIONS.cluster).not.toContain('read')
    expect(RESOURCE_OPERATIONS.group).not.toContain('write')
    expect(RESOURCE_OPERATIONS.transactional_id).toEqual(['write', 'describe', 'all'])
  })
})

describe('normalizePrincipal', () => {
  test('adds User: only when no type is given', () => {
    expect(normalizePrincipal(' alice ')).toBe('User:alice')
    expect(normalizePrincipal('Group:ops')).toBe('Group:ops')
    expect(normalizePrincipal('')).toBe('')
  })
})

describe('resource filter', () => {
  const b = (resource_name: string, pattern_type: string, resource_type = 'topic'): AclBinding => ({
    principal: 'User:a', host: '*', operation: 'read', permission: 'allow',
    resource_type, resource_name, pattern_type,
  })
  const orders = parseResourceRef('topic:orders')!

  test('parses refs and rejects malformed ones', () => {
    expect(orders).toEqual({ type: 'topic', name: 'orders' })
    expect(parseResourceRef('topic:a:b')).toEqual({ type: 'topic', name: 'a:b' })
    expect(parseResourceRef('orders')).toBeNull()
    expect(parseResourceRef('topic:')).toBeNull()
    expect(parseResourceRef(undefined)).toBeNull()
  })

  test('matches literal, wildcard and prefixed bindings', () => {
    expect(bindingAppliesTo(b('orders', 'literal'), orders)).toBe(true)
    expect(bindingAppliesTo(b('*', 'literal'), orders)).toBe(true)
    expect(bindingAppliesTo(b('ord', 'prefixed'), orders)).toBe(true)
    expect(bindingAppliesTo(b('orders-v2', 'literal'), orders)).toBe(false)
    expect(bindingAppliesTo(b('pay', 'prefixed'), orders)).toBe(false)
    expect(bindingAppliesTo(b('orders', 'literal', 'group'), orders)).toBe(false)
  })
})

describe('iamPresets', () => {
  test('each preset grants its actions on the matching resources', () => {
    const arn = mskResourceArns()
    const pairs = (label: string) =>
      iamPresets().find((p) => p.label === label)!.statements.map((s) => [s.actions, s.resource])
    expect(pairs('Producer')).toEqual([
      [['kafka-cluster:Connect', 'kafka-cluster:WriteDataIdempotently'], arn.cluster],
      [['kafka-cluster:DescribeTopic', 'kafka-cluster:WriteData'], arn.topic('<topic>')],
    ])
    expect(pairs('Transactional producer')).toEqual([
      [['kafka-cluster:Connect'], arn.cluster],
      [['kafka-cluster:DescribeTopic', 'kafka-cluster:WriteData'], arn.topic('<topic>')],
      [['kafka-cluster:DescribeTransactionalId', 'kafka-cluster:AlterTransactionalId'], arn.transactionalId('<transactional-id>')],
    ])
    expect(pairs('Consumer')).toEqual([
      [['kafka-cluster:Connect'], arn.cluster],
      [['kafka-cluster:DescribeTopic', 'kafka-cluster:ReadData'], arn.topic('<topic>')],
      [['kafka-cluster:DescribeGroup', 'kafka-cluster:AlterGroup'], arn.group('<group>')],
    ])
  })
})

describe('mskResourceArns', () => {
  test('derives resource ARNs from the cluster ARN', () => {
    const arn = mskResourceArns({ clusterArn: 'arn:aws:kafka:us-east-1:123456789012:cluster/prod/abcd-1234-5', region: 'eu-west-1' })
    expect(arn.cluster).toBe('arn:aws:kafka:us-east-1:123456789012:cluster/prod/abcd-1234-5')
    expect(arn.topic('orders')).toBe('arn:aws:kafka:us-east-1:123456789012:topic/prod/abcd-1234-5/orders')
    expect(arn.group('g')).toBe('arn:aws:kafka:us-east-1:123456789012:group/prod/abcd-1234-5/g')
    expect(arn.transactionalId('t')).toBe('arn:aws:kafka:us-east-1:123456789012:transactional-id/prod/abcd-1234-5/t')
  })

  test('falls back to placeholders without an ARN', () => {
    const arn = mskResourceArns()
    expect(arn.topic('x')).toBe('arn:aws:kafka:<region>:<account>:topic/<cluster-name>/<cluster-uuid>/x')
  })

  test('fills in the known region and cluster name without an ARN', () => {
    const arn = mskResourceArns({ region: 'us-east-1', clusterName: 'prod' })
    expect(arn.cluster).toBe('arn:aws:kafka:us-east-1:<account>:cluster/prod/<cluster-uuid>')
    expect(arn.group('g')).toBe('arn:aws:kafka:us-east-1:<account>:group/prod/<cluster-uuid>/g')
  })
})
