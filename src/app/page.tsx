'use client'

import {
  Activity,
  ArrowUpRight,
  BarChart3,
  Clock,
  Download,
  Gauge,
  Layers,
  LayoutDashboard,
  Loader2,
  Plus,
  TriangleAlert,
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { DownloadsOutcomesChart } from '@/components/dashboard/downloads-outcomes-chart'
import { RangeToggle } from '@/components/dashboard/range-toggle'
import { StatCard } from '@/components/dashboard/stat-card'
import { ConnectionDot } from '@/components/connection-chip'
import { SectionHeading } from '@/components/section-heading'
import { Button } from '@/components/ui/button'
import { useLiveTransfer } from '@/hooks/use-download-speed'
import { useDownloadsQuery } from '@/hooks/use-downloads'
import { useHealthState } from '@/hooks/use-health-state'
import { useHistoryQuery } from '@/hooks/use-history'
import {
  dailyActivity,
  historyTotals,
  missingFileIds,
  recentCompletions,
  summarize,
  type ChartRange,
} from '@/lib/dashboard'
import { isActive, isFailed, isPaused } from '@/lib/download-status'
import { formatBytes, formatShortDateTime, formatSpeed } from '@/lib/format'
import type { HistoryEntry } from '@/lib/surge-api'

function historyName(entry: HistoryEntry): string {
  const filename = entry.filename?.trim() ?? ''
  if (filename && !/^https?:\/\//i.test(filename)) return filename
  const path = entry.dest_path?.split('/').filter(Boolean).pop()
  return path ?? filename ?? 'Untitled download'
}

export default function DashboardPage() {
  const { isConnected, connection, report } = useHealthState()

  const { data: queue, isPending: queuePending } = useDownloadsQuery({
    enabled: isConnected,
  })
  const { data: history, isPending: historyPending } = useHistoryQuery({
    enabled: isConnected,
  })

  const live = useMemo(() => {
    const items = queue ?? []
    const active = items.filter((item) => isActive(item.status))
    return {
      active: active.length,
      activeIds: active.map((item) => item.id),
      paused: items.filter((item) => isPaused(item.status)).length,
      failed: items.filter((item) => isFailed(item.status)).length,
      speed: active.reduce((total, item) => total + (item.speed ?? 0), 0),
      remaining: active.reduce(
        (total, item) =>
          total + Math.max(0, (item.total_size ?? 0) - (item.downloaded ?? 0)),
        0,
      ),
    }
  }, [queue])

  // The two transfer numbers move with the SSE stream; the counts above still
  // come from the poll, because a progress frame carries no status.
  const transfer = useLiveTransfer(live.activeIds)
  const liveSpeed = transfer.sampled ? transfer.speed : live.speed
  const liveRemaining = transfer.sampled ? transfer.remaining : live.remaining

  const [range, setRange] = useState<ChartRange>(7)

  // `GET /history` cannot tell us a file is gone — only the live `GET /list`
  // check carries `file_missing`, so the two are joined by download id.
  const missingIds = useMemo(() => missingFileIds(queue ?? []), [queue])

  const series = useMemo(
    () => dailyActivity(history ?? [], range, missingIds),
    [history, range, missingIds],
  )
  const seriesStats = useMemo(() => summarize(series), [series])
  const allTime = useMemo(
    () => historyTotals(history ?? [], missingIds),
    [history, missingIds],
  )
  const recent = useMemo(() => recentCompletions(history ?? [], 6), [history])

  const pending = queuePending || historyPending

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
            <ConnectionDot state={connection} />
            <span className="min-w-0 truncate">
              {isConnected
                ? report?.ok
                  ? `Surge reachable · ${report.latencyMs} ms`
                  : 'Surge unreachable'
                : 'Live checks paused — connect from the status page.'}
            </span>
          </p>
        </div>
        <Button asChild>
          <Link href="/add">
            <Plus className="size-4" />
            New download
          </Link>
        </Button>
      </div>

      <section>
        <SectionHeading icon={<LayoutDashboard className="size-3.5" />}>
          Overview
        </SectionHeading>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            icon={<Activity className="size-3.5" />}
            label="Active now"
            value={live.active}
            hint={
              live.active > 0 ? `${formatBytes(liveRemaining)} left` : 'Idle'
            }
            tone="active"
          />
          <StatCard
            icon={<Gauge className="size-3.5" />}
            label="Speed now"
            value={formatSpeed(liveSpeed)}
            hint="Sum of active transfers"
          />
          <StatCard
            icon={<Download className="size-3.5" />}
            label="Completed"
            value={allTime.successful}
            hint={
              allTime.count === 0
                ? 'All time · nothing yet'
                : allTime.failed + allTime.missing > 0
                  ? `All time · ${allTime.failed + allTime.missing} not ok`
                  : 'All time · no failures'
            }
            tone="completed"
          />
          <StatCard
            icon={<Layers className="size-3.5" />}
            label="Downloaded"
            value={formatBytes(allTime.bytes)}
            hint={`All time · ${allTime.perDay.toFixed(1)}/day`}
          />
        </div>
      </section>

      <section>
        <SectionHeading
          icon={<BarChart3 className="size-3.5" />}
          action={<RangeToggle value={range} onChange={setRange} />}
        >
          Outcomes · last {range} days
        </SectionHeading>

        <div className="rounded-2xl border bg-card p-3 shadow-sm sm:p-5">
          {historyPending ? (
            <div className="flex h-[220px] items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading history…
            </div>
          ) : (
            <DownloadsOutcomesChart data={series} range={range} />
          )}

          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t pt-3 text-xs text-muted-foreground">
            <span>{seriesStats.count} downloads</span>
            <span className="text-emerald-600 dark:text-emerald-400">
              {seriesStats.successful} ok
            </span>
            {seriesStats.failed > 0 && (
              <span className="text-destructive">
                {seriesStats.failed} failed
              </span>
            )}
            {seriesStats.missing > 0 && (
              <span className="text-amber-600 dark:text-amber-400">
                {seriesStats.missing} missing
              </span>
            )}
            <span>{formatBytes(seriesStats.bytes)}</span>
            {live.paused + live.failed > 0 && (
              <span className="flex items-center gap-1">
                <TriangleAlert className="size-3.5 text-amber-500" />
                {live.paused} paused · {live.failed} failed
              </span>
            )}
          </p>
        </div>
      </section>

      <section>
        <SectionHeading
          icon={<Clock className="size-3.5" />}
          action={
            <Link
              href="/downloads"
              className="flex shrink-0 items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              All downloads
              <ArrowUpRight className="size-3" />
            </Link>
          }
        >
          Recently completed
        </SectionHeading>

        <div className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
          {pending && recent.length === 0 ? (
            <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading…
            </p>
          ) : recent.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              Nothing finished yet. Queue a URL from{' '}
              <Link href="/add" className="underline underline-offset-2">
                /add
              </Link>
              .
            </p>
          ) : (
            <ul className="flex flex-col divide-y">
              {recent.map((entry) => (
                <li key={entry.id} className="first:pt-0 last:pb-0">
                  <Link
                    href={`/downloads/${entry.id}`}
                    title={entry.dest_path ?? entry.filename}
                    className="group -mx-2 flex items-start gap-2 rounded-lg px-2 py-2.5 transition-colors hover:bg-muted/60"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-sm font-medium break-words group-hover:underline group-hover:underline-offset-2">
                        {historyName(entry)}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3 shrink-0" />
                          {formatShortDateTime(entry.completed_at)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatBytes(entry.total_size ?? 0)}</span>
                        {missingIds.has(entry.id) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-sans text-amber-600 dark:text-amber-400">
                              file missing
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    <ArrowUpRight className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </>
  )
}
