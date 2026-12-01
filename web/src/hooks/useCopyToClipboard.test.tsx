import '../test/dom'
import { afterEach, describe, expect, mock, test } from 'bun:test'
import { act, cleanup, renderHook } from '@testing-library/react'
import { useCopyToClipboard } from './useCopyToClipboard'

const originalClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard')

function setClipboard(value: unknown) {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value,
  })
}

afterEach(() => {
  cleanup()
  if (originalClipboard) {
    Object.defineProperty(navigator, 'clipboard', originalClipboard)
  } else {
    setClipboard(undefined)
  }
})

describe('useCopyToClipboard', () => {
  test('marks the copied key and clears it after the timeout', async () => {
    const writeText = mock(async () => {})
    setClipboard({ writeText })
    const { result } = renderHook(() => useCopyToClipboard(20))

    let ok = false
    await act(async () => {
      ok = await result.current.copy('broker-1:9092', 'broker-1')
    })
    expect(ok).toBe(true)
    expect(writeText).toHaveBeenCalledWith('broker-1:9092')
    expect(result.current.isCopied('broker-1')).toBe(true)
    expect(result.current.isCopied('broker-2')).toBe(false)

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 40))
    })
    expect(result.current.isCopied('broker-1')).toBe(false)
  })

  test('returns false and keeps state when the clipboard rejects', async () => {
    setClipboard({
      writeText: mock(async () => {
        throw new Error('NotAllowedError')
      }),
    })
    const { result } = renderHook(() => useCopyToClipboard())

    let ok = true
    await act(async () => {
      ok = await result.current.copy('orders', 'topic')
    })
    expect(ok).toBe(false)
    expect(result.current.copiedKey).toBeNull()
  })

  test('returns false when the clipboard API is unavailable', async () => {
    setClipboard(undefined)
    const { result } = renderHook(() => useCopyToClipboard())

    let ok = true
    await act(async () => {
      ok = await result.current.copy('orders')
    })
    expect(ok).toBe(false)
    expect(result.current.isCopied()).toBe(false)
  })
})
