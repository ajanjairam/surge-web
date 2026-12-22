'use client'

import { QueryClientProvider } from '@tanstack/react-query'
import { SessionProvider } from 'next-auth/react'
import type { ReactNode } from 'react'
import { HealthProvider } from '@/components/health-provider'
import { ThemeProvider } from '@/components/theme-provider'
import { queryClient } from '@/lib/query-client'

/** Client-side providers shared by every page. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <HealthProvider>{children}</HealthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SessionProvider>
  )
}
