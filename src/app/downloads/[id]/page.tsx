'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { use, useState } from 'react'
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Braces,
  Clock,
  FileText,
  Gauge,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { SpeedChart } from '@/components/downloads/speed-chart'
import { SectionHeading } from '@/components/section-heading'
import { Button } from '@/components/ui/button'
import type { StreamState } from '@/context/surge-events-context'
import { useDownloadSpeedSeries, useSurgeStreamState } from '@/hooks/use-download-speed'
import { useDownloadAction, useDownloadQuery } from '@/hooks/use-downloads'
import { useHealthState } from '@/hooks/use-health-state'
import {
  BAR_CLASS,
  TONE_CLASS,
  displayName,
  isActive,
  isCompleted,
  isFailed,
  isPaused,
  statusInfo,
} from '@/lib/download-status'
import {
  formatBytes,
  formatDateTime,
  formatDurationMs,
  formatEta,
  formatPercent,
  formatSpeed,
} from '@/lib/format'
import type { DownloadStatus, LifecycleAction } from '@/lib/surge-api'
import { cn } from '@/lib/utils'

/** Keys rendered in the curated sections below. */
const CURATED = new Set([
  'id',
  'url',
  'filename',
  'status',
  'progress',
  'total_size',
  'downloaded',
  'speed',
  'eta',
  'avg_speed',
  'connections',
  'time_taken',
  'added_at',
  'dest_path',
  'error',
  'file_missing',
  'phase',
])

function Field({
  label,
  value,
  mono = false,
  title,
}: {
  label: string
  value: ReactNode
  mono?: boolean
  title?: string
}) {
  return (
    // `min-w-0` stops a long nowrap value from propagating its min-content width
    // up through the card, which otherwise widened the whole page.
    <div className="flex min-w-0 items-start justify-between gap-4 border-b py-1.5 last:border-b-0">
      <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
      <span
        // `min-w-0` is required: `truncate` alone cannot shrink inside a flex row,
        // so a long mono value (id, path) used to widen the whole card and force
        // the mobile page into a zoomed-out 1200 px layout.
        className={cn(
          'min-w-0 truncate text-right text-xs',
          mono && 'font-mono',
        )}
        title={title}
      >
        {value}
      </span>
    </div>
  )
}

/** Small label next to the chart: what the curve is doing right now. */
function speedBadge(status: string, stream: StreamState): string {
  if (isCompleted(status)) return 'final'
  if (isFailed(status)) return 'stopped'
  if (isPaused(status)) return 'paused'
  if ((status ?? '').toLowerCase() === 'downloading') {
    if (stream === 'live') return 'live'
    if (stream === 'reconnecting') return 'reconnecting'
    return 'connecting'
  }
  return 'waiting'
}

function fieldValue(key: string, value: unknown): ReactNode {
  if (value === null || value === undefined || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'yes' : 'no'
  switch (key) {
    case 'total_size':
    case 'downloaded':
      return formatBytes(Number(value))
    case 'speed':
    case 'avg_speed':
      return formatSpeed(Number(value))
    case 'eta':
      // Surge reports ETA in seconds (remaining / bytes-per-second).
      return formatEta(Number(value))
    case 'time_taken':
      // Surge reports time_taken in milliseconds, not seconds.
      return formatDurationMs(Number(value))
    case 'progress':
      return formatPercent(Number(value))
    case 'added_at':
      return formatDateTime(Number(value))
    default:
      if (typeof value === 'object') return JSON.stringify(value)
      return String(value)
  }
}

export default function DownloadDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = use(params)
  const router = useRouter()
  const { isConnected } = useHealthState()
  const { data, error, isPending, isFetching, refetch } = useDownloadQuery(id, {
    enabled: isConnected,
  })
  const action = useDownloadAction()

  // Speed history comes from the SSE stream, not from the 8 s poll.
  const [speedWindow, setSpeedWindow] = useState<60 | 300>(60)
  const speedPoints = useDownloadSpeedSeries(id, speedWindow)
  const streamState = useSurgeStreamState()

  const busy = action.isPending

  function act(kind: LifecycleAction) {
    action.mutate(
      { action: kind, id },
      {
        onSuccess: () => {
          if (kind === 'delete') router.push('/downloads')
        },
      },
    )
  }

  if (isPending) {
    return (
      <p className="flex items-center gap-2 rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
        <Loader2 className="size-4 shrink-0 animate-spin" />
        Loading download…
      </p>
    )
  }

  if (error || !data) {
    return (
      <>
        <Link
          href="/downloads"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3.5" />
          Downloads
        </Link>
        <div className="rounded-2xl border bg-card p-10 text-center shadow-sm">
          <AlertTriangle className="mx-auto size-6 text-destructive" />
          <p className="mt-3 text-sm font-medium">Download not available</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {error instanceof Error ? error.message : 'This download could not be loaded.'}
          </p>
        </div>
      </>
    )
  }

  const item: DownloadStatus = data
  const { label, tone } = statusInfo(item.status)
  const progress = Math.min(100, Math.max(0, item.progress ?? 0))
  const extras = Object.entries(item as Record<string, unknown>).filter(
    ([key]) => !CURATED.has(key),
  )

  return (
    <>
      <Link
        href="/downloads"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-3.5" />
        Downloads
      </Link>

      <section className="rounded-2xl border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1
              className="text-xl font-semibold tracking-tight break-words sm:text-2xl"
              title={item.filename || item.url}
            >
              {displayName(item)}
            </h1>
            <p
              className="mt-1 truncate font-mono text-xs text-muted-foreground"
              title={item.dest_path || item.url}
            >
              {item.dest_path || item.url}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                TONE_CLASS[tone],
              )}
            >
              {label}
            </span>

            {isActive(item.status) && (
              <>
                <Button variant="ghost" size="icon-xs" title="Pause" disabled={busy} onClick={() => act('pause')}>
                  <Pause className="size-3.5" />
                </Button>
                <Button variant="ghost" size="icon-xs" title="Cancel" disabled={busy} onClick={() => act('cancel')}>
                  <X className="size-3.5" />
                </Button>
              </>
            )}

            {(isPaused(item.status) || isFailed(item.status)) && (
              <Button variant="ghost" size="icon-xs" title="Resume" disabled={busy} onClick={() => act('resume')}>
                <Play className="size-3.5" />
              </Button>
            )}

            {!isActive(item.status) && (
              <Button
                variant="ghost"
                size="icon-xs"
                title="Remove from queue"
                disabled={busy}
                onClick={() => act('delete')}
                className="cursor-pointer text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="size-3.5" />
              </Button>
            )}

            <Button
              variant="outline"
              size="sm"
              onClick={() => void refetch()}
              disabled={!isConnected || isFetching}
            >
              <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>

        <div className="mt-5 h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className={cn('h-full rounded-full transition-[width] duration-500', BAR_CLASS[tone])}
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-muted-foreground">
          <span>{formatPercent(progress)}</span>
          <span>
            {formatBytes(item.downloaded)} / {formatBytes(item.total_size)}
          </span>
          {isActive(item.status) && <span>{formatSpeed(item.speed)}</span>}
          {isActive(item.status) && item.eta > 0 && (
            <span className="flex items-center gap-1">
              <Clock className="size-3" />
              {formatEta(item.eta)} left
            </span>
          )}
        </div>

        {action.error && (
          <p className="mt-3 flex items-start gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
            {action.error instanceof Error ? action.error.message : String(action.error)}
          </p>
        )}
      </section>

      {(isActive(item.status) || speedPoints.length > 1) && (
        <section>
          <div className="flex flex-wrap items-end justify-between gap-2">
            <SectionHeading icon={<Activity className="size-3.5" />}>
              Transfer rate
            </SectionHeading>
            <div className="mb-2 flex items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">
                {speedBadge(item.status, streamState)}
              </span>
              {([60, 300] as const).map((seconds) => (
                <Button
                  key={seconds}
                  variant={speedWindow === seconds ? 'secondary' : 'ghost'}
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  onClick={() => setSpeedWindow(seconds)}
                >
                  {seconds === 60 ? '1m' : '5m'}
                </Button>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border bg-card p-3 shadow-sm sm:p-4">
            {speedPoints.length > 1 ? (
              <SpeedChart
                points={speedPoints}
                avgBps={isActive(item.status) ? undefined : item.avg_speed}
                paused={!isActive(item.status)}
              />
            ) : (
              <p className="flex h-40 items-center justify-center gap-2 text-xs text-muted-foreground sm:h-52">
                <Loader2 className="size-3.5 animate-spin" />
                {streamState === 'live'
                  ? 'Collecting samples…'
                  : 'Waiting for the live event stream…'}
              </p>
            )}
          </div>
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <section>
          <SectionHeading icon={<Gauge className="size-3.5" />}>
            Transfer
          </SectionHeading>
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <Field label="Status" value={label} />
            <Field label="Progress" value={formatPercent(progress)} mono />
            <Field label="Downloaded" value={formatBytes(item.downloaded)} mono />
            <Field label="Total size" value={formatBytes(item.total_size)} mono />
            <Field label="Speed" value={formatSpeed(item.speed)} mono />
            <Field label="Average speed" value={formatSpeed(item.avg_speed ?? 0)} mono />
            <Field label="ETA" value={formatEta(item.eta)} mono />
            <Field label="Connections" value={item.connections ?? 0} mono />
            <Field
              label="Time taken"
              value={formatDurationMs(item.time_taken ?? 0)}
              mono
            />
            <Field label="Added" value={formatDateTime(item.added_at)} mono />
          </div>
        </section>

        <section>
          <SectionHeading icon={<FileText className="size-3.5" />}>
            File
          </SectionHeading>
          <div className="rounded-2xl border bg-card p-5 shadow-sm">
            <Field label="Filename" value={item.filename || '—'} mono title={item.filename} />
            <Field
              label="Destination"
              value={item.dest_path || '—'}
              mono
              title={item.dest_path}
            />
            <Field
              label="Source"
              value={
                item.url ? (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary underline-offset-2 hover:underline"
                  >
                    open link
                  </a>
                ) : (
                  '—'
                )
              }
            />
            <Field label="ID" value={item.id} mono title={item.id} />
            <Field label="Phase" value={item.phase ?? '—'} />
            <Field
              label="File on disk"
              value={item.file_missing ? 'missing' : 'present'}
            />
          </div>
        </section>
      </div>

      {item.error && (
        <section>
          <SectionHeading
            tone="destructive"
            icon={<AlertTriangle className="size-3.5" />}
          >
            Error
          </SectionHeading>
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-5">
            <p className="text-sm break-words text-destructive">{item.error}</p>
          </div>
        </section>
      )}

      {extras.length > 0 && (
        <section>
          <SectionHeading icon={<Braces className="size-3.5" />}>
            All reported fields
          </SectionHeading>
          <div className="grid gap-x-6 rounded-2xl border bg-card p-5 shadow-sm sm:grid-cols-2">
            {extras.map(([key, value]) => (
              <Field
                key={key}
                label={key}
                value={fieldValue(key, value)}
                mono
                title={String(value)}
              />
            ))}
          </div>
        </section>
      )}
    </>
  )
}
