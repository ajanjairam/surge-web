'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  SurgeEventsContext,
  type StreamState,
  type SurgeEventsContextValue,
} from '@/context/surge-events-context'
import { DOWNLOADS_QUERY_KEY, downloadDetailKey } from '@/hooks/use-downloads'
import { HEALTH_QUERY_KEY } from '@/hooks/use-health'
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
 * How often a dropped stream may trigger a `GET /health` re-check. EventSource
 * retries about every 3 s, so without this a long outage would poll health at
 * that rate; the poll's own cadence is 30 s.
 */
const STREAM_DROP_HEALTH_MS = 10_000

/**
 * Backoff for re-opening the stream ourselves.
 *
 * A browser `EventSource` only retries after a *network* failure: a response
 * with a non-200 status (this app's proxy answers 502 while Surge is away)
 * fails the connection **for good** — the browser stops retrying and never
 * fires `open` again. So the retry has to live here, or one transient Surge
 * hiccup leaves the chart dead for the rest of the page's life.
 */
const RECONNECT_BASE_MS = 1_000
const RECONNECT_MAX_MS = 15_000

/**
 * Surge sends nothing while no download is running, so silence is not proof of
 * a broken stream — but a half-open socket never reports an error either.
 * Re-open it after this long without a single frame.
 */
const STREAM_SILENCE_MS = 120_000
const STREAM_WATCHDOG_MS = 15_000

/**
 * Owns the single `EventSource` for the whole app.
 *
 * One stream filtered client-side beats one stream per page, and it also keeps
 * the per-download speed history and the newest reading per download in
 * `SpeedSeriesStore` (the dashboard sums those). Everything else on the page
 * still comes from the React Query polls; lifecycle frames only invalidate
 * those queries so a pause / completion shows up immediately instead of up to
 * 8 s later — except for the byte/rate counters of a running download, which
 * are written straight into the detail **and** list query caches between polls
 * (`docs/progress-over-sse.md` §6–§7). The poll stays the source of truth for
 * `status`, `eta` and `avg_speed`, none of which are in a progress frame.
 *
 * A dropped stream also re-checks `GET /health` ahead of its 30 s poll, since
 * the stream dies before the poll would notice, and it is re-opened by this
 * component with backoff (see `RECONNECT_BASE_MS`).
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

    let source: EventSource | null = null
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let watchdog: ReturnType<typeof setInterval> | null = null
    // Consecutive failed attempts, for the backoff. Cleared by any real frame.
    let attempts = 0
    // Timestamp of the newest frame, for the silence watchdog.
    let lastFrameAt = Date.now()
    let disposed = false

    const invalidate = () => {
      void queryClient.invalidateQueries({ queryKey: ['surge'] })
    }

    // Per-id timestamp of the last cache write, so the throttle survives across
    // frames for the same download but resets when the stream is re-opened.
    const lastCacheWrite = new Map<string, number>()
    // Same idea for the health re-check on a dropped stream.
    let lastHealthCheck = 0

    /**
     * The fields a `progress` frame can supply, merged onto a cached entry.
     *
     * `status` is absent from the frame, so the poll's value is kept verbatim
     * and the write is skipped entirely once the poll no longer calls the
     * download active — a frame can lag behind a pause by a moment, and a stale
     * byte count must never overwrite a state the stream has already reported.
     */
    const patched = (prev: DownloadStatus, frame: SurgeEvent): DownloadStatus => {
      const downloaded = frame.downloaded ?? prev.downloaded
      const total = frame.total ?? prev.total_size
      return {
        ...prev,
        downloaded,
        total_size: total,
        // `progress` is not in the frame either, but it is derived the same
        // way the server derives it; without it the bar would keep the poll's
        // older width while the byte counter beside it moved.
        progress:
          frame.downloaded !== undefined && total > 0
            ? Math.min(100, (downloaded / total) * 100)
            : prev.progress,
        speed: frame.speed ?? prev.speed,
        connections: frame.connections ?? prev.connections,
      }
    }

    /**
     * Bridge a `progress` frame into the two caches that read a download.
     *
     * The detail cache is one object; the list cache is an array, where only the
     * touched row may be replaced — every other row keeps its identity so a
     * memoised `<DownloadRow>` skips the re-render.
     */
    const writeProgress = (id: string, frame: SurgeEvent) => {
      const now = Date.now()
      if (now - (lastCacheWrite.get(id) ?? 0) < PROGRESS_CACHE_MS) return
      lastCacheWrite.set(id, now)

      queryClient.setQueryData<DownloadStatus>(downloadDetailKey(id), (prev) =>
        prev && isActive(prev.status) ? patched(prev, frame) : prev,
      )

      queryClient.setQueryData<DownloadStatus[]>(DOWNLOADS_QUERY_KEY, (prev) => {
        if (!prev) return prev
        const index = prev.findIndex((item) => item.id === id)
        if (index < 0) return prev
        const item = prev[index]
        if (!isActive(item.status)) return prev

        const next = prev.slice()
        next[index] = patched(item, frame)
        return next
      })
    }

    const onFrame = (event: Event) => {
      const message = event as MessageEvent<unknown>
      if (typeof message.data !== 'string' || message.data.length === 0) return
      // Anything at all from Surge proves the stream is healthy again.
      lastFrameAt = Date.now()
      attempts = 0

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

        // Surge tags `speed` (and the byte counters) `omitempty`, so a frame
        // with a 0 B/s reading simply has no `speed` key. Without this branch a
        // stalled transfer would never produce a sample and the chart would sit
        // on "Collecting samples…" even though the stream is live.
        if (parsed.speed !== undefined || parsed.downloaded !== undefined) {
          store.push(
            id,
            { t: Date.now(), bps: parsed.speed ?? 0 },
            { downloaded: parsed.downloaded, total: parsed.total },
          )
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
      // Transport failure (no frame payload). The browser will not retry a
      // non-200 answer, so re-open the stream ourselves; the last curve stays
      // on screen meanwhile.
      scheduleReconnect()

      // A dropped stream is the earliest hint that Surge may be gone, and it
      // arrives far sooner than the 30 s health poll. Re-check health now so
      // the navbar chip stops claiming "Connected" within seconds, throttled
      // because the browser keeps retrying the stream on its own.
      const now = Date.now()
      if (now - lastHealthCheck >= STREAM_DROP_HEALTH_MS) {
        lastHealthCheck = now
        void queryClient.invalidateQueries({ queryKey: HEALTH_QUERY_KEY })
      }
    }

    const closeSource = () => {
      if (!source) return
      source.close()
      source = null
    }

    /** Tears the current stream down and opens a new one after a backoff. */
    const scheduleReconnect = () => {
      if (disposed || retryTimer) return
      closeSource()
      setTransport('reconnecting')
      const delay = Math.min(
        RECONNECT_MAX_MS,
        RECONNECT_BASE_MS * 2 ** attempts,
      )
      attempts += 1
      retryTimer = setTimeout(() => {
        retryTimer = null
        open()
      }, delay)
    }

    const open = () => {
      if (disposed) return
      const next = new EventSource('/api/surge/events')
      source = next
      for (const name of SURGE_EVENT_NAMES) {
        next.addEventListener(name, name === 'error' ? onError : onFrame)
      }
      next.addEventListener('open', () => {
        if (disposed || source !== next) return
        lastFrameAt = Date.now()
        setTransport('live')
      })
    }

    open()

    // A stream that stops sending without ever erroring (a socket the OS has
    // silently dropped) is invisible to `error`, so look for silence too.
    watchdog = setInterval(() => {
      if (disposed || !source) return
      if (Date.now() - lastFrameAt <= STREAM_SILENCE_MS) return
      scheduleReconnect()
    }, STREAM_WATCHDOG_MS)

    return () => {
      disposed = true
      if (retryTimer) clearTimeout(retryTimer)
      if (watchdog) clearInterval(watchdog)
      closeSource()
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
