import {
  useCallback,
  useContext,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'
import {
  SurgeEventsContext,
  type StreamState,
} from '@/context/surge-events-context'
import { EMPTY_SERIES, windowSamples } from '@/lib/speed-series'

/** Aggregate over several downloads — the dashboard's "speed now" / "left". */
export type LiveTransfer = {
  /** Sum of the newest bytes/second for the requested ids. */
  speed: number
  /** Sum of `total - downloaded` for those ids. */
  remaining: number
  /** Whether any of the ids had a reading at all. */
  sampled: boolean
}

/** Stable identity, same reason as `EMPTY_SERIES`. */
const EMPTY_TRANSFER: LiveTransfer = Object.freeze({
  speed: 0,
  remaining: 0,
  sampled: false,
})

function useEventsContext() {
  const value = useContext(SurgeEventsContext)
  if (!value) {
    throw new Error('useSurgeEvents must be used inside <SurgeEventsProvider>')
  }
  return value
}

/** `'live'` only once the stream is open, `'reconnecting'` after a drop. */
export function useSurgeStreamState(): StreamState {
  return useEventsContext().state
}

/**
 * Sum of the live readings of `ids`, straight from the SSE stream.
 *
 * The caller passes the ids it considers active (status is not in a progress
 * frame, so that filter still comes from the poll). `sampled` is false until a
 * frame for one of them arrives, which is what lets the dashboard fall back to
 * its polled numbers instead of showing zero.
 */
export function useLiveTransfer(ids: readonly string[]): LiveTransfer {
  const { store } = useEventsContext()
  const key = ids.join(',')

  const subscribe = useMemo(
    () => (onChange: () => void) => store.subscribe(onChange),
    [store],
  )

  // `useSyncExternalStore` compares snapshots with Object.is, so the aggregate
  // has to be cached: recomputing it every call would return a new object and
  // loop forever. Only a changed sum replaces the cached object.
  const cache = useRef<LiveTransfer>(EMPTY_TRANSFER)
  const getSnapshot = useCallback(() => {
    if (!key) return EMPTY_TRANSFER
    let speed = 0
    let remaining = 0
    let sampled = false
    for (const id of key.split(',')) {
      const reading = store.getLatest(id)
      if (!reading) continue
      sampled = true
      speed += reading.bps
      if (reading.total !== undefined && reading.downloaded !== undefined) {
        remaining += Math.max(0, reading.total - reading.downloaded)
      }
    }
    const previous = cache.current
    if (
      previous.speed !== speed ||
      previous.remaining !== remaining ||
      previous.sampled !== sampled
    ) {
      cache.current = { speed, remaining, sampled }
    }
    return cache.current
  }, [store, key])

  return useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_TRANSFER)
}

/**
 * Speed history for one download, trimmed to the trailing window.
 *
 * Subscribes through `useSyncExternalStore`, so only components that ask for a
 * given id re-render when a sample for it arrives.
 */
export function useDownloadSpeedSeries(id: string, windowSeconds: number) {
  const { store } = useEventsContext()

  const subscribe = useMemo(
    () => (onChange: () => void) => store.subscribe(onChange),
    [store],
  )
  const getSnapshot = useMemo(
    () => () => store.getSeries(id),
    [store, id],
  )

  const series = useSyncExternalStore(subscribe, getSnapshot, () => EMPTY_SERIES)

  // The trailing window is anchored to the newest sample instead of `Date.now()`:
  // `Date.now()` is impure during render, and a stalled download would otherwise
  // make already-plotted points slide out of view while nothing changes.
  const last = series.length > 0 ? series[series.length - 1].t : 0
  return useMemo(
    () => (last > 0 ? windowSamples(series, windowSeconds, last) : series),
    [series, windowSeconds, last],
  )
}
