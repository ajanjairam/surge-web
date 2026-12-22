import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Compact KPI tile used across the dashboard grid. */
export function StatCard({
  icon,
  label,
  value,
  hint,
  tone = 'default',
}: {
  icon: ReactNode
  label: string
  value: ReactNode
  hint?: string
  tone?: 'default' | 'active' | 'paused' | 'completed' | 'failed'
}) {
  const toneClass = {
    default: 'text-muted-foreground',
    active: 'text-sky-600 dark:text-sky-400',
    paused: 'text-amber-600 dark:text-amber-400',
    completed: 'text-emerald-600 dark:text-emerald-400',
    failed: 'text-destructive',
  }[tone]

  return (
    <div className="rounded-2xl border bg-card p-4 shadow-sm">
      <p
        className={cn(
          'flex items-center gap-1.5 text-xs font-medium',
          toneClass,
        )}
      >
        {icon}
        {label}
      </p>
      <p className="mt-1.5 truncate font-mono text-xl font-semibold tracking-tight">
        {value}
      </p>
      {hint && (
        <p className="mt-0.5 truncate text-xs text-muted-foreground">{hint}</p>
      )}
    </div>
  )
}
