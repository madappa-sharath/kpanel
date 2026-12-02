import { toast } from '@ui-sdk/react/toast'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'

/** Copies a broker's `host:port` and confirms with a toast. */
export function useCopyBrokerAddress() {
  const { copy, isCopied } = useCopyToClipboard()

  async function copyAddress(nodeId: number, address: string) {
    const ok = await copy(address, `broker-${nodeId}`)
    if (ok) {
      toast.success(`Broker ${nodeId} address copied`, { description: address })
    } else {
      toast.error(`Could not copy broker ${nodeId} address`)
    }
  }

  return {
    copyAddress,
    isAddressCopied: (nodeId: number) => isCopied(`broker-${nodeId}`),
  }
}
