import { FAILED_STATES } from '@/lib/download-status'
import type { HistoryEntry } from '@/lib/surge-api'

/**
 * Pure helpers behind the dashboard charts.
 *
 * Surge hands out a snapshot, not a series: `GET /history` is the only place
 * with usable timestamps, and its `completed_at` is the reliable one
 * (`created_at` comes back as `0`). Everything here is therefore deterministic
 * and timezone-aware so it can be unit-tested and reused.
 */

/** How a history entry ended — the three series the chart draws. */
export type DownloadOutcome = 'successful' | 'failed' | 'missing'

/** Windows the outcomes chart can be switched between, in days. */
export type ChartRange = 7 | 30

/**
 * Ids of the downloads Surge currently reports as gone from disk.
 *
 * `GET /history` never carries `file_missing` — only `GET /list` does, because
 * it is the result of a stat() on the destination path. The dashboard has to
 * join the two by id, which is safe: on the live server all 95 list ids matched
 * history ids exactly.
 */
export function missingFileIds(
  items: readonly { id: string; file_missing?: boolean }[],
): ReadonlySet<string> {
  const ids = new Set<string>()
  for (const item of items) {
    if (item.file_missing) ids.add(item.id)
  }
  return ids
}

/**
 * Classifies one history entry.
 *
 * Surge's history is sparse: it only always carries `status`, and every entry
 * seen on a live server so far was `completed`. A missing file is detected two
 * ways — a `file_missing`/`missing` status on the entry itself (never seen in
 * practice), or the id appearing in `missingIds` from the live `GET /list`
 * check, which is how it actually shows up. Cancelled downloads count as failed
 * because the chart has three series.
 */
export function historyOutcome(
  entry: HistoryEntry,
  missingIds?: ReadonlySet<string>,
): DownloadOutcome {
  const status = (entry.status ?? '').toLowerCase().replace(/[\s-]/g, '_')
  if (
    entry.file_missing ||
    missingIds?.has(entry.id) ||
    status === 'file_missing' ||
    status === 'missing'
  ) {
    return 'missing'
  }
  if (FAILED_STATES.has(status)) return 'failed'
  return 'successful'
}

export type DayBucket = {
  /** Local calendar day, `YYYY-MM-DD`. */
  date: string
  /** Short weekday for the x-axis (`Mon`). */
  weekday: string
  /** `12 Dec` for tooltips. */
  label: string
  /** Finished successfully that day. */
  successful: number
  /** Ended in an error (or was cancelled). */
  failed: number
  /** Finished downloading, but the file is gone from the disk. */
  missing: number
  /** Every history entry that day (`successful + failed + missing`). */
  count: number
  /** Bytes those downloads moved. */
  bytes: number
}

/** Unix seconds → epoch milliseconds, tolerating missing/zero values. */
export function completionTimeMs(entry: HistoryEntry): number | null {
  const seconds = entry.completed_at ?? 0
  if (!Number.isFinite(seconds) || seconds <= 0) return null
  return seconds * 1000
}

function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/**
 * Buckets history into the last `days` local calendar days, oldest first.
 * Days with nothing finished are kept with `count: 0` so the chart shows gaps
 * instead of silently collapsing them.
 */
export function dailyActivity(
  entries: HistoryEntry[],
  days = 7,
  missingIds: ReadonlySet<string> = new Set(),
  now: number = Date.now(),
): DayBucket[] {
  const buckets = new Map<string, DayBucket>()

  const today = new Date(now)
  today.setHours(0, 0, 0, 0)

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const date = new Date(today)
    date.setDate(date.getDate() - offset)
    buckets.set(dayKey(date), {
      date: dayKey(date),
      weekday: date.toLocaleDateString(undefined, { weekday: 'short' }),
      label: date.toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
      }),
      successful: 0,
      failed: 0,
      missing: 0,
      count: 0,
      bytes: 0,
    })
  }

  for (const entry of entries) {
    const time = completionTimeMs(entry)
    if (time === null) continue
    const bucket = buckets.get(dayKey(new Date(time)))
    if (!bucket) continue
    bucket[historyOutcome(entry, missingIds)] += 1
    bucket.count += 1
    bucket.bytes += entry.total_size ?? entry.downloaded ?? 0
  }

  return [...buckets.values()]
}

export type HistorySummary = {
  /** Every history entry inside the window. */
  count: number
  /** Entries that finished successfully. */
  successful: number
  /** Entries that errored or were cancelled. */
  failed: number
  /** Entries whose file is no longer on disk. */
  missing: number
  /** Bytes moved inside the window. */
  bytes: number
  /** Highest single day, or null when the window is empty. */
  busiest: DayBucket | null
  /** Mean downloads per day across the whole window (not just active days). */
  perDay: number
}

/** Rolls a `dailyActivity` result up into the KPI numbers. */
export function summarize(buckets: DayBucket[]): HistorySummary {
  const count = buckets.reduce((total, bucket) => total + bucket.count, 0)
  const bytes = buckets.reduce((total, bucket) => total + bucket.bytes, 0)
  const busiest = buckets.reduce<DayBucket | null>(
    (best, bucket) =>
      best === null || bucket.count > best.count ? bucket : best,
    null,
  )

  return {
    count,
    successful: buckets.reduce((total, bucket) => total + bucket.successful, 0),
    failed: buckets.reduce((total, bucket) => total + bucket.failed, 0),
    missing: buckets.reduce((total, bucket) => total + bucket.missing, 0),
    bytes,
    busiest: busiest && busiest.count > 0 ? busiest : null,
    perDay: buckets.length > 0 ? count / buckets.length : 0,
  }
}

export type HistoryTotals = {
  /** Every entry in the history (`successful + failed + missing`). */
  count: number
  successful: number
  failed: number
  missing: number
  /** Bytes the whole history moved. */
  bytes: number
  /** Calendar days the history spans, always at least 1. */
  days: number
  /** Mean entries per day across the whole history. */
  perDay: number
}

/**
 * Totals over the *entire* history, with no window — what the Overview card
 * shows. `days` is the distance between the first and last completion, so
 * `perDay` means "since records began" rather than "in the last week".
 */
export function historyTotals(
  entries: HistoryEntry[],
  missingIds: ReadonlySet<string> = new Set(),
): HistoryTotals {
  let successful = 0
  let failed = 0
  let missing = 0
  let bytes = 0
  let firstMs: number | null = null
  let lastMs: number | null = null

  for (const entry of entries) {
    const outcome = historyOutcome(entry, missingIds)
    if (outcome === 'successful') successful += 1
    else if (outcome === 'failed') failed += 1
    else missing += 1
    bytes += entry.total_size ?? entry.downloaded ?? 0

    const time = completionTimeMs(entry)
    if (time === null) continue
    if (firstMs === null || time < firstMs) firstMs = time
    if (lastMs === null || time > lastMs) lastMs = time
  }

  const count = successful + failed + missing
  const days =
    firstMs === null || lastMs === null
      ? 1
      : Math.max(1, Math.round((lastMs - firstMs) / 86_400_000) + 1)

  return {
    count,
    successful,
    failed,
    missing,
    bytes,
    days,
    perDay: count / days,
  }
}

/** Newest finished downloads first, ignoring entries without a timestamp. */
export function recentCompletions(
  entries: HistoryEntry[],
  limit = 6,
): HistoryEntry[] {
  return entries
    .filter((entry) => completionTimeMs(entry) !== null)
    .sort((a, b) => (completionTimeMs(b) ?? 0) - (completionTimeMs(a) ?? 0))
    .slice(0, limit)
}
