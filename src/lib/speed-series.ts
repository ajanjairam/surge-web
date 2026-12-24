/**
 * In-memory speed history per download, fed by the SSE stream.
 *
 * Kept deliberately small and framework-free: a `Map<id, SpeedSample[]>` with a
 * capped length, plus a `useSyncExternalStore`-friendly subscribe/getSnapshot
 * pair. Surge persists no speed history (only `avg_speed`), so this buffer is
 * the only curve that exists — it lives for the session.
 */

export type SpeedSample = {
  /** Epoch milliseconds when the sample was received. */
  t: number
  /** Bytes per second. */
  bps: number
}

/**
 * The newest reading per download, kept beside the history so aggregate views
 * ("speed now", "bytes left") can be summed without walking every curve.
 *
 * `downloaded` / `total` are only present when the frame carried them, which is
 * every `progress` frame today.
 */
export type LatestReading = {
  t: number
  bps: number
  downloaded?: number
  total?: number
}

/** 300 samples at Surge's ~1 Hz progress tick ≈ 5 minutes of history. */
export const MAX_SAMPLES = 300

/** Surge can emit several progress frames per second; keep one per 250 ms. */
const MIN_GAP_MS = 250

/** Stable identity so `useSyncExternalStore` does not loop on an empty series. */
export const EMPTY_SERIES: readonly SpeedSample[] = Object.freeze([])

export class SpeedSeriesStore {
  private series = new Map<string, SpeedSample[]>()
  private latest = new Map<string, LatestReading>()
  private listeners = new Set<() => void>()

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  getSeries = (id: string): readonly SpeedSample[] =>
    this.series.get(id) ?? EMPTY_SERIES

  /** Newest reading for one download, or `undefined` before the first frame. */
  getLatest = (id: string): LatestReading | undefined => this.latest.get(id)

  push(
    id: string,
    sample: SpeedSample,
    totals?: { downloaded?: number; total?: number },
  ): void {
    if (!id) return
    if (!Number.isFinite(sample.t) || !Number.isFinite(sample.bps)) return
    if (sample.bps < 0) return

    // The newest reading is always recorded: an aggregate that lags a burst is
    // worse than no aggregate. Only the history is throttled below.
    this.latest.set(id, {
      t: sample.t,
      bps: sample.bps,
      downloaded: totals?.downloaded,
      total: totals?.total,
    })

    const current = this.series.get(id) ?? []
    const last = current[current.length - 1]
    // Throttle bursts; the newest reading wins because it replaces nothing —
    // skipping keeps existing timestamps honest instead of rewriting them.
    if (last && sample.t - last.t < MIN_GAP_MS) return

    const next =
      current.length >= MAX_SAMPLES
        ? [...current.slice(current.length - MAX_SAMPLES + 1), sample]
        : [...current, sample]
    this.series.set(id, next)
    this.emit()
  }

  /** Drop one download's history (removed from the queue, or restarted). */
  reset(id: string): void {
    const hadSeries = this.series.delete(id)
    const hadLatest = this.latest.delete(id)
    if (!hadSeries && !hadLatest) return
    this.emit()
  }

  clear(): void {
    if (this.series.size === 0 && this.latest.size === 0) return
    this.series.clear()
    this.latest.clear()
    this.emit()
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }
}

/**
 * Samples inside the trailing window, oldest first.
 *
 * Returns a new array only when the window actually trims something, so a
 * chart re-render is caused by new data rather than by filtering.
 */
export function windowSamples(
  samples: readonly SpeedSample[],
  windowSeconds: number,
  now: number,
): readonly SpeedSample[] {
  if (samples.length === 0) return samples
  const cutoff = now - windowSeconds * 1000
  let start = 0
  while (start < samples.length && samples[start].t < cutoff) start += 1
  return start === 0 ? samples : samples.slice(start)
}
