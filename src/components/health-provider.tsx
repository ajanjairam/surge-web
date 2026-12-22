import { useCallback, useMemo, useState, type ReactNode } from 'react'
import {
  HealthContext,
  type ConnectionState,
  type HealthContextValue,
} from '@/context/health-context'
import { useHealthQuery } from '@/hooks/use-health'

/** Owns the single health query shared by the navbar and the status page. */
export function HealthProvider({ children }: { children: ReactNode }) {
  const [isConnected, setIsConnected] = useState(true)
  const { data: report, isPending, isFetching, refetch } = useHealthQuery({
    enabled: isConnected,
  })

  const connect = useCallback(() => setIsConnected(true), [])
  const disconnect = useCallback(() => setIsConnected(false), [])
  const toggle = useCallback(() => setIsConnected((current) => !current), [])
  const refresh = useCallback(async () => {
    await refetch()
  }, [refetch])

  const connection: ConnectionState = useMemo(() => {
    if (!isConnected) return 'disconnected'
    if (isPending && !report) return 'checking'
    return report?.ok ? 'connected' : 'unreachable'
  }, [isConnected, isPending, report])

  const value = useMemo<HealthContextValue>(
    () => ({
      report: report ?? null,
      isChecking: isFetching,
      isConnected,
      connection,
      connect,
      disconnect,
      toggle,
      refresh,
    }),
    [
      report,
      isFetching,
      isConnected,
      connection,
      connect,
      disconnect,
      toggle,
      refresh,
    ],
  )

  return <HealthContext.Provider value={value}>{children}</HealthContext.Provider>
}
