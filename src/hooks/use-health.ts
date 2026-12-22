import { useQuery } from '@tanstack/react-query'
import { checkHealth, type HealthReport } from '@/lib/health'
import { HEALTH_POLL_MS } from '@/lib/polling'

export const POLL_INTERVAL_MS = HEALTH_POLL_MS
export const HEALTH_QUERY_KEY = ['surge', 'health'] as const

type UseHealthQueryOptions = {
  /** When false the query is paused and no request is in flight. */
  enabled?: boolean
}

/**
 * Polls `GET /health` every 30s through React Query.
 * `refetchInterval` pauses automatically while the tab is hidden.
 */
export function useHealthQuery({ enabled = true }: UseHealthQueryOptions = {}) {
  return useQuery<HealthReport>({
    queryKey: HEALTH_QUERY_KEY,
    queryFn: ({ signal }) => checkHealth(signal),
    enabled,
    refetchInterval: HEALTH_POLL_MS,
    refetchOnWindowFocus: true,
  })
}
