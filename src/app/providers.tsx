'use client'

import { QueryClientProvider } from '@tanstack/react-query'
import { SessionProvider } from 'next-auth/react'
import type { ReactNode } from 'react'
import { HealthProvider } from '@/components/health-provider'
import { SurgeEventsProvider } from '@/components/surge-events-provider'
import { ThemeProvider } from '@/components/theme-provider'
import { queryClient } from '@/lib/query-client'

/** Client-side providers shared by every page. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <HealthProvider>
            {/* Needs the health state (to know when to stream) and the query
                client (to invalidate polls on lifecycle events). */}
            <SurgeEventsProvider>{children}</SurgeEventsProvider>
          </HealthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SessionProvider>
  )
}
