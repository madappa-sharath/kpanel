import type { Message } from '#/types/topic'

/** Stable identity for a record within a topic. */
export const messageId = (message: Message) => `${message.partition}-${message.offset}`

/** Case-insensitive match on the key or value. Binary (base64) fields never match. */
export function filterMessages(messages: Message[], text: string): Message[] {
  if (text === '') return messages
  const query = text.toLowerCase()
  return messages.filter(
    (m) =>
      (m.key_encoding !== 'base64' && (m.key?.toLowerCase().includes(query) ?? false)) ||
      (m.value_encoding !== 'base64' && m.value.toLowerCase().includes(query)),
  )
}

const PREVIEW_LENGTH = 140

/** One-line payload preview with whitespace collapsed. */
export function summarizePayload(message: Message): { text: string; isBinary: boolean } {
  if (message.value_encoding === 'base64') return { text: '[binary payload]', isBinary: true }
  const compact = message.value.replace(/\s+/g, ' ').trim()
  if (compact.length <= PREVIEW_LENGTH) return { text: compact || '(empty)', isBinary: false }
  return { text: `${compact.slice(0, PREVIEW_LENGTH)}…`, isBinary: false }
}

/** Pretty-printed value when it parses as JSON, otherwise the raw text. */
export function formatPayload(message: Message): { isJson: boolean; text: string } {
  if (message.value_encoding === 'base64') return { isJson: false, text: '' }
  try {
    return { isJson: true, text: JSON.stringify(JSON.parse(message.value), null, 2) }
  } catch {
    return { isJson: false, text: message.value }
  }
}
