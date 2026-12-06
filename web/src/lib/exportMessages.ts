import type { Message } from '#/types/topic'

export type ExportFormat = 'ndjson' | 'json' | 'csv'

export const EXPORT_FORMATS: { value: ExportFormat; label: string; mime: string }[] = [
  { value: 'ndjson', label: 'NDJSON', mime: 'application/x-ndjson' },
  { value: 'json', label: 'JSON', mime: 'application/json' },
  { value: 'csv', label: 'CSV', mime: 'text/csv' },
]

/** The message as the API returned it, with a stable field order. Encoding fields appear only when set. */
function exportRecord(m: Message) {
  return {
    partition: m.partition,
    offset: m.offset,
    timestamp: m.timestamp,
    key: m.key,
    ...(m.key_encoding && { key_encoding: m.key_encoding }),
    value: m.value,
    ...(m.value_encoding && { value_encoding: m.value_encoding }),
    headers: m.headers,
    size: m.size,
  }
}

/** Quotes a CSV field per RFC 4180 when it holds a comma, quote or line break. */
export function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function toCsv(messages: Message[]): string {
  const encoded = messages.some((m) => m.key_encoding || m.value_encoding)
  const columns = ['partition', 'offset', 'timestamp', 'key', 'value', 'headers']
  if (encoded) columns.push('key_encoding', 'value_encoding')

  const rows = messages.map((m) => {
    const fields = [
      String(m.partition),
      String(m.offset),
      m.timestamp,
      m.key ?? '',
      m.value,
      JSON.stringify(m.headers),
    ]
    if (encoded) fields.push(m.key_encoding ?? '', m.value_encoding ?? '')
    return fields.map(csvField).join(',')
  })
  return [columns.join(','), ...rows].join('\r\n') + '\r\n'
}

/** Serializes messages in the given format. */
export function serializeMessages(messages: Message[], format: ExportFormat): string {
  switch (format) {
    case 'ndjson':
      return messages.map((m) => JSON.stringify(exportRecord(m)) + '\n').join('')
    case 'json':
      return JSON.stringify(messages.map(exportRecord), null, 2) + '\n'
    case 'csv':
      return toCsv(messages)
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** `<connection>-<topic>-<yyyymmdd-hhmmss>.<ext>`, in local time. */
export function exportFileName(
  connection: string,
  topic: string,
  format: ExportFormat,
  at: Date = new Date(),
): string {
  const stamp =
    `${at.getFullYear()}${pad(at.getMonth() + 1)}${pad(at.getDate())}` +
    `-${pad(at.getHours())}${pad(at.getMinutes())}${pad(at.getSeconds())}`
  const safe = (s: string) => s.replace(/[^A-Za-z0-9._-]/g, '_')
  return `${safe(connection)}-${safe(topic)}-${stamp}.${format}`
}

/** Builds the file in the browser and starts a download. */
export function downloadMessages(
  messages: Message[],
  format: ExportFormat,
  connection: string,
  topic: string,
): void {
  const mime = EXPORT_FORMATS.find((f) => f.value === format)!.mime
  const blob = new Blob([serializeMessages(messages, format)], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = exportFileName(connection, topic, format)
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Some browsers start reading the blob after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 1_000)
}
