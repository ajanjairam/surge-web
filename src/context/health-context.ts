import { createContext } from 'react'
import type { HealthReport } from '@/lib/health'

export type ConnectionState =
  | 'disconnected'
  | 'checking'
  | 'connected'
  | 'unreachable'

export type HealthContextValue = {
  report: HealthReport | null
  isChecking: boolean
  /** True while the poller is running. */
  isConnected: boolean
  connection: ConnectionState
  connect: () => void
  disconnect: () => void
  toggle: () => void
  refresh: () => Promise<void>
}

export const HealthContext = createContext<HealthContextValue | null>(null)
