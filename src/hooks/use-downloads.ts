import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { DOWNLOADS_POLL_MS } from '@/lib/polling'
import {
  downloadAction,
  getDownload,
  listDownloads,
  type DownloadStatus,
  type LifecycleAction,
} from '@/lib/surge-api'

export { DOWNLOADS_POLL_MS } from '@/lib/polling'
export const DOWNLOADS_QUERY_KEY = ['surge', 'downloads'] as const
export const DOWNLOAD_DETAIL_KEY = ['surge', 'download'] as const

export const downloadDetailKey = (id: string) =>
  [...DOWNLOAD_DETAIL_KEY, id] as const

/** Polls `GET /list` every 8s through React Query. */
export function useDownloadsQuery({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery<DownloadStatus[]>({
    queryKey: DOWNLOADS_QUERY_KEY,
    queryFn: ({ signal }) => listDownloads(signal),
    enabled,
    refetchInterval: DOWNLOADS_POLL_MS,
  })
}

/** Polls one download's full details (`GET /download?id=`). */
export function useDownloadQuery(
  id: string,
  { enabled = true }: { enabled?: boolean } = {},
) {
  return useQuery<DownloadStatus>({
    queryKey: downloadDetailKey(id),
    queryFn: ({ signal }) => getDownload(id, signal),
    enabled: enabled && Boolean(id),
    refetchInterval: DOWNLOADS_POLL_MS,
  })
}

/** Pause / resume / cancel / delete, refetching the queue when it settles. */
export function useDownloadAction() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ action, id }: { action: LifecycleAction; id: string }) =>
      downloadAction(action, id),
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: DOWNLOADS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: DOWNLOAD_DETAIL_KEY }),
      ])
    },
  })
}
