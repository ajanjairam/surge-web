import axios from 'axios'
import { api } from '@/lib/axios'

export type HealthReport = {
  ok: boolean
  httpStatus: number | null
  latencyMs: number
  checkedAt: number
  body: unknown
  error: string | null
}

const HEALTHY_WORDS = /^(ok|okay|healthy|up|pass|serving|running)$/i

function declaredStatus(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null
  const status = (body as Record<string, unknown>).status
  return typeof status === 'string' ? status : null
}

function describeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED') return 'Request timed out'
    if (error.code === 'ERR_NETWORK') return 'Network error — endpoint unreachable'
    return error.message
  }
  return error instanceof Error ? error.message : 'Unknown error'
}

/** Calls `${SURGE_ENDPOINT}/health` and normalises the result. */
export async function checkHealth(signal?: AbortSignal): Promise<HealthReport> {
  const startedAt = performance.now()

  try {
    const response = await api.get('/health', {
      signal,
      validateStatus: () => true,
    })
    const latencyMs = Math.round(performance.now() - startedAt)
    const reported = declaredStatus(response.data)
    const httpOk = response.status >= 200 && response.status < 300
    const ok = httpOk && (reported === null || HEALTHY_WORDS.test(reported))

    return {
      ok,
      httpStatus: response.status,
      latencyMs,
      checkedAt: Date.now(),
      body: response.data,
      error: ok
        ? null
        : httpOk
          ? `Endpoint reported status "${reported}"`
          : `Endpoint responded with HTTP ${response.status}`,
    }
  } catch (error) {
    if (axios.isCancel(error) || signal?.aborted) throw error

    return {
      ok: false,
      httpStatus: null,
      latencyMs: Math.round(performance.now() - startedAt),
      checkedAt: Date.now(),
      body: null,
      error: describeError(error),
    }
  }
}
