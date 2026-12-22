import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { useHealthState } from '@/hooks/use-health-state'
import type { ConnectionState } from '@/context/health-context'
import { cn } from '@/lib/utils'

const TONE: Record<ConnectionState, { dot: string; text: string; label: string }> = {
  connected: {
    dot: 'bg-emerald-500',
    text: 'text-emerald-700 dark:text-emerald-300',
    label: 'Connected',
  },
  checking: {
    dot: 'bg-amber-500',
    text: 'text-amber-700 dark:text-amber-300',
    label: 'Checking',
  },
  unreachable: {
    dot: 'bg-destructive',
    text: 'text-destructive',
    label: 'Unreachable',
  },
  disconnected: {
    dot: 'bg-muted-foreground/50',
    text: 'text-muted-foreground',
    label: 'Disconnected',
  },
}

/** Green/red ping dot reflecting the shared connection state. */
export function ConnectionDot({
  state,
  className,
}: {
  state: ConnectionState
  className?: string
}) {
  const shouldPing = state === 'connected' || state === 'unreachable'

  return (
    <span className={cn('relative flex size-2 shrink-0', className)}>
      {shouldPing && (
        <span
          className={cn(
            'absolute inline-flex size-full animate-ping rounded-full opacity-70',
            TONE[state].dot,
          )}
        />
      )}
      <span
        className={cn(
          'relative inline-flex size-2 rounded-full',
          TONE[state].dot,
        )}
      />
    </span>
  )
}

/**
 * Navbar connection chip: the left half connects/disconnects the poller,
 * the right half opens the status page.
 */
export function ConnectionChip() {
  const { connection, isConnected, toggle } = useHealthState()
  const tone = TONE[connection]

  return (
    <div className="flex shrink-0 items-center rounded-lg border text-xs font-medium">
      <button
        type="button"
        onClick={toggle}
        title={`${tone.label} — ${isConnected ? 'disconnect from the server' : 'connect to the server'}`}
        aria-label={`${tone.label}. ${isConnected ? 'Disconnect from the server' : 'Connect to the server'}`}
        className="flex items-center gap-2 rounded-l-lg py-1.5 pr-2.5 pl-2.5 transition-colors hover:bg-muted"
      >
        <ConnectionDot state={connection} />
        {/* Label is hidden on phones so the chip fits beside the brand. */}
        <span className={cn('hidden sm:inline', tone.text)}>{tone.label}</span>
      </button>
      <span className="h-4 w-px bg-border" aria-hidden="true" />
      <Link
        href="/status"
        title="Open the status page"
        aria-label="Open the status page"
        className="rounded-r-lg py-1.5 pr-2 pl-2 transition-colors hover:bg-muted"
      >
        <ArrowUpRight className="size-3.5" />
      </Link>
    </div>
  )
}
