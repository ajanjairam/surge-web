/**
 * Types and parsing for Surge's Server-Sent Events stream (`GET /events`).
 *
 * Surge encodes each frame as `event: <name>\ndata: <json>\n\n` where the JSON
 * is a `types.DownloadEvent` (Go struct) with snake_case keys. Authoritative
 * source: `internal/types/events.go` and `cmd/http_api.go` (eventsHandler) in
 * the Surge repository — not the TUI's own protocol.
 */

/** Lifecycle events this app reacts to. `batch_progress` frames are expanded by
 * Surge into individual `progress` frames, so they never reach us. */
export const SURGE_EVENT_NAMES = [
  'started',
  'progress',
  'complete',
  'paused',
  'resumed',
  'queued',
  'removed',
  'error',
  'system',
] as const

export type SurgeEventName = (typeof SURGE_EVENT_NAMES)[number]

/** `type` field, mirroring the Go `EventType` enum. */
export const SURGE_EVENT_TYPES = {
  started: 0,
  progress: 1,
  complete: 2,
  paused: 3,
  resumed: 4,
  queued: 5,
  removed: 6,
  error: 7,
} as const

export type SurgeEvent = {
  /** Event name from the `event:` line (or derived from `type`). */
  name: SurgeEventName | string
  downloadId?: string
  url?: string
  filename?: string
  destPath?: string
  /** Bytes downloaded so far. */
  downloaded?: number
  /** Total size in bytes. */
  total?: number
  /** Current transfer rate in **bytes per second** (`DownloadEvent.Speed`). */
  speed?: number
  connections?: number
  /** Average speed in bytes per second, present on `complete`. */
  avgSpeed?: number
  /** `elapsed` is a Go `time.Duration`, i.e. **nanoseconds** in JSON. */
  elapsedNs?: number
  completed?: boolean
  error?: string
  /** `system` frames can demand a full resync. */
  resyncRequired?: boolean
  message?: string
}

function toNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function toText(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

/**
 * Parses one SSE frame. Returns `null` for anything that is not a JSON object,
 * so a malformed frame can never break the stream for the caller.
 */
export function parseSurgeEvent(name: string, raw: string): SurgeEvent | null {
  let data: unknown
  try {
    data = JSON.parse(raw)
  } catch {
    return null
  }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) return null
  const record = data as Record<string, unknown>

  return {
    name,
    downloadId: toText(record.download_id),
    url: toText(record.url),
    filename: toText(record.filename),
    destPath: toText(record.dest_path),
    downloaded: toNumber(record.downloaded),
    total: toNumber(record.total),
    speed: toNumber(record.speed),
    connections: toNumber(record.connections),
    avgSpeed: toNumber(record.avg_speed),
    elapsedNs: toNumber(record.elapsed),
    completed: record.completed === true,
    error: toText(record.error),
    resyncRequired: record.resync_required === true,
    message: toText(record.message),
  }
}

/** Events that change a download's persisted state (and justify a refetch). */
export function isLifecycleEvent(name: string): boolean {
  return (
    name === 'started' ||
    name === 'complete' ||
    name === 'paused' ||
    name === 'resumed' ||
    name === 'queued' ||
    name === 'removed' ||
    name === 'error'
  )
}
