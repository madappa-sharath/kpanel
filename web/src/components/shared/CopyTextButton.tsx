import { Button } from '@ui-sdk/react/button'
import { toast } from '@ui-sdk/react/toast'
import { Check, Copy } from 'lucide-react'
import { sdkButtonClass } from '#/components/sdk/styles'
import { useCopyToClipboard } from '#/hooks/useCopyToClipboard'

interface CopyTextButtonProps {
  text: string
  /** Accessible name, e.g. "Copy AWS SSO login command". */
  label: string
  /** What was copied, mid-sentence, for the toast, e.g. "SSO login command". */
  what: string
  className?: string
}

/** Small "Copy" button that reads "Copied" for a moment after copying. */
export function CopyTextButton({ text, label, what, className }: CopyTextButtonProps) {
  const { copy, isCopied } = useCopyToClipboard()

  async function copyText() {
    if (await copy(text)) toast.success(`${what.charAt(0).toUpperCase()}${what.slice(1)} copied`)
    else toast.error(`Could not copy ${what}`)
  }

  return (
    <Button aria-label={label} onClick={copyText} className={sdkButtonClass('ghost', 'xs', className)}>
      {isCopied() ? (
        <Check className="size-3" aria-hidden="true" />
      ) : (
        <Copy className="size-3" aria-hidden="true" />
      )}
      {isCopied() ? 'Copied' : 'Copy'}
    </Button>
  )
}
