import { createContext } from 'react'
import type { SpeedSeriesStore } from '@/lib/speed-series'

/** State of the single EventSource owned by `SurgeEventsProvider`. */
export type StreamState = 'off' | 'connecting' | 'live' | 'reconnecting'

export type SurgeEventsContextValue = {
  state: StreamState
  /** Per-download speed history filled from the stream. */
  store: SpeedSeriesStore
}

export const SurgeEventsContext = createContext<SurgeEventsContextValue | null>(
  null,
)
