import { useContext } from 'react'
import { HealthContext, type HealthContextValue } from '@/context/health-context'

/** Read the shared Surge connection state (polled in `HealthProvider`). */
export function useHealthState(): HealthContextValue {
  const value = useContext(HealthContext)
  if (!value) {
    throw new Error('useHealthState must be used inside <HealthProvider>')
  }
  return value
}
