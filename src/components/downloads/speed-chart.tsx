'use client'

import { memo } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import { formatSpeed, formatSpeedAxis } from '@/lib/format'
import type { SpeedSample } from '@/lib/speed-series'

const CHART_CONFIG = {
  bps: { label: 'Speed', color: 'var(--color-sky-500)' },
} satisfies ChartConfig

const clockTime = (value: number) =>
  new Date(value).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })

/**
 * Live transfer rate while a download is running.
 *
 * Data comes from the SSE stream (`/api/surge/events`), not from the 8 s poll,
 * so the curve has one point per Surge progress tick and real timestamps. The
 * axis is time rather than sample index, which keeps pauses and reconnects
 * visible as gaps instead of smoothing them over.
 */
export const SpeedChart = memo(function SpeedChart({
  points,
  avgBps,
  paused = false,
}: {
  points: readonly SpeedSample[]
  /** Surge's `avg_speed`, drawn as a dashed reference line. */
  avgBps?: number
  paused?: boolean
}) {
  const showAverage = Boolean(avgBps && avgBps > 0)

  return (
    <ChartContainer
      config={CHART_CONFIG}
      className="h-40 w-full sm:h-52"
      aria-label={`Download speed over time, ${points.length} samples${
        showAverage ? `, average ${formatSpeed(avgBps ?? 0)}` : ''
      }`}
    >
      <LineChart data={points as SpeedSample[]} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="t"
          type="number"
          scale="time"
          domain={['dataMin', 'dataMax']}
          minTickGap={40}
          tickFormatter={clockTime}
          tickLine={false}
          axisLine={false}
        />
        <YAxis
          width={52}
          domain={[0, 'auto']}
          tickFormatter={formatSpeedAxis}
          tickLine={false}
          axisLine={false}
        />
        {showAverage && (
          <ReferenceLine
            y={avgBps}
            stroke="var(--color-muted-foreground)"
            strokeDasharray="4 4"
            label={{
              value: 'avg',
              position: 'insideTopRight',
              className: 'fill-muted-foreground text-[10px]',
            }}
          />
        )}
        <ChartTooltip
          content={
            <ChartTooltipContent
              labelFormatter={(value) =>
                typeof value === 'number' ? clockTime(value) : ''
              }
              formatter={(value) => formatSpeed(Number(value))}
              indicator="line"
            />
          }
        />
        <Line
          dataKey="bps"
          type="monotone"
          stroke="var(--color-bps)"
          strokeWidth={2}
          // Recharts' entry animation restarts on every data swap; at ~1 Hz that
          // looks like the line is constantly redrawing itself.
          isAnimationActive={false}
          dot={false}
          activeDot={paused ? false : { r: 3 }}
          // A gap (pause, reconnect) is real information — do not bridge it.
          connectNulls={false}
        />
      </LineChart>
    </ChartContainer>
  )
})
