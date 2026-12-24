import type { DownloadStatus } from '@/lib/surge-api'

export const ACTIVE_STATES = new Set([
  'downloading',
  'queued',
  'pending',
  'starting',
  'resuming',
  'verifying',
])
export const COMPLETED_STATES = new Set(['completed', 'done', 'finished'])
export const FAILED_STATES = new Set(['error', 'failed', 'cancelled', 'canceled'])

export type Tone = 'active' | 'paused' | 'completed' | 'failed' | 'idle'

export const TONE_CLASS: Record<Tone, string> = {
  active: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  paused: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  completed: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  failed: 'bg-destructive/15 text-destructive',
  idle: 'bg-muted text-muted-foreground',
}

export const BAR_CLASS: Record<Tone, string> = {
  active: 'bg-sky-500',
  paused: 'bg-amber-500',
  completed: 'bg-emerald-500',
  failed: 'bg-destructive',
  idle: 'bg-muted-foreground/50',
}

export function statusInfo(status: string): { label: string; tone: Tone } {
  const value = (status ?? '').toLowerCase()
  if (COMPLETED_STATES.has(value)) return { label: 'Completed', tone: 'completed' }
  if (FAILED_STATES.has(value)) {
    return {
      label: value === 'cancelled' || value === 'canceled' ? 'Cancelled' : 'Failed',
      tone: 'failed',
    }
  }
  if (value === 'paused') return { label: 'Paused', tone: 'paused' }
  if (ACTIVE_STATES.has(value)) {
    return { label: value.replace(/^\w/, (c) => c.toUpperCase()), tone: 'active' }
  }
  return {
    label: value.replace(/^\w/, (c) => c.toUpperCase()) || 'Unknown',
    tone: 'idle',
  }
}

export function isActive(status: string): boolean {
  return ACTIVE_STATES.has((status ?? '').toLowerCase())
}
export function isPaused(status: string): boolean {
  return (status ?? '').toLowerCase() === 'paused'
}
export function isFailed(status: string): boolean {
  return FAILED_STATES.has((status ?? '').toLowerCase())
}
export function isCompleted(status: string): boolean {
  return COMPLETED_STATES.has((status ?? '').toLowerCase())
}

/**
 * A finished download whose file is gone from disk (deleted, moved, unmounted).
 * Nothing about it can change while the app is open, so the live stream has
 * nothing to contribute: the detail page is left to the poll, and any stray
 * `progress` frame for it is ignored rather than resurrecting the counters.
 */
export function isClosedFile(
  status: string,
  fileMissing: boolean | undefined,
): boolean {
  return isCompleted(status) && fileMissing === true
}

/** Filenames that are really URLs (or opaque tokens) get a friendlier title. */
export function displayName(item: DownloadStatus): string {
  const filename = item.filename?.trim() ?? ''
  const isUrl = /^https?:\/\//i.test(filename)
  if (!filename || isUrl) {
    const fromUrl = item.url?.split('/').filter(Boolean).pop()
    return fromUrl ? decodeURIComponent(fromUrl).slice(0, 80) : 'Untitled download'
  }
  return filename
}
