'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  SurgeEventsContext,
  type StreamState,
  type SurgeEventsContextValue,
} from '@/context/surge-events-context'
import { downloadDetailKey } from '@/hooks/use-downloads'
import { useHealthState } from '@/hooks/use-health-state'
import { isActive, isClosedFile } from '@/lib/download-status'
import { SpeedSeriesStore } from '@/lib/speed-series'
import type { DownloadStatus } from '@/lib/surge-api'
import {
  SURGE_EVENT_NAMES,
  isLifecycleEvent,
  parseSurgeEvent,
  type SurgeEvent,
} from '@/lib/surge-events'

/**
 * `progress` frames can arrive several times a second. The chart's store caps
 * itself at one sample per 250 ms, but a cache write re-renders the whole detail
 * page, so it is throttled more coarsely.
 */
const PROGRESS_CACHE_MS = 500

/**
 * Owns the single `EventSource` for the whole app.
 *
 * One stream filtered client-side beats one stream per page, and it also keeps
 * the per-download speed history in `SpeedSeriesStore`. Everything else on the
 * page still comes from the React Query polls; lifecycle frames only invalidate
 * those queries so a pause / completion shows up immediately instead of up to
 * 8 s later — except for the byte/rate counters of a running download, which
 * are written straight into the detail query cache between polls (§4 of
 * `docs/progress-over-sse.md`). The poll stays the source of truth for
 * `status`, `eta` and `avg_speed`, none of which are in a progress frame.
 */
export function SurgeEventsProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => new SpeedSeriesStore())
  // Transport state is only ever set from stream callbacks, never synchronously
  // from the effect. `isConnected` decides whether the stream should exist at
  // all, so "off" is derived rather than stored.
  const [transport, setTransport] = useState<Exclude<StreamState, 'off'>>(
    'connecting',
  )
  const { isConnected } = useHealthState()
  const queryClient = useQueryClient()

  useEffect(() => {
    if (!isConnected || typeof EventSource === 'undefined') return

    const source = new EventSource('/api/surge/events')

    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: ['surge'] })
    }

    // Per-id timestamp of the last cache write, so the throttle survives across
    // frames for the same download but resets when the stream is re-opened.
    const lastCacheWrite = new Map<string, number>()

    /**
     * Bridge a `progress` frame into the detail query cache.
     *
     * `status` is absent from the frame, so the poll's value is kept verbatim
     * and the write is skipped entirely once the poll no longer calls the
     * download active — a frame can lag behind a pause by a moment, and a stale
     * byte count must never overwrite a state the stream has already reported.
     */
    const writeProgress = (id: string, frame: SurgeEvent) => {
      const now = Date.now()
      if (now - (lastCacheWrite.get(id) ?? 0) < PROGRESS_CACHE_MS) return
      lastCacheWrite.set(id, now)

      queryClient.setQueryData<DownloadStatus>(downloadDetailKey(id), (prev) => {
        if (!prev || !isActive(prev.status)) return prev

        const downloaded = frame.downloaded ?? prev.downloaded
        const total = frame.total ?? prev.total_size
        return {
          ...prev,
          downloaded,
          total_size: total,
          // `progress` is not in the frame either, but it is derived the same
          // way the server derives it; without it the bar would keep the
          // poll's older width while the byte counter beside it moved.
          progress:
            frame.downloaded !== undefined && total > 0
              ? Math.min(100, (downloaded / total) * 100)
              : prev.progress,
          speed: frame.speed ?? prev.speed,
          connections: frame.connections ?? prev.connections,
        }
      })
    }

    const onFrame = (event: Event) => {
      const message = event as MessageEvent<unknown>
      if (typeof message.data !== 'string' || message.data.length === 0) return

      const parsed = parseSurgeEvent(event.type, message.data)
      if (!parsed) return

      if (event.type === 'progress') {
        if (!parsed.downloadId) return
        const id = parsed.downloadId

        // A completed download whose file is gone cannot change again, so the
        // stream is switched off for it here — both the chart sample and the
        // cache write — and the poll keeps owning that page. Checked against
        // the cached entry because the frame itself carries no `status` and no
        // `file_missing`.
        const cached = queryClient.getQueryData<DownloadStatus>(downloadDetailKey(id))
        if (cached && isClosedFile(cached.status, cached.file_missing)) return

        if (parsed.speed !== undefined) {
          store.push(id, { t: Date.now(), bps: parsed.speed })
        }
        writeProgress(id, parsed)
        return
      }

      if (event.type === 'system') {
        // Surge lost track of our view of the queue (restart, missed frames).
        if (parsed.resyncRequired) invalidate()
        return
      }

      if (event.type === 'removed' && parsed.downloadId) {
        store.reset(parsed.downloadId)
      }

      if (isLifecycleEvent(event.type)) invalidate()
    }

    // `error` is overloaded: Surge sends its own `error` frames under this name,
    // and EventSource also reports transport failures as an `error` event with
    // no `data`. A frame means Surge; no data means the connection dropped.
    const onError = (event: Event) => {
      const message = event as MessageEvent<unknown>
      if (typeof message.data === 'string' && message.data.length > 0) {
        onFrame(event)
        return
      }
      // EventSource retries on its own (~3 s); keep the last curve meanwhile.
      setTransport('reconnecting')
    }

    for (const name of SURGE_EVENT_NAMES) {
      source.addEventListener(name, name === 'error' ? onError : onFrame)
    }
    source.addEventListener('open', () => setTransport('live'))

    return () => {
      source.close()
    }
  }, [isConnected, queryClient, store])

  const value = useMemo<SurgeEventsContextValue>(
    () => ({ state: isConnected ? transport : 'off', store }),
    [isConnected, transport, store],
  )

  return (
    <SurgeEventsContext.Provider value={value}>{children}</SurgeEventsContext.Provider>
  )
}
