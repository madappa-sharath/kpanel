import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu'
import { FileDown } from 'lucide-react'
import { sdkButtonClass, sdkMenuContentClass, sdkMenuItemClass } from '#/components/sdk/styles'
import { downloadMessages, EXPORT_FORMATS, type ExportFormat } from '#/lib/exportMessages'
import { formatNumber, pluralize } from '#/lib/utils'
import type { Message } from '#/types/topic'

/**
 * Downloads the listed messages as NDJSON, JSON or CSV. The label shows the
 * count when a filter narrows the list, since only the shown rows are exported.
 */
export function MessageExportMenu({
  messages,
  narrowed,
  clusterId,
  topicName,
}: {
  messages: Message[]
  narrowed: boolean
  clusterId: string
  topicName: string
}) {
  const count = messages.length
  return (
    <Menu onAction={(value) => downloadMessages(messages, value as ExportFormat, clusterId, topicName)}>
      <MenuTrigger
        aria-label={`Export ${formatNumber(count)} ${pluralize(count, 'message')}`}
        disabled={count === 0}
        className={sdkButtonClass('outline', 'sm', 'h-7')}
      >
        <FileDown className="size-3.5" aria-hidden="true" />
        {narrowed ? `Export ${formatNumber(count)}` : 'Export'}
      </MenuTrigger>
      <MenuContent side="bottom" align="end" sideOffset={4} className={sdkMenuContentClass}>
        {EXPORT_FORMATS.map(({ value, label }) => (
          <MenuItem key={value} value={value} className={sdkMenuItemClass}>
            {label}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  )
}
