import { QueryClient } from '@tanstack/react-query'

/** Shared query client — one cache for the whole app. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // The Surge server is polled on an interval, so avoid extra work.
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 0,
    },
    mutations: {
      retry: 0,
    },
  },
})
