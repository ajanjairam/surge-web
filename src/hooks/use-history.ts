import { useQuery } from '@tanstack/react-query'
import { HISTORY_POLL_MS } from '@/lib/polling'
import { listHistory, type HistoryEntry } from '@/lib/surge-api'

export const HISTORY_QUERY_KEY = ['surge', 'history'] as const

/**
 * Polls `GET /history` once a minute. History only changes when a download
 * finishes, so this is far cheaper than the 8 s queue poll.
 */
export function useHistoryQuery({
  enabled = true,
}: { enabled?: boolean } = {}) {
  return useQuery<HistoryEntry[]>({
    queryKey: HISTORY_QUERY_KEY,
    queryFn: ({ signal }) => listHistory(signal),
    enabled,
    refetchInterval: HISTORY_POLL_MS,
    staleTime: 30_000,
  })
}
