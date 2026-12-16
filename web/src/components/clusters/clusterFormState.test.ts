import { describe, expect, test } from 'bun:test'
import { EMPTY_FORM, clientPairIncomplete, toClusterRequest } from './clusterFormState'

const base = { ...EMPTY_FORM, name: 'c', brokers: 'b:9093', tlsEnabled: true }

describe('client certificate request', () => {
  test('sends the pair when both are set', () => {
    const req = toClusterRequest({ ...base, tlsClientCert: 'CERT', tlsClientKey: 'KEY' })
    expect(req.tls).toEqual({ enabled: true, clientCert: 'CERT', clientKey: 'KEY' })
  })

  test('omits the pair when blank so the stored one is kept', () => {
    expect(toClusterRequest(base).tls).toEqual({ enabled: true })
  })

  test('sends the remove flag', () => {
    expect(toClusterRequest({ ...base, tlsRemoveClientCert: true }).tls).toEqual({
      enabled: true,
      removeClientCert: true,
    })
  })

  test('drops TLS fields when TLS is off', () => {
    const req = toClusterRequest({ ...base, tlsEnabled: false, tlsClientCert: 'CERT' })
    expect(req.tls).toEqual({ enabled: false })
  })

  test('flags a half-filled pair', () => {
    expect(clientPairIncomplete({ ...base, tlsClientCert: 'CERT' })).toBe(true)
    expect(clientPairIncomplete({ ...base, tlsClientKey: 'KEY' })).toBe(true)
    expect(clientPairIncomplete({ ...base, tlsClientCert: 'CERT', tlsClientKey: 'KEY' })).toBe(false)
    expect(clientPairIncomplete(base)).toBe(false)
  })
})
