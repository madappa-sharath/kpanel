import type { ReactNode } from 'react'

// Capture groups, in order: object key, string, true/false/null, number.
const JSON_TOKEN_RE =
  /("(?:\\.|[^"\\])*"(?=\s*:))|("(?:\\.|[^"\\])*")|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g

const TOKEN_CLASSES = [
  'text-sky-700 dark:text-sky-300',
  'text-emerald-700 dark:text-emerald-300',
  'text-violet-700 dark:text-violet-300',
  'text-amber-700 dark:text-amber-300',
]

/** Colors keys, strings, literals and numbers in already-formatted JSON text. */
export function JsonHighlight({ source }: { source: string }) {
  const parts: ReactNode[] = []
  let lastIndex = 0

  for (const match of source.matchAll(JSON_TOKEN_RE)) {
    const index = match.index ?? 0
    if (index > lastIndex) parts.push(source.slice(lastIndex, index))

    const tokenType = match.slice(1).findIndex(Boolean)
    parts.push(
      <span key={index} className={TOKEN_CLASSES[tokenType]}>
        {match[0]}
      </span>,
    )
    lastIndex = index + match[0].length
  }
  if (lastIndex < source.length) parts.push(source.slice(lastIndex))

  return <>{parts}</>
}
