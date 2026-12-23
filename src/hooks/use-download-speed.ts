import { useContext, useMemo, useSyncExternalStore } from 'react'
import {
  SurgeEventsContext,
  type StreamState,
} from '@/context/surge-events-context'
import { EMPTY_SERIES, windowSamples } from '@/lib/speed-series'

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
