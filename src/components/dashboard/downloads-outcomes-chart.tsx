'use client'

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import type { ChartRange, DayBucket } from '@/lib/dashboard'
import { formatBytes } from '@/lib/format'

const CHART_CONFIG = {
  successful: { label: 'Successful', color: 'var(--color-emerald-500)' },
  failed: { label: 'Failed', color: 'var(--color-destructive)' },
  missing: { label: 'File missing', color: 'var(--color-amber-500)' },
} satisfies ChartConfig

/** Series order for the legend, which is hand-rolled (see below). */
const SERIES = ['successful', 'failed', 'missing'] as const

/**
 * Daily download outcomes (successful, failed, file missing) across the chosen
 * window.
 *
 * Data comes from `GET /history` (`completed_at`), not from client sampling, so
 * the chart is correct on first paint instead of filling in over time. A week
 * fits one weekday label per point; a month is labelled by date and thinned out
 * by Recharts so the axis stays readable.
 */
export function DownloadsOutcomesChart({
  data,
  range,
}: {
  data: DayBucket[]
  range: ChartRange
}) {
  const weekly = range === 7

  return (
    <div>
      {/*
        Hand-rolled legend: Recharts orders its own legend from the payload it
        generates, and the order here has to stay successful → failed → missing.
        It also lives outside `ChartContainer`, so the series colours use the
        global theme variables rather than the container-scoped `--color-*` ones.
      */}
      <ul className="mb-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        {SERIES.map((key) => (
          <li key={key} className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-[2px]"
              style={{ backgroundColor: CHART_CONFIG[key].color }}
            />
            {CHART_CONFIG[key].label}
          </li>
        ))}
      </ul>

      <ChartContainer
        config={CHART_CONFIG}
        className="aspect-auto h-[230px] w-full"
      >
        <LineChart accessibilityLayer data={data} margin={{ top: 8, right: 8 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey={weekly ? 'weekday' : 'label'}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            fontSize={weekly ? 12 : 10}
            interval={weekly ? 0 : 'preserveStartEnd'}
            minTickGap={weekly ? 0 : 16}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={4}
            width={24}
            allowDecimals={false}
            tickCount={4}
          />
          <ChartTooltip
            cursor={{ stroke: 'var(--color-border)' }}
            content={
              <ChartTooltipContent
                indicator="line"
                labelFormatter={(_value, payload) => {
                  const bucket = payload?.[0]?.payload as DayBucket | undefined
                  if (!bucket) return ''
                  return (
                    <div className="flex w-full items-center justify-between gap-4">
                      <span>{bucket.label}</span>
                      <span className="font-mono text-[11px] font-normal text-muted-foreground">
                        {formatBytes(bucket.bytes)}
                      </span>
                    </div>
                  )
                }}
              />
            }
          />
          {SERIES.map((key) => (
            <Line
              key={key}
              dataKey={key}
              type="monotone"
              stroke={CHART_CONFIG[key].color}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 3 }}
            />
          ))}
        </LineChart>
      </ChartContainer>
    </div>
  )
}
