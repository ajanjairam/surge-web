/**
 * Polling cadences for every React Query interval in the app.
 *
 * Kept in one place so the health check, the connection info and the download
 * queue can never drift apart, and so the cost of the polling is obvious at a
 * glance. React Query stops the timers while the tab is hidden
 * (`refetchIntervalInBackground` defaults to false), so these are upper bounds.
 */

/** `GET /health` and `GET /info` — cheap, user-visible liveness. */
export const HEALTH_POLL_MS = 30_000

/** `GET /list` and `GET /download?id=` — progress bars need to feel live. */
export const DOWNLOADS_POLL_MS = 8_000

/** `GET /history` — only changes when a download finishes. */
export const HISTORY_POLL_MS = 60_000
