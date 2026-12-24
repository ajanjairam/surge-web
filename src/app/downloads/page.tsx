'use client'

import Link from 'next/link'
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Inbox,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import { memo, useCallback, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDownloadAction, useDownloadsQuery } from '@/hooks/use-downloads'
import { useIsMounted } from '@/hooks/use-is-mounted'
import { useHealthState } from '@/hooks/use-health-state'
import {
  BAR_CLASS,
  COMPLETED_STATES,
  TONE_CLASS,
  displayName,
  isActive,
  isFailed,
  isPaused,
  statusInfo,
} from '@/lib/download-status'
import { formatBytes, formatEta, formatPercent, formatSpeed } from '@/lib/format'
import type { DownloadStatus, LifecycleAction } from '@/lib/surge-api'
import { cn } from '@/lib/utils'

type Filter = 'all' | 'active' | 'completed' | 'failed'
type SortKey = 'recent' | 'oldest' | 'name' | 'status'

const PAGE_SIZES = [25, 50, 100] as const
const DEFAULT_PAGE_SIZE = 25

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'recent', label: 'Newest first' },
  { key: 'oldest', label: 'Oldest first' },
  { key: 'name', label: 'Name (A–Z)' },
  { key: 'status', label: 'Status' },
]

export default function DownloadsPage() {
  const { isConnected } = useHealthState()
  const {
    data: items,
    error: queryError,
    isFetching: isRefreshing,
    refetch,
  } = useDownloadsQuery({ enabled: isConnected })
  const action = useDownloadAction()

  // `isFetching` is true during the server render too, so the busy variant of the
  // refresh control must wait for the client (see `useIsMounted`).
  const mounted = useIsMounted()
  const refreshing = mounted && isRefreshing

  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<SortKey>('recent')
  const [query, setQuery] = useState('')
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE)
  const [page, setPage] = useState(1)

  const error = queryError
    ? queryError instanceof Error
      ? queryError.message
      : String(queryError)
    : null
  const actionError = action.error
    ? action.error instanceof Error
      ? action.error.message
      : String(action.error)
    : null
  const busyId = action.isPending ? (action.variables?.id ?? null) : null

  const sorted = useMemo(() => {
    const list = items ?? []
    // `added_at` is 0 on some servers, so fall back to the order the server
    // returned (oldest → newest) for recency tie-breaks.
    const serverIndex = new Map(list.map((item, index) => [item.id, index]))
    const addedAt = (item: DownloadStatus) =>
      item.added_at && item.added_at > 0 ? item.added_at : 0
    const index = (item: DownloadStatus) => serverIndex.get(item.id) ?? 0

    const next = [...list]
    switch (sort) {
      case 'oldest':
        next.sort((a, b) => addedAt(a) - addedAt(b) || index(a) - index(b))
        break
      case 'name':
        next.sort((a, b) =>
          displayName(a).localeCompare(displayName(b), undefined, {
            sensitivity: 'base',
            numeric: true,
          }),
        )
        break
      case 'status':
        next.sort(
          (a, b) =>
            statusInfo(a.status).label.localeCompare(statusInfo(b.status).label) ||
            index(b) - index(a),
        )
        break
      case 'recent':
      default:
        next.sort((a, b) => addedAt(b) - addedAt(a) || index(b) - index(a))
        break
    }
    return next
  }, [items, sort])

  const counts = useMemo(() => {
    const list = items ?? []
    return {
      all: list.length,
      active: list.filter((item) => isActive(item.status)).length,
      completed: list.filter((item) => COMPLETED_STATES.has(item.status.toLowerCase())).length,
      failed: list.filter((item) => isFailed(item.status)).length,
    }
  }, [items])

  const visible = useMemo(() => {
    const byState = sorted.filter((item) => {
      if (filter === 'active') return isActive(item.status)
      if (filter === 'completed')
        return COMPLETED_STATES.has(item.status.toLowerCase())
      if (filter === 'failed') return isFailed(item.status)
      return true
    })

    const needle = query.trim().toLowerCase()
    if (!needle) return byState

    return byState.filter((item) =>
      [displayName(item), item.filename, item.dest_path, item.url]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(needle)),
    )
  }, [filter, query, sorted])

  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize))
  const currentPage = Math.min(Math.max(1, page), pageCount)
  const pageStart = (currentPage - 1) * pageSize
  const pageItems = useMemo(
    () => visible.slice(pageStart, pageStart + pageSize),
    [visible, pageStart, pageSize],
  )

  // Stable identity, so a row memoised on `onAction` only re-renders when its
  // own `item` changes — which is what keeps the SSE cache writes cheap.
  const { mutate: mutateAction } = action
  const runAction = useCallback(
    (itemId: string, kind: LifecycleAction) => {
      // The server proxy rejects unauthorised writes; no client-side check needed.
      mutateAction({ action: kind, id: itemId })
    },
    [mutateAction],
  )

  const filters: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: counts.all },
    { key: 'active', label: 'Active', count: counts.active },
    { key: 'completed', label: 'Completed', count: counts.completed },
    { key: 'failed', label: 'Failed', count: counts.failed },
  ]

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Downloads</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Everything your Surge server is tracking, refreshed every 8 seconds.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void refetch()}
          disabled={!isConnected || refreshing}
        >
          <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
          {refreshing ? 'Refreshing' : 'Refresh'}
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-1.5">
          {filters.map((entry) => (
            <button
              key={entry.key}
              type="button"
              onClick={() => {
                setFilter(entry.key)
                setPage(1)
              }}
              className={cn(
                'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                filter === entry.key
                  ? 'border-transparent bg-foreground text-background'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              {entry.label}
              <span
                className={cn(
                  'ml-1.5 font-mono',
                  filter === entry.key ? 'opacity-80' : 'opacity-60',
                )}
              >
                {entry.count}
              </span>
            </button>
          ))}
        </div>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setPage(1)
            }}
            placeholder="Filter by name or URL"
            aria-label="Filter downloads by name or URL"
            className="h-8 w-52 text-xs"
          />
          {/*
            `suppressHydrationWarning` is on the `<select>` and on every
            `<option>` because React writes `selected=""` onto the matching
            option during the server render, while the client's option props
            never contain it — a dev-only attribute mismatch. It only covers
            the element it is on, so it has to be repeated on the children.
            It also absorbs an attribute a browser extension may inject into a
            form control before hydration.
          */}
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as SortKey)
              setPage(1)
            }}
            aria-label="Sort downloads"
            suppressHydrationWarning
            className="h-8 rounded-lg border border-input bg-transparent px-2 text-xs font-medium outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
          >
            {SORT_OPTIONS.map((option) => (
              <option
                key={option.key}
                value={option.key}
                suppressHydrationWarning
              >
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {(error || actionError) && (
        <p className="flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" />
          <span className="text-destructive">{actionError ?? error}</span>
        </p>
      )}

      {!isConnected && (
        <p className="flex items-center gap-2 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          <Pause className="size-4 shrink-0" />
          Disconnected — connect from the navbar to load the queue.
        </p>
      )}

      {isConnected && items === undefined && !error && (
        <p className="flex items-center gap-2 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
          <Loader2 className="size-4 shrink-0 animate-spin" />
          Loading the queue…
        </p>
      )}

      {isConnected && items !== undefined && visible.length === 0 && (
        <div className="rounded-2xl border bg-card p-10 text-center shadow-sm">
          <Inbox className="mx-auto size-6 text-muted-foreground" />
          <p className="mt-3 text-sm font-medium">Nothing here</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {query.trim()
              ? 'No downloads match your filter.'
              : filter === 'all'
                ? 'Queue a download to get started.'
                : 'No downloads in this state.'}
          </p>
        </div>
      )}

      {visible.length > 0 && (
        <>
          <ul className="flex flex-col gap-2">
            {pageItems.map((item) => (
              <DownloadRow
                key={item.id}
                item={item}
                busy={busyId === item.id}
                onAction={runAction}
              />
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>
              Showing{' '}
              <span className="font-mono text-foreground">
                {pageStart + 1}–{pageStart + pageItems.length}
              </span>{' '}
              of <span className="font-mono text-foreground">{visible.length}</span>
            </span>

            <div className="flex items-center gap-2">
              <label htmlFor="page-size" className="sr-only">
                Rows per page
              </label>
              <select
                id="page-size"
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value))
                  setPage(1)
                }}
                suppressHydrationWarning
                className="h-8 rounded-lg border border-input bg-transparent px-2 text-xs font-medium outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
              >
                {PAGE_SIZES.map((size) => (
                  <option key={size} value={size} suppressHydrationWarning>
                    {size} / page
                  </option>
                ))}
              </select>

              <Button
                variant="outline"
                size="icon-xs"
                title="Previous page"
                aria-label="Previous page"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <span className="font-mono">
                Page {currentPage} / {pageCount}
              </span>
              <Button
                variant="outline"
                size="icon-xs"
                title="Next page"
                aria-label="Next page"
                disabled={currentPage >= pageCount}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        </>
      )}
    </>
  )
}

/**
 * `memo` is load-bearing now that progress frames rewrite the list cache: a
 * frame replaces only the row it belongs to, and every other row keeps its
 * object identity, so only that one row re-renders.
 */
const DownloadRow = memo(function DownloadRow({
  item,
  busy,
  onAction,
}: {
  item: DownloadStatus
  busy: boolean
  onAction: (id: string, action: LifecycleAction) => void
}) {
  const { label, tone } = statusInfo(item.status)
  const progress = Math.min(100, Math.max(0, item.progress ?? 0))
  const active = isActive(item.status)
  const paused = isPaused(item.status)
  const failed = isFailed(item.status)
  const finished = COMPLETED_STATES.has(item.status.toLowerCase())

  return (
    <li className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <Link
            href={`/downloads/${item.id}`}
            className="block truncate text-sm font-medium hover:underline"
            title={item.filename || item.url}
          >
            {displayName(item)}
          </Link>
          <p
            className="truncate font-mono text-xs text-muted-foreground"
            title={item.dest_path || item.url}
          >
            {item.dest_path || item.url}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[11px] font-semibold',
              TONE_CLASS[tone],
            )}
          >
            {label}
          </span>

          {active && (
            <>
              <Button
                variant="ghost"
                size="icon-xs"
                title="Pause"
                disabled={busy}
                onClick={() => onAction(item.id, 'pause')}
                className="cursor-pointer"
              >
                <Pause className="size-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon-xs"
                title="Cancel"
                disabled={busy}
                onClick={() => onAction(item.id, 'cancel')}
                className="cursor-pointer"
              >
                <X className="size-3.5" />
              </Button>
            </>
          )}

          {(paused || failed) && (
            <Button
              variant="ghost"
              size="icon-xs"
              title="Resume"
              disabled={busy}
              onClick={() => onAction(item.id, 'resume')}
              className="cursor-pointer"
            >
              <Play className="size-3.5" />
            </Button>
          )}

          {!active && (
            <Button
              variant="ghost"
              size="icon-xs"
              title="Remove from queue"
              disabled={busy}
              onClick={() => onAction(item.id, 'delete')}
              className="cursor-pointer text-destructive hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn('h-full rounded-full transition-[width] duration-500', BAR_CLASS[tone])}
          style={{ width: `${finished ? 100 : progress}%` }}
        />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-muted-foreground">
        <span>{formatPercent(finished ? 100 : progress)}</span>
        <span>
          {formatBytes(item.downloaded)} / {formatBytes(item.total_size)}
        </span>
        {active && <span>{formatSpeed(item.speed)}</span>}
        {active && item.eta > 0 && (
          <span className="flex items-center gap-1">
            <Clock className="size-3" />
            {formatEta(item.eta)} left
          </span>
        )}
        {finished && item.avg_speed ? <span>avg {formatSpeed(item.avg_speed)}</span> : null}
        {item.error && <span className="font-sans text-destructive">{item.error}</span>}
        {item.file_missing && (
          <span className="font-sans text-amber-600 dark:text-amber-400">
            file missing on disk
          </span>
        )}
      </div>
    </li>
  )
})
