'use client'

import { cn } from '@/lib/utils'

import type { ChartRange } from '@/lib/dashboard'

/** Windows the outcomes chart can show. */
const RANGE_OPTIONS = [
  { value: 7, short: '7d', name: 'last 7 days' },
  { value: 30, short: '30d', name: 'last 30 days' },
] as const satisfies readonly {
  value: ChartRange
  short: string
  name: string
}[]

/**
 * Two-slot segmented switch (7 days / 30 days) used in the chart section
 * heading. Rendered as radios so keyboard and screen-reader behaviour matches
 * the visual toggle instead of being two unrelated buttons.
 */
export function RangeToggle({
  value,
  onChange,
}: {
  value: ChartRange
  onChange: (range: ChartRange) => void
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Chart range"
      className="flex shrink-0 items-center gap-0.5 rounded-full border p-0.5"
    >
      {RANGE_OPTIONS.map((option) => {
        const selected = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={option.name}
            title={option.name}
            onClick={() => onChange(option.value)}
            className={cn(
              'cursor-pointer rounded-full px-2 py-0.5 font-mono text-[11px] font-medium transition-colors',
              selected
                ? 'bg-muted text-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {option.short}
          </button>
        )
      })}
    </div>
  )
}
