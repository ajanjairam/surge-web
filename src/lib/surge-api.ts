import axios from 'axios'
import { api } from '@/lib/axios'

/**
 * Surge HTTP API endpoints.
 *
 * Mirrors the routes registered in `cmd/http_api.go` and the request/response
 * shapes in `cmd/root_downloads.go` of https://github.com/SurgeDM/Surge.
 * Every route except `GET /health` requires `Authorization: Bearer <token>`;
 * the token comes from `SURGE_TOKEN` in `.env.local` and is attached by the
 * axios instance in `@/lib/axios`.
 */
export const SURGE_ENDPOINTS = {
  health: '/health',
  capabilities: '/capabilities',
  download: '/download',
  downloadBatch: '/download/batch',
  downloadResult: '/download/result',
  duplicateCheck: '/download/duplicate',
  list: '/list',
  pause: '/pause',
  resume: '/resume',
  cancel: '/cancel',
  delete: '/delete',
  history: '/history',
  settings: '/settings',
} as const

export type SurgeEndpoint = (typeof SURGE_ENDPOINTS)[keyof typeof SURGE_ENDPOINTS]

/** Body of `POST /download` (cmd.DownloadRequest). */
export type DownloadRequest = {
  url: string
  filename?: string
  path?: string
  relative_to_default_dir?: boolean
  mirrors?: string[]
  workers?: number
  headers?: Record<string, string>
  skip_duplicate_warning?: boolean
}

/** Response of `POST /download`. */
export type QueuedDownload = {
  status: string
  message?: string
  id: string
  filename?: string
}

/** One row of `GET /list` (`internal/types.DownloadStatus`). */
export type DownloadStatus = {
  id: string
  url: string
  filename: string
  status: string
  progress: number
  speed: number
  total_size: number
  downloaded: number
  /** Seconds remaining (`(total - downloaded) / speed` on the server). */
  eta: number
  error?: string
  file_missing?: boolean
  dest_path?: string
  connections?: number
  added_at?: number
  /** **Milliseconds** elapsed — Surge derives B/s as `total_size * 1000 / time_taken`. */
  time_taken?: number
  avg_speed?: number
  phase?: string
}

export class SurgeApiError extends Error {
  readonly status: number | null

  constructor(message: string, status: number | null) {
    super(message)
    this.name = 'SurgeApiError'
    this.status = status
  }
}

function errorMessage(error: unknown): SurgeApiError {
  if (axios.isAxiosError(error)) {
    const axiosError = error
    const status = axiosError.response?.status ?? null
    const body = axiosError.response?.data
    // Surge answers with http.Error(...) for failures, so the body is text.
    if (typeof body === 'string' && body.trim()) {
      return new SurgeApiError(body.trim().split('\n')[0], status)
    }
    if (status === 401) {
      return new SurgeApiError('Unauthorized — check your Surge API token', status)
    }
    return new SurgeApiError(axiosError.message, status)
  }
  return new SurgeApiError(
    error instanceof Error ? error.message : 'Unknown error',
    null,
  )
}

/** Queues a download on the Surge server (`POST /download`). */
export async function enqueueDownload(
  request: DownloadRequest,
): Promise<QueuedDownload> {
  try {
    const { data } = await api.post<QueuedDownload>(
      SURGE_ENDPOINTS.download,
      request,
    )
    return data
  } catch (error) {
    throw errorMessage(error)
  }
}

/** Lists every download the server knows about (`GET /list`). */
export async function listDownloads(
  signal?: AbortSignal,
): Promise<DownloadStatus[]> {
  try {
    const { data } = await api.get<DownloadStatus[]>(SURGE_ENDPOINTS.list, {
      signal,
    })
    return Array.isArray(data) ? data : []
  } catch (error) {
    throw errorMessage(error)
  }
}

export type LifecycleAction = 'pause' | 'resume' | 'cancel' | 'delete'

const LIFECYCLE_ENDPOINTS: Record<LifecycleAction, SurgeEndpoint> = {
  pause: SURGE_ENDPOINTS.pause,
  resume: SURGE_ENDPOINTS.resume,
  cancel: SURGE_ENDPOINTS.cancel,
  delete: SURGE_ENDPOINTS.delete,
}

/** Runs a lifecycle action on one download (`?id=<id>`). */
export async function downloadAction(
  action: LifecycleAction,
  id: string,
): Promise<void> {
  try {
    await api.post(LIFECYCLE_ENDPOINTS[action], undefined, { params: { id } })
  } catch (error) {
    throw errorMessage(error)
  }
}

/**
 * One row of `GET /history`.
 *
 * Verified against a live Surge server: `completed_at` is a real unix-seconds
 * timestamp, while `created_at` is `0` in practice — same for `added_at` in
 * `GET /list`, which is why the dashboard buckets history by completion time.
 */
export type HistoryEntry = {
  id: string
  url?: string
  url_hash?: string
  filename?: string
  output_path?: string
  dest_path?: string
  total_size?: number
  downloaded?: number
  status?: string
  /** Present on `GET /list`; history only sends it on some Surge builds. */
  file_missing?: boolean
  created_at?: number
  completed_at?: number
  /** **Milliseconds** elapsed, same unit as `GET /list`. */
  time_taken?: number
  avg_speed?: number
  rate_limit_set?: boolean
  min_chunk_size?: number
}

/** Lists completed (and failed) downloads the server kept in its history. */
export async function listHistory(
  signal?: AbortSignal,
): Promise<HistoryEntry[]> {
  try {
    const { data } = await api.get<HistoryEntry[]>(SURGE_ENDPOINTS.history, {
      signal,
    })
    return Array.isArray(data) ? data : []
  } catch (error) {
    throw errorMessage(error)
  }
}

/** Fetches one download with all of its fields (`GET /download?id=`). */
export async function getDownload(
  id: string,
  signal?: AbortSignal,
): Promise<DownloadStatus> {
  try {
    const { data } = await api.get<DownloadStatus>(SURGE_ENDPOINTS.download, {
      params: { id },
      signal,
    })
    return data
  } catch (error) {
    throw errorMessage(error)
  }
}

/** Asks the server whether a URL is already known (`POST /download/duplicate`). */
export async function checkDuplicate(url: string): Promise<boolean> {
  try {
    const { data } = await api.post<{ exists: boolean }>(
      SURGE_ENDPOINTS.duplicateCheck,
      { url },
    )
    return data.exists
  } catch (error) {
    throw errorMessage(error)
  }
}
