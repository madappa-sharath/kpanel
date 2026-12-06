import { describe, expect, test } from 'bun:test'
import { csvField, exportFileName, serializeMessages } from './exportMessages'
import type { Message } from '#/types/topic'

const text: Message = {
  partition: 0,
  offset: 7,
  timestamp: '2026-11-30T12:00:00.000Z',
  key: 'order,7',
  value: '{"note":"say \\"hi\\"\nbye"}',
  headers: { trace: 'a"b' },
  size: 42,
}

const binary: Message = {
  partition: 1,
  offset: 8,
  timestamp: '2026-11-30T12:01:00.000Z',
  key: null,
  value: 'AAEC/w==',
  value_encoding: 'base64',
  headers: {},
  size: 4,
}

describe('csvField', () => {
  test('leaves plain fields bare', () => {
    expect(csvField('abc')).toBe('abc')
  })
  test('quotes commas, quotes and line breaks', () => {
    expect(csvField('a,b')).toBe('"a,b"')
    expect(csvField('say "hi"')).toBe('"say ""hi"""')
    expect(csvField('a\nb')).toBe('"a\nb"')
    expect(csvField('a\rb')).toBe('"a\rb"')
  })
})

describe('serializeMessages', () => {
  test('ndjson writes one object per line with the API fields', () => {
    const out = serializeMessages([text, binary], 'ndjson')
    const lines = out.trimEnd().split('\n')
    expect(lines).toHaveLength(2)
    expect(JSON.parse(lines[0])).toEqual({
      partition: 0,
      offset: 7,
      timestamp: text.timestamp,
      key: 'order,7',
      value: text.value,
      headers: { trace: 'a"b' },
      size: 42,
    })
    expect(JSON.parse(lines[1])).toMatchObject({ key: null, value: 'AAEC/w==', value_encoding: 'base64' })
    expect(JSON.parse(lines[1])).not.toHaveProperty('key_encoding')
  })

  test('json writes an array of the same objects', () => {
    const parsed = JSON.parse(serializeMessages([text, binary], 'json'))
    expect(parsed).toEqual(
      serializeMessages([text, binary], 'ndjson')
        .trimEnd()
        .split('\n')
        .map((l) => JSON.parse(l)),
    )
  })

  test('csv quotes fields and writes headers as a JSON string', () => {
    const out = serializeMessages([text], 'csv')
    expect(out).toBe(
      'partition,offset,timestamp,key,value,headers\r\n' +
        `0,7,${text.timestamp},"order,7","{""note"":""say \\""hi\\""\nbye""}","{""trace"":""a\\""b""}"\r\n`,
    )
  })

  test('csv adds encoding columns when any field is base64', () => {
    const out = serializeMessages([text, binary], 'csv')
    const [header, , row] = out.split('\r\n')
    expect(header).toBe('partition,offset,timestamp,key,value,headers,key_encoding,value_encoding')
    expect(row).toBe(`1,8,${binary.timestamp},,AAEC/w==,{},,base64`)
  })
})

describe('base64 keys', () => {
  const binaryKey: Message = {
    partition: 2,
    offset: 9,
    timestamp: '2026-11-30T12:02:00.000Z',
    key: '3q2+7w==',
    key_encoding: 'base64',
    value: 'plain',
    headers: {},
    size: 9,
  }

  test('json and ndjson keep key_encoding', () => {
    expect(JSON.parse(serializeMessages([binaryKey], 'ndjson'))).toMatchObject({
      key: '3q2+7w==',
      key_encoding: 'base64',
    })
    expect(JSON.parse(serializeMessages([binaryKey], 'json'))[0]).toMatchObject({
      key: '3q2+7w==',
      key_encoding: 'base64',
    })
    expect(JSON.parse(serializeMessages([binaryKey], 'json'))[0]).not.toHaveProperty('value_encoding')
  })

  test('csv writes the key encoding column', () => {
    const [header, row] = serializeMessages([binaryKey], 'csv').split('\r\n')
    expect(header).toBe('partition,offset,timestamp,key,value,headers,key_encoding,value_encoding')
    expect(row).toBe(`2,9,${binaryKey.timestamp},3q2+7w==,plain,{},base64,`)
  })
})

describe('exportFileName', () => {
  test('uses connection, topic and a local timestamp', () => {
    const at = new Date(2026, 0, 2, 3, 4, 5)
    expect(exportFileName('local', 'orders', 'ndjson', at)).toBe('local-orders-20260102-030405.ndjson')
  })
  test('replaces characters that are unsafe in file names', () => {
    const at = new Date(2026, 0, 2, 3, 4, 5)
    expect(exportFileName('prod', 'a/b:c', 'csv', at)).toBe('prod-a_b_c-20260102-030405.csv')
  })
})
