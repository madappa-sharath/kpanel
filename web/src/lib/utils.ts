import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
}

export function formatNumber(n: number): string {
  return n.toLocaleString()
}

export function formatLag(lag: number): string {
  if (lag === 0) return '0'
  return formatNumber(lag)
}

export function relativeTime(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime()
  if (ms < 60_000) return `${Math.floor(ms / 1000)}s ago`
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ago`
  if (ms < 86_400_000) return `${Math.floor(ms / 3_600_000)}h ago`
  return `${Math.floor(ms / 86_400_000)}d ago`
}

export function formatRetention(ms: string | undefined): string {
  if (!ms) return '—'
  const val = Number(ms)
  if (val === -1) return 'unlimited'
  if (val < 60_000) return `${Math.round(val / 1_000)}s`
  if (val < 3_600_000) return `${Math.round(val / 60_000)}m`
  if (val < 86_400_000) return `${Math.round(val / 3_600_000)}h`
  return `${Math.round(val / 86_400_000)}d`
}

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

/** `pluralize(1, 'broker')` → "broker", `pluralize(2, 'broker')` → "brokers". */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural
}
