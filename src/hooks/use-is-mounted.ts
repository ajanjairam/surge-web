import { useSyncExternalStore } from 'react'

// A store that never changes: the snapshot simply answers "is this the client".
const subscribe = () => () => {}
const getSnapshot = () => true
const getServerSnapshot = () => false

/**
 * `false` for the server render *and* the hydration render, `true` after.
 *
 * Needed for anything derived from a query's in-flight state. `isFetching` is a
 * client-runtime fact, but it is also true during the server render — the query
 * is enabled there too — so `/downloads` was server-rendered with the busy
 * variant of its refresh control ("Refreshing", a spinning icon, `disabled`)
 * while the hydrated client rendered the idle one. That is an attribute
 * mismatch, which React reports and does not patch.
 *
 * Gating on this hook makes both renders take the idle branch, and the busy
 * variant only appears once the client has actually started fetching.
 */
export function useIsMounted(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
