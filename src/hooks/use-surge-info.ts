import { useQuery } from '@tanstack/react-query'
import type { SurgeInfo } from '@/app/api/surge/info/route'
import { api } from '@/lib/axios'
import { HEALTH_POLL_MS } from '@/lib/polling'

export const SURGE_INFO_QUERY_KEY = ['surge', 'info'] as const

/** Connection details for the status page (endpoint + token state). */
export function useSurgeInfo({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery<SurgeInfo>({
    queryKey: SURGE_INFO_QUERY_KEY,
    queryFn: async () => {
      const { data } = await api.get<SurgeInfo>('info')
      return data
    },
    enabled,
    refetchInterval: HEALTH_POLL_MS,
    staleTime: 10_000,
  })
}
