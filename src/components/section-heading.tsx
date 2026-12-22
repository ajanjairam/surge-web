import type { ReactNode } from 'react'

/**
 * Section heading rendered **outside** the card, matching the status page.
 *
 * One component so `/`, `/status` and `/downloads/[id]` cannot drift apart: same
 * icon size, same muted colour, same spacing.
 */
export function SectionHeading({
  icon,
  children,
  action,
  tone = 'default',
}: {
  icon?: ReactNode
  children: ReactNode
  /** Optional right-aligned control or hint. */
  action?: ReactNode
  tone?: 'default' | 'destructive'
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h2
        className={
          tone === 'destructive'
            ? 'flex min-w-0 items-center gap-2 text-sm font-semibold text-destructive'
            : 'flex min-w-0 items-center gap-2 text-sm font-semibold text-muted-foreground'
        }
      >
        {icon}
        <span className="truncate">{children}</span>
      </h2>
      {action}
    </div>
  )
}
